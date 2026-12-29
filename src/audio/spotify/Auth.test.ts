import { afterEach, describe, expect, it, vi } from 'vitest'
import { authorization, callbackUrl, challenge, codeVerifier, consumeCallback, SpotifyAuth, tokenResponse } from './Auth'
import { DEV_REDIRECT, SCOPES, validClientId } from './config'
import { playerRequest } from './Api'

const ORIGIN = 'http://127.0.0.1:5173'
const ID = 'a'.repeat(32)
const PLAYLIST = 'Z0123456789abcdefghijk'
const NOW = 1_800_000_000_000

function storage() {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

async function transaction() {
  const store = storage()
  const url = new URL(await authorization(store, ID, ORIGIN, NOW))
  const params = new URLSearchParams({ state: url.searchParams.get('state')!, code: 'one-use-code' })
  return { store, url, params }
}

describe('Spotify client configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it.each([undefined, '', '  ', ' ' + ID + ' '])('uses only the trimmed build setting for %j', async value => {
    vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', value)
    vi.stubGlobal('localStorage', storage())
    vi.resetModules()
    const { DEFAULT_CLIENT_ID, readClientId, saveClientId } = await import('./config')
    const expected = value?.trim() ?? ''
    expect(DEFAULT_CLIENT_ID).toBe(expected)
    expect(readClientId()).toBe(expected)
    const override = 'b'.repeat(32)
    expect(saveClientId(override)).toBe(true)
    expect(readClientId()).toBe(override)
    saveClientId(DEFAULT_CLIENT_ID)
    expect(readClientId()).toBe(expected)
  })
})

