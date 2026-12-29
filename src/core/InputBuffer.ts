import { NEUTRAL } from './Simulation'

const movement: Record<string, number> = { KeyW: 1, KeyS: 2, KeyD: 4, KeyA: 8 }
type Edge = 'jump' | 'dash' | 'flip'
type Look = { at: number, kind: 'look', dx: number, dy: number }
type Change =
  | Look
  | { at: number, kind: 'move', mask: number, down: boolean }
  | { at: number, kind: 'action', action: Edge }

/** DOM order breaks ties. Each interval is half-open, so a press exactly on
 * a tick boundary always affects the following tick, even during catch-up. */
export class InputBuffer {
  private readonly queue: Change[] = []
  private readonly freeLooks: Look[] = []
  private head = 0
  private held = 0
  private readonly pending = { jump: 0, dash: 0, flip: 0 }
  private readonly sample = { ...NEUTRAL, dx: 0, dy: 0 }

  key(at: number, code: string, down: boolean) {
    const mask = movement[code]
    if (mask) this.queue.push({ at, kind: 'move', mask, down })
    else if (down) {
      if (code === 'KeyE') this.action(at, 'flip')
      if (code === 'Space') this.action(at, 'jump')
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.action(at, 'dash')
    }
  }

  action(at: number, action: Edge) { this.queue.push({ at, kind: 'action', action }) }

  look(at: number, dx: number, dy: number) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
    const change = this.freeLooks.pop() ?? { at, kind: 'look', dx, dy }
    change.at = at
    change.dx = dx
    change.dy = dy
    this.queue.push(change)
  }

  reset() {
    this.held = this.head = this.queue.length = 0
    this.clearActions()
  }

  /** Preserve held movement and events that actually occur after a fall. */
  clearActions(through = Infinity) {
    this.consume(through)
    this.pending.jump = this.pending.dash = this.pending.flip = 0
  }

  private consume(until: number) {
    const out = this.sample
    out.dx = out.dy = 0
    while (this.head < this.queue.length && this.queue[this.head].at < until - 1e-6) {
      const change = this.queue[this.head++]
      if (change.kind === 'move') {
        this.held = change.down ? this.held | change.mask : this.held & ~change.mask
      } else if (change.kind === 'look') {
        out.dx += change.dx
        out.dy += change.dy
        if (this.freeLooks.length < 256) this.freeLooks.push(change)
      } else this.pending[change.action]++
    }
    if (this.head === this.queue.length) this.head = this.queue.length = 0
    else if (this.head > 128) {
      this.queue.splice(0, this.head)
      this.head = 0
    }
  }

  /** The returned view is valid until the next sample. Hitstop keeps edges queued. */
  take(until: number, frozen = false) {
    this.consume(until)
    const out = this.sample, pending = this.pending
    out.forward = (this.held & 1) - ((this.held >> 1) & 1)
    out.right = ((this.held >> 2) & 1) - ((this.held >> 3) & 1)
    out.jump = !frozen && pending.jump > 0
    out.dash = !frozen && pending.dash > 0
    out.flip = !frozen && pending.flip > 0
    if (out.jump) pending.jump--
    if (out.dash) pending.dash--
    if (out.flip) pending.flip--
    return out
  }
}
