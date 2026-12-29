import { reportWarning } from '../../core/Diagnostics'
import type { SpotifyAuth } from './Auth'
import { DEVICE_NAME } from './config'

export interface PlaybackState {
  paused: boolean
  duration: number
  position: number
  shuffle: boolean
  track_window: {
    current_track: {
      id: string
      name: string
      artists: { name: string }[]
      album: { images: { url: string }[] }
    }
  }
}

interface SdkEvents {
  ready: { device_id: string }
  not_ready: { device_id: string }
  player_state_changed: PlaybackState | null
  initialization_error: { message: string }
  authentication_error: { message: string }
  account_error: { message: string }
  playback_error: { message: string }
  autoplay_failed: void
}
interface WebPlayer {
  addListener<K extends keyof SdkEvents>(type: K, callback: (event: SdkEvents[K]) => void): boolean
  removeListener(type: keyof SdkEvents): boolean
  connect(): Promise<boolean>
  activateElement(): Promise<void>
  getCurrentState(): Promise<PlaybackState | null>
  disconnect(): void
}
interface SpotifySdk {
  Player: new (options: {
    name: string
    volume: number
    getOAuthToken: (provide: (token: string) => void) => void
  }) => WebPlayer
}
declare global {
  interface Window {
    Spotify?: SpotifySdk
    onSpotifyWebPlaybackSDKReady?: () => void
  }
}

let loading: ReturnType<typeof requestSdk> | undefined

function requestSdk() {
  let cancel: () => void
  const promise = new Promise<SpotifySdk>((resolve, reject) => {
    const script = document.createElement('script')
    let settled = false
    const timeout = window.setTimeout(() => finish(false), 14_000)
    const ready = () => finish(true)
    function finish(ok: boolean) {
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      script.onerror = null
      if (window.onSpotifyWebPlaybackSDKReady === ready) delete window.onSpotifyWebPlaybackSDKReady
      if (ok && window.Spotify?.Player) resolve(window.Spotify)
      else {
        script.remove()
        reject(new Error('Web Playback SDK unavailable. Check your connection or use the playlist embed.'))
      }
    }
    cancel = () => finish(false)
    window.onSpotifyWebPlaybackSDKReady = ready
    script.async = true
    script.src = 'https://sdk.scdn.co/spotify-player.js'
    script.onerror = cancel
    try { document.head.appendChild(script) }
    catch { finish(false) }
  })
  return { promise, users: 0, cancel: () => cancel() }
}

/** Share one script until settlement or until its last owner disconnects. */
export function loadSdk(signal?: AbortSignal) {
  if (signal?.aborted) return Promise.reject(signal.reason)
  if (window.Spotify?.Player) return Promise.resolve(window.Spotify)
  const task = loading ??= requestSdk()
  task.users++
  let released = false
  function release() {
    if (released) return
    released = true
    signal?.removeEventListener('abort', release)
    if (--task.users === 0 && loading === task) {
      loading = undefined
      task.cancel()
    }
  }
  signal?.addEventListener('abort', release, { once: true })
  return task.promise.finally(release)
}

interface PlayerEvents {
  ready: (device: string) => void
  state: (state: PlaybackState | null) => void
  fallback: (reason: string) => void
  message: (reason: string) => void
}

export class SpotifyDevice {
  private player?: WebPlayer
  private watchdog?: number
  private readonly controller = new AbortController()
  private readonly listeners: (keyof SdkEvents)[] = []
  private started = false
  private get disposed() { return this.controller.signal.aborted }
  get signal() { return this.controller.signal }

  constructor(private auth: SpotifyAuth, private events: PlayerEvents) {}

  async connect(volume: number) {
    if (this.disposed || this.started) return
    this.started = true
    try {
      const sdk = await loadSdk(this.signal)
      if (this.disposed) return
      const device = this.player = new sdk.Player({
        name: DEVICE_NAME, volume,
        getOAuthToken: provide => {
          if (this.disposed) return
          void this.auth.access().then(token => {
            if (!this.disposed) provide(token)
          }).catch(() => this.fail('Session expired. Reconnect Spotify.'))
        },
      })
      const on = <K extends keyof SdkEvents>(type: K, callback: (event: SdkEvents[K]) => void) => {
        device.addListener(type, callback)
        this.listeners.push(type)
      }
      on('ready', ({ device_id }) => {
        if (this.disposed) return
        window.clearTimeout(this.watchdog)
        this.events.ready(device_id)
      })
      on('not_ready', () => this.fail('The browser device went offline. Reconnect or use the embed.'))
      on('player_state_changed', state => { if (!this.disposed) this.events.state(state) })
      on('initialization_error', () => this.fail('Playback needs a browser with protected media enabled.'))
      on('authentication_error', () => {
        if (this.disposed) return
        this.auth.disconnect()
        this.fail('Authentication failed. Reconnect your Spotify account.')
      })
      on('account_error', () => this.fail('The Web Playback SDK needs a Premium account.'))
      on('playback_error', () => { if (!this.disposed) this.events.message('Spotify could not play this selection.') })
      on('autoplay_failed', () => { if (!this.disposed) this.events.message('Press play to activate browser audio.') })
      this.watchdog = window.setTimeout(() => this.fail('Spotify device timed out. Check protected playback or use the embed.'), 18_000)
      if (!await device.connect()) this.fail('Could not register the browser device. Try reconnecting.')
    } catch (error) {
      this.fail(error instanceof Error ? error.message : 'Spotify unavailable. Use the playlist embed.')
    }
  }

  private fail(reason: string) {
    if (this.disposed) return
    this.dispose()
    this.events.fallback(reason)
  }

  activate() { return this.player?.activateElement() }
  state() { return this.player?.getCurrentState() }

  dispose() {
    if (this.disposed) return
    this.controller.abort()
    window.clearTimeout(this.watchdog)
    const device = this.player
    this.player = undefined
    if (!device) return
    for (const type of this.listeners) {
      try { device.removeListener(type) }
      catch (error) { reportWarning('spotify.listener', error) }
    }
    this.listeners.length = 0
    try { device.disconnect() }
    catch (error) { reportWarning('spotify.disconnect', error) }
  }
}
