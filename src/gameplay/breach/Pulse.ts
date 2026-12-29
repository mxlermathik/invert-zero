import { Euler, Ray, Sphere, Vector3 } from 'three'
import { PHYSICS, type PlayerController } from '../PlayerController'
import type { Platform } from '../PlatformBehaviors'
import { coverDistance, type Target, Weapon } from './Combat'
import { BREACH, type BreachCue } from './Tuning'

interface Trace { from: Vector3, to: Vector3, life: number }

// Local muzzle position shared by the first-person model and the world-space beam.
export const MUZZLE = new Vector3(0.19, -0.147, -0.64)
const point = new Vector3(), sphere = new Sphere()

export class Pulse extends Weapon {
  energy: number = BREACH.magazine
  readonly traces: Trace[] = []
  recoil = 0
  private aim = new Ray()
  private rotation = new Euler(0, 0, 0, 'YXZ')

  override reset() {
    super.reset()
    this.energy = BREACH.magazine
    this.recoil = this.traces.length = 0
  }

  recharge(amount: number) {
    this.energy = Math.min(BREACH.magazine, this.energy + amount)
  }

  override advance(dt: number, worldDt: number) {
    super.advance(dt, worldDt)
    this.recharge(BREACH.energyPerSecond * worldDt)
    this.recoil = Math.max(0, this.recoil - dt * 8)
    for (let i = this.traces.length - 1; i >= 0; i--) {
      if ((this.traces[i].life -= worldDt) <= 0) this.traces.splice(i, 1)
    }
  }

  fire(player: PlayerController, platforms: readonly Platform[], targets: readonly Target[],
    sound: (cue: BreachCue) => void) {
    if (this.cooldown > 1e-8 || this.energy < 1) return
    this.energy--
    this.cooldown = BREACH.fireInterval
    this.recoil = 1
    const ray = this.aim
    this.rotation.set(player.pitch, -player.yaw, player.gravity.roll)
    ray.origin.copy(player.position)
    ray.origin.y += PHYSICS.eyeOffset * Math.cos(player.gravity.roll)
    ray.direction.set(0, 0, -1).applyEuler(this.rotation)
    let nearest = coverDistance(ray, platforms, BREACH.range)
    let target: Target | undefined
    for (const enemy of targets) {
      if (enemy.health <= 0 || enemy.support?.solid === false) continue
      sphere.set(enemy.position, enemy.support ? BREACH.groundEnemyRadius : BREACH.enemyRadius)
      if (!ray.intersectSphere(sphere, point)) continue
      const distance = point.distanceTo(ray.origin)
      if (distance < nearest) {
        target = enemy
        nearest = distance
      }
    }
    const from = MUZZLE.clone().applyEuler(this.rotation).add(ray.origin)
    const to = ray.at(nearest, new Vector3())
    this.traces.push({ from, to, life: BREACH.traceDuration })
    sound('shot')
    if (!target) return
    target.velocity.addScaledVector(ray.direction, 8)
    target.stagger = 0.17
    this.impact(to, ray.direction, --target.health === 0)
    sound(this.lethal ? 'kill' : 'hit')
    return target
  }
}
