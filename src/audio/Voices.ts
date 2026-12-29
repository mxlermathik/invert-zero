import { filter, gain, type Mixer } from './Mixer'

interface Shape {
  delay?: number
  attack?: number
  sustain?: number
  pan?: number
  sweep?: number
  wet?: boolean
  wave?: OscillatorType
  q?: number
  lowpass?: boolean
}

/** Time is always expressed in AudioContext seconds. Chords share an exact onset. */
export class Voices {
  private active = new Map<AudioScheduledSourceNode, () => void>()
  private readonly ctx: BaseAudioContext
  at: number

  constructor(private mixer: Mixer, private target: AudioNode) {
    this.ctx = mixer.ctx
    this.at = this.ctx.currentTime
  }

  private voice(source: AudioScheduledSourceNode, output: AudioNode, duration: number, peak: number, shape: Shape) {
    const { ctx } = this
    const start = this.at + (shape.delay ?? 0)
    const end = start + duration
    const attack = start + Math.min(shape.attack ?? 0.005, duration * 0.48)
    const release = Math.min(end - duration * 0.1, attack + (shape.sustain ?? 0))
    const amp = gain(ctx, 0)
    const pan = ctx.createStereoPanner()
    pan.pan.setValueAtTime(shape.pan ?? 0, start)
    if (shape.sweep !== undefined) pan.pan.linearRampToValueAtTime(shape.sweep, start + duration * 0.78)
    const level = Math.max(0.00002, peak)
    amp.gain.setValueAtTime(0, start)
    amp.gain.linearRampToValueAtTime(level, attack)
    if (release > attack) amp.gain.linearRampToValueAtTime(level * 0.68, release)
    // Keep an audible body, then fade all the way to digital silence before stop().
    amp.gain.exponentialRampToValueAtTime(level * 0.032, release + (end - release) * 0.76)
    amp.gain.linearRampToValueAtTime(0, end)
    output.connect(amp).connect(pan).connect(this.target)
    if (shape.wet) pan.connect(this.mixer.room)
    const detach = () => {
      source.onended = null
      this.active.delete(source)
      source.disconnect()
      if (output !== source) output.disconnect()
      amp.disconnect()
      pan.disconnect()
    }
    this.active.set(source, detach)
    source.onended = detach
    if (source instanceof AudioBufferSourceNode) source.start(start, Math.random() * this.mixer.noise.duration)
    else source.start(start)
    source.stop(end + 0.008)
  }

  tone(startHz: number, endHz: number, duration: number, peak: number, shape: Shape = {}) {
    const osc = this.ctx.createOscillator()
    osc.type = shape.wave ?? 'sine'
    const at = this.at + (shape.delay ?? 0)
    osc.frequency.setValueAtTime(startHz, at)
    if (endHz !== startHz) osc.frequency.exponentialRampToValueAtTime(endHz, at + duration * 0.74)
    this.voice(osc, osc, duration, peak, shape)
  }

  air(startHz: number, endHz: number, duration: number, peak: number, shape: Shape = {}) {
    const src = this.ctx.createBufferSource()
    src.buffer = this.mixer.noise
    src.loop = true
    const band = filter(this.ctx, shape.lowpass ? 'lowpass' : 'bandpass', startHz, shape.q ?? 0.75)
    const at = this.at + (shape.delay ?? 0)
    band.frequency.setValueAtTime(startHz, at)
    band.frequency.exponentialRampToValueAtTime(endHz, at + duration * 0.76)
    src.connect(band)
    this.voice(src, band, duration, peak, shape)
  }

  /** Called after the owning bus has faded, also cancels notes still in lookahead. */
  stopAt(time: number) {
    for (const source of this.active.keys()) source.stop(time)
  }

  /** Closing or suspending a context need not deliver ended events. */
  dispose() {
    for (const [source, release] of this.active) {
      try { source.stop() } finally { release() }
    }
  }
}
