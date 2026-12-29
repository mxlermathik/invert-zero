import { GhostPlayback } from '../gameplay/Ghost'
import type { RunTimes } from '../gameplay/SpeedrunTimer'
import { COURSE_VERSION, SECTORS } from '../world/ProceduralCourseGenerator'
import { byTime, emptyRanked, LIMIT, positive, readRanked, type Ranked } from './ScoreSchema'
import { record, type SafeStorage } from './Storage'

export interface BestRun extends RunTimes { ghost: string }
export interface Heights { speedrun: number, endless: number }

export const RECORDS_KEY = 'invert-zero.records.v2'
const VERSION = 2
const OLD_BEST = 'invert-zero.run.v' + COURSE_VERSION
const OLD_BOARD = 'invert-zero.leaderboard.v' + COURSE_VERSION
const OLD_ALT = 'invert-zero.altitude.'

function validTimes(raw: unknown): raw is RunTimes {
  if (!record(raw) || !positive(raw.time) || !Array.isArray(raw.splits)) return false
  const splits: unknown[] = raw.splits
  let last = 0
  for (const split of splits) {
    if (!positive(split) || split <= last) return false
    last = split
  }
  return splits.length === SECTORS.length && last === raw.time
}

export function readBest(raw: unknown, invalid: () => void) {
  let best: BestRun | null = null, playback: GhostPlayback | null = null
  if (record(raw) && validTimes(raw)) {
    best = { time: raw.time, splits: raw.splits.slice(), ghost: '' }
    if (typeof raw.ghost === 'string' && raw.ghost) {
      try {
        playback = new GhostPlayback(raw.ghost)
        best.ghost = raw.ghost
      } catch { invalid() }
    } else if (raw.ghost !== undefined && raw.ghost !== '') invalid()
  } else if (raw != null) invalid()
  return { best, playback }
}

function legacy(storage: SafeStorage, key: string, migrating = true) {
  const value = storage.read(key)
  if (migrating && storage.available && !storage.writable(key)) storage.protect(RECORDS_KEY, 'read')
  if (record(value) && value.version !== undefined && value.version !== 1) {
    storage.protect(key, 'version')
    if (migrating) storage.protect(RECORDS_KEY, 'version')
    return undefined
  }
  return value
}

export function readRecords(storage: SafeStorage) {
  const raw = storage.read(RECORDS_KEY)
  let current: Record<string, unknown> | undefined
  if (raw !== undefined) {
    if (!record(raw)) storage.protect(RECORDS_KEY, 'schema')
    else if (raw.version !== VERSION || raw.courseVersion !== COURSE_VERSION) storage.protect(RECORDS_KEY, 'version')
    else if (!record(raw.leaderboard) || !record(raw.heights) || !('best' in raw)) storage.protect(RECORDS_KEY, 'schema')
    else current = raw
  }

  const pb = current ? current.best : legacy(storage, OLD_BEST)
  const board = current ? current.leaderboard : legacy(storage, OLD_BOARD)
  const { best, playback } = readBest(pb, () => storage.issue('schema', current ? RECORDS_KEY : OLD_BEST))
  const ranked = board === undefined ? emptyRanked() :
    readRanked(board, () => storage.issue('schema', current ? RECORDS_KEY : OLD_BOARD))
  if (best && !ranked.speedrun.includes(best.time)) {
    ranked.speedrun.push(best.time)
    ranked.speedrun.sort(byTime).splice(LIMIT)
  }
  const heights: Heights = { speedrun: 0, endless: 0 }
  for (const mode of ['speedrun', 'endless'] as const) {
    const n = current && record(current.heights) ? current.heights[mode] : legacy(storage, OLD_ALT + mode)
    if (positive(n)) heights[mode] = n
    else if (n !== undefined && n !== 0) storage.issue('schema', current ? RECORDS_KEY : OLD_ALT + mode)
  }
  // Old installs may know an altitude without a seed. Never invent a leaderboard row for it.
  heights.endless = Math.max(heights.endless, ranked.endless[0]?.height ?? 0)
  const migrate = !current && !!(best || board || heights.speedrun || heights.endless)
  return { best, playback, heights, ranked, migrate }
}

export function writeRecords(storage: SafeStorage, best: BestRun | null, heights: Heights, leaderboard: Ranked) {
  return storage.write(RECORDS_KEY, { version: VERSION, courseVersion: COURSE_VERSION, best, heights, leaderboard })
}

export function clearLegacyTimes(storage: SafeStorage) {
  if (legacy(storage, OLD_BEST, false) !== undefined) storage.remove(OLD_BEST)
  const old = legacy(storage, OLD_BOARD, false)
  if (record(old) && Array.isArray(old.speedrun)) {
    const { endless, daily } = readRanked(old, () => storage.issue('schema', OLD_BOARD))
    storage.write(OLD_BOARD, { speedrun: [], endless, daily })
  }
}
