import type { Inventory, Selection } from './Inventory'

type Change = { at: number, button: number, down: boolean } | { at: number, selection: Selection }

/** Combat events use the same half-open real-time intervals as InputBuffer. */
export class BreachButtons {
  private queue: Change[] = []
  private held = false
  private pending = false
  private lastWheel = -Infinity
  private wheelDirection = 0
  aiming = false
  firing = false

  key(at: number, code: string) {
    let selection: Selection
    if (code === 'Digit1' || code === 'Numpad1') selection = 'pulse'
    else if (code === 'Digit2' || code === 'Numpad2') selection = 'sword'
    else if (code === 'KeyQ') selection = 'toggle'
    else return false
    this.queue.push({ at, selection })
    return true
  }

  wheel(at: number, delta: number) {
    // One notch can arrive as a burst of high-resolution scroll events.
    const direction = Math.sign(delta)
    if (!direction) return
    if (direction !== this.wheelDirection || at - this.lastWheel >= 80)
      this.queue.push({ at, selection: 'toggle' })
    this.wheelDirection = direction
    this.lastWheel = at
  }

  change(at: number, button: number, down: boolean) {
    if (button === 0 || button === 2) this.queue.push({ at, button, down })
  }

  take(until: number, inventory?: Inventory, frozen = false) {
    while (this.queue.length && this.queue[0].at < until - 1e-6) {
      const event = this.queue.shift()!
      if ('selection' in event) {
        inventory?.select(event.selection)
        continue
      }
      const { button, down } = event
      if (button === 2) this.aiming = down
      else {
        this.held = down
        if (down) this.pending = true
      }
    }
    this.firing = this.held || this.pending
    if (!frozen) this.pending = false
  }

  clear(until = Infinity) {
    this.take(until)
    this.held = this.aiming = this.firing = this.pending = false
    this.lastWheel = -Infinity
  }
}
