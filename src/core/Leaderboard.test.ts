import { afterEach, describe, expect, it, vi } from 'vitest'
import { dailySeed, dayLabel, isDay } from '../gameplay/Daily'
import { Run } from '../gameplay/Run'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { NEUTRAL } from './Simulation'
import { SaveSystem } from './SaveSystem'

function memory() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
  }
}

describe('Local Daily Climb', () => {
  afterEach(() => { vi.useRealTimers() })
  it('uses the entire local calendar day, including leap days and leading zeroes', () => {
    expect(dailySeed(new Date(2026, 11, 27, 0, 0, 0))).toBe(20261227)
    expect(dailySeed(new Date(2026, 11, 27, 23, 59, 59))).toBe(20261227)
    expect(dailySeed(new Date(2027, 0, 2))).toBe(20270102)
    expect(dayLabel(20240229)).toBe('2024-02-29')
    expect(isDay('20240229')).toBe(true)
    for (const key of ['20260229', '20260001', '20270231', '202631', 'abcdefgh', '__proto__'])
      expect(isDay(key)).toBe(false)
  })

  it('pins the active day through midnight and uses the next date on restart', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 31, 23, 59))
    const run = new Run(new ProceduralCourseGenerator().generate())
    const store = memory(), save = new SaveSystem(store)
    run.start('endless', 0)
    run.start('daily')
    expect(run.mode).toBe('daily')
    expect(run.climb?.seed).toBe(20261231)
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1))
    run.tick({ ...NEUTRAL, jump: true })
    run.respawn()
    save.recordPeak(run)
    expect(run.climb?.seed).toBe(20261231)
    expect(save.bestAltitude(run)).toBeGreaterThan(0)
    run.start()
    expect(run.climb?.seed).toBe(20270101)
    expect(save.bestAltitude(run)).toBe(0)
    expect(new SaveSystem(store).board.bestDaily(20261231)).toBeGreaterThan(0)
    expect(save.heights).toEqual({ speedrun: 0, endless: 0 })
    expect(save.best).toBeNull()
  })

  it('enters sector 06 with the same course and tower as Endless with the daily seed', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 27, 17))
    const routes = (['endless', 'daily'] as const).map(mode => {
      const run = new Run(new ProceduralCourseGenerator().generate())
      run.start(mode, mode === 'endless' ? 20261227 : 123)
      expect(run.climb?.seed).toBe(20261227)
      const { course, player } = run
      expect(run.platforms).toBe(course.platforms)
      for (const cp of [...course.checkpoints.slice(1), course.finish]) {
        player.spawn(cp, 0)
        run.tick(NEUTRAL)
      }
      expect(run.checkpoints.sector).toBe(5)
      expect(run.result).toBeNull()
      expect(run.recorder.count).toBe(0)
      expect(run.timer.splits).toEqual([])
      return run.climb!.chunks
    })
    expect(routes[0]).toEqual(routes[1])
  })
})

describe('Local records', () => {
  it('keeps the fastest five including slower finishes, migrates the old PB once and clears only race records', () => {
    const store = memory()
    store.setItem('invert-zero.run.v1', JSON.stringify({ time: 70, splits: [12, 24, 36, 48, 70], ghost: '' }))
    const save = new SaveSystem(store)
    expect(new SaveSystem(store).board.speedrun).toEqual([70])
    for (const time of [88, 85, 67, 93, 82, 82, 145]) save.submit({ time, splits: [10, 20, 30, 40, time] }, '')
    save.board.climb('daily', { seed: 20261227 }, 77)
    save.board.climb('endless', { seed: 0 }, 56)
    const fresh = new SaveSystem(store)
    expect(fresh.board.speedrun).toEqual([67, 70, 82, 82, 85])
    expect(fresh.best?.time).toBe(67)
    fresh.clearBest()
    const cleared = new SaveSystem(store)
    expect(cleared.board.speedrun).toEqual([])
    expect(cleared.board.bestDaily(20261227)).toBe(77)
    expect(cleared.board.endless).toEqual([{ seed: 0, height: 56 }])
    expect(cleared.best).toBeNull()
  })

  it('updates one peak per attempt, allows a second run with the same seed and retains uint32 limits', () => {
    const store = memory(), board = new SaveSystem(store).board
    for (const seed of [0, 1, 3, 0xffffffff, 7, 4, 0]) {
      const attempt = { seed }
      for (const meters of [17, 26, 12, 45, 45, 38, 0]) board.climb('endless', attempt, meters + seed % 10)
    }
    expect(new SaveSystem(store).board.endless).toEqual([
      { seed: 7, height: 52 }, { seed: 0xffffffff, height: 50 }, { seed: 4, height: 49 },
      { seed: 3, height: 48 }, { seed: 1, height: 46 },
    ])
    const repeated = new SaveSystem(store).board
    repeated.climb('endless', { seed: 0 }, 76)
    repeated.climb('endless', { seed: 0 }, 82)
    expect(new SaveSystem(store).board.endless.slice(0, 2)).toEqual([{ seed: 0, height: 82 }, { seed: 0, height: 76 }])
  })

  it('rejects invalid values and recovers independent valid entries from damaged data', () => {
    const store = memory()
    store.setItem('invert-zero.leaderboard.v1', JSON.stringify({
      speedrun: [0, -5, '8', 67], daily: { '20261227': 105, '20260229': 300 },
      endless: [null, { seed: -1, height: 300 }, { seed: 0, height: 88, other: 42 }],
    }))
    const board = new SaveSystem(store).board
    board.climb('daily', { seed: 20261227 }, 12)
    board.climb('daily', { seed: 20260229 }, 19)
    board.climb('endless', { seed: 2 ** 32 }, 999)
    for (const value of [Infinity, NaN, -1, 0]) {
      board.finish(value)
      board.climb('endless', { seed: 9 }, value)
    }
    expect(board.speedrun).toEqual([67])
    expect(board.endless).toEqual([{ seed: 0, height: 88 }])
    expect(board.bestDaily(20261227)).toBe(105)
    expect(board.bestDaily(20260229)).toBe(0)
  })

  it('continues in memory without storage access', () => {
    const save = new SaveSystem({ getItem: () => { throw Error() }, setItem: () => { throw Error() }, removeItem() {} })
    const { board } = save
    board.finish(121)
    board.climb('daily', { seed: 20261227 }, 38)
    expect(save.recordsSaved).toBe(false)
    expect(board.speedrun).toEqual([121])
    expect(board.bestDaily(20261227)).toBe(38)
  })
})
