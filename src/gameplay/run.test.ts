import { describe, expect, it } from 'vitest'
import { GameLoop } from '../core/GameLoop'
import { StateMachine } from '../core/StateMachine'
import { NEUTRAL } from '../core/Simulation'
import { SaveSystem } from '../core/SaveSystem'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { GhostPlayback, GhostRecorder } from './Ghost'
import { PlayerController, PHYSICS } from './PlayerController'
import { Run } from './Run'
import { SpeedrunTimer, formatTime, formatDelta } from './SpeedrunTimer'

describe('Clock and states', () => {
  it('ticks at 120 Hz across display rates', () => {
    for (const hz of [30, 60, 75, 120, 144, 240]) {
      let ticks = 0
      const loop = new GameLoop(() => ticks++, () => {})
      for (let i = 0; i < hz; i++) loop.advance(1 / hz)
      expect(ticks).toBe(120)
    }
  })
  it('does not transition from a paused or completed run directly into a finish', () => {
    const transitions: string[] = []
    const state = new StateMachine(s => transitions.push(s))
    state.enter('FINISHED')
    state.enter('PLAYING')
    state.enter('PAUSED')
    state.enter('FINISHED')
    state.enter('PLAYING')
    state.enter('FINISHED')
    state.enter('FINISHED')
    expect(transitions).toEqual(['PLAYING', 'PAUSED', 'PLAYING', 'FINISHED'])
  })
  it('counts cumulative sector boundaries once and freezes on finish', () => {
    const clock = new SpeedrunTimer()
    clock.start()
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 120; j++) clock.tick()
      if (i !== 4) {
        clock.split(i)
        clock.split(i)
      }
    }
    expect(clock.finish()).toEqual({ time: 5, splits: [1, 2, 3, 4, 5] })
    clock.tick()
    expect(clock.time).toBe(5)
    expect(clock.delta({ time: 5.42, splits: [1, 2, 3, 4, 5.42] })).toBeCloseTo(-0.42)
    clock.start()
    expect(clock.time).toBe(0)
    expect(clock.delta()).toBeNull()
    expect(formatTime(72.81)).toBe('01:12.81')
    expect(formatDelta(0.18)).toBe('+0.18s')
  })
})

describe('Checkpoints and resets', () => {
  it('rejects shortcuts past gates, respawns after a fall or an unbounded flip and keeps time', () => {
    const run = new Run(new ProceduralCourseGenerator().generate())
    run.start()
    const { player, checkpoints: cp, course } = run
    expect(cp.touch(course.finish, player)).toBeNull()
    expect(cp.touch(course.checkpoints[2], player)).toBeNull()
    const next = cp.next
    player.spawn(next, 0)
    run.tick(NEUTRAL)
    expect(cp.active).toBe(next)
    for (const y of [-40, 40]) {
      player.position.y += y
      player.support = null
      player.gravity.reset(1)
      run.tick(NEUTRAL)
      expect(player.support).toBe(next)
      expect(player.position.y).toBeCloseTo(next.face + PHYSICS.halfHeight)
      expect(player.gravity.direction).toBe(-1)
    }
    expect(run.timer.time).toBe(3 / 120)
    run.start()
    expect(cp.index).toBe(0)
    expect(run.timer.time).toBe(0)
  })
  it('freezes motion for five ticks without stopping the clock on pickup', () => {
    const run = new Run(new ProceduralCourseGenerator().generate())
    run.start()
    run.course.rings[0].position.copy(run.player.position)
    run.tick({ ...NEUTRAL, dash: true, flip: true })
    expect(run.hitStop).toBe(true)
    expect(run.player.gravity.charged).toBe(true)
    expect(run.player.dashCooldown).toBe(0)
    const pos = run.player.position.clone()
    for (let i = 0; i < 5; i++) run.tick(NEUTRAL)
    expect(run.player.position.equals(pos)).toBe(true)
    expect(run.hitStop).toBe(false)
    expect(run.timer.time).toBe(6 / 120)
  })
})

describe('20 Hz ghosts and saved records', () => {
  it('grows past the first recording buffer and never serializes a previous attempt’s bytes', () => {
    const recorder = new GhostRecorder(), player = new PlayerController()
    for (let i = 0; i < 2500 * 6; i++) {
      player.position.x = i / 100
      recorder.sample(player)
    }
    const ghost = new GhostPlayback(recorder.serialize())
    expect(ghost.count).toBe(2500)
    expect(ghost.at(2499 / 20).position.x).toBeCloseTo(149.94)
    recorder.reset()
    recorder.sample(player)
    expect(atob(recorder.serialize())).toHaveLength(11)
    expect(new GhostPlayback(recorder.serialize()).at(0).position.x).toBeCloseTo(149.99)
  })

  it('round-trips signed coordinates, gravity and rotation, interpolating across the yaw seam', () => {
    const recorder = new GhostRecorder()
    const p = new PlayerController()
    p.yaw = Math.PI - 0.1
    p.pitch = -0.76
    for (let i = 0; i < 120; i++) {
      p.position.set(-12 + i, 151.24, -23.77)
      if (i === 6) {
        p.yaw = -Math.PI + 0.1
        p.gravity.reset(1)
      }
      if (i === 12) recorder.discontinuity()
      recorder.sample(p)
    }
    expect(recorder.count).toBe(20)
    const ghost = new GhostPlayback(recorder.serialize())
    expect(ghost.at(0.025).position.x).toBeCloseTo(-9)
    expect(ghost.at(0.025).yaw).toBeCloseTo(Math.PI)
    expect(ghost.at(0.09).position.x).toBeCloseTo(-6)
    expect(ghost.at(0.1).position.toArray()).toEqual([0, 151.24, -23.77])
    expect(ghost.at(0.1).pitch).toBeCloseTo(-0.76)
    expect(ghost.at(0.1).gravity).toBe(1)
    recorder.reset()
    expect(recorder.count).toBe(0)
  })
  it('only replaces faster records, recovers from corrupt storage, and retains settings on reset', () => {
    const data = new Map<string, string>()
    const memory = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value) },
      removeItem: (key: string) => { data.delete(key) },
    }
    const save = new SaveSystem(memory)
    const times = { time: 5, splits: [1, 2, 3, 4, 5] }
    const recorder = new GhostRecorder()
    recorder.sample(new PlayerController())
    save.settings.fov = 98
    save.saveSettings()
    expect(save.submit(times, recorder.serialize())).toBe(true)
    expect(save.submit({ ...times, time: 6 }, '')).toBe(false)
    const loaded = new SaveSystem(memory)
    expect(loaded.playback?.count).toBe(1)
    expect(loaded.settings.fov).toBe(98)
    expect(loaded.best?.time).toBe(5)
    loaded.clearBest()
    expect(new SaveSystem(memory).best).toBeNull()
    expect(new SaveSystem(memory).settings.fov).toBe(98)
    expect(new SaveSystem({ ...memory, getItem: () => ']' }).best).toBeNull()
    expect(() => new GhostPlayback('AAA=')).toThrow()
  })
})
