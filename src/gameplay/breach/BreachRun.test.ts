import { describe, expect, it } from 'vitest'
import { NEUTRAL, STEP } from '../../core/Simulation'
import { ProceduralCourseGenerator } from '../../world/ProceduralCourseGenerator'
import { BreachRun } from './BreachRun'

function start(endless = false) {
  const game = new BreachRun(new ProceduralCourseGenerator().generate())
  game.start(endless)
  return game
}

function nextGate(game: BreachRun) {
  const { player, checkpoints } = game.track
  player.spawn(checkpoints.next, 0)
  return game.tick(NEUTRAL)
}

describe('Breach sector exits', () => {
  it('requires all ordered gates, finishes once on the exit of 10 and never submits a traversal result', () => {
    const game = start()
    const { track } = game
    track.player.spawn(track.course.finish, 0)
    expect(game.tick(NEUTRAL)).toBe('fall')
    expect(game.sector).toBe(1)
    const visited = new Set<number>()
    for (let n = 0; n < 60 && !game.finished; n++) {
      visited.add(game.sector)
      const event = nextGate(game)
      if (event === 'finish') expect(game.sector).toBe(10)
    }
    expect([...visited]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(game.finished).toBe(true)
    expect(game.tick(NEUTRAL)).toBeUndefined()
    expect(game.score).toBe(2500)
    expect(track.result).toBeNull()
    expect(track.recorder.count).toBe(0)
  })

  it('continues past ten in Endless, then restarts cleanly at 01', () => {
    const game = start(true)
    const speed = game.drones.speed
    for (let n = 0; n < 60 && game.sector < 14; n++) expect(nextGate(game)).toBeUndefined()
    expect(game.sector).toBe(14)
    expect(game.finished).toBe(false)
    expect(game.drones.speed).toBeGreaterThan(speed)
    expect(game.drones.remaining).toBeGreaterThan(game.drones.live.length)
    game.start(false)
    expect(game.sector).toBe(1)
    expect(game.score).toBe(0)
    expect(game.endless).toBe(false)
  })
})

describe('Clear and Rush', () => {
  it('lets a surviving drone cross a sector boundary and close a vertical gap', () => {
    const game = start()
    const first = game.drones.live[0]
    for (let i = 0; i < 10 && game.sector === 1; i++) nextGate(game)
    expect(game.sector).toBe(2)
    expect(game.drones.live).toContain(first)
    expect(game.drones.remaining).toBe(4)
    expect(game.clears).toBe(0)
    const { player } = game.track
    const before = player.position.distanceTo(first.position)
    for (let i = 0; i < 8 / STEP; i++) game.drones.update(game.track, STEP)
    expect(player.position.distanceTo(first.position)).toBeLessThan(before)
    expect(Math.abs(player.position.y - first.position.y)).toBeLessThan(3)
    const vy = first.velocity.y
    game.tick({ ...NEUTRAL, flip: true })
    expect(first.velocity.y).toBeGreaterThan(vy + 4)
    expect(first.roll).toBeGreaterThan(0)
  })

  it('awards each kill and a single clear bonus, preserving progress across a respawn', () => {
    const game = start()
    const { player } = game.track
    game.buttons.firing = true
    for (let i = 0; i < 120 && game.drones.remaining; i++) {
      const direction = game.drones.live[0].position.clone().sub(player.position)
      player.yaw = Math.atan2(direction.x, -direction.z)
      player.pitch = Math.atan2(direction.y - 0.66, Math.hypot(direction.x, direction.z))
      game.tick(NEUTRAL)
    }
    expect(game.kills).toBe(2)
    expect(game.score).toBe(600)
    game.respawn()
    expect(game.drones.remaining).toBe(0)
    expect(game.clears).toBe(1)
    for (let i = 0; i < 10 && game.sector === 1; i++) nextGate(game)
    expect(game.drones.remaining).toBe(2)
    expect(game.score).toBe(850)
  })

  it('can clear every wave from its entry gate using ordinary aim and sustained fire', () => {
    const game = start()
    const { player } = game.track
    for (let sector = 1; sector <= 10; sector++) {
      expect(game.sector).toBe(sector)
      game.buttons.firing = true
      for (let tick = 0; tick < 1440 && game.drones.remaining; tick++) {
        const d = game.drones.live[0].position.clone().sub(player.position)
        const yaw = Math.atan2(d.x, -d.z), pitch = Math.atan2(d.y - 0.66, Math.hypot(d.x, d.z))
        player.look(Math.round((yaw - player.yaw) * 500), Math.round((player.pitch - pitch) * 500), 1)
        expect(game.tick(NEUTRAL)).toBeUndefined()
      }
      game.buttons.firing = false
      expect(game.clears).toBe(sector)
      for (let n = 0; n < 10 && game.sector === sector && !game.finished; n++) nextGate(game)
    }
    expect(game.finished).toBe(true)
    expect(game.kills).toBe(32)
    expect(game.score).toBe(9700)
  })

  it('punishes standing in the line of fire, with a protected checkpoint return', () => {
    const game = start()
    let falls = 0, hits = 0
    for (let i = 0; i < 18 / STEP && !falls; i++) {
      const shield = game.shield
      if (game.tick(NEUTRAL) === 'fall') falls++
      if (game.shield < shield) hits++
    }
    expect(hits).toBe(3)
    expect(falls).toBe(1)
    expect(game.shield).toBe(4)
    expect(game.drones.bolts).toHaveLength(0)
    expect(game.drones.live).toHaveLength(2)
  })
})
