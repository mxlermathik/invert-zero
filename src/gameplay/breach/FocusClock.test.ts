import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { InputBuffer } from '../../core/InputBuffer'
import { HZ, STEP } from '../../core/Simulation'
import { ProceduralCourseGenerator } from '../../world/ProceduralCourseGenerator'
import { PHYSICS } from '../PlayerController'
import { BreachRun } from './BreachRun'
import { BREACH, type BreachCue } from './Tuning'

function setup() {
  const sounds: BreachCue[] = []
  const game = new BreachRun(new ProceduralCourseGenerator().generate(), cue => sounds.push(cue))
  const input = new InputBuffer()
  game.start(false)
  let time = 0
  const advance = (ticks: number, dx = 0) => {
    for (let i = 0; i < ticks; i++) {
      input.look(time, dx, 0)
      time += 1000 / HZ
      game.step(time, input, 1)
    }
  }
  const button = (n: number, down: boolean) => game.buttons.change(time, n, down)
  const key = (code: string) => input.key(time, code, true)
  return { game, player: game.track.player, advance, button, key, sounds }
}

describe('Breach real-time input and scaled world', () => {
  it('only focuses off the ground, smoothly reaches 1/4 speed and looks at full speed', () => {
    const { game, advance, button, player, key, sounds } = setup()
    button(2, true)
    advance(20)
    expect(game.focus.timeScale).toBe(1)
    key('Space')
    advance(1)
    expect(game.focus.timeScale).toBeLessThan(1)
    expect(game.focus.timeScale).toBeGreaterThan(0.9)
    advance(59)
    expect(game.focus.timeScale).toBe(BREACH.slowMoScale)
    const start = game.track.timer.time, yaw = player.yaw
    const enemy = game.drones.live[0], cd = enemy.cooldown
    const bolt = { position: new Vector3(30, 7, 0), velocity: new Vector3(4, 0, 0), life: 0.5 }
    game.drones.bolts.push(bolt)
    advance(HZ, 1)
    expect(game.track.timer.time - start).toBeCloseTo(0.25)
    expect(player.yaw - yaw).toBeCloseTo(HZ * 0.002)
    expect(cd - enemy.cooldown).toBeCloseTo(0.25)
    expect(bolt.position.x).toBeCloseTo(31)
    expect(game.focus.value).toBeCloseTo(1 - 1.5 * BREACH.focusDrainRate)
    button(2, false)
    advance(1)
    expect(game.focus.timeScale).toBeGreaterThan(0.25)
    expect(game.focus.timeScale).toBeLessThan(1)
    advance(160)
    expect(game.focus.timeScale).toBe(1)
    expect(player.grounded).toBe(true)
    expect(game.focus.value).toBe(1)
    expect(sounds).toEqual(['focus', 'release'])
  })

  it('slows a full 180° flip, then exhausts focus without re-triggering in the air', () => {
    const { game, key, button, advance, player, sounds } = setup()
    button(2, true)
    key('KeyE')
    advance(60)
    expect(player.gravity.inverted).toBe(true)
    expect(player.gravity.roll).toBeGreaterThan(0)
    expect(player.gravity.roll).toBeLessThan(Math.PI)
    expect(game.focus.timeScale).toBe(0.25)
    advance(75)
    expect(player.gravity.roll).toBe(Math.PI)
    const yaw = player.yaw
    advance(20, 1)
    expect(player.yaw - yaw).toBeCloseTo(-20 * 0.002)
    advance(225)
    expect(player.grounded).toBe(false)
    expect(game.focus.value).toBe(0)
    expect(game.focus.active).toBe(false)
    expect(sounds).toEqual(['focus', 'release'])
    game.respawn()
    expect(game.focus.value).toBe(1)
    expect(game.focus.timeScale).toBe(1)
    expect(game.buttons.aiming).toBe(false)
  })

  it('retains a flip edge across skipped physics ticks and still samples look', () => {
    const { game, advance, button, player, key } = setup()
    button(2, true)
    key('Space')
    advance(60)
    if (game.focus.worldDue) advance(1)
    expect(game.focus.worldDue).toBe(false)
    const yaw = player.yaw
    key('KeyE')
    advance(1, 25)
    expect(player.gravity.inverted).toBe(false)
    expect(player.yaw - yaw).toBeCloseTo(0.05)
    advance(4)
    expect(player.gravity.inverted).toBe(true)
  })

  it('keeps tracers and particles on world time and refills focus immediately on an airborne kill', () => {
    const { game, advance, button, player, key, sounds } = setup()
    button(2, true)
    key('Space')
    advance(100)
    const aim = () => {
      const direction = game.drones.live[0].position.clone().sub(player.position)
      player.yaw = Math.atan2(direction.x, -direction.z)
      player.pitch = Math.atan2(direction.y - PHYSICS.eyeOffset, Math.hypot(direction.x, direction.z))
    }
    aim()
    button(0, true)
    advance(1)
    const spark = game.weapon.sparks[0], life = spark.life
    button(0, false)
    advance(20)
    expect(game.weapon.traces[0].life).toBeCloseTo(BREACH.traceDuration - 20 * STEP * 0.25)
    expect(life - spark.life).toBeCloseTo(20 * STEP * 0.25)
    const before = game.focus.value
    aim()
    button(0, true)
    advance(1)
    expect(game.kills).toBe(1)
    expect(game.focus.value).toBeCloseTo(before - STEP * BREACH.focusDrainRate + BREACH.focusPerKill)
    expect(sounds).toEqual(['focus', 'shot', 'hit', 'shot', 'kill'])
  })
})
