export type Gravity = -1 | 1
export const ROLL_TIME = 0.28

/** World space Y points up. A change of sign takes effect before the next collision check. */
export class GravitySystem {
  direction: Gravity = -1
  charged = true
  roll = 0
  private from = 0
  private elapsed = ROLL_TIME
  private canCancel = false

  reset(direction: Gravity = -1) {
    this.direction = direction
    this.charged = true
    this.canCancel = false
    this.roll = this.from = direction === -1 ? 0 : Math.PI
    this.elapsed = ROLL_TIME
  }

  get up() { return -this.direction }
  get inverted() { return this.direction === 1 }

  trigger(grounded: boolean): 'flip' | 'cancel' | null {
    const cancel = this.canCancel && this.inverted && !grounded
    if (!cancel && !this.charged) return null
    if (!cancel) this.charged = false
    this.direction = this.inverted ? -1 : 1
    this.canCancel = this.inverted
    this.from = this.roll
    this.elapsed = 0
    return cancel ? 'cancel' : 'flip'
  }

  recharge() { this.charged = true }

  land() {
    this.canCancel = false
    this.recharge()
  }

  update(dt: number) {
    if (this.elapsed >= ROLL_TIME) return
    this.elapsed = Math.min(ROLL_TIME, this.elapsed + dt)
    const t = this.elapsed / ROLL_TIME
    this.roll = this.from + ((this.inverted ? Math.PI : 0) - this.from) * t * t * (3 - 2 * t)
  }
}
