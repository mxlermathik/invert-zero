import type { ProceduralAudioEngine } from '../audio/ProceduralAudioEngine'
import { SOURCES, STATIONS, type RadioState } from '../audio/RadioState'
import { savedYouTube, saveYouTube, youtubeLinks } from '../audio/YouTube'
import { DEFAULT_CLIENT_ID, readClientId, redirectUri, saveClientId, SIGN_IN_HINT, validClientId } from '../audio/spotify/config'
import { spotifyPlaylist } from '../audio/spotify/playlist'
import type { SaveSystem } from '../core/SaveSystem'
import type { Lifetime } from '../core/Lifetime'
import type { GameState } from '../core/StateMachine'
import { get } from './dom'

const input = (id: string) => get<HTMLInputElement>(id)
const button = (id: string) => get<HTMLButtonElement>(id)

function time(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds) % 60).padStart(2, '0')
}

export class RadioPanel {
  private radio: RadioState
  private mode: GameState = 'MENU'
  private fileError = ''
  private seeking = false
  private localSeek = input('local-seek')
  private localClock = get('local-clock')
  private nextUpdate = 0
  private youtube = input('youtube-list')
  private slot = get('youtube-slot')
  private dock = get('youtube-dock')
  private reopenVideo = false
  private client = input('spotify-client')
  private spotify = input('spotify-list')
  private readonly redirect = redirectUri(location.origin)
  private resize = new ResizeObserver(() => this.positionPlayer())

  constructor(private life: Lifetime, private save: Pick<SaveSystem, 'settings' | 'saveSettings'>,
    private audio: ProceduralAudioEngine) {
    this.radio = save.settings.radio
    audio.onRadioChange = () => this.render()
    life.listen(button('radio-toggle'), 'click', () => this.toggle())
    for (const source of SOURCES) {
      const control = document.querySelector<HTMLButtonElement>('[data-source="' + source + '"]')!
      life.listen(control, 'click', () => this.change({ source, enabled: true }))
    }
    for (const station of STATIONS) {
      const control = document.querySelector<HTMLButtonElement>('[data-station="' + station.id + '"]')!
      life.listen(control, 'click', () => this.change({ station: station.id, enabled: true, source: 'synth' }))
    }
    const slider = input('radio-volume')
    life.listen(slider, 'input', () => this.change({ volume: slider.valueAsNumber }))
    this.setupFile()
    get('spotify-redirect').textContent = this.redirect ?? ''
    this.client.value = readClientId()
    for (const field of [this.client, this.spotify]) life.listen(field, 'input', () => this.spotifyLink())
    life.listen(get('open-spotify'), 'click', () => saveClientId(this.client.value))
    life.listen(button('reset-client'), 'click', () => {
      this.client.value = DEFAULT_CLIENT_ID
      saveClientId(DEFAULT_CLIENT_ID)
      this.spotifyLink()
    })
    this.spotifyLink()
    this.setupYouTube()
    this.render()
  }

  private setupFile() {
    const field = input('local-file')
    const drop = get('local-drop')
    const load = (file?: File) => {
      if (!file) return
      this.audio.unlock()
      if (this.audio.radio?.load(file)) {
        this.fileError = ''
        this.change({ enabled: true, source: 'local' })
      } else {
        this.fileError = this.audio.radio ? 'Choose a non-empty MP3, WAV or OGG.' : 'Web Audio is unavailable in this browser.'
        this.render()
      }
    }
    const { life } = this
    life.listen(field, 'change', () => {
      load(field.files?.[0])
      field.value = ''
    })
    life.listen(drop, 'dragover', event => {
      event.preventDefault()
      drop.classList.add('over')
    })
    life.listen(drop, 'dragleave', () => drop.classList.remove('over'))
    life.listen(drop, 'drop', event => {
      event.preventDefault()
      drop.classList.remove('over')
      load(event.dataTransfer?.files[0])
    })
    life.listen(this.localSeek, 'input', () => { this.seeking = true })
    life.listen(this.localSeek, 'change', () => {
      this.audio.radio?.seek(this.localSeek.valueAsNumber)
      this.seeking = false
    })
    life.listen(this.localSeek, 'blur', () => { this.seeking = false })
  }

