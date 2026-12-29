import { describe, expect, it } from 'vitest'
import { driveCourse } from '../../scripts/driveCourse'
import { NEUTRAL } from '../core/Simulation'
import { Playtest } from '../core/Playtest'
import { SaveSystem } from '../core/SaveSystem'
import { MAX_GHOST_LENGTH } from '../gameplay/Ghost'
import { STANDARD } from '../gameplay/Mutators'
import { Run } from '../gameplay/Run'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { ghostImportError } from './GhostPanel'
import { mutatorLabel } from './RecordsPanel'

const createRun = () => new Run(new ProceduralCourseGenerator().generate())
const pb = driveCourse(12)
const raw = atob(pb.ghost)

describe('Ghost import feedback', () => {
  const save = new SaveSystem(), { course } = createRun()
  save.raceGuest(pb.ghost, course)
  const guest = save.opponent
  it.each([
    [' \n\t ', /empty.*paste.*Base64/i],
    ['not a ghost!', /damaged.*Base64.*copy/i],
    [btoa(raw.slice(0, -1)), /incomplete Base64/i],
    [btoa(raw.slice(0, 10) + '\x04' + raw.slice(11)), /damaged/i],
    [btoa(raw.slice(0, 11)), /incomplete run.*finish/i],
    [btoa(raw.slice(0, 10) + '\x01' + raw.slice(11)), /incompatible.*01–05/i],
    ['a'.repeat(MAX_GHOST_LENGTH + 1), /too long.*90 minutes/i],
  ] as const)('explains a rejected recording (%#) without replacing the guest', (value, message) => {
    let feedback = ''
    try { save.raceGuest(value, course) }
    catch (error) { feedback = ghostImportError(value, error) }
    expect(feedback).toMatch(message)
    expect(save.opponent).toBe(guest)
    expect(save.best).toBeNull()
  })
})

describe('Local records and playtest export', () => {
  it.each(['daily', 'endless'] as const)('labels actual %s rules and keeps attempts out of ranked scores', mode => {
    const run = createRun(), save = new SaveSystem(), playtest = new Playtest()
    run.start(mode, 42, STANDARD)
    run.peak = 12
    save.recordPeak(run)
    const ranked = save.board.snapshot()
    expect(mutatorLabel(run.rules.options)).toBe('')
    for (const [noCheckpoints, doubleDash, label] of [
      [true, false, 'No checkpoints'], [false, true, 'Double dash'], [true, true, 'No checkpoints · Double dash'],
    ] as const) {
      const options = { noCheckpoints, doubleDash }
      run.start(mode, 42, options)
      Object.assign(options, STANDARD)
      for (const peak of [0, 22, 38, 38]) {
        run.peak = peak
        save.recordPeak(run)
        playtest.recordUnranked(run)
      }
      const attempt = playtest.unranked[0]
      expect(mutatorLabel(attempt.mutators)).toBe(label)
      expect(attempt).toEqual({ mode, seed: run.climb!.seed, height: 38, mutators: { noCheckpoints, doubleDash } })
      expect(save.bestAltitude(run)).toBe(12)
    }
    expect(playtest.unranked).toHaveLength(3)
    expect(save.board.snapshot()).toEqual(ranked)
  })

  it('exports only the score fields and a detached, bounded session summary', () => {
    const data = new Map([
      ['invert-zero.leaderboard.v1', JSON.stringify({
        speedrun: [85], endless: [{ seed: 0, height: 100.25, player: 'private' }],
        daily: { 20261227: 30, 20261228: 31, 20260229: 55 }, other: 'private',
      })],
      ['invert-zero.spotify.session', 'private'],
    ])
    const store = { getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => data.delete(key) }
    const save = new SaveSystem(store), { board } = save, playtest = new Playtest()
    const run = createRun()
    run.start('endless', 93, { ...STANDARD, doubleDash: true })
    run.peak = 19
    const original = new Map(data)
    playtest.start('speedrun')
    playtest.start('endless')
    playtest.recordUnranked(run)
    playtest.respawn()
    playtest.respawn({ mode: 'endless', sector: 7, height: 147.27 })
    playtest.start('speedrun')
    const report = playtest.snapshot(board)
    expect(JSON.parse(JSON.stringify(report))).toEqual({
      version: 2,
      leaderboard: {
        ranked: { speedrun: [85], endless: [{ seed: 0, height: 100.25 }], daily: { 20261227: 30, 20261228: 31 } },
      },
      session: { modesPlayed: ['speedrun', 'endless'], runsStarted: { speedrun: 2, endless: 1, daily: 0 },
        unranked: [{ mode: 'endless', seed: 93, height: 19, mutators: { noCheckpoints: false, doubleDash: true } }],
        respawns: 2, fallOutCount: 1,
        fallOuts: [{ mode: 'endless', sector: 7, height: 147.3 }] },
    })
    expect(data).toEqual(original)
    expect(new Playtest().snapshot(new SaveSystem(store).board).session.unranked).toEqual([])
    playtest.start('daily')
    for (let i = 1; i <= 105; i++) {
      playtest.respawn({ mode: 'daily', sector: 1, height: -i })
      run.start('endless', i)
      run.peak = i
      playtest.start('endless')
      playtest.recordUnranked(run)
    }
    const later = playtest.snapshot(board)
    expect(later.session.fallOutCount).toBe(106)
    expect(later.session.fallOuts).toHaveLength(100)
    expect(later.session.fallOuts[0].height).toBe(-6)
    expect(later.session.unranked.map(row => row.seed)).toEqual([105, 104, 103, 102, 101])
    expect(report.session.fallOuts).toHaveLength(1)
    expect(report.session.unranked[0].height).toBe(19)
  })

  it('leaves the five splits, best time and full Speedrun ghost intact, even without storage', () => {
    const save = new SaveSystem({ getItem: () => { throw Error() }, setItem: () => { throw Error() }, removeItem() {} })
    const run = createRun()
    run.start('speedrun', 1, { doubleDash: true, noCheckpoints: true })
    run.tick({ ...NEUTRAL, jump: true })
    save.recordPeak(run)
    save.submit(pb.times, pb.ghost)
    const before = run.recorder.serialize()
    const report = new Playtest().snapshot(save.board)
    expect(report.leaderboard).toEqual({ ranked: { speedrun: [pb.times.time], daily: {}, endless: [] } })
    expect(JSON.stringify(report)).not.toContain('ghost')
    expect(save.best?.splits.map(t => Math.round(t * 120))).toEqual([1678, 3598, 5746, 8026, 10182])
    expect(save.best).toEqual({ ...pb.times, ghost: pb.ghost })
    expect(run.recorder.serialize()).toBe(before)
  })
})
