import type { BreachCue } from '../gameplay/breach/Tuning'
import { filter, type Mixer } from './Mixer'
import { Voices } from './Voices'

/** Created on the first combat cue. Uses the same volume and limiter as the other effects. */
export class BreachAudio {
  private voices: Voices
  private lowpass?: BiquadFilterNode

  constructor(private mixer: Mixer) {
    this.voices = new Voices(mixer, mixer.fx)
  }

  /** Insert before limiting. The original buses stay wired directly for every other mode. */
  private focus(enabled: boolean) {
    const { ctx, limiter, fx, ambient, music } = this.mixer
    const open = ctx.sampleRate / 2
    if (!this.lowpass) {
      if (!enabled) return
      this.lowpass = filter(ctx, 'lowpass', open, -3)
      this.lowpass.connect(limiter)
      for (const bus of [fx, ambient, music]) {
        bus.disconnect(limiter)
        bus.connect(this.lowpass)
      }
    }
    const frequency = this.lowpass.frequency
    const now = ctx.currentTime, start = frequency.value
    frequency.cancelScheduledValues(now)
    frequency.setValueAtTime(Math.max(1, start), now)
    frequency.exponentialRampToValueAtTime(enabled ? 1150 : open, now + (enabled ? 0.13 : 0.16))
  }

  play(cue: BreachCue) {
    const v = this.voices
    v.at = this.mixer.ctx.currentTime + 0.003
    switch (cue) {
      case 'focus':
        this.focus(true)
        v.air(4200, 245, 0.28, 0.33, { attack: 0.03, pan: -0.46, sweep: 0.46 })
        v.tone(185, 48, 0.23, 0.105, { attack: 0.025 })
        break
      case 'release':
        this.focus(false)
        break
      case 'shot':
        v.tone(780, 78, 0.114, 0.17, { wave: 'triangle', attack: 0.002 })
        v.air(4800, 620, 0.105, 0.14, { pan: 0.16, attack: 0.002 })
        break
      case 'slash':
        v.air(620, 5600, 0.145, 0.23, { pan: 0.65, sweep: -0.65, attack: 0.023, q: 1.4 })
        v.tone(470, 115, 0.14, 0.08, { wave: 'triangle', attack: 0.018 })
        break
      case 'slice':
        v.air(6700, 860, 0.115, 0.26, { attack: 0.001 })
        v.tone(2620, 1970, 0.19, 0.1, { attack: 0.001, wet: true })
        v.tone(310, 64, 0.106, 0.21, { wave: 'triangle', attack: 0.002 })
        break
      case 'kill':
        v.air(2750, 140, 0.24, 0.23, { wet: true })
        v.tone(990, 1720, 0.16, 0.095, { delay: 0.025 })
        break
      case 'hit':
        v.tone(1940, 1250, 0.079, 0.092, { delay: 0.016, attack: 0.002 })
        break
      case 'damage':
        v.tone(180, 51, 0.23, 0.23, { wave: 'triangle' })
        v.air(1530, 190, 0.19, 0.18)
        break
    }
  }

  dispose() {
    this.voices.dispose()
    if (!this.lowpass) return
    const { fx, ambient, music, limiter } = this.mixer
    for (const bus of [fx, ambient, music]) {
      bus.disconnect(this.lowpass)
      bus.connect(limiter)
    }
    this.lowpass.disconnect()
    this.lowpass = undefined
  }
}
