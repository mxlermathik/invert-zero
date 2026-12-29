import type { Course } from '../world/ProceduralCourseGenerator'
import type { GhostPlayback } from '../gameplay/Ghost'
import { importGhost } from '../gameplay/GhostRace'
import type { RunTimes } from '../gameplay/SpeedrunTimer'
import type { Run } from '../gameplay/Run'
import { Leaderboard } from './Leaderboard'
import { readSettings, writeSettings, type Settings } from './Settings'
import { SafeStorage, type StorageIssue, type Store } from './Storage'
import { clearLegacyTimes, readBest, readRecords, RECORDS_KEY, writeRecords, type BestRun, type Heights } from './SaveSchema'

export class SaveSystem {
  readonly settings: Settings
  readonly heights: Heights
  readonly board: Leaderboard
  best: BestRun | null
  playback: GhostPlayback | null
  private guest: GhostPlayback | null = null
  get racingGuest() { return this.guest !== null }
  get opponent() { return this.settings.ghost ? this.guest ?? this.playback : null }
  private readonly storage: SafeStorage
  private timesOnly = false
  recordsSaved: boolean
  get saved() { return this.recordsSaved && !this.timesOnly }

  constructor(store?: Store, report?: (issue: StorageIssue, key: string) => void) {
    const storage = this.storage = new SafeStorage(store, report)
    this.settings = readSettings(storage)
    const data = readRecords(storage)
    this.best = data.best
    this.playback = data.playback
    this.heights = data.heights
    this.board = new Leaderboard(data.ranked, () => this.commit())
    this.recordsSaved = storage.writable(RECORDS_KEY)
    if (data.migrate) this.commit()
  }

  saveSettings() { return writeSettings(this.storage, this.settings) }

  raceGuest(value: string, course: Course) { this.guest = importGhost(value, course) }
  removeGuest() { this.guest = null }

  /** PB, splits, heights and leaderboard commit together. Only a NEW PB may
   * fall back to times alone. An unrelated height cannot evict a saved ghost. */
  private commit() {
    this.heights.endless = Math.max(this.heights.endless, this.board.endless[0]?.height ?? 0)
    const ranked = this.board.snapshot()
    const best = this.best && this.timesOnly ? { ...this.best, ghost: '' } : this.best
    this.recordsSaved = writeRecords(this.storage, best, this.heights, ranked)
  }

  recordAltitude(mode: keyof Heights, meters: number) {
    if (!Number.isFinite(meters) || meters <= this.heights[mode]) return
    this.heights[mode] = meters
    this.commit()
  }

  recordPeak(run: Run) {
    if (!run.rules.ranked) return
    if (run.mode === 'speedrun') this.recordAltitude('speedrun', run.peak)
    else if (run.climb) this.board.climb(run.mode, run.climb, run.peak)
  }

  bestAltitude(run: Run) {
    return run.mode === 'daily' ? this.board.bestDaily(run.climb!.seed) : this.heights[run.mode]
  }

  submit(times: RunTimes, ghost: string) {
    const invalid = () => this.storage.issue('schema', RECORDS_KEY)
    const faster = !this.best || this.best.time > times.time
    const data = readBest({ time: times.time, splits: times.splits, ghost: faster ? ghost : '' }, invalid)
    if (!data.best) return false
    if (faster) {
      this.best = data.best
      this.playback = data.playback
      this.timesOnly = false
    }
    if (!this.board.finish(times.time) && faster) this.commit()
    if (faster && !this.recordsSaved && this.best?.ghost && this.storage.quotaExceeded(RECORDS_KEY)) {
      this.timesOnly = true
      this.commit()
      if (!this.recordsSaved) this.timesOnly = false
    }
    return faster
  }

  clearBest() {
    this.best = this.playback = null
    this.timesOnly = false
    this.board.clearTimes()
    if (this.recordsSaved) clearLegacyTimes(this.storage)
    return this.recordsSaved
  }
}
