import { MathUtils, Vector3 } from 'three'
import { STEP, type Controls } from '../core/Simulation'
import { EventBus } from '../core/EventBus'
import { GravitySystem, type Gravity } from './GravitySystem'
import type { Platform } from './PlatformBehaviors'

export const PHYSICS = {
  runSpeed: 10.5, jumpVelocity: 10.6, gravity: 28, terminal: 40,
  dashDistance: 5.6, dashDuration: 0.15, dashCooldown: 0.85,
  groundAcceleration: 92, airAcceleration: 42, airBrake: 14,
  bounceVelocity: 20.5, flipImpulse: 7.5, cancelImpulse: 2.8,
  coyote: 0.12, jumpBuffer: 0.12, halfHeight: 0.88, radius: 0.34, eyeOffset: 0.66,
  collisionStep: 0.14,
} as const

const P = PHYSICS
const SKIN = 1e-5

function overlaps(p: Platform, x: number, z: number) {
  const dx = x - MathUtils.clamp(x, p.minX, p.maxX)
  const dz = z - MathUtils.clamp(z, p.minZ, p.maxZ)
  return dx * dx + dz * dz < P.radius ** 2 - 1e-8
}

export class PlayerController {
  readonly position = new Vector3()
  readonly previous = new Vector3()
  readonly velocity = new Vector3()
  readonly gravity = new GravitySystem()
  private readonly dashVector = new Vector3()
  private readonly nearby: Platform[] = []
  private dashRemaining = 0
  private jumpQueue = 0
  private grace = 0
  private stepTravel = 0
  dashCooldown = 0
  support: Platform | null = null
  touched: Platform | null = null
  yaw = 0
  pitch = 0
  get grounded() { return this.support !== null }
  get dashing() { return this.dashRemaining > 0 }
  get speed() {
    return Math.hypot(this.velocity.x + this.dashVector.x, this.velocity.y, this.velocity.z + this.dashVector.z)
  }

  constructor(readonly bus = new EventBus()) {}

  spawn(p: Platform, yaw: number, gravity: Gravity = p.gravity) {
    this.gravity.reset(gravity)
    this.position.set(p.center.x, gravity === -1 ? p.top + P.halfHeight : p.bottom - P.halfHeight, p.center.z)
    this.previous.copy(this.position)
    this.velocity.set(0, 0, 0)
    this.dashVector.set(0, 0, 0)
    this.yaw = yaw
    this.pitch = -0.115 * this.gravity.up
    this.support = p
    this.touched = p
    this.dashCooldown = this.dashRemaining = this.stepTravel = this.jumpQueue = 0
    this.grace = P.coyote
  }

  look(dx: number, dy: number, sensitivity: number) {
    const factor = 0.002 * sensitivity * this.gravity.up
    this.yaw += dx * factor
    this.pitch = MathUtils.clamp(this.pitch - dy * factor, -1.51, 1.51)
  }

  recharge() {
    this.gravity.recharge()
    this.dashCooldown = 0
  }

