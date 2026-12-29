import { reportWarning } from '../core/Diagnostics'
import { approach, gain, type Mixer } from './Mixer'
import { internalSource, type RadioState } from './RadioState'
import { Sequencer } from './Sequencer'

export function isAudioFile(file: Pick<File, 'name' | 'size'>) {
  return file.size > 0 && /\.(mp3|wav|ogg)$/i.test(file.name)
}

class LocalTrack {
  readonly element = new Audio()
  private readonly url: string
  private readonly input: MediaElementAudioSourceNode
  private readonly bus: GainNode
  private pauseTimer?: number
  private seekTimer?: number
  private active = false
  private revision = 0
  private disposed = false

  constructor(readonly file: File, private mixer: Mixer, private onError: (message: string) => void) {
    this.url = URL.createObjectURL(file)
    try {
      this.element.loop = true
      this.element.preload = 'metadata'
      this.element.src = this.url
      this.input = (mixer.ctx as AudioContext).createMediaElementSource(this.element)
      this.bus = gain(mixer.ctx, 0, mixer.duck)
      this.input.connect(this.bus)
    } catch (error) {
      this.element.removeAttribute('src')
      URL.revokeObjectURL(this.url)
      throw error
    }
    this.element.onerror = () => this.failed()
    this.element.onplaying = this.fadeIn
    this.element.onseeked = this.fadeIn
    this.element.onwaiting = () => this.fadeOut()
  }

  private fadeIn = () => {
    if (!this.active) return
    const now = this.mixer.ctx.currentTime
    const remaining = this.element.duration - this.element.currentTime
    const param = this.bus.gain
    param.cancelScheduledValues(now)
    approach(param, 0.6, now, 0.009)
    // Native looping seeks back to zero. Fade the old end before that discontinuity.
    if (Number.isFinite(remaining) && remaining > 0.06) approach(param, 0, now + remaining - 0.028, 0.0045)
    this.onError('')
  }

  private fadeOut() {
    const now = this.mixer.ctx.currentTime
    this.bus.gain.cancelScheduledValues(now)
    approach(this.bus.gain, 0, now, 0.006)
  }

  seek(time: number) {
    if (this.disposed || !Number.isFinite(this.element.duration) || !Number.isFinite(time)) return
    window.clearTimeout(this.seekTimer)
    this.fadeOut()
    const revision = this.revision
    this.seekTimer = window.setTimeout(() => {
      if (revision !== this.revision || !Number.isFinite(this.element.duration)) return
      try { this.element.currentTime = Math.min(this.element.duration, Math.max(time, 0)) }
      catch { this.failed() }
    }, 34)
  }

  private failed() {
    this.suspend()
    this.onError('Cannot decode this file. Try another MP3, WAV or OGG.')
  }

  enable(active: boolean) {
    if (this.disposed || this.active === active) return
    const revision = ++this.revision
    this.active = active
    window.clearTimeout(this.pauseTimer)
    window.clearTimeout(this.seekTimer)
    if (active) {
      if (!this.element.paused && this.element.readyState >= 3) this.fadeIn()
      this.element.play().catch(error => {
        if (revision !== this.revision || !this.active || error?.name === 'AbortError') return
        if (error?.name === 'NotAllowedError') {
          this.active = false
          this.onError('Playback blocked. Toggle the radio to retry.')
        } else this.failed()
      })
    } else {
      this.fadeOut()
      this.pauseTimer = window.setTimeout(() => this.element.pause(), 120)
    }
  }

  suspend() {
    this.revision++
    this.active = false
    window.clearTimeout(this.seekTimer)
    window.clearTimeout(this.pauseTimer)
    this.element.pause()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.element.onerror = this.element.onplaying = this.element.onseeked = this.element.onwaiting = null
    this.suspend()
    this.input.disconnect()
    this.bus.disconnect()
    this.element.removeAttribute('src')
    try { this.element.load() }
    finally { URL.revokeObjectURL(this.url) }
  }
}

export class Radio {
  private local?: LocalTrack
  private synth?: Sequencer
  private readonly fading = new Set<Sequencer>()
  private readonly replacing = new Map<LocalTrack, number>()
  private disposed = false
  private error = ''
  get message() { return this.error }
  get fileName() { return this.local?.file.name }
  get player() { return this.local?.element }
  seek(seconds: number) { this.local?.seek(seconds) }

  constructor(private mixer: Mixer, private notify: () => void) {}

  load(file: File) {
    if (this.disposed || !isAudioFile(file)) return false
    let next: LocalTrack
    try {
      next = new LocalTrack(file, this.mixer, message => {
        if (next !== this.local || this.error === message) return
        this.error = message
        this.notify()
      })
    } catch (error) {
      reportWarning('audio.local', error)
      return false
    }
    const previous = this.local
    if (previous) {
      previous.enable(false)
      this.replacing.set(previous, window.setTimeout(() => {
        this.replacing.delete(previous)
        previous.dispose()
      }, 125))
    }
    this.local = next
    this.error = ''
    return true
  }

  apply(state: RadioState) {
    if (this.disposed) return
    const source = internalSource(state)
    approach(this.mixer.music.gain, source ? state.volume : 0, this.mixer.ctx.currentTime, 0.018)
    const previous = this.synth
    if (previous && previous.station !== source) {
      this.synth = undefined
      if (this.mixer.ctx.state === 'running') {
        this.fading.add(previous)
        previous.stop(() => this.fading.delete(previous))
      } else previous.dispose()
    }
    this.local?.enable(source === 'local')
    if (source && source !== 'local' && !this.synth) {
      this.synth = new Sequencer(this.mixer, source)
      this.synth.start()
    }
  }

  suspend() {
    this.synth?.dispose()
    this.synth = undefined
    for (const synth of this.fading) synth.dispose()
    this.fading.clear()
    for (const [track, timer] of this.replacing) {
      window.clearTimeout(timer)
      track.dispose()
    }
    this.replacing.clear()
    this.local?.suspend()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.suspend()
    this.local?.dispose()
    this.local = undefined
  }
}
