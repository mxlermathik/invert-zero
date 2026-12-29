import { MathUtils, Vector3 } from 'three'
import type { Platform } from '../PlatformBehaviors'
import type { PlayerController } from '../PlayerController'
import type { Run } from '../Run'
import type { Target } from './Combat'
import { BREACH } from './Tuning'

/** Feet stay in deck-local XZ. A flip changes the player's lane, never the unit's support. */
export class GroundStalker implements Target {
  readonly position = new Vector3()
  readonly velocity = new Vector3()
  private readonly offset = new Vector3()
  private readonly patrol = new Vector3()
  health: number = BREACH.groundEnemyHealth
  stagger = 0
  windup = 0
  cooldown = 0
  stride = 0
  yaw: number

  constructor(readonly support: Platform, from: Platform) {
    const dx = from.origin.x - support.origin.x, dz = from.origin.z - support.origin.z
    this.yaw = Math.atan2(dx, dz)
    this.patrol.set(dz, 0, -dx).normalize().multiplyScalar(0.26 * Math.min(support.width, support.depth))
    this.offset.copy(this.patrol).multiplyScalar(0.7)
    this.clampToDeck()
  }

  private clampToDeck() {
    const { support: deck, offset, velocity } = this
    const limitX = Math.max(0, deck.width / 2 - BREACH.groundEnemyRadius)
    const limitZ = Math.max(0, deck.depth / 2 - BREACH.groundEnemyRadius)
    if (Math.abs(offset.x) > limitX) velocity.x = 0
    if (Math.abs(offset.z) > limitZ) velocity.z = 0
    offset.x = MathUtils.clamp(offset.x, -limitX, limitX)
    offset.z = MathUtils.clamp(offset.z, -limitZ, limitZ)
    this.position.set(deck.center.x + offset.x, deck.face - deck.gravity * BREACH.groundEnemyHeight / 2,
      deck.center.z + offset.z)
  }

  update(player: PlayerController, dt: number) {
    const { support, position, velocity, offset, patrol } = this
    this.cooldown = Math.max(0, this.cooldown - dt)
    if (!support.solid || !this.health) {
      this.windup = 0
      return false
    }
    const pursuing = player.support === support && player.gravity.direction === support.gravity
    const dx = player.position.x - position.x, dz = player.position.z - position.z
    const distance = Math.hypot(dx, dz)
    const close = pursuing && distance <= BREACH.groundAttackRange
    let hit = false
    if (!close || this.stagger) this.windup = 0
    if (this.stagger > 0) {
      this.stagger = Math.max(0, this.stagger - dt)
      velocity.y = 0
      velocity.multiplyScalar(Math.exp(-6 * dt))
    } else if (pursuing) {
      if (distance > 0.01) this.yaw = Math.atan2(dx, dz)
      velocity.set(dx, 0, dz).normalize().multiplyScalar(close ? 0 : BREACH.groundEnemySpeed)
      if (close && !this.cooldown) {
        if (!this.windup) this.windup = BREACH.groundAttackWindup
        this.windup = Math.max(0, this.windup - dt)
        if (!this.windup) {
          hit = true
          this.cooldown = BREACH.groundAttackCooldown
        }
      }
    } else {
      if (patrol.distanceToSquared(offset) < 0.01) patrol.negate()
      velocity.subVectors(patrol, offset).normalize().multiplyScalar(BREACH.groundEnemySpeed * 0.48)
      this.yaw = Math.atan2(velocity.x, velocity.z)
    }
    offset.addScaledVector(velocity, dt)
    this.stride += velocity.length() * dt * 3.6
    this.clampToDeck()
    return hit
  }
}

export class GroundStalkers {
  readonly live: GroundStalker[] = []

  enter(track: Run, sector: number) {
    this.live.length = 0
    const route = track.climb?.current?.route ?? track.course.platforms
    const decks = route.filter(p => p.sector === sector - 1 && (p.kind === 'stone' || p.kind === 'moving'))
    const first = decks[0]
    if (!first) return
    const spawn = (deck: Platform) => {
      const previous = route[route.indexOf(deck) - 1] ?? track.checkpoints.active
      this.live.push(new GroundStalker(deck, previous))
    }
    spawn(first)
    // Prefer a second encounter on the opposite face or a moving platform.
    if (decks.length >= 3) {
      const later = decks.slice(Math.floor(decks.length / 3))
      spawn(later.find(p => p.gravity !== first.gravity) ?? later.find(p => p.motion) ?? decks[Math.floor(decks.length / 2)])
    }
  }

  remove(target: Target) {
    const index = this.live.findIndex(enemy => enemy === target)
    if (index < 0) return false
    this.live.splice(index, 1)
    return true
  }

  update(player: PlayerController, dt: number) {
    let hit = false
    for (const enemy of this.live) if (enemy.update(player, dt)) hit = true
    return hit
  }
}