  tick(input: Controls, platforms: readonly Platform[]) {
    const pos = this.position, vel = this.velocity
    this.previous.copy(pos)
    this.touched = null
    if (this.support) {
      if (this.support.solid) pos.add(this.support.delta)
      else this.support = null
    }
    this.grace = this.grounded ? P.coyote : Math.max(0, this.grace - STEP)
    this.jumpQueue = input.jump ? P.jumpBuffer : Math.max(0, this.jumpQueue - STEP)
    this.dashCooldown = Math.max(0, this.dashCooldown - STEP)
    if (input.flip) {
      const type = this.gravity.trigger(this.grounded)
      if (type) {
        this.support = null
        this.grace = this.jumpQueue = 0
        vel.y = this.gravity.direction * (type === 'cancel' ? P.cancelImpulse : P.flipImpulse)
        this.bus.emit(type, pos, this.gravity.direction)
      }
    }
    this.gravity.update(STEP)
    const forward = input.forward, right = input.right * this.gravity.up
    const scale = 1 / Math.max(1, Math.hypot(forward, right))
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    const dirX = (sin * forward + cos * right) * scale
    const dirZ = (-cos * forward + sin * right) * scale
    const moving = !!(forward || right)
    const accel = this.grounded ? P.groundAcceleration : moving ? P.airAcceleration : P.airBrake
    const dx = dirX * P.runSpeed - vel.x
    const dz = dirZ * P.runSpeed - vel.z
    const factor = Math.min(1, accel * STEP / (Math.hypot(dx, dz) || 1))
    vel.x += dx * factor
    vel.z += dz * factor
    if (input.dash && this.dashCooldown <= 1e-8) {
      this.dashVector.set(moving ? dirX : sin, 0, moving ? dirZ : -cos)
        .multiplyScalar(P.dashDistance / P.dashDuration)
      this.dashRemaining = P.dashDuration
      this.dashCooldown = P.dashCooldown
      this.bus.emit('dash', pos)
    }
    this.tryJump()
    vel.y = MathUtils.clamp(vel.y + this.gravity.direction * P.gravity * STEP, -P.terminal, P.terminal)
    const mx = (vel.x + this.dashVector.x) * STEP
    const mz = (vel.z + this.dashVector.z) * STEP
    const my = vel.y * STEP
    const count = Math.max(1, Math.ceil(Math.hypot(mx, my, mz) / P.collisionStep))
    const before = this.support
    this.support = null
    this.nearby.length = 0
    const pad = 1 + P.radius
    for (const p of platforms) {
      if (p.solid && pos.x >= p.minX - pad && pos.x <= p.maxX + pad &&
          pos.z >= p.minZ - pad && pos.z <= p.maxZ + pad &&
          pos.y > p.bottom - 2 && pos.y < p.top + 2) this.nearby.push(p)
    }

    for (let i = 0; i < count; i++) {
      pos.x += mx / count
      pos.z += mz / count
      for (const p of this.nearby) {
        if (pos.y - P.halfHeight < p.top - SKIN && pos.y + P.halfHeight > p.bottom + SKIN)
          this.slide(p)
      }
      const old = pos.y
      pos.y += my / count
      this.support = null
      for (const p of this.nearby) {
        if (!overlaps(p, pos.x, pos.z)) continue
        if (my <= 0 && old - P.halfHeight >= p.top - SKIN && pos.y - P.halfHeight <= p.top) {
          pos.y = p.top + P.halfHeight
          if (!this.gravity.inverted) this.support = p
          vel.y = 0
        } else if (my >= 0 && old + P.halfHeight <= p.bottom + SKIN && pos.y + P.halfHeight >= p.bottom) {
          pos.y = p.bottom - P.halfHeight
          if (this.gravity.inverted) this.support = p
          vel.y = 0
        }
      }
    }

    if (this.support) {
      this.touched = this.support
      this.gravity.land()
      this.grace = P.coyote
      if (this.support !== before) this.land(this.support, Math.abs(my) / STEP)
      if (this.grounded) this.tryJump()
      if (this.grounded && moving && !this.dashing) {
        this.stepTravel += Math.hypot(mx, mz)
        if (this.stepTravel >= 3.05) {
          this.stepTravel %= 3.05
          this.bus.emit('step', pos, Math.min(1, Math.hypot(vel.x, vel.z) / P.runSpeed), this.support.kind)
        }
      }
    }
    if (this.dashRemaining > 0) {
      this.dashRemaining -= STEP
      if (this.dashRemaining < 1e-8) {
        this.dashRemaining = 0
        this.dashVector.set(0, 0, 0)
      }
    }
  }

  private tryJump() {
    if (this.grace <= 0 || this.jumpQueue <= 0) return
    this.velocity.y = this.gravity.up * P.jumpVelocity
    this.grace = this.jumpQueue = 0
    this.support = null
    this.bus.emit('jump', this.position)
  }

  private land(p: Platform, impact: number) {
    p.contact(this.bus)
    if (p.kind === 'boost') {
      this.velocity.y = this.gravity.up * P.bounceVelocity
      this.support = null
      this.jumpQueue = this.grace = 0
      this.bus.emit('bounce', this.position, Math.min(1.5, impact / 17), p.kind)
    } else if (impact > 2) this.bus.emit('land', this.position, Math.min(1.5, impact / 17), p.kind)
  }

  /** Circle versus rectangle in XZ. Remove just the inward component, retaining tangent velocity. */
  private slide(p: Platform) {
    const pos = this.position
    let x = pos.x - MathUtils.clamp(pos.x, p.minX, p.maxX)
    let z = pos.z - MathUtils.clamp(pos.z, p.minZ, p.maxZ)
    let d = Math.hypot(x, z)
    if (d >= P.radius) return
    if (d < 1e-8) {
      const ax = Math.min(pos.x - p.minX, p.maxX - pos.x)
      const az = Math.min(pos.z - p.minZ, p.maxZ - pos.z)
      x = ax < az ? (pos.x > p.center.x ? 1 : -1) : 0
      z = ax < az ? 0 : (pos.z > p.center.z ? 1 : -1)
      d = -Math.min(ax, az)
    } else {
      x /= d
      z /= d
    }
    pos.x += (P.radius - d) * x
    pos.z += (P.radius - d) * z
    const vn = Math.min(0, this.velocity.x * x + this.velocity.z * z)
    this.velocity.x -= x * vn
    this.velocity.z -= z * vn
  }

  surfaceBelow(platforms: readonly Platform[]) {
    const { x, y, z } = this.position
    const inv = this.gravity.inverted
    let nearest: Platform | null = null
    let distance = Infinity
    for (const p of platforms) {
      if (!p.solid || x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue
      const d = inv ? p.bottom - y : y - p.top
      if (d >= P.halfHeight - SKIN && d < distance) {
        nearest = p
        distance = d
      }
    }
    return nearest
  }
}
