import { MathUtils, Ray, Vector3 } from 'three'
import { heading } from '../../world/ProceduralCourseGenerator'
import type { Run } from '../Run'
import type { Platform } from '../PlatformBehaviors'
import { PHYSICS } from '../PlayerController'
import { coverDistance, type Target } from './Combat'
import { BREACH } from './Tuning'

export interface Drone extends Target {
  angle: number
  phase: number
  roll: number
  cooldown: number
  radius: number
}
interface Bolt { position: Vector3, velocity: Vector3, life: number }

const direction = new Vector3(), normal = new Vector3(), sight = new Ray()
const hull = 0.53
export const fleetLimit = 36

// Slide along deck edges. A drone caught underneath a landing seeks the outer
// edge of the tower, then regains its orbit on the player's new level.
function avoidDecks(drone: Drone, platforms: readonly Platform[], dt: number) {
  const { position: p, velocity: v } = drone
  for (const deck of platforms) {
    if (!deck.solid || p.y > deck.top + hull || p.y < deck.bottom - hull ||
        p.x < deck.minX - hull || p.x > deck.maxX + hull || p.z < deck.minZ - hull || p.z > deck.maxZ + hull) continue
    normal.set(p.x - MathUtils.clamp(p.x, deck.minX, deck.maxX),
      p.y - MathUtils.clamp(p.y, deck.bottom, deck.top), p.z - MathUtils.clamp(p.z, deck.minZ, deck.maxZ))
    const distance = normal.length()
    if (distance >= hull) continue
    if (!distance) {
      p.y = p.y < deck.center.y ? deck.bottom - hull : deck.top + hull
      continue
    }
    normal.divideScalar(distance)
    p.addScaledVector(normal, hull - distance)
    v.addScaledVector(normal, -Math.min(0, v.dot(normal)))
    if (Math.abs(normal.y) > 0.7) {
      const push = dt * 48 / Math.hypot(p.x, p.z)
      v.x += p.x * push
      v.z += p.z * push
    } else v.y += (p.y < deck.center.y ? -1 : 1) * dt * 42
  }
}

export class Drones {
  readonly live: Drone[] = []
  readonly bolts: Bolt[] = []
  private reserve = 0
  private sequence = 0
  private volley = 0
  private difficulty = 0
  get remaining() { return this.live.length + this.reserve }
  get speed() { return BREACH.enemySpeed * (1 + 0.65 * this.difficulty) }

  reset() {
    this.live.length = this.reserve = this.sequence = 0
    this.ceaseFire()
  }

  ceaseFire() {
    this.bolts.length = 0
    this.volley = 1.5
  }

  enter(track: Run, sector: number, endless: boolean) {
    this.difficulty = 1 - Math.exp(-(sector - 1) / (endless ? 9 : 15))
    const count = Math.min(7, 2 + Math.floor((sector - 1) / (endless ? 2 : 3)))
    // Only very long Endless rushes can fill the formation. Trailing units
    // return as slots open and still count against a clear.
    const overflow = Math.max(0, this.live.length + count - fleetLimit)
    this.reserve += overflow
    this.live.splice(0, overflow)
    const { active, target } = track.checkpoints
    const yaw = heading(active, target)
    for (let i = 0; i < count; i++) {
      const flank = i % 2 ? -1 : 1
      this.spawn(track, yaw + Math.ceil(i / 2) * 0.53 * flank, 7 + i * 1.1, i)
    }
  }

  private spawn(track: Run, angle: number, distance: number, slot: number) {
    const player = track.player
    const phase = this.sequence++ * 2.4
    const position = player.position.clone()
    position.x += Math.sin(angle) * distance
    position.z -= Math.cos(angle) * distance
    position.y += player.gravity.up * (0.44 + slot % 3 * 0.96)
    const drone = {
      position, velocity: new Vector3(), health: 2, stagger: 0, angle, phase, roll: player.gravity.roll,
      radius: 7 + slot % 4 * 1.35, cooldown: 2.3 + slot * 0.62 - this.difficulty,
    }
    avoidDecks(drone, track.platforms, 0)
    this.live.push(drone)
  }

  remove(target: Target, track: Run) {
    const index = this.live.findIndex(drone => drone === target)
    if (index < 0) return
    this.live.splice(index, 1)
    if (this.reserve > 0) {
      this.reserve--
      this.spawn(track, track.player.yaw + Math.PI + Math.sin(this.sequence), 17, 1)
    }
  }

  flip(direction: number) {
    for (const drone of this.live) drone.velocity.y += 7 * direction
  }

  update(track: Run, dt: number) {
    const { player, platforms } = track
    const pos = player.position, up = player.gravity.up
    this.volley -= dt
    for (const drone of this.live) {
      const { position, velocity } = drone
      drone.roll = MathUtils.damp(drone.roll, up === 1 ? 0 : Math.PI, 10, dt)
      drone.stagger = Math.max(0, drone.stagger - dt)
      drone.angle += dt * (0.19 + this.difficulty * 0.14)
      const hover = 0.85 + 0.72 * Math.sin(drone.phase + drone.angle * 3)
      direction.set(pos.x + Math.sin(drone.angle) * drone.radius, pos.y + up * hover,
        pos.z - Math.cos(drone.angle) * drone.radius).sub(position)
      const catchup = MathUtils.clamp((position.distanceTo(pos) - 13) * 0.62, 0, 12)
      direction.multiplyScalar(2.4).clampLength(0, this.speed + catchup)
      if (!drone.stagger) velocity.lerp(direction, 1 - Math.exp(-5 * dt))
      position.addScaledVector(velocity, dt)
      const radius = Math.hypot(position.x, position.z)
      if (radius < 23) {
        position.x *= 23 / radius
        position.z *= 23 / radius
      }
      avoidDecks(drone, platforms, dt)
      drone.cooldown -= dt
      if (drone.cooldown > 0 || this.volley > 0 || drone.stagger) continue
      sight.origin.copy(position)
      const range = sight.direction.subVectors(pos, position).length()
      if (range > 24 || range < 2) continue
      sight.direction.divideScalar(range)
      if (coverDistance(sight, platforms, range) < range) continue
      const speed = 13 + 6 * this.difficulty
      this.bolts.push({ position: position.clone(), velocity: sight.direction.clone().multiplyScalar(speed), life: 2 })
      drone.cooldown = 3.7 - 1.65 * this.difficulty
      this.volley = 0.82 - 0.38 * this.difficulty
    }
    let hit = false
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i]
      const p = bolt.position.addScaledVector(bolt.velocity, dt)
      bolt.life -= dt
      if (bolt.life <= 0 || platforms.some(deck => deck.solid && p.y >= deck.bottom && p.y <= deck.top &&
          p.x >= deck.minX && p.x <= deck.maxX && p.z >= deck.minZ && p.z <= deck.maxZ)) {
        this.bolts.splice(i, 1)
      } else if (Math.abs(p.y - pos.y) < PHYSICS.halfHeight + 0.15 &&
        Math.hypot(p.x - pos.x, p.z - pos.z) < PHYSICS.radius + 0.18) {
        this.bolts.splice(i, 1)
        hit = true
      }
    }
    return hit
  }
}
