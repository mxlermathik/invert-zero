import { isDay } from '../gameplay/Daily'
import type { Mutators } from '../gameplay/Mutators'
import type { FallOut, GameMode } from '../gameplay/Run'
import { validSeed } from './Random'
import { LIMIT, positive, readRanked, type Ranked } from './ScoreSchema'
import { record } from './Storage'

export const MAX_FALLS = 100
export const MAX_REPORT_BYTES = 4 * 1024 * 1024
export interface MutatorRun { mode: 'daily' | 'endless', seed: number, height: number, mutators: Mutators }
export interface PlaytestReport {
  version: 2
  leaderboard: { ranked: Ranked }
  session: {
    modesPlayed: GameMode[]
    runsStarted: Record<GameMode, number> | null
    respawns: number
    fallOutCount: number
    fallOuts: FallOut[]
    unranked: MutatorRun[]
  }
}

function check(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error('Invalid playtest ' + field)
}
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const isMode = (mode: unknown): mode is GameMode =>
  mode === 'speedrun' || mode === 'endless' || mode === 'daily'

function readFall(row: unknown): FallOut {
  check(record(row) && isMode(row.mode) && count(row.sector) && row.sector > 0 &&
    typeof row.height === 'number' && Number.isFinite(row.height), 'fallOuts')
  return { mode: row.mode, sector: row.sector, height: row.height }
}

function readAttempt(row: unknown): MutatorRun {
  check(record(row) && (row.mode === 'daily' || row.mode === 'endless') && validSeed(row.seed) &&
    (row.mode !== 'daily' || isDay(String(row.seed))) && positive(row.height) && record(row.mutators), 'unranked')
  const { noCheckpoints, doubleDash } = row.mutators
  check(typeof noCheckpoints === 'boolean' && typeof doubleDash === 'boolean' && (noCheckpoints || doubleDash), 'mutators')
  return { mode: row.mode, seed: row.seed, height: row.height, mutators: { noCheckpoints, doubleDash } }
}

/** Whitelist fields for both import and export. Imports never write to the live game or its stores. */
export function validatePlaytest(data: unknown): PlaytestReport {
  check(record(data) && (data.version === 1 || data.version === 2), 'version')
  const legacy = data.version === 1
  const { session, leaderboard } = data
  check(record(leaderboard) && record(session), 'structure')
  const ranked = readRanked(leaderboard.ranked)
  const attempts = legacy ? leaderboard.unranked : session.unranked
  check(Array.isArray(attempts) && attempts.length <= LIMIT, 'unranked')
  const unranked = attempts.map(readAttempt)
  check(Array.isArray(session.modesPlayed) && session.modesPlayed.every(isMode), 'modesPlayed')
  const modes = new Set<GameMode>(session.modesPlayed)
  const rows = legacy && session.fallOuts === undefined ? [] : session.fallOuts
  check(Array.isArray(rows) && rows.length <= MAX_FALLS, 'fallOuts')
  const fallOuts = rows.map(readFall)
  const fallOutCount = legacy && session.fallOutCount === undefined ? fallOuts.length : session.fallOutCount
  check(count(fallOutCount) && fallOuts.length === Math.min(fallOutCount, MAX_FALLS), 'fallOutCount')
  const respawns = session.respawns
  check(count(respawns) && respawns >= fallOutCount, 'respawns')
  // Only actual session events can supply missing mode evidence in v1.
  for (const { mode } of [...fallOuts, ...unranked]) {
    if (legacy) modes.add(mode)
    else check(modes.has(mode), 'event mode')
  }
  let runsStarted: PlaytestReport['session']['runsStarted'] = null
  if (!legacy && session.runsStarted !== null) {
    const totals = session.runsStarted
    check(record(totals) && count(totals.speedrun) && count(totals.endless) && count(totals.daily), 'runsStarted')
    runsStarted = { speedrun: totals.speedrun, endless: totals.endless, daily: totals.daily }
    for (const mode of ['speedrun', 'endless', 'daily'] as const)
      check((runsStarted[mode] > 0) === modes.has(mode), 'mode totals')
  }
  if (!legacy) check(modes.size === session.modesPlayed.length, 'duplicate modes')
  return {
    version: 2, leaderboard: { ranked },
    session: { modesPlayed: [...modes], runsStarted, respawns, fallOutCount, fallOuts, unranked },
  }
}

export function importPlaytest(json: string) {
  check(json.length <= MAX_REPORT_BYTES, 'size')
  return validatePlaytest(JSON.parse(json))
}
