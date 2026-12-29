import { Box3, Vector3, type Ray } from 'three'
import type { Platform } from '../PlatformBehaviors'

export interface Target {
  position: Vector3
  velocity: Vector3
  health: number
  stagger: number
  readonly support?: Platform
}

interface Spark { position: Vector3, velocity: Vector3, life: number }
const box = new Box3(), point = new Vector3()

/** Sight lines, Pulse and sword strikes share the current solid deck geometry. */
export function coverDistance(ray: Ray, platforms: readonly Platform[], limit: number) {
  for (const p of platforms) {
    if (!p.solid) continue
    box.min.set(p.minX, p.bottom, p.minZ)
    box.max.set(p.maxX, p.top, p.maxZ)
    if (ray.intersectBox(box, point)) limit = Math.min(limit, point.distanceTo(ray.origin))
  }
  return limit
}

/** Recovery uses real seconds, sparks use world seconds, even after switching slots. */
export abstract class Weapon {
  readonly sparks: Spark[] = []
  hit = 0
  lethal = false
  protected cooldown = 0

  reset() {
    this.hit = this.cooldown = this.sparks.length = 0
    this.lethal = false
  }

  advance(dt: number, worldDt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.hit = Math.max(0, this.hit - dt)
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]
      if ((s.life -= worldDt) <= 0) this.sparks.splice(i, 1)
      else s.position.addScaledVector(s.velocity, worldDt)
    }
  }

  protected impact(at: Vector3, direction: Vector3, lethal: boolean) {
    this.lethal = lethal
    this.hit = lethal ? 0.23 : 0.14
    const count = lethal ? 24 : 10
    for (let i = 0; i < count; i++) {
      const y = 1 - (i + 0.5) * 2 / count, r = Math.sqrt(1 - y * y)
      const velocity = new Vector3(Math.sin(i * 2.4) * r, y, Math.cos(i * 2.4) * r)
      velocity.multiplyScalar(2 + i % 6).addScaledVector(direction, -1.6)
      this.sparks.push({ position: at.clone(), velocity, life: 0.18 + i % 5 * 0.045 })
    }
  }
}
