import { MathUtils } from 'three'
import { STEP } from '../../core/Simulation'
import type { PlayerController } from '../PlayerController'
import { BREACH, type BreachCue } from './Tuning'

/** One call per real 120 Hz tick. The traversal simulation always receives
 * complete fixed steps, even midway through the slow-motion transition. */
export class FocusClock {
  value = 1
  timeScale = 1
  active = false
  private fraction = 0
  get intensity() { return (1 - this.timeScale) / (1 - BREACH.slowMoScale) }
  get worldDue() { return this.fraction + this.timeScale >= 1 - 1e-9 }

  reset() {
    this.value = this.timeScale = 1
    this.fraction = 0
    this.active = false
  }

  interpolate(alpha: number) {
    return Math.min(1, this.fraction + alpha * this.timeScale)
  }

  accumulate() {
    const due = this.worldDue
    this.fraction = Math.max(0, this.fraction + this.timeScale - Number(due))
    return due
  }

  update(player: PlayerController, aiming: boolean, sound: (cue: BreachCue) => void) {
    const { gravity } = player
    const rolling = Math.abs(gravity.roll - (gravity.inverted ? Math.PI : 0)) > 1e-6
    const airborne = !player.grounded || rolling
    if (!airborne) this.value = Math.min(1, this.value + STEP * BREACH.focusRegenRate)
    else if (aiming) this.value = Math.max(0, this.value - STEP * BREACH.focusDrainRate)
    const active = airborne && aiming && this.value > 0
    if (active !== this.active) sound(active ? 'focus' : 'release')
    this.active = active
    const target = active ? BREACH.slowMoScale : 1
    this.timeScale = MathUtils.damp(this.timeScale, target, active ? 16 : 20, STEP)
    if (Math.abs(this.timeScale - target) < 0.0005) this.timeScale = target
  }

  reward() {
    if (this.active) this.value = Math.min(1, this.value + BREACH.focusPerKill)
  }

  /** Rotate the unscaled mouse delta into the current screen axes throughout the roll. */
  look(player: PlayerController, dx: number, dy: number, sensitivity: number) {
    if (this.timeScale === 1) return player.look(dx, dy, sensitivity)
    const { roll, up } = player.gravity
    const cos = Math.cos(roll) * up, sin = Math.sin(roll) * up
    player.look(dx * cos + dy * sin, dy * cos - dx * sin, sensitivity)
  }
}
