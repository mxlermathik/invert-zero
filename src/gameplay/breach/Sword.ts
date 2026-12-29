import { MathUtils, Ray, Vector3 } from 'three'
import type { Platform } from '../PlatformBehaviors'
import { PHYSICS, type PlayerController } from '../PlayerController'
import { coverDistance, type Target, Weapon } from './Combat'
import { BREACH, type BreachCue } from './Tuning'

const threshold = Math.cos(MathUtils.degToRad(BREACH.swordHalfAngle))

export class Sword extends Weapon {
  private readonly ray = new Ray()
  private readonly forward = new Vector3()
  private readonly contact = new Vector3()
  private trail = 0
  focused = false
  side = -1
  get charge() { return this.cooldown < 1e-8 ? 1 : 1 - this.cooldown / BREACH.swordCooldown }
  get sweep() { return 1 - this.trail / BREACH.swordTrailDuration }

  override reset() {
    super.reset()
    this.trail = 0
    this.focused = false
    this.side = -1
  }

  override advance(dt: number, worldDt: number) {
    super.advance(dt, worldDt)
    this.trail = Math.max(0, this.trail - (this.focused ? 0.7 * dt + 0.3 * worldDt : dt))
  }

  swing(player: PlayerController, platforms: readonly Platform[], targets: readonly Target[],
    focused: boolean, sound: (cue: BreachCue) => void) {
    if (this.cooldown > 1e-8) return
    this.cooldown = BREACH.swordCooldown
    this.trail = BREACH.swordTrailDuration
    this.focused = focused
    this.side *= -1
    sound('slash')

    // The controller integrates the impulse with its own substeps, walls and air braking.
    // Leave vertical momentum, the Shift charge and an ongoing dash alone.
    const x = Math.sin(player.yaw), z = -Math.cos(player.yaw)
    if (focused && !player.dashing) {
      const v = player.velocity, boost = BREACH.swordFocusImpulse
      const impulse = MathUtils.clamp(PHYSICS.runSpeed + boost - v.x * x - v.z * z, 0, boost)
      v.x += x * impulse
      v.z += z * impulse
    }

    // Test once on the strike frame. Roll rotates the blade, not the cone's aim axis.
    const { ray, forward } = this, cos = Math.cos(player.pitch)
    forward.set(x * cos, Math.sin(player.pitch), z * cos)
    ray.origin.copy(player.position)
    const hits: Target[] = []
    let lethal = false
    for (const target of targets) {
      if (target.health <= 0 || target.support?.solid === false) continue
      const distance = ray.direction.subVectors(target.position, ray.origin).length()
      if (distance > BREACH.swordRange) continue
      if (distance > 0) ray.direction.divideScalar(distance)
      else ray.direction.copy(forward)
      if (ray.direction.dot(forward) < threshold || coverDistance(ray, platforms, distance) < distance) continue
      target.health = Math.max(0, target.health - BREACH.swordDamage)
      target.velocity.addScaledVector(ray.direction, BREACH.swordKnockback)
      target.stagger = 0.2
      this.impact(ray.at(Math.max(0, distance - 0.48), this.contact), ray.direction, !target.health)
      lethal ||= !target.health
      hits.push(target)
    }
    if (hits.length) {
      sound('slice')
      if (lethal) {
        this.lethal = true
        this.hit = 0.23
        sound('kill')
      }
    }
    return hits
  }
}
