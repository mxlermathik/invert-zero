import { HZ } from '../core/Simulation'

export interface RunTimes {
  time: number
  splits: number[]
}

export class SpeedrunTimer {
  private ticks = 0
  private running = false
  readonly splits: number[] = []
  get time() { return this.ticks / HZ }

  start() {
    this.running = true
    this.ticks = this.splits.length = 0
  }
  tick() { if (this.running) this.ticks++ }

  split(sector: number) {
    if (this.running && sector === this.splits.length) this.splits.push(this.time)
  }

  finish(): RunTimes {
    if (this.running) this.split(this.splits.length)
    this.running = false
    return { time: this.time, splits: this.splits.slice() }
  }

  delta(best?: RunTimes | null) {
    const i = this.splits.length - 1
    return i >= 0 && best?.splits[i] != null ? this.splits[i] - best.splits[i] : null
  }
}

const two = (n: number) => String(n).padStart(2, '0')

export function formatTime(seconds: number) {
  const cs = Math.max(0, Math.floor(seconds * 100 + 1e-7))
  return two(Math.floor(cs / 6000)) + ':' + two(Math.floor(cs / 100) % 60) + '.' + two(cs % 100)
}

export function formatDelta(t: number) {
  return (t > 0 ? '+' : t < 0 ? '−' : '±') + Math.abs(t).toFixed(2) + 's'
}
