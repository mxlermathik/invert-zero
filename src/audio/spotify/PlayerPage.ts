import './player.css'
import { observeErrors, reportWarning } from '../../core/Diagnostics'
import { Lifetime } from '../../core/Lifetime'
import { SpotifyApi, type PlayerAction } from './Api'
import { sessionStore, SpotifyAuth } from './Auth'
import { DEFAULT_CLIENT_ID, readClientId, redirectUri, saveClientId, SIGN_IN_HINT, validClientId } from './config'
import { playlistLinks } from './playlist'
import { SpotifyDevice, type PlaybackState } from './Sdk'
import { MiniPlayer } from './MiniPlayer'

const life = new Lifetime()
observeErrors(life.signal)

// Keep references when controls move into a picture-in-picture document.
const elements = new Map(Array.from(document.querySelectorAll<HTMLElement>('[id^="sp-"]'), el => [el.id.slice(3), el]))
const field = <T extends HTMLElement = HTMLElement>(id: string) => {
  const element = elements.get(id)
  if (!element) throw new Error('Missing player field ' + id)
  return element as T
}
const button = (id: string) => field<HTMLButtonElement>(id)
const input = (id: string) => field<HTMLInputElement>(id)
const client = input('client'), playlist = input('playlist'), volume = input('volume'), seek = input('seek')
const library = field<HTMLSelectElement>('library'), connect = button('connect'), start = button('start')
const auth = new SpotifyAuth()
const redirect = redirectUri(location.origin)
const clientHint = 'Enter a Client ID in Connection settings to sign in, or load a playlist in the embed.'
const api = new SpotifyApi(auth)
const mini = life.own(new MiniPlayer(field('transport'), button('mini'), () => status('Mini player unavailable. Use this tab for playback.', true)))
const selectionKey = 'invert-zero.spotify.selection'
const fragment = new URLSearchParams(location.hash.slice(1))
const query = new URLSearchParams(location.search)
const callback = fragment.has('oauth') ? new URLSearchParams(fragment.get('oauth')!) :
  query.has('code') || query.has('error') ? query : null
if (location.hash || location.search) history.replaceState(null, '', location.pathname)
let device: SpotifyDevice | undefined
let deviceId = ''
let session = new AbortController()
let loadingLibrary: AbortSignal | undefined
let state: PlaybackState | null = null
let snapshot = 0
let progressTimer: number | undefined
let scrubbing = false
let busy = false
let connecting = false
let embedded = false

function status(message: string, error = false) {
  field('status').textContent = message
  field('status').dataset.error = String(error)
}

function report(error: unknown) {
  if (error instanceof DOMException && error.name === 'AbortError') return
  const reason = error instanceof Error ? error.message : 'Spotify unavailable. Check your connection.'
  if (device && !auth.clientId) fallback(reason)
  else status(reason, true)
}

