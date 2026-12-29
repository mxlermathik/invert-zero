import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { EventBus, type Cue } from '../core/EventBus'
import { NEUTRAL, STEP } from '../core/Simulation'
import { GravitySystem, ROLL_TIME } from './GravitySystem'
import { EnergyRing, Platform } from './PlatformBehaviors'
import { PlayerController, PHYSICS as P } from './PlayerController'

function arena() {
  const floor = new Platform(0, new Vector3(0, -0.5, 0), 16, 1, 16)
  const roof = new Platform(1, new Vector3(0, 9.5, 0), 16, 1, 16, 'stone', 1)
  const player = new PlayerController()
  player.spawn(floor, 0)
  const events: Cue[] = []
  player.bus.on(e => events.push(e.type))
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) player.tick(NEUTRAL, [floor, roof])
  }
  return { floor, roof, player, events, tick }
}

describe('Gravity and movement', () => {
  it('switches physics instantly and interpolates a 180 degree roll over 280ms', () => {
    const g = new GravitySystem()
    expect(g.trigger(true)).toBe('flip')
    expect(g.direction).toBe(1)
    expect(g.roll).toBe(0)
    g.update(ROLL_TIME / 2)
    expect(g.roll).toBeCloseTo(Math.PI / 2)
    g.update(ROLL_TIME / 2)
    expect(g.roll).toBeCloseTo(Math.PI)
  })

  it('cancels mid-air without refunding a spent charge, even mid-roll', () => {
    const { player, floor, tick, events } = arena()
    player.tick({ ...NEUTRAL, flip: true }, [floor])
    tick(10)
    const roll = player.gravity.roll
    player.tick({ ...NEUTRAL, flip: true }, [floor])
    expect(player.velocity.y).toBeLessThan(0)
    expect(player.gravity.roll).toBeCloseTo(roll, 2)
    player.tick({ ...NEUTRAL, flip: true }, [floor])
    expect(player.gravity.direction).toBe(-1)
    expect(player.gravity.charged).toBe(false)
    expect(events).toEqual(['flip', 'cancel'])
    tick(60)
    expect(player.gravity.charged).toBe(true)
    expect(player.gravity.roll).toBe(0)
  })

  it('lands, jumps and walks on the underside with screen-relative strafe', () => {
    const { floor, roof, player, tick } = arena()
    player.tick({ ...NEUTRAL, flip: true }, [floor, roof])
    expect(player.surfaceBelow([floor, roof])).toBe(roof)
    tick(80)
    expect(player.support).toBe(roof)
    expect(player.position.y).toBeCloseTo(roof.bottom - P.halfHeight)
    expect(player.gravity.charged).toBe(true)
    player.tick({ ...NEUTRAL, jump: true, right: 1 }, [floor, roof])
    expect(player.velocity.x).toBeLessThan(0)
    expect(player.velocity.y).toBeLessThan(0)
    tick(105)
    expect(player.support).toBe(roof)
    player.tick({ ...NEUTRAL, flip: true }, [floor, roof])
    tick(80)
    expect(player.support).toBe(floor)
  })

  it('charges a full flip after leaving a ceiling, with no free second flip', () => {
    const { player, floor, roof, tick, events } = arena()
    player.tick({ ...NEUTRAL, flip: true }, [floor, roof])
    tick(80)
    expect(player.support).toBe(roof)
    player.tick({ ...NEUTRAL, jump: true }, [floor, roof])
    player.tick({ ...NEUTRAL, flip: true }, [floor, roof])
    expect(player.gravity.charged).toBe(false)
    expect(events.at(-1)).toBe('flip')
    player.tick({ ...NEUTRAL, flip: true }, [floor, roof])
    expect(player.gravity.direction).toBe(-1)
  })

  it('allows exactly the coyote interval after stepping off an edge', () => {
    for (const ticks of [12, 16]) {
      const { player } = arena()
      for (let i = 0; i < ticks; i++) player.tick(NEUTRAL, [])
      player.tick({ ...NEUTRAL, jump: true }, [])
      expect(player.velocity.y > 0).toBe(ticks === 12)
    }
  })

  it('buffers a jump near landing and expires an old request', () => {
    for (const gap of [0.14, 0.6]) {
      const { player, floor, tick, events } = arena()
      player.support = null
      for (let i = 0; i < 20; i++) player.tick(NEUTRAL, [])
      player.position.y = P.halfHeight + gap
      player.velocity.y = 0
      player.tick({ ...NEUTRAL, jump: true }, [floor])
      tick(30)
      expect(events.includes('jump')).toBe(gap < 0.2)
    }
  })

  it('prevents a dash crossing a thin wall and retains tangential movement', () => {
    const { player, floor } = arena()
    const wall = new Platform(2, new Vector3(0, 2, -2.05), 12, 5, 0.1)
    for (let i = 0; i < 22; i++)
      player.tick({ ...NEUTRAL, dash: i === 0, forward: 1, right: 1 }, [floor, wall])
    expect(player.position.z).toBeCloseTo(-2 + P.radius)
    expect(player.position.x).toBeGreaterThan(4)
  })

  it('stops rising into a low ceiling and sliding past an outside corner', () => {
    const { player, floor } = arena()
    const lid = new Platform(1, new Vector3(0, 2.45, 0), 2, 0.1, 2)
    let highest = 0
    for (let i = 0; i < 20; i++) {
      player.tick({ ...NEUTRAL, jump: !i }, [floor, lid])
      highest = Math.max(player.position.y, highest)
    }
    expect(highest + P.halfHeight).toBeCloseTo(lid.bottom)
    const wall = new Platform(2, new Vector3(0, 2, -3), 2, 4, 2)
    player.position.x = 1.24
    for (let i = 0; i < 70; i++) player.tick({ ...NEUTRAL, forward: 1 }, [wall, floor])
    expect(player.position.z).toBeLessThan(wall.minZ)
  })

  it('moves the exact extra dash distance and prevents retriggering until ready', () => {
    const { player, events, tick } = arena()
    for (let i = 0; i < 18; i++) player.tick({ ...NEUTRAL, dash: true }, [])
    expect(player.position.z).toBeCloseTo(-P.dashDistance)
    expect(events).toEqual(['dash'])
    expect(player.dashing).toBe(false)
    tick(90)
    expect(player.dashCooldown).toBe(0)
  })
})

