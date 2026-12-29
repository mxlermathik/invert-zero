import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { NEUTRAL, STEP } from '../../core/Simulation'
import { ProceduralCourseGenerator } from '../../world/ProceduralCourseGenerator'
import { Platform } from '../PlatformBehaviors'
import { PlayerController } from '../PlayerController'
import { BreachButtons } from './BreachButtons'
import { BreachRun } from './BreachRun'
import { Pulse } from './Pulse'
import { BREACH, type BreachCue } from './Tuning'

describe('Pulse pistol', () => {
  it('resolves a tap between samples, holds aim and releases both on pause', () => {
    const buttons = new BreachButtons()
    buttons.change(8, 2, true)
    buttons.change(9, 0, true)
    buttons.change(10, 0, false)
    buttons.take(8)
    expect(buttons.aiming).toBe(false)
    buttons.take(11)
    expect(buttons.aiming && buttons.firing).toBe(true)
    buttons.take(12)
    expect(buttons.firing).toBe(false)
    expect(buttons.aiming).toBe(true)
    buttons.clear()
    expect(buttons.aiming).toBe(false)
  })

  it('stops at cover, then hits the closest target through a collapsed platform', () => {
    const player = new PlayerController()
    const pulse = new Pulse()
    const make = (z: number) => ({ position: new Vector3(0, 0.66, z), velocity: new Vector3(), health: 2, stagger: 0 })
    const near = make(-6), far = make(-10)
    const cover = new Platform(1, new Vector3(0, 0, -3), 3, 3, 2, 'crumble')
    const sounds: BreachCue[] = []
    const fire = () => pulse.fire(player, [cover], [far, near], cue => sounds.push(cue))
    expect(fire()).toBeUndefined()
    expect(pulse.traces[0].to.z).toBeCloseTo(-2)
    expect(pulse.hit).toBe(0)
    expect(pulse.energy).toBe(11)
    cover.hidden = 1
    fire()
    expect(pulse.traces.length).toBe(1)
    pulse.advance(0.15, 0.15)
    expect(fire()).toBe(near)
    expect(pulse.hit).toBeGreaterThan(0)
    expect(pulse.sparks.length).toBeGreaterThan(0)
    expect(near.velocity.z).toBeLessThan(0)
    expect(near.health).toBe(1)
    pulse.advance(0.15, 0.15)
    fire()
    expect(near.health).toBe(0)
    expect(far.health).toBe(2)
    expect(sounds).toEqual(['shot', 'shot', 'hit', 'shot', 'kill'])
    pulse.advance(1, 1)
    expect(pulse.sparks.length + pulse.traces.length).toBe(0)
    expect(pulse.energy).toBe(BREACH.magazine)
  })

  it('recharges over time and grants extra energy only on accepted full flips', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    game.start(false)
    game.weapon.energy = 0
    game.tick(NEUTRAL)
    expect(game.weapon.energy).toBeCloseTo(STEP * BREACH.energyPerSecond)
    for (let i = 0; i < 3; i++) game.tick({ ...NEUTRAL, flip: true })
    expect(game.weapon.energy).toBeCloseTo(BREACH.energyPerFlip + STEP * 4 * BREACH.energyPerSecond)
    game.respawn()
    expect(game.weapon.energy).toBe(BREACH.magazine)
  })
})
