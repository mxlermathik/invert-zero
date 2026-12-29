import { describe, expect, it, vi } from 'vitest'
import { NEUTRAL } from '../core/Simulation'
import { SaveSystem } from '../core/SaveSystem'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { climbSeed, formatAltitude, Run } from './Run'

function newRun() {
  return new Run(new ProceduralCourseGenerator().generate())
}

describe('Mode selection', () => {
  it('starts in speedrun, accepts explicit seeds including zero, and repeats the seed on restart', () => {
    const run = newRun()
    run.start()
    expect(run.mode).toBe('speedrun')
    expect(run.recorder.count).toBe(1)
    expect(climbSeed('0')).toBe(0)
    expect(climbSeed('4294967295')).toBe(0xffffffff)
    run.start('endless', 123)
    expect(run.mode).toBe('endless')
    expect(run.recorder.count).toBe(0)
    expect(run.platforms).toBe(run.course.platforms)
    run.tick({ ...NEUTRAL, jump: true })
    run.start()
    expect(run.climb?.seed).toBe(123)
    expect(run.timer.time).toBe(0)
    expect(run.peak).toBe(0)
  })

  it('uses the same five sectors and treats only the endless finish as a new checkpoint', () => {
    const run = newRun()
    const { course, player, checkpoints } = run
    const original = JSON.stringify(course)
    for (const mode of ['endless', 'speedrun'] as const) {
      run.start(mode, 42)
      expect(JSON.stringify(course)).toBe(original)
      for (const cp of course.checkpoints.slice(1)) {
        player.spawn(cp, 0)
        run.tick(NEUTRAL)
        expect(checkpoints.active).toBe(cp)
        expect(run.platforms).toBe(course.platforms)
        expect(run.rings).toBe(course.rings)
      }
      expect(checkpoints.next).toBe(course.finish)
      player.spawn(course.finish, 0)
      run.tick(NEUTRAL)
      expect(run.altitude).toBeCloseTo(131.5)
      if (mode === 'endless') {
        expect(run.result).toBeNull()
        expect(checkpoints.active).toBe(course.finish)
        expect(checkpoints.sector).toBe(5)
        expect(checkpoints.target.id).toBe(course.finish.id + 1)
        run.respawn()
        expect(player.support).toBe(course.finish)
      } else {
        expect(run.climb).toBeNull()
        expect(run.result?.splits).toHaveLength(5)
        expect(run.platforms).toHaveLength(83)
      }
    }
  })
})

describe('Altitude', () => {
  it('uses exact height for each endless mark and rearms only on a fresh run', () => {
    const run = newRun()
    const marks: number[] = []
    run.bus.on(e => { if (e.type === 'milestone') marks.push(e.amount) })
    const altitude = vi.spyOn(run, 'altitude', 'get')
    const tickAt = (meters: number) => {
      altitude.mockReturnValue(meters)
      run.tick(NEUTRAL)
    }
    run.start('endless', 0)
    tickAt(99.96)
    expect(formatAltitude(run.altitude)).toBe('100.0 m')
    expect(marks).toEqual([])
    tickAt(100)
    tickAt(100)
    run.respawn()
    tickAt(80)
    tickAt(101)
    expect(marks).toEqual([100])
    tickAt(301)
    expect(marks).toEqual([100, 200, 300])
    run.start()
    tickAt(100.01)
    expect(marks).toEqual([100, 200, 300, 100])
    run.start('speedrun')
    tickAt(131.5)
    expect(marks).toEqual([100, 200, 300, 100])
  })

  it('measures relative to spawn, tracks the physical apex and retains it across falls', () => {
    const run = newRun()
    run.start()
    expect(run.altitude).toBe(0)
    expect(formatAltitude(-0.02)).toBe('0.0 m')
    expect(formatAltitude(-1.26)).toBe('-1.3 m')
    expect(formatAltitude(123.456)).toBe('123.5 m')
    run.tick({ ...NEUTRAL, jump: true })
    for (let i = 0; i < 120; i++) run.tick(NEUTRAL)
    expect(run.altitude).toBeCloseTo(0)
    expect(run.peak).toBeCloseTo(1.96, 2)
    run.respawn()
    expect(run.peak).toBeGreaterThan(1.9)
    run.start()
    expect(run.peak).toBe(0)
  })

  it('keeps independent persistent peaks without changing the saved speedrun or ghost', () => {
    const data = new Map<string, string>()
    const memory = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value) },
      removeItem: (key: string) => { data.delete(key) },
    }
    const save = new SaveSystem(memory)
    const run = newRun()
    run.start()
    save.submit({ time: 5, splits: [1, 2, 3, 4, 5] }, run.recorder.serialize())
    save.recordAltitude('endless', 543.21)
    save.recordAltitude('speedrun', 131.5)
    save.recordAltitude('endless', 50)
    save.recordAltitude('speedrun', Infinity)
    const reloaded = new SaveSystem(memory)
    expect(reloaded.heights).toEqual({ speedrun: 131.5, endless: 543.21 })
    expect(reloaded.best).toEqual(save.best)
    expect(reloaded.playback?.count).toBe(1)
    reloaded.clearBest()
    expect(new SaveSystem(memory).heights).toEqual(reloaded.heights)
    const blocked = new SaveSystem({ ...memory, getItem: () => 'bad', setItem: () => { throw Error() } })
    blocked.recordAltitude('endless', 42)
    expect(blocked.heights).toEqual({ speedrun: 0, endless: 42 })
  })
})
