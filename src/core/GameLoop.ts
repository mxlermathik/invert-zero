import { STEP } from './Simulation'

const MAX_DELTA = 0.25
const EPSILON = 1e-10

/** Physics receives the end time of each step on the same monotonic clock as input. */
export class GameLoop {
  private last = 0
  private remainder = 0
  private frameId?: number
  private generation = 0

  constructor(
    private readonly tick: (untilMs: number) => void,
    private readonly draw: (alpha: number, dt: number) => void,
    private readonly failed?: (error: unknown) => void,
  ) {}

  start() {
    this.stop()
    this.resetClock()
    const generation = this.generation
    const frame = (now: number) => {
      if (generation !== this.generation) return
      try {
        this.advance((now - this.last) / 1000)
        if (generation === this.generation) this.frameId = requestAnimationFrame(frame)
      } catch (error) { this.fail(error) }
    }
    this.frameId = requestAnimationFrame(frame)
  }

  stop() {
    this.generation++
    if (this.frameId !== undefined) cancelAnimationFrame(this.frameId)
    this.frameId = undefined
    this.remainder = 0
  }

  resetClock() {
    this.last = performance.now()
    this.remainder = 0
  }

  /** Finish due ticks before a manual command without drawing or scheduling another frame. */
  sync() {
    try { this.advance((performance.now() - this.last) / 1000, false) }
    catch (error) { this.fail(error) }
  }

  private fail(error: unknown) {
    this.stop()
    if (!this.failed) throw error
    this.failed(error)
  }

  advance(dt: number, render = true) {
    const generation = this.generation
    const delta = Number.isFinite(dt) ? Math.max(0, dt) : 0
    const elapsed = Math.min(MAX_DELTA, delta)
    this.last += delta * 1000
    this.remainder += elapsed
    while (this.remainder + EPSILON >= STEP) {
      this.remainder = Math.max(0, this.remainder - STEP)
      this.tick(this.last - this.remainder * 1000)
      if (generation !== this.generation) return
    }
    if (render) this.draw(this.remainder / STEP, elapsed)
  }
}
