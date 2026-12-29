import type { SpotifyAuth } from './Auth'
import { playlistLinks, spotifyPlaylist } from './playlist'

const API = 'https://api.spotify.com/v1/'
export type PlayerAction =
  | { type: 'play', playlist?: string }
  | { type: 'pause' | 'previous' | 'next' | 'transfer' }
  | { type: 'seek', position: number }
  | { type: 'shuffle', enabled: boolean }
  | { type: 'volume', percent: number }

export function playerRequest(device: string, action: PlayerAction) {
  if (!device.trim()) throw new Error('Wait for a Spotify Connect device.')
  if (action.type === 'transfer')
    return { path: 'me/player', method: 'PUT', body: JSON.stringify({ device_ids: [device], play: false }) }
  const query = new URLSearchParams({ device_id: device })
  const method = action.type === 'previous' || action.type === 'next' ? 'POST' : 'PUT'
  let body: string | undefined
  switch (action.type) {
    case 'play':
      if (action.playlist !== undefined) {
        const links = playlistLinks(action.playlist)
        if (!links) throw new Error('Enter a Spotify playlist link, URI or ID.')
        body = JSON.stringify({ context_uri: links.uri })
      }
      break
    case 'seek':
      if (!Number.isFinite(action.position)) throw new Error('Invalid playback position.')
      query.set('position_ms', String(Math.max(0, Math.round(action.position))))
      break
    case 'shuffle': query.set('state', String(action.enabled)); break
    case 'volume':
      if (!Number.isFinite(action.percent)) throw new Error('Invalid player volume.')
      query.set('volume_percent', String(Math.min(100, Math.max(0, Math.round(action.percent)))))
      break
  }
  return { path: 'me/player/' + action.type + '?' + query, method, body }
}

export interface Playlist { id: string, name: string }
interface PlaylistsPage { items: (Playlist | null)[], next: string | null, limit: number }

export class SpotifyApi {
  constructor(private auth: SpotifyAuth) {}

  private async request(path: string, signal: AbortSignal, method = 'GET', body?: string) {
    signal.throwIfAborted()
    let token = await this.auth.access()
    for (let attempt = 0; attempt < 2; attempt++) {
      signal.throwIfAborted()
      const headers = new Headers({ Authorization: 'Bearer ' + token })
      if (body) headers.set('Content-Type', 'application/json')
      const response = await fetch(API + path, {
        method, headers, body, credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      })
      signal.throwIfAborted()
      if (response.ok) return response
      if (response.status === 401) {
        if (attempt === 0) {
          token = await this.auth.access(token)
          continue
        }
        this.auth.disconnect()
        throw new Error('Spotify session expired. Connect your account again.')
      }
      if (response.status === 429) throw new Error('Spotify rate limit. Retry in ' + (response.headers.get('Retry-After') || '30') + ' seconds.')
      if (response.status === 403) throw new Error('Spotify denied access. Check Premium, the app’s user list and playback permissions.')
      if (response.status === 404) throw new Error('Device or playlist unavailable. Reconnect or select another playlist.')
      throw new Error('Spotify API error (' + response.status + '). Reconnect and try again.')
    }
    throw new Error('Please reconnect Spotify.')
  }

  async send(device: string, action: PlayerAction, signal: AbortSignal) {
    const { path, method, body } = playerRequest(device, action)
    await this.request(path, signal, method, body)
  }

  async *playlists(signal: AbortSignal) {
    let offset = 0
    while (!signal.aborted && offset <= 100_000) {
      // Only construct requests to the fixed API host. Never forward a bearer token to a paging URL.
      const response = await this.request('me/playlists?limit=50&offset=' + offset, signal)
      const page: PlaylistsPage = await response.json()
      signal.throwIfAborted()
      if (!page || !Array.isArray(page.items)) throw new Error('Unexpected Spotify playlist response.')
      const rows: Playlist[] = []
      for (const item of page.items) {
        if (item && typeof item.id === 'string' && spotifyPlaylist(item.id) && typeof item.name === 'string')
          rows.push({ id: item.id, name: item.name })
      }
      yield rows
      if (!page.next || !page.items.length) return
      offset += Number.isSafeInteger(page.limit) && page.limit > 0 ? page.limit : page.items.length
    }
  }
}
