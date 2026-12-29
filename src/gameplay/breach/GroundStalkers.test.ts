import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { EventBus } from '../../core/EventBus'
import { NEUTRAL, STEP } from '../../core/Simulation'
import { ProceduralCourseGenerator } from '../../world/ProceduralCourseGenerator'
import { Platform } from '../PlatformBehaviors'
import { PHYSICS, PlayerController } from '../PlayerController'
import { BreachRun } from './BreachRun'
import { GroundStalker } from './GroundStalkers'
import { Pulse } from './Pulse'
import { BREACH, type BreachCue } from './Tuning'

function setup(inverted = false) {
  const entry = new Platform(0, new Vector3(0, 0, 10), 8, 2, 8, 'checkpoint')
  const deck = new Platform(1, new Vector3(), 7, 1.5, 6, 'moving', inverted ? 1 : -1)
  const guard = new GroundStalker(deck, entry)
  const player = new PlayerController()
  player.spawn(entry, 0)
  return { player, guard, deck }
}

describe('Ground stalkers', () => {
  it('guards only the current route, including inverted and moving faces, across 24 Rush sectors', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    game.start(true)
    let inverted = 0, moving = 0
    for (let sector = 1; sector <= 24; sector++) {
      expect(game.sector).toBe(sector)
      const units = [...game.stalkers.live]
      expect(units.length).toBeGreaterThan(0)
      expect(new Set(units.map(u => u.support)).size).toBe(units.length)
      for (const { position, support } of units) {
        expect(support.sector).toBe(sector - 1)
        expect(game.track.platforms).toContain(support)
        expect(['moving', 'stone']).toContain(support.kind)
        expect(position.y).toBeCloseTo(support.face - support.gravity * BREACH.groundEnemyHeight / 2)
        if (support.gravity === 1) inverted++
        if (support.motion) moving++
      }
      for (let n = 0; n < 8 && game.sector === sector; n++) {
        game.track.player.spawn(game.track.checkpoints.next, 0)
        expect(game.tick(NEUTRAL)).toBeUndefined()
      }
      expect(game.stalkers.live.some(u => units.includes(u))).toBe(false)
    }
    expect(inverted).toBeGreaterThan(0)
    expect(moving).toBeGreaterThan(0)
    expect(game.score).toBe(24 * 250)
    expect(game.kills).toBe(0)
    game.leave()
    expect(game.stalkers.live).toHaveLength(0)
  })

  it.each([false, true])('patrols within a moving deck after heavy recoil (inverted %s)', inverted => {
    const { guard, deck, player } = setup(inverted)
    deck.motion = { x: 2, y: 1.5, z: -1, rate: 1.7 }
    const bus = new EventBus()
    let minX = Infinity, maxX = -Infinity, error = 0
    for (let i = 0; i < 1800; i++) {
      if (i % 4 === 0) deck.update(i * STEP / 4, STEP, bus)
      if (i === 50) {
        guard.velocity.set(120, -30, -85)
        guard.stagger = 0.2
      }
      guard.update(player, STEP / 4)
      const x = guard.position.x - deck.center.x, z = guard.position.z - deck.center.z
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      error = Math.max(error, Math.abs(x) + BREACH.groundEnemyRadius - deck.width / 2,
        Math.abs(z) + BREACH.groundEnemyRadius - deck.depth / 2,
        Math.abs(guard.position.y + deck.gravity * BREACH.groundEnemyHeight / 2 - deck.face))
    }
    expect(error).toBeLessThan(1e-8)
    expect(minX).toBeLessThan(-1)
    expect(maxX).toBeGreaterThan(1)
  })

  it('pursues and winds up on the underside, cancels on jumping and respects the opposite face', () => {
    const { player, guard, deck } = setup(true)
    player.spawn(deck, 0)
    player.position.z += 2.4
    const before = player.position.distanceTo(guard.position)
    for (let i = 0; i < 38; i++) expect(guard.update(player, STEP)).toBe(false)
    expect(player.position.distanceTo(guard.position)).toBeLessThan(before)
    expect(guard.windup).toBeGreaterThan(0)
    player.tick({ ...NEUTRAL, jump: true }, [deck])
    expect(guard.update(player, STEP)).toBe(false)
    expect(guard.windup).toBe(0)
    player.spawn(deck, 0, -1)
    for (let i = 0; i < 120; i++) expect(guard.update(player, STEP)).toBe(false)
    player.spawn(deck, 0)
    let attacks = 0
    for (let i = 0; i < 140; i++) if (guard.update(player, STEP)) attacks++
    expect(attacks).toBe(1)
  })

  it('takes six Pulse hits and never attacks or absorbs shots on a missing deck', () => {
    const { player, guard, deck } = setup()
    const pulse = new Pulse()
    const d = guard.position.clone().sub(player.position)
    player.yaw = Math.atan2(d.x, -d.z)
    player.pitch = Math.atan2(d.y - PHYSICS.eyeOffset, Math.hypot(d.x, d.z))
    const shot = () => {
      pulse.advance(BREACH.fireInterval, BREACH.fireInterval)
      return pulse.fire(player, [deck], [guard], () => {})
    }
    deck.hidden = 1
    expect(guard.update(player, STEP)).toBe(false)
    expect(shot()).toBeUndefined()
    deck.hidden = 0
    for (let i = 1; i <= 6; i++) {
      expect(shot()).toBe(guard)
      expect(guard.health).toBe(6 - i)
    }
    expect(shot()).toBeUndefined()
  })

  it('takes two slashes, awards Pulse energy once and stays dead across respawns', () => {
    const sounds: BreachCue[] = []
    const game = new BreachRun(new ProceduralCourseGenerator().generate(), cue => sounds.push(cue))
    game.start(false)
    const [guard] = game.stalkers.live
    const player = game.track.player
    player.spawn(guard.support, 0)
    player.position.x = guard.position.x
    player.position.z = guard.position.z + 1.65
    game.inventory.select('sword')
    game.weapon.energy = 0
    game.tick(NEUTRAL)
    expect(guard.windup).toBeGreaterThan(0)
    game.buttons.firing = true
    game.tick(NEUTRAL)
    expect(guard.windup).toBe(0)
    expect(guard.health).toBe(3)
    expect(guard.velocity.z).toBeLessThan(0)
    expect(game.hitStop).toBe(true)
    let before = 0
    for (let i = 0; i < 50 && !game.kills; i++) {
      before = game.weapon.energy
      game.tick(NEUTRAL)
    }
    expect(game.weapon.energy - before).toBeCloseTo(BREACH.swordKillEnergyBonus + STEP * BREACH.energyPerSecond)
    expect(sounds).toEqual(['slash', 'slice', 'slash', 'slice', 'kill'])
    expect([game.kills, game.clears, game.score, game.shield]).toEqual([1, 0, 100, 4])
    game.respawn()
    expect(game.hitStop).toBe(false)
    expect(game.stalkers.live).not.toContain(guard)
    expect(game.stalkers.live).toHaveLength(1)
    expect(game.score).toBe(100)
  })

  it('applies melee damage through the existing shield and shares immunity with bolts', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    game.start(false)
    const { player } = game.track
    const [guard] = game.stalkers.live
    player.spawn(guard.support, 0)
    for (let i = 0; i < 44; i++) game.tick(NEUTRAL)
    expect(game.shield).toBe(4)
    for (let i = 0; i < 4; i++) game.tick(NEUTRAL)
    expect(game.shield).toBe(3)
    expect(game.damage).toBeGreaterThan(0)
    game.drones.bolts.push({ position: player.position.clone(), velocity: new Vector3(), life: 1 })
    game.tick(NEUTRAL)
    expect(game.shield).toBe(3)
    expect(game.drones.bolts).toHaveLength(0)
  })
})
