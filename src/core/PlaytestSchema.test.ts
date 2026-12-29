import { describe, expect, it } from 'vitest'
import legacy from './fixtures/playtest-v1.json'
import { importPlaytest, MAX_REPORT_BYTES, validatePlaytest } from './PlaytestSchema'
import { Playtest } from './Playtest'
import { Leaderboard } from './Leaderboard'

describe('Playtest JSON v1 → v2', () => {
  it('preserves actual v1 ranked scores, mutator peaks, manual respawns and negative fall heights', () => {
    const data = structuredClone(legacy)
    const converted = validatePlaytest(data)
    expect(converted).toEqual({
      version: 2,
      leaderboard: { ranked: legacy.leaderboard.ranked },
      session: { ...legacy.session, unranked: legacy.leaderboard.unranked, runsStarted: null },
    })
    expect(importPlaytest(JSON.stringify(converted))).toEqual(converted)
    expect(converted.session.modesPlayed).not.toContain('daily')
    converted.leaderboard.ranked.endless[0].height = 9999
    converted.session.fallOuts.splice(0)
    converted.session.unranked[0].height = 0
    expect(data).toEqual(legacy)
  })

  it('migrates only demonstrated modes, including runs without falls and reports with a trimmed log', () => {
    const data = structuredClone(legacy)
    data.session.modesPlayed = ['speedrun']
    expect(validatePlaytest(data).session.modesPlayed).toEqual(['speedrun', 'endless'])
    data.session.fallOutCount = data.session.respawns = 124
    data.session.fallOuts = Array.from({ length: 100 }, () => data.session.fallOuts[0])
    expect(validatePlaytest(data).session.fallOutCount).toBe(124)
    expect(validatePlaytest({ ...legacy, leaderboard: { ...legacy.leaderboard, unranked: [] },
      session: { modesPlayed: ['daily'], respawns: 0 } }).session).toEqual({
      modesPlayed: ['daily'], runsStarted: null, unranked: [], respawns: 0, fallOutCount: 0, fallOuts: [],
    })
  })

  it('keeps new sessions independent of all board values, even when no session has fallen out', () => {
    const board = new Leaderboard()
    board.finish(79)
    board.climb('daily', { seed: 20261227 }, 200)
    const log = new Playtest()
    expect(log.snapshot(board).session.modesPlayed).toEqual([])
    log.start('endless')
    log.start('endless')
    const report = log.snapshot(board)
    expect(report.session).toEqual({
      modesPlayed: ['endless'], runsStarted: { speedrun: 0, endless: 2, daily: 0 },
      fallOutCount: 0, fallOuts: [], respawns: 0, unranked: [],
    })
    expect(importPlaytest(JSON.stringify(report))).toEqual(report)
    expect(new Playtest().snapshot(board).session.modesPlayed).toEqual([])
  })

  it('drops unrelated fields on report, session and row objects, while the daily map accepts dates only', () => {
    const data = JSON.stringify(legacy, (key, value) =>
      key !== 'daily' && value && typeof value === 'object' && !Array.isArray(value) ? { ...value, token: 'private' } : value)
    const output = JSON.stringify(importPlaytest(data))
    expect(output).not.toContain('private')
    expect(output).not.toContain('token')
    expect(() => importPlaytest(data.replace('"20261227":287.6', '"token":"private"'))).toThrow(/ranked/)
  })

  it.each([
    ['future version', (v: typeof legacy) => { v.version = 9 }],
    ['v1 payload mislabeled v2', (v: typeof legacy) => { v.version = 2 }],
    ['wrong mode', (v: typeof legacy) => { v.session.modesPlayed.push('other') }],
    ['missing fall', (v: typeof legacy) => { v.session.fallOutCount++ }],
    ['wrong sector', (v: typeof legacy) => { v.session.fallOuts[0].sector = 0 }],
    ['non-finite height', (v: typeof legacy) => { v.session.fallOuts[0].height = Infinity }],
    ['manual count', (v: typeof legacy) => { v.session.respawns = 1 }],
    ['ranked as unranked', (v: typeof legacy) => { v.leaderboard.unranked[0].mutators.noCheckpoints = false }],
    ['invalid seed', (v: typeof legacy) => { v.leaderboard.ranked.endless[0].seed = 2 ** 32 }],
    ['invalid date', (v: typeof legacy) => { Object.assign(v.leaderboard.ranked.daily, { 20260229: 12 }) }],
    ['invalid time', (v: typeof legacy) => { v.leaderboard.ranked.speedrun[0] = -1 }],
    ['oversized top five', (v: typeof legacy) => { v.leaderboard.ranked.speedrun.push(100, 110, 120, 130) }],
  ] as const)('rejects broken imports (%s)', (_, damage) => {
    const data = structuredClone(legacy)
    damage(data)
    expect(() => validatePlaytest(data)).toThrow()
  })

  it('rejects malformed, oversized and inconsistent v2 files before changing anything', () => {
    for (const json of ['{', 'null', '[]', '{}', ' '.repeat(MAX_REPORT_BYTES + 1)]) expect(() => importPlaytest(json)).toThrow()
    const v2 = validatePlaytest(legacy)
    v2.session.runsStarted = { speedrun: 0, endless: 1, daily: 0 }
    expect(() => validatePlaytest(v2)).toThrow(/mode totals/)
    v2.session.runsStarted.speedrun = 1
    v2.session.modesPlayed.push('speedrun')
    expect(() => validatePlaytest(v2)).toThrow(/duplicate/)
  })
})