describe('Spotify Authorization Code with PKCE', () => {
  it('accepts a valid public ID and the exact loopback callback', () => {
    expect(validClientId(ID)).toBe(true)
    expect(validClientId('')).toBe(false)
    expect(validClientId('short')).toBe(false)
    expect(validClientId('!'.repeat(32))).toBe(false)
    expect(callbackUrl(ORIGIN)).toBe(DEV_REDIRECT)
    expect(DEV_REDIRECT).toBe('http://127.0.0.1:5173/callback')
    expect(callbackUrl('https://example.org')).toBe('https://example.org/callback')
    expect(callbackUrl('http://[::1]:5173')).toBe('http://[::1]:5173/callback')
    expect(() => callbackUrl('http://localhost:5173')).toThrow()
    expect(() => callbackUrl('https://localhost:5173')).toThrow()
    expect(() => callbackUrl('http://127.0.0.1.evil.example:5173')).toThrow()
  })

  it.each(['http://127.0.0.1:4173', 'http://[::1]:5174', 'https://player.example.org:8443'])(
    'keeps the active origin %s through authorization and callback', async origin => {
      const store = storage()
      const request = new URL(await authorization(store, ID, origin, NOW))
      const params = new URLSearchParams({ state: request.searchParams.get('state')!, code: 'unused' })
      expect(request.searchParams.get('redirect_uri')).toBe(origin + '/callback')
      expect(consumeCallback(store, params, origin, NOW).get('redirect_uri')).toBe(origin + '/callback')
    })

  it('rejects a callback on a different port, even on the same loopback IP', async () => {
    const { store, params } = await transaction()
    expect(() => consumeCallback(store, params, 'http://127.0.0.1:5174', NOW)).toThrow(/state/)
    expect(store.values.size).toBe(0)
  })

  it('matches the RFC 7636 appendix B S256 test vector and generates independent verifiers', async () => {
    expect(await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'))
      .toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
    const values = Array.from({ length: 10 }, codeVerifier)
    expect(new Set(values).size).toBe(10)
    for (const value of values) expect(value).toMatch(/^[a-zA-Z0-9_-]{43,128}$/)
  })

  it('binds the code to a fresh state, the original client and the verifier, then prevents replay', async () => {
    const { store, url, params } = await transaction()
    expect(url.origin + url.pathname).toBe('https://accounts.spotify.com/authorize')
    expect(url.searchParams.get('client_id')).toBe(ID)
    expect(url.searchParams.get('redirect_uri')).toBe(DEV_REDIRECT)
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('scope')?.split(' ')).toEqual([...SCOPES])
    expect(url.searchParams.get('state')).toMatch(/^[\w-]{43}$/)
    expect(url.searchParams.get('state')).not.toBe((await transaction()).params.get('state'))
    expect(url.searchParams.has('code_verifier')).toBe(false)
    const body = consumeCallback(store, params, ORIGIN, NOW + 100)
    expect(body.get('code')).toBe('one-use-code')
    expect(body.get('grant_type')).toBe('authorization_code')
    expect(body.get('client_id')).toBe(ID)
    expect(body.get('redirect_uri')).toBe(DEV_REDIRECT)
    expect(body.has('client_secret')).toBe(false)
    expect(await challenge(body.get('code_verifier')!)).toBe(url.searchParams.get('code_challenge'))
    expect(store.values.size).toBe(0)
    expect(() => consumeCallback(store, params, ORIGIN, NOW + 200)).toThrow(/state/)
  })

  it.each(['missing', 'wrong', 'duplicate', 'expired', 'future', 'origin', 'denied', 'duplicate code', 'no code', 'corrupt'])(
    'rejects a callback with %s state or code', async error => {
      const { store, params } = await transaction()
      if (error === 'missing') params.delete('state')
      if (error === 'wrong') params.set('state', 'different')
      if (error === 'duplicate') params.append('state', params.get('state')!)
      if (error === 'denied') params.set('error', 'access_denied')
      if (error === 'no code') params.delete('code')
      if (error === 'duplicate code') params.append('code', 'ambiguous')
      if (error === 'corrupt') for (const key of store.values.keys()) store.setItem(key, '{')
      const now = NOW + (error === 'expired' ? 600_001 : error === 'future' ? -1 : 100)
      expect(() => consumeCallback(store, params, error === 'origin' ? 'https://other.invalid' : ORIGIN, now)).toThrow()
      expect(store.values.size).toBe(0)
    })

  it('never sends a user away without storing the transaction', async () => {
    await expect(authorization({ ...storage(), setItem() { throw new Error('denied') } }, ID, ORIGIN)).rejects.toThrow(/storage/)
    await expect(authorization(storage(), '', ORIGIN)).rejects.toThrow(/32-character/)
    await expect(authorization(storage(), 'short', ORIGIN)).rejects.toThrow(/32-character/)
  })

  it('preserves refresh tokens when omitted, rotates when supplied and discards malformed responses', () => {
    const first = tokenResponse({ access_token: 'a', refresh_token: 'b', expires_in: 3600 }, ID, undefined, NOW)
    expect(first.expiresAt).toBe(NOW + 3600000)
    const renewed = tokenResponse({ access_token: 'c', expires_in: 1800 }, ID, first, NOW + 123)
    expect(renewed.refresh).toBe('b')
    expect(renewed.access).toBe('c')
    expect(renewed.expiresAt).toBe(NOW + 123 + 1800000)
    expect(tokenResponse({ access_token: 'd', refresh_token: 'e', expires_in: 3600 }, ID, renewed).refresh).toBe('e')
    expect(() => tokenResponse({ access_token: 'f', expires_in: 3600 }, ID)).toThrow()
    expect(() => tokenResponse({ access_token: 'g', expires_in: -1 }, ID, first)).toThrow()
    expect(() => tokenResponse({ access_token: 'g', expires_in: 3600 }, 'other', first)).toThrow()
  })

  it('clears local sign-in and pending requests on disconnect', async () => {
    const { store } = await transaction()
    const auth = new SpotifyAuth(store)
    auth.disconnect()
    expect(store.values.size).toEqual(0)
    await expect(auth.access()).rejects.toThrow(/Connect/)
  })

  it('restores a valid tab session, then forgets it on disconnect', async () => {
    const store = storage()
    const key = 'invert-zero.spotify.session'
    store.setItem(key, JSON.stringify(tokenResponse({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }, ID)))
    const session = new SpotifyAuth(store)
    expect(session.clientId).toBe(ID)
    expect(await session.access()).toBe('a')
    session.disconnect()
    expect(store.getItem(key)).toBeNull()
    expect(new SpotifyAuth(store).clientId).toBeUndefined()
  })

  it('remains signed out if the browser blocks storage or the session is incomplete', async () => {
    const store = storage()
    for (const raw of ['{', 'null', '{}', JSON.stringify({ clientId: ID, access: 'a', expiresAt: NOW }),
      JSON.stringify({ clientId: 'broken', access: 'a', refresh: 'b', expiresAt: NOW })]) {
      store.setItem('invert-zero.spotify.session', raw)
      const session = new SpotifyAuth(store)
      expect(session.clientId).toBeUndefined()
      await expect(session.access()).rejects.toThrow(/Connect/)
    }
    const blocked = new SpotifyAuth({ ...store, getItem() { throw new Error('denied') } })
    expect(blocked.clientId).toBeUndefined()
    await expect(blocked.access()).rejects.toThrow(/Connect/)
  })
})

describe('Spotify Web API player requests', () => {
  it('starts a validated playlist only on the chosen device', () => {
    expect(playerRequest('device A', { type: 'play', playlist: PLAYLIST })).toEqual({
      path: 'me/player/play?device_id=device+A', method: 'PUT',
      body: JSON.stringify({ context_uri: 'spotify:playlist:' + PLAYLIST }),
    })
    expect(playerRequest('a', { type: 'play' }).body).toBeUndefined()
    expect(playerRequest('a', { type: 'transfer' }).body).toBe(JSON.stringify({ device_ids: ['a'], play: false }))
    expect(() => playerRequest('a', { type: 'play', playlist: 'spotify:track:' + PLAYLIST })).toThrow()
    expect(() => playerRequest('', { type: 'next' })).toThrow()
  })
  it('uses the right verb and clamps position and volume arguments', () => {
    for (const type of ['next', 'previous', 'pause'] as const) {
      const r = playerRequest('dev', { type })
      expect(r.path).toBe('me/player/' + type + '?device_id=dev')
      expect(r.method).toBe(type === 'pause' ? 'PUT' : 'POST')
    }
    expect(playerRequest('dev', { type: 'seek', position: 100.9 }).path).toMatch(/position_ms=101$/)
    expect(playerRequest('dev', { type: 'volume', percent: 500 }).path).toMatch(/volume_percent=100$/)
    expect(playerRequest('dev', { type: 'shuffle', enabled: false }).path).toMatch(/state=false$/)
    expect(() => playerRequest('dev', { type: 'volume', percent: NaN })).toThrow()
  })
})
