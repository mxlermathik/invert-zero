import { describe, expect, it } from 'vitest'
import { NEUTRAL } from '../core/Simulation'
import { SaveSystem } from '../core/SaveSystem'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { Run } from './Run'
import { STANDARD } from './Mutators'

const custom = { doubleDash: true, noCheckpoints: true }
const dash = { ...NEUTRAL, dash: true }
const create = () => new Run(new ProceduralCourseGenerator().generate())

describe('Climb mutators', () => {
  it('ignores every modifier in Speedrun and preserves the controller, timer and serialized ghost', () => {
    const regular = create(), switched = create()
    regular.start()
    switched.start('endless', 2, custom)
    switched.start('speedrun', 1, custom)
    expect(switched.rules.ranked).toBe(true)
    expect(switched.rules.options).toEqual(STANDARD)
    for (let i = 0; i < 220; i++) {
      const input = i === 0 || i === 23 ? dash : NEUTRAL
      regular.tick(input)
      switched.tick(input)
      expect(switched.player.position).toEqual(regular.player.position)
    }
    expect(switched.timer.time).toBe(regular.timer.time)
    expect(switched.recorder.serialize()).toBe(regular.recorder.serialize())
  })

  it.each(['endless', 'daily'] as const)('keeps %s modifier changes out of a live attempt and all standard records', mode => {
    const settings = { ...custom }
    const run = create(), data = new Map<string, string>()
    const save = new SaveSystem({ getItem: key => data.get(key) ?? null,
      setItem: (key, value) => { data.set(key, value) }, removeItem: key => data.delete(key) })
    run.start(mode, 20261227, settings)
    Object.assign(settings, STANDARD)
    expect(run.rules.ranked).toBe(false)
    run.tick({ ...NEUTRAL, jump: true })
    expect(run.peak).toBeGreaterThan(0)
    save.recordPeak(run)
    expect(data.size).toBe(0)
    expect(save.bestAltitude(run)).toBe(0)
    expect(run.recorder.count).toBe(0)
    run.start(mode, 20261227, STANDARD)
    run.tick({ ...NEUTRAL, jump: true })
    save.recordPeak(run)
    expect(save.bestAltitude(run)).toBeGreaterThan(0)
  })

  it('still advances gates but sends both falls and R to sector 01 without a checkpoint', () => {
    const run = create()
    run.start('endless', 4, { ...STANDARD, noCheckpoints: true })
    for (const manual of [true, false]) {
      const { player, checkpoints, course } = run
      player.spawn(checkpoints.next, 0)
      run.tick(NEUTRAL)
      expect(checkpoints.index).toBe(1)
      if (manual) run.respawn()
      else {
        player.support = null
        player.position.y -= 30
        run.tick(NEUTRAL)
      }
      expect(checkpoints.index).toBe(0)
      expect(run.timer.time).toBe(0)
      expect(run.rules.options.noCheckpoints).toBe(true)
      expect(run.climb?.seed).toBe(4)
      expect(player.support).toBe(course.platforms[0])
    }
  })

  it('allows exactly two sequential dashes and restores the reserve on recharge or respawn', () => {
    const run = create()
    let dashes = 0
    run.bus.on(e => { if (e.type === 'dash') dashes++ })
    run.start('daily', 20261227, { ...STANDARD, doubleDash: true })
    const attempt = () => {
      run.tick(dash)
      run.tick(dash) // may not overwrite a dash in progress
      for (let i = 0; i < 16; i++) run.tick(NEUTRAL)
    }
    attempt()
    expect(dashes).toBe(1)
    expect(run.rules.reserve).toBe(true)
    attempt()
    expect(dashes).toBe(2)
    expect(run.rules.reserve).toBe(false)
    attempt()
    expect(dashes).toBe(2)
    run.course.rings[0].position.copy(run.player.position)
    run.tick(NEUTRAL)
    expect(run.hitStop).toBe(true)
    expect(run.rules.reserve).toBe(true)
    expect(run.player.dashCooldown).toBe(0)
    run.respawn()
    attempt()
    attempt()
    expect(dashes).toBe(4)
    run.respawn()
    expect(run.rules.reserve).toBe(true)
    expect(run.player.dashCooldown).toBe(0)
  })

  it('refills both charges at the standard cooldown boundary without an extra tick', () => {
    const run = create()
    run.start('endless', 2, { ...STANDARD, doubleDash: true })
    let dashes = 0
    run.bus.on(e => { if (e.type === 'dash') dashes++ })
    run.tick(dash)
    for (let i = 1; i < 18; i++) run.tick(NEUTRAL)
    run.player.yaw += Math.PI // return to the start pad
    run.tick(dash)
    for (let i = 1; i <= 101; i++) run.tick(NEUTRAL)
    expect(dashes).toBe(2)
    expect(run.rules.reserve).toBe(false)
    run.tick(dash)
    expect(dashes).toBe(3)
    expect(run.rules.reserve).toBe(true)
  })
})