  private spotifyLink() {
    const id = this.client.value.trim()
    const valid = validClientId(id)
    const playlist = spotifyPlaylist(this.spotify.value)
    const badLink = this.spotify.value.trim() && !playlist
    const params = new URLSearchParams()
    if (valid) params.set('client', id)
    if (playlist) params.set('playlist', playlist)
    const open = get<HTMLAnchorElement>('open-spotify')
    const message = get('spotify-message')
    const invalid = !!id && !valid
    this.client.setAttribute('aria-invalid', String(invalid))
    this.spotify.setAttribute('aria-invalid', String(!!badLink))
    if (document.activeElement === this.client) saveClientId(id)
    open.href = '/spotify.html#' + params
    message.textContent = invalid ? 'Check the 32-character Client ID. The playlist embed still works.' :
      badLink ? 'Enter a Spotify playlist link, URI or ID. This entry will be ignored.' :
      !this.redirect ? SIGN_IN_HINT :
      !id ? 'Enter a Client ID to sign in. You can load a playlist in the player without one.' :
      'Use the separate tab or its mini player for Spotify controls. Pause it there before switching back. Register this redirect URI.'
  }

  private setupYouTube() {
    this.youtube.value = savedYouTube()
    this.life.listen(this.youtube, 'input', () => {
      this.reopenVideo = false
      this.unmount()
      saveYouTube(this.youtube.value)
      this.youtubeLink()
    })
    this.life.listen(button('load-youtube'), 'click', this.mountVideo)
    this.life.listen(this.youtube, 'keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); this.mountVideo() }
    })
    this.resize.observe(this.slot)
    this.resize.observe(get('paused'))
    get('paused').addEventListener('scroll', this.positionPlayer, { passive: true, signal: this.life.signal })
    this.youtubeLink()
  }

  private mountVideo = () => {
    const links = youtubeLinks(this.youtube.value)
    if (!links || (this.mode !== 'PLAYING' && this.mode !== 'PAUSED')) return
    this.reopenVideo = false
    this.change({ enabled: true, source: 'youtube' })
    const frame = document.createElement('iframe')
    frame.title = 'YouTube playlist'
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.src = links.embed
    this.slot.hidden = this.dock.hidden = false
    this.dock.replaceChildren(frame)
    this.youtubeLink()
    this.render()
    this.positionPlayer()
    if (this.mode === 'PAUSED') this.slot.scrollIntoView({ block: 'nearest' })
  }

  private youtubeLink() {
    const links = youtubeLinks(this.youtube.value)
    const open = get<HTMLAnchorElement>('open-youtube')
    button('load-youtube').disabled = !links
    if (links) open.href = links.music
    else open.removeAttribute('href')
    const invalid = !!this.youtube.value.trim() && !links
    this.youtube.setAttribute('aria-invalid', String(invalid))
    get('youtube-message').textContent = invalid ? 'Use a YouTube playlist link with a list parameter, or its ID.' :
      this.dock.hidden ? 'Load a visible player or open the playlist in YouTube Music. Some playlists only work there.' :
      'Use the video controls. M closes this player.'
  }

  // Keep the same visible iframe through pause/resume. Moving it in the DOM would reload playback.
  private positionPlayer = () => {
    if (this.dock.hidden) return
    if (this.mode === 'PAUSED') {
      const box = this.slot.getBoundingClientRect()
      Object.assign(this.dock.style, { left: box.left + 'px', top: box.top + 'px',
        width: box.width + 'px', height: box.height + 'px' })
    } else this.dock.removeAttribute('style')
  }

  private unmount() {
    if (this.dock.hidden) return
    this.dock.replaceChildren()
    this.slot.hidden = this.dock.hidden = true
    this.youtubeLink()
  }

  private change(update: Partial<RadioState>) {
    Object.assign(this.radio, update)
    if (this.radio.source !== 'youtube') this.reopenVideo = false
    if (!this.radio.enabled || this.radio.source !== 'youtube') this.unmount()
    if (this.mode !== 'MENU') this.audio.unlock()
    this.audio.syncRadio()
    this.save.saveSettings()
    this.render()
  }

  toggle() {
    if (this.radio.source === 'youtube') {
      if (!this.radio.enabled && this.reopenVideo) return this.mountVideo()
      this.reopenVideo = !this.dock.hidden
    }
    this.change({ enabled: !this.radio.enabled })
  }

  show(mode: GameState) {
    this.mode = mode
    this.nextUpdate = 0
    if (mode === 'MENU' || mode === 'FINISHED') {
      this.reopenVideo = false
      this.unmount()
    }
    if (mode === 'PAUSED') {
      if (!this.client.value || validClientId(this.client.value)) this.client.value = readClientId()
      this.spotifyLink()
    }
    this.positionPlayer()
    this.render()
  }

  private render() {
    const { enabled, source, station, volume } = this.radio
    const audio = this.audio.radio
    const local = source === 'local'
    const internal = source === 'synth' || local
    document.body.dataset.radio = enabled ? 'on' : 'off'
    document.body.dataset.source = source
    document.body.dataset.station = station
    get('menu-radio').textContent = enabled ? 'Radio on' : 'Radio off'
    get('radio-power').textContent = enabled ? 'On' : 'Off'
    button('radio-toggle').setAttribute('aria-pressed', String(enabled))
    document.querySelectorAll<HTMLButtonElement>('button[data-source]').forEach(element =>
      element.setAttribute('aria-pressed', String(element.dataset.source === source)))
    document.querySelectorAll<HTMLButtonElement>('button[data-station]').forEach(element =>
      element.setAttribute('aria-pressed', String(element.dataset.station === station)))
    for (const id of SOURCES) get('source-' + id).hidden = id !== source
    input('radio-volume').value = String(volume)
    get('radio-volume-value').textContent = Math.round(volume * 100) + '%'
    get('music-level').hidden = !internal
    const hint = get('external-radio')
    hint.hidden = internal
    hint.textContent = internal ? '' : source === 'spotify' ?
      'Internal radio muted · Use the Spotify player tab.' :
      'Internal radio muted · Use the YouTube Music tab or player.'
    get('local-title').textContent = audio?.fileName ?? ''
    get('local-info').hidden = !audio?.fileName
    get('local-message').textContent = this.fileError || audio?.message ||
      (audio?.fileName ? 'Loop enabled · local playback only' : 'Stays on this device. Choose a file for this session.')
    const playing = enabled && (source === 'synth' || (local && audio?.fileName && !audio.message))
    document.body.classList.toggle('radio-live', !!playing)
    get('hud-track').textContent = !enabled ? 'Radio off' :
      source === 'synth' ? STATIONS.find(s => s.id === station)!.name :
      local ? (audio?.message ? 'Local file error' : audio?.fileName || 'Local · choose file') :
      source === 'spotify' ? 'Spotify · external' : 'YouTube · Esc to load'
    get('radio-hud').hidden = !this.dock.hidden
  }

  update() {
    if (this.mode !== 'PAUSED' || this.radio.source !== 'local') return
    const now = performance.now()
    if (now < this.nextUpdate) return
    this.nextUpdate = now + 100
    const track = this.audio.radio?.player
    if (!track || !Number.isFinite(track.duration)) return
    if (!this.seeking) {
      this.localSeek.max = String(track.duration)
      this.localSeek.value = String(track.currentTime)
    }
    const clock = this.localClock
    const label = time(this.localSeek.valueAsNumber) + ' / ' + time(track.duration)
    if (clock.textContent !== label) clock.textContent = label
  }

  dispose() {
    this.unmount()
    this.resize.disconnect()
    this.audio.onRadioChange = undefined
  }
}