function time(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function progress() {
  if (scrubbing) return
  const elapsed = state && !state.paused ? performance.now() - snapshot : 0
  const position = Math.min(state?.duration ?? 0, (state?.position ?? 0) + elapsed)
  seek.value = String(position)
  field('elapsed').textContent = time(position)
}

function controls() {
  const block = !deviceId || busy
  for (const id of ['previous', 'next', 'shuffle']) button(id).disabled = block || !state
  button('toggle').disabled = block
  seek.disabled = block || !state?.duration
  volume.disabled = busy || connecting
  client.disabled = button('default').disabled = connecting
  start.disabled = connecting || busy
  start.textContent = deviceId ? 'Play playlist' : 'Load embed'
  button('disconnect').hidden = !auth.clientId
  field('signed-in').hidden = !auth.clientId
  connect.textContent = auth.clientId ? 'Reconnect device' : 'Connect Spotify'
  connect.disabled = connecting || !redirect || !validClientId(client.value)
  connect.hidden = !!deviceId
  button('fallback').hidden = !deviceId
  field('transport').hidden = embedded
  button('mini').hidden = embedded || !('documentPictureInPicture' in window)
  field('embed').hidden = !embedded
  field('mode').textContent = deviceId ? (state && !state.paused ? 'Now playing' : 'Device ready') : 'Browser player'
}

function nowPlaying(next: PlaybackState | null) {
  window.clearInterval(progressTimer)
  progressTimer = next && !next.paused ? window.setInterval(progress, 250) : undefined
  state = next
  snapshot = performance.now()
  const track = state?.track_window?.current_track
  const title = field<HTMLAnchorElement>('title')
  title.textContent = track?.name || 'No track selected'
  if (track?.id && /^[a-zA-Z0-9]{22}$/.test(track.id)) title.href = 'https://open.spotify.com/track/' + track.id
  else title.removeAttribute('href')
  field('artist').textContent = Array.isArray(track?.artists) ?
    track.artists.map(a => a?.name).filter(Boolean).join(', ') || 'Spotify Premium' : 'Spotify Premium'
  const cover = field<HTMLImageElement>('cover')
  const images = track?.album?.images
  const url = Array.isArray(images) ? images.find(image => typeof image?.url === 'string' && image.url.startsWith('https://'))?.url : null
  if (url) cover.src = url
  else cover.removeAttribute('src')
  cover.hidden = !url
  field('standby').hidden = !!url
  const playing = state && !state.paused
  button('toggle').setAttribute('aria-label', playing ? 'Pause' : 'Play')
  button('shuffle').setAttribute('aria-pressed', String(!!state?.shuffle))
  field('icon').setAttribute('d', playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M6 4v16l13-8Z')
  seek.max = String(state?.duration || 1)
  field('duration').textContent = time(state?.duration ?? 0)
  progress()
  controls()
}

function removeEmbed() {
  field('embed').replaceChildren()
  embedded = false
}

function showEmbed(id: string) {
  const links = playlistLinks(id)
  if (!links) return status('Paste a Spotify playlist link, URI or ID first.', true)
  mini.close()
  const frame = document.createElement('iframe')
  frame.src = links.embed
  frame.title = 'Spotify playlist'
  frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'
  frame.referrerPolicy = 'strict-origin-when-cross-origin'
  field('embed').replaceChildren(frame)
  embedded = true
  controls()
  status('Use the Spotify embed controls. Availability depends on your Spotify session.')
}

function releaseDevice() {
  mini.close()
  device?.dispose()
  device = undefined
  deviceId = ''
  busy = connecting = scrubbing = false
  nowPlaying(null)
}

function fallback(reason: string) {
  if (!auth.clientId) clearLibrary()
  releaseDevice()
  document.querySelector('details')!.open = true
  if (playlistLinks(playlist.value)) showEmbed(playlist.value)
  status(reason + ' Embed mode. See Connection settings for sign-in.', true)
}

function clearLibrary() {
  session.abort()
  session = new AbortController()
  library.replaceChildren(new Option('Choose a playlist', ''))
}

function disconnect() {
  clearLibrary()
  auth.disconnect()
  try { sessionStore()?.removeItem(selectionKey) }
  catch (error) { reportWarning('spotify.selection', error) }
  removeEmbed()
  releaseDevice()
  playlist.value = ''
  status('Disconnected. Session cleared.')
}

async function loadLibrary() {
  const { signal } = session
  if (loadingLibrary === signal) return
  loadingLibrary = signal
  library.disabled = true
  library.replaceChildren(new Option('Loading playlists…', ''))
  try {
    for await (const page of api.playlists(signal)) {
      if (signal.aborted) return
      for (const row of page) library.add(new Option(row.name, row.id))
      library.disabled = false
    }
    if (!signal.aborted) library.options[0].text = library.length > 1 ? 'Choose a playlist' : 'No playlists found'
  } catch (error) {
    if (signal.aborted) return
    library.options[0].text = 'Library unavailable. Paste a link below.'
    report(error)
  } finally {
    if (loadingLibrary === signal) loadingLibrary = undefined
  }
}

function register() {
  if (connecting) return
  removeEmbed()
  releaseDevice()
  connecting = true
  status('Connecting to Spotify…')
  controls()
  device = new SpotifyDevice(auth, {
    ready: id => {
      deviceId = id
      connecting = false
      controls()
      status('Device ready. Choose a playlist or resume playback.')
      document.querySelector('details')!.open = false
    },
    state: nowPlaying,
    fallback,
    message: reason => status(reason, true),
  })
  void device.connect(volume.valueAsNumber / 100)
}

async function send(action: PlayerAction) {
  if (busy || !device || !deviceId) return
  const active = device
  const signal = AbortSignal.any([session.signal, active.signal])
  busy = true
  controls()
  try {
    if (action.type === 'play') {
      await active.activate()
      if (active !== device) return
      if (!state && !action.playlist) await api.send(deviceId, { type: 'transfer' }, signal)
    }
    if (active !== device) return
    await api.send(deviceId, action, signal)
    if (active === device) status('Connected to INVERT // ZERO Radio.')
  } catch (error) {
    if (active === device) report(error)
  } finally {
    if (active === device) {
      busy = false
      controls()
    }
  }
}

async function signIn() {
  if (connecting) return
  const { signal } = session
  const id = client.value.trim()
  if (!saveClientId(id)) return status('Check the 32-character Client ID in your dashboard.', true)
  if (auth.clientId === id) {
    if (library.length < 2) void loadLibrary()
    return register()
  }
  connecting = true
  controls()
  try {
    const target = await auth.signIn(id)
    if (signal.aborted) return
    const links = playlistLinks(playlist.value)
    if (links) sessionStore()?.setItem(selectionKey, links.id)
    else sessionStore()?.removeItem(selectionKey)
    location.assign(target)
  } catch (error) {
    if (signal.aborted) return
    connecting = false
    controls()
    report(error)
  }
}

function editClient() {
  if (auth.clientId && auth.clientId !== client.value.trim()) disconnect()
  if (saveClientId(client.value)) status('Client ID selected. Connect your Premium account.')
  else if (!client.value.trim()) status(clientHint)
  else status('Enter a 32-character Client ID, never a secret.', true)
  controls()
}

life.listen(client, 'input', editClient)
life.listen(button('default'), 'click', () => { client.value = DEFAULT_CLIENT_ID; editClient() })
life.listen(connect, 'click', () => void signIn())
life.listen(button('disconnect'), 'click', disconnect)
life.listen(button('fallback'), 'click', () => fallback('Browser device disconnected.'))
life.listen(library, 'change', () => { if (library.value) playlist.value = library.value })
life.listen(playlist, 'input', () => { library.value = '' })
life.listen(field('form'), 'submit', event => {
  event.preventDefault()
  if (connecting || busy) return
  const value = playlist.value.trim()
  if (!playlistLinks(value)) return status('Enter a playlist URL, URI or 22-character ID.', true)
  if (deviceId) void send({ type: 'play', playlist: value })
  else showEmbed(value)
})
life.listen(button('toggle'), 'click', () => void send({ type: state && !state.paused ? 'pause' : 'play' }))
life.listen(button('previous'), 'click', () => void send({ type: 'previous' }))
life.listen(button('next'), 'click', () => void send({ type: 'next' }))
life.listen(button('shuffle'), 'click', () => void send({ type: 'shuffle', enabled: !state?.shuffle }))
life.listen(volume, 'change', () => void send({ type: 'volume', percent: volume.valueAsNumber }))
life.listen(seek, 'input', () => {
  scrubbing = true
  field('elapsed').textContent = time(seek.valueAsNumber)
})
life.listen(seek, 'change', () => {
  scrubbing = false
  void send({ type: 'seek', position: seek.valueAsNumber })
})
life.listen(seek, 'blur', () => { scrubbing = false })

async function init() {
  const { signal } = session
  const override = fragment.get('client') || ''
  const supplied = fragment.get('playlist') || ''
  if (playlistLinks(supplied)) playlist.value = supplied
  client.value = auth.clientId || (validClientId(override) ? override : readClientId())
  if (!client.value) status(clientHint)
  if (redirect) field('redirect').textContent = redirect
  else field('hint').textContent = SIGN_IN_HINT
  if (callback) {
    connecting = true
    controls()
    status('Validating sign-in…')
    try {
      await auth.callback(callback)
      if (signal.aborted) return
      client.value = auth.clientId!
      saveClientId(client.value)
      const pending = sessionStore()?.getItem(selectionKey)
      sessionStore()?.removeItem(selectionKey)
      if (pending && playlistLinks(pending)) playlist.value = pending
    } catch (error) {
      if (!signal.aborted) report(error)
      return
    } finally {
      if (!signal.aborted) {
        connecting = false
        controls()
      }
    }
  }
  controls()
  if (auth.clientId) {
    void loadLibrary()
    register()
  }
}

document.addEventListener('visibilitychange', () => {
  const active = device
  if (!document.hidden && active) {
    void active.state()?.then(s => { if (device === active) nowPlaying(s) })
      .catch(error => { if (device === active) report(error) })
  }
}, { signal: life.signal })

function suspend() {
  session.abort()
  auth.cancelPending()
  releaseDevice()
  removeEmbed()
}

life.onDispose(suspend)
window.addEventListener('pagehide', event => {
  if (event.persisted) suspend()
  else life.dispose()
}, { signal: life.signal })
window.addEventListener('pageshow', event => {
  if (event.persisted && session.signal.aborted) {
    session = new AbortController()
    if (auth.clientId) { void loadLibrary(); register() }
    else controls()
  }
}, { signal: life.signal })
import.meta.hot?.dispose(life.dispose)
void init().catch(report)
