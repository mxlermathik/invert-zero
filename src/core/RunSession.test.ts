import { afterEach, describe, expect, it, vi } from 'vitest'
import { STANDARD } from '../gameplay/Mutators'
import { Run } from '../gameplay/Run'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { RunSession } from './RunSession'
import { SaveSystem } from './SaveSystem'
import { NEUTRAL, STEP } from './Simulation'

function create() {
  const run = new Run(new ProceduralCourseGenerator().generate())
  run.start()
  const save = new SaveSystem()
  const session = new RunSession(run, save)
  return { run, session, save, report: () => session.playtest.snapshot(save.board) }
}

describe('Attempt boundaries', () => {
  afterEach(() => { vi.useRealTimers() })

  it('counts launches and restarts without falls or peaks and ignores menu previews and repeated flushes', () => {
    const { session, report } = create()
    expect(report().session.modesPlayed).toEqual([])
    for (const mode of ['endless', 'daily', 'speedrun', 'speedrun'] as const) {
      session.start(mode, 0, STANDARD)
      session.flush()
      session.flush()
    }
    expect(report().session).toEqual({
      modesPlayed: ['endless', 'daily', 'speedrun'], runsStarted: { speedrun: 2, daily: 1, endless: 1 },
      respawns: 0, fallOutCount: 0, fallOuts: [], unranked: [],
    })
    expect(report().leaderboard.ranked).toEqual({ speedrun: [], endless: [], daily: {} })
  })

  it('keeps new seeds independent, invalidates the old rolling window and rejects invalid seeds before mutating', () => {
    const { session, run, report } = create()
    session.start('endless', 0xffffffff, STANDARD)
    for (const checkpoint of [...run.course.checkpoints.slice(1), run.course.finish]) {
      run.player.spawn(checkpoint, 0)
      session.tick(NEUTRAL)
    }
    const previous = run.climb
    const height = run.peak
    expect(height).toBeCloseTo(131.5, 10)
    expect(previous?.current?.sector).toBe(5)
    expect(() => session.start('endless', -1, STANDARD)).toThrow(/seed/)
    expect(run.climb).toBe(previous)
    session.start('endless', 0, STANDARD)
    expect(run.climb?.seed).toBe(0)
    expect(run.climb?.chunks).toHaveLength(0)
    expect(run.platforms).toBe(run.course.platforms)
    expect(run.checkpoints.active).toBe(run.course.checkpoints[0])
    expect(run.timer.time).toBe(0)
    expect(run.peak).toBe(0)
    expect(report().session.runsStarted?.endless).toBe(2)
    expect(report().leaderboard.ranked.endless).toEqual([{ seed: 0xffffffff, height }])
  })

  it('clears hitstop, dash, gravity, crumble and ring state on restore, without dropping the checkpoint clock', () => {
    const { session, run, report } = create()
    session.start('speedrun', 0, STANDARD)
    const cp = run.checkpoints.next
    const crumble = run.platforms.find(p => p.kind === 'crumble')!
    run.player.spawn(cp, 0)
    session.tick(NEUTRAL)
    run.rings[0].position.copy(run.player.position)
    session.tick({ ...NEUTRAL, dash: true, flip: true })
    expect(run.hitStop).toBe(true)
    crumble.hidden = 1
    session.respawn()
    expect(run.hitStop).toBe(false)
    expect(run.player.dashing).toBe(false)
    expect(run.player.support).toBe(cp)
    expect(run.player.gravity.direction).toBe(cp.gravity)
    expect(run.player.previous).toEqual(run.player.position)
    expect(crumble.solid).toBe(true)
    expect(run.rings[0].cooldown).toBe(0)
    expect(run.timer.time).toBe(2 * STEP)
    expect(report().session).toMatchObject({ respawns: 1, fallOutCount: 0 })
  })

  it('distinguishes a manual reset from a fall that restarts a no-checkpoints climb', () => {
    const { session, run, report } = create()
    session.start('endless', 17, { ...STANDARD, noCheckpoints: true })
    session.tick({ ...NEUTRAL, jump: true })
    session.respawn()
    session.tick({ ...NEUTRAL, jump: true })
    run.player.position.y -= 30
    run.player.support = null
    const before = run.altitude
    expect(session.tick(NEUTRAL)?.type).toBe('fall')
    expect(run.timer.time).toBe(0)
    expect(run.peak).toBe(0)
    expect(run.climb?.seed).toBe(17)
    const result = report()
    expect(result.session).toMatchObject({
      runsStarted: { endless: 3 }, respawns: 2, fallOutCount: 1,
      fallOuts: [{ mode: 'endless', sector: 1, height: Math.round(before * 10) / 10 }],
    })
    expect(result.session.unranked).toHaveLength(2)
    expect(result.leaderboard.ranked.endless).toEqual([])
  })

  it('does not leak a Daily seed or mutators into an Endless or Speedrun attempt', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 27, 23, 59))
    const { session, run } = create()
    session.start('daily', 17, { ...STANDARD, doubleDash: true })
    vi.setSystemTime(new Date(2026, 11, 28, 0, 1))
    session.respawn()
    expect(run.climb?.seed).toBe(20261227)
    session.start('daily', 17, STANDARD)
    expect(run.climb?.seed).toBe(20261228)
    session.start('endless', 17, STANDARD)
    expect(run.climb?.seed).toBe(17)
    session.start('speedrun', 0, { ...STANDARD, noCheckpoints: true })
    expect(run.climb).toBeNull()
    expect(run.rules.ranked).toBe(true)
    expect(run.recorder.count).toBe(1)
  })
})
