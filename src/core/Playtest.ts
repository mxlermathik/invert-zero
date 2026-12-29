import type { FallOut, GameMode, Run } from '../gameplay/Run'
import type { Leaderboard } from './Leaderboard'
import { LIMIT } from './ScoreSchema'
import { MAX_FALLS, validatePlaytest, type MutatorRun } from './PlaytestSchema'

/** Page lifetime only. No storage or browser dependencies. */
export class Playtest {
  private readonly starts = new Map<GameMode, number>()
  readonly unranked: MutatorRun[] = []
  private respawns = 0
  private fallOutCount = 0
  private readonly fallOuts: FallOut[] = []

  start(mode: GameMode) {
    this.starts.set(mode, (this.starts.get(mode) ?? 0) + 1)
  }

  recordUnranked({ mode, climb, peak, rules }: Run) {
    if (rules.ranked || mode === 'speedrun' || !climb || !(peak > 0) || !Number.isFinite(peak)) return
    // Each run owns a new frozen options object, even on a restart with the same seed.
    const last = this.unranked[0]
    if (last?.mutators === rules.options) {
      last.height = Math.max(last.height, peak)
      return
    }
    this.unranked.unshift({ mode, seed: climb.seed, height: peak, mutators: rules.options })
    if (this.unranked.length > LIMIT) this.unranked.pop()
  }

  respawn(fall?: FallOut) {
    this.respawns++
    if (!fall) return
    this.fallOutCount++
    this.fallOuts.push({ mode: fall.mode, sector: fall.sector, height: Math.round(fall.height * 10) / 10 })
    if (this.fallOuts.length > MAX_FALLS) this.fallOuts.shift()
  }

  snapshot(board: Leaderboard) {
    return validatePlaytest({
      version: 2,
      leaderboard: { ranked: board.snapshot() },
      session: {
        modesPlayed: [...this.starts.keys()],
        runsStarted: { speedrun: 0, endless: 0, daily: 0, ...Object.fromEntries(this.starts) },
        respawns: this.respawns,
        fallOutCount: this.fallOutCount, fallOuts: this.fallOuts, unranked: this.unranked,
      },
    })
  }
}
