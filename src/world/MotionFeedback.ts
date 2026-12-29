import { MathUtils } from 'three'
import type { GameEvent } from '../core/EventBus'
import type { Settings } from '../core/Settings'

type Options = Pick<Settings, 'screenShake' | 'shakeStrength' | 'speedEffects' | 'flashes' | 'ringBrightness'>

/** Render-only impulses. All envelopes advance on the display clock, never on a physics tick. */
export class MotionFeedback {
  shake = 0
  dip = 0
  fov = 0
  lines = 0
  flash = 0
  ring = 0
  private kick = 0
  private phase = 0
  private amplitude = 0
  private depth = 0
  private ringLife = 0

  reset() {
    this.shake = this.dip = this.fov = this.lines = this.flash = this.ring = 0
    this.kick = this.phase = this.amplitude = this.depth = this.ringLife = 0
  }

  cue(e: GameEvent, settings: Options, position: { x: number, y: number, z: number }) {
    let impact = 0, kick = 0, flash = 0, flow = 0
    switch (e.type) {
      case 'reset': flash = 0.45; break
      case 'checkpoint': flash = 0.25; break
      case 'dash': kick = 9; flow = 0.82; flash = 0.18; break
      case 'flip': case 'cancel': kick = 4; flash = 0.32; break
      case 'ring':
        kick = 6
        flow = 0.5
        if (settings.flashes && settings.ringBrightness) this.ringLife = 1
        break
      case 'land': impact = MathUtils.smoothstep(e.amount, 0.61, 1.45); break
      case 'bounce': impact = 0.7; kick = 7; flash = 0.28; break
      case 'break': {
        const distance = Math.hypot(e.x - position.x, e.y - position.y, e.z - position.z)
        impact = 0.82 * (1 - MathUtils.smoothstep(distance, 4, 21))
        break
      }
    }
    if (settings.screenShake && settings.shakeStrength && impact > 0) {
      this.phase = 0
      this.amplitude = Math.max(this.amplitude, impact * 0.013)
      this.depth = Math.max(this.depth, impact * 0.099)
    }
    if (settings.speedEffects) {
      this.kick = Math.max(this.kick, kick)
      this.lines = Math.max(this.lines, flow)
    }
    if (settings.flashes) this.flash = Math.max(this.flash, flash)
  }

  advance(dt: number, speed: number, settings: Options) {
    // Scale the output once per frame to preserve duration across pause and slider changes.
    if (this.amplitude && settings.screenShake && settings.shakeStrength) {
      this.phase += dt * 109
      this.amplitude *= Math.exp(-dt * 16)
      this.shake = this.amplitude * Math.sin(this.phase) * settings.shakeStrength
      this.depth *= Math.exp(-dt * 17)
      this.dip = this.depth * settings.shakeStrength
    } else this.shake = this.amplitude = this.dip = this.depth = 0
    if (settings.speedEffects) {
      const boost = MathUtils.clamp((speed - 10.5) * 0.28, 0, 7)
      this.kick *= Math.exp(-dt * 7)
      this.fov = MathUtils.damp(this.fov, Math.min(12, boost + this.kick), 16, dt)
      this.lines = MathUtils.damp(this.lines, MathUtils.clamp((speed - 18) / 48, 0, 0.58), 8, dt)
    } else this.kick = this.fov = this.lines = 0
    this.flash = settings.flashes ? this.flash * Math.exp(-dt * 9) : 0
    this.ringLife = settings.flashes && settings.ringBrightness ? Math.max(0, this.ringLife - dt / 0.22) : 0
    this.ring = this.ringLife ** 2 * settings.ringBrightness
  }
}
