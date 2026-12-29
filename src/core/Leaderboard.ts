import { isDay } from '../gameplay/Daily'
import { validSeed } from './Random'
import { byHeight, byTime, emptyRanked, LIMIT, positive, type Peak, type Ranked } from './ScoreSchema'

/** One row per attempt, even if the player pauses or sets many peaks in succession. */
export class Leaderboard {
  private readonly attempts = new WeakMap<object, Peak>()
  constructor(private readonly scores: Ranked = emptyRanked(), private readonly changed?: () => void) {}

  get speedrun(): readonly number[] { return this.scores.speedrun }
  get endless(): readonly Readonly<Peak>[] { return this.scores.endless }

  bestDaily(seed: number) { return this.scores.daily[seed] ?? 0 }

  snapshot(): Ranked {
    return {
      speedrun: this.speedrun.slice(),
      endless: this.endless.map(({ seed, height }) => ({ seed, height })),
      daily: { ...this.scores.daily },
    }
  }

  finish(time: number) {
    if (!positive(time) || (this.scores.speedrun.length === LIMIT && time >= this.scores.speedrun[LIMIT - 1])) return false
    this.scores.speedrun.push(time)
    this.scores.speedrun.sort(byTime).splice(LIMIT)
    this.changed?.()
    return true
  }

  clearTimes() {
    this.scores.speedrun.length = 0
    this.changed?.()
  }

  climb(mode: 'endless' | 'daily', attempt: { readonly seed: number }, height: number) {
    const { seed } = attempt
    if (!positive(height) || !validSeed(seed)) return
    if (mode === 'daily') {
      if (height <= this.bestDaily(seed) || !isDay(String(seed))) return
      this.scores.daily[seed] = height
    } else {
      const row = this.attempts.get(attempt)
      if (row && height <= row.height) return
      if (row && this.scores.endless.includes(row)) row.height = height
      else {
        if (this.scores.endless.length === LIMIT && height <= this.scores.endless[LIMIT - 1].height) return
        const score = { seed, height }
        this.attempts.set(attempt, score)
        this.scores.endless.push(score)
      }
      this.scores.endless.sort(byHeight).splice(LIMIT)
    }
    this.changed?.()
  }
}