describe('Dynamic platforms', () => {
  it('carries the player without drift on either face', () => {
    for (const g of [-1, 1] as const) {
      const p = new Platform(0, new Vector3(), 4, 1, 4, 'moving', g)
      p.motion = { x: 2, y: 1.2, z: 1, rate: 1.9 }
      const player = new PlayerController()
      player.spawn(p, 0)
      for (let i = 0; i < 900; i++) {
        p.update(i * STEP, STEP, player.bus)
        player.tick(NEUTRAL, [p])
        expect(player.support).toBe(p)
        expect(player.position.x).toBeCloseTo(p.center.x)
        expect(player.position.y).toBeCloseTo(p.face - g * P.halfHeight)
      }
    }
  })
  it('warns once, breaks after 1.2 s, and reforms after 3.0 s', () => {
    const p = new Platform(0, new Vector3(), 4, 1, 4, 'crumble')
    const bus = new EventBus()
    const cues: Cue[] = []
    bus.on(e => cues.push(e.type))
    for (let i = 0; i < 143; i++) {
      p.contact(bus)
      p.update(0, STEP, bus)
    }
    expect(p.solid).toBe(true)
    p.update(0, STEP, bus)
    expect(p.solid).toBe(false)
    expect(cues).toEqual(['warning', 'break'])
    for (let i = 0; i < 359; i++) p.update(0, STEP, bus)
    expect(p.solid).toBe(false)
    p.update(0, STEP, bus)
    expect(p.solid).toBe(true)
  })
  it('refills both abilities and preserves the refill through a cancel', () => {
    const { player } = arena()
    player.tick({ ...NEUTRAL, dash: true, flip: true }, [])
    const ring = new EnergyRing(player.position.clone(), 0, 1)
    expect(ring.update(STEP, player.position)).toBe(true)
    player.recharge()
    expect(ring.update(STEP, player.position)).toBe(false)
    player.tick({ ...NEUTRAL, flip: true }, [])
    expect(player.gravity.charged).toBe(true)
    expect(player.dashCooldown).toBe(0)
  })
})
