import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { InputBuffer } from '../../core/InputBuffer'
import { NEUTRAL, STEP } from '../../core/Simulation'
import { ProceduralCourseGenerator } from '../../world/ProceduralCourseGenerator'
import { Platform } from '../PlatformBehaviors'
import { PlayerController } from '../PlayerController'
import { BreachRun } from './BreachRun'
import { Sword } from './Sword'
import { BREACH, type BreachCue } from './Tuning'

function target(x: number, y: number, z: number, health = 2) {
  return { position: new Vector3(x, y, z), velocity: new Vector3(), health, stagger: 0 }
}

describe('Sword', () => {
  it('cuts the forward cone once, ignoring targets behind, outside reach or off-axis', () => {
    const sword = new Sword(), player = new PlayerController()
    const front = target(0, 0, -BREACH.swordRange, 5), side = target(2, 0, -2)
    const others = [target(0, 0, 0.1), target(2, 0, -0.5), target(0, 0, -BREACH.swordRange - 0.01)]
    const cues: BreachCue[] = []
    const swing = () => sword.swing(player, [], [side, front, ...others], false, c => cues.push(c))
    expect(swing()).toEqual([side, front])
    expect(sword.lethal).toBe(true)
    expect(front.health).toBe(5 - BREACH.swordDamage)
    expect(front.stagger).toBeGreaterThan(0)
    expect(front.velocity.z).toBeCloseTo(-BREACH.swordKnockback, 10)
    expect(side.health).toBe(0)
    expect(others.map(t => t.health)).toEqual([2, 2, 2])
    expect(cues).toEqual(['slash', 'slice', 'kill'])
    expect(sword.sparks.length).toBeGreaterThan(10)
    expect(sword.sweep).toBe(0)
    const sideBefore = sword.side
    sword.advance(BREACH.swordCooldown - STEP, STEP)
    expect(swing()).toBeUndefined()
    expect(sword.charge).toBeLessThan(1)
    sword.advance(STEP, STEP)
    expect(sword.charge).toBe(1)
    expect(swing()).toEqual([front])
    expect(sword.side).toBe(-sideBefore)
    sword.advance(1, 1)
    expect(sword.sparks).toHaveLength(0)
    expect(sword.sweep).toBe(1)
  })

  it('uses pitch and yaw throughout a flip and cannot cut through a solid deck', () => {
    const sword = new Sword(), player = new PlayerController()
    player.yaw = Math.PI / 2
    player.pitch = 1.24
    player.gravity.reset(1)
    player.gravity.roll = Math.PI / 2
    const upper = target(1, 3, 0), lower = target(1, -3, 0)
    const deck = new Platform(1, new Vector3(0, 1.5, 0), 5, 0.5, 5, 'crumble')
    const swing = () => sword.swing(player, [deck], [upper, lower], false, () => {})
    expect(swing()).toEqual([])
    expect(sword.hit).toBe(0)
    expect(sword.sparks).toHaveLength(0)
    deck.hidden = 1
    player.gravity.roll = Math.PI
    sword.advance(1, 1)
    expect(swing()).toEqual([upper])
    expect(lower.health).toBe(2)
  })

  it('freezes world ticks and sparks for 50 real ms, retaining flip, swap, look and a short tap', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    const input = new InputBuffer()
    game.start(false)
    const player = game.track.player
    player.yaw = player.pitch = 0
    game.drones.live[0].position.copy(player.position).z -= 2
    game.weapon.energy = 1
    game.buttons.key(0, 'Digit2')
    game.buttons.change(1, 0, true)
    game.buttons.change(2, 0, false)
    let ms = 0
    const step = () => game.step(ms += STEP * 1000, input, 1)
    step()
    expect(game.hitStop).toBe(true)
    expect(game.kills).toBe(1)
    expect(game.weapon.energy).toBeCloseTo(1 + BREACH.swordKillEnergyBonus + STEP * BREACH.energyPerSecond)
    const before = game.track.timer.time, other = game.drones.live[0]
    const at = other.position.clone(), life = game.inventory.sword.sparks[0].life
    input.key(9, 'KeyE', true)
    input.look(10, 12, 0)
    game.buttons.key(10, 'Digit1')
    game.buttons.change(12, 0, true)
    game.buttons.change(13, 0, false)
    for (let i = 0; i < Math.round(BREACH.swordHitStop / STEP); i++) step()
    expect(game.hitStop).toBe(false)
    expect(game.track.timer.time).toBe(before)
    expect(other.position).toEqual(at)
    expect(game.inventory.sword.sparks[0].life).toBe(life)
    expect(player.yaw).toBeCloseTo(0.024)
    expect(player.gravity.inverted).toBe(false)
    expect(game.inventory.active).toBe('pulse')
    expect(game.weapon.traces).toHaveLength(0)
    step()
    expect(player.gravity.inverted).toBe(true)
    expect(game.weapon.traces).toHaveLength(1)
    expect(game.inventory.sword.charge).toBeLessThan(1)
  })

  it('adds a focused lunge without using a dash, altering vertical motion or freezing on a miss', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    game.start(false)
    const player = game.track.player
    player.yaw = 0
    game.inventory.select('sword')
    game.buttons.aiming = game.buttons.firing = true
    game.tick({ ...NEUTRAL, flip: true })
    expect(game.inventory.sword.focused).toBe(true)
    expect(game.focus.active).toBe(true)
    expect(game.hitStop).toBe(false)
    expect(player.velocity.z).toBeCloseTo(-BREACH.swordFocusImpulse)
    expect(player.velocity.y).toBeGreaterThan(0)
    expect(player.dashCooldown).toBe(0)
    game.buttons.firing = false
    for (let i = 0; i < 60; i++) game.tick(NEUTRAL)
    expect(game.focus.timeScale).toBe(BREACH.slowMoScale)
    expect(player.gravity.roll).toBeGreaterThan(0)
    game.respawn()
    expect(game.inventory.sword.focused).toBe(false)
    expect(game.inventory.sword.sweep).toBe(1)
  })

  it('scores each victim and the drone clear once per sweep with capped energy', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    game.start(false)
    game.track.player.yaw = 0
    game.drones.live.forEach((unit, i) => unit.position.copy(game.track.player.position).add(new Vector3(i, 0, -2)))
    game.inventory.select('sword')
    game.buttons.firing = true
    game.tick(NEUTRAL)
    expect(game.weapon.energy).toBe(BREACH.magazine)
    expect([game.kills, game.score, game.clears]).toEqual([2, 600, 1])
    for (let i = 0; i < 60; i++) game.tick(NEUTRAL)
    expect([game.kills, game.score, game.clears]).toEqual([2, 600, 1])
  })
})
