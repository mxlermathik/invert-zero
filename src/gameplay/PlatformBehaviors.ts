import { Vector3 } from 'three'
import type { EventBus } from '../core/EventBus'
import type { Surface } from '../core/Simulation'
import type { Gravity } from './GravitySystem'

export type { Surface } from '../core/Simulation'
export type Maneuver = 'start' | 'jump' | 'flip' | 'dash' | 'bounce' | 'cancel'
export interface Oscillation { x: number, y: number, z: number, rate: number }

export const CRUMBLE_DELAY = 1.2
export const RECOVERY_TIME = 3

export class Platform {
  readonly center: Vector3
  readonly delta = new Vector3()
  motion?: Oscillation
  warning = 0
  hidden = 0
  get solid() { return this.hidden <= 0 }
  get minX() { return this.center.x - this.width / 2 }
  get maxX() { return this.center.x + this.width / 2 }
  get minZ() { return this.center.z - this.depth / 2 }
  get maxZ() { return this.center.z + this.depth / 2 }
  get top() { return this.center.y + this.height / 2 }
  get bottom() { return this.center.y - this.height / 2 }
  get face() { return this.gravity === -1 ? this.top : this.bottom }

  constructor(
    public readonly id: number,
    public readonly origin: Vector3,
    public readonly width: number,
    public readonly height: number,
    public readonly depth: number,
    public readonly kind: Surface = 'stone',
    public readonly gravity: Gravity = -1,
    public readonly sector = 0,
    public readonly action: Maneuver = 'jump',
  ) {
    this.center = origin.clone()
  }

  reset() {
    this.center.copy(this.origin)
    this.delta.set(0, 0, 0)
    this.warning = this.hidden = 0
  }

  contact(bus: EventBus) {
    if (this.kind === 'crumble' && !this.warning && this.solid) {
      this.warning = CRUMBLE_DELAY
      bus.emit('warning', this.center)
    }
  }

  update(time: number, dt: number, bus: EventBus) {
    if (this.motion) {
      const m = this.motion
      const t = Math.sin(time * m.rate)
      this.delta.copy(this.center)
      this.center.set(this.origin.x + t * m.x, this.origin.y + t * m.y, this.origin.z + t * m.z)
      this.delta.subVectors(this.center, this.delta)
    }
    if (this.hidden > 0) {
      this.hidden = this.hidden <= dt + 1e-8 ? 0 : this.hidden - dt
    } else if (this.warning > 0) {
      this.warning -= dt
      if (this.warning <= 1e-8) {
        this.warning = 0
        this.hidden = RECOVERY_TIME
        bus.emit('break', this.center)
      }
    }
  }
}

export class EnergyRing {
  cooldown = 0
  readonly #sin: number
  readonly #cos: number
  constructor(
    readonly position: Vector3,
    readonly yaw: number,
    readonly target: number,
    readonly radius = 1.8,
  ) {
    this.#sin = Math.sin(yaw)
    this.#cos = Math.cos(yaw)
  }
  update(dt: number, player: Vector3) {
    this.cooldown = Math.max(0, this.cooldown - dt)
    if (this.cooldown > 0) return false
    const dx = player.x - this.position.x
    const dy = player.y - this.position.y
    const dz = player.z - this.position.z
    const normal = dx * this.#sin - dz * this.#cos
    const lateral = dx * this.#cos + dz * this.#sin
    if (Math.abs(normal) > 0.6 || lateral ** 2 + dy ** 2 > (this.radius + 0.25) ** 2) return false
    this.cooldown = 2.5
    return true
  }
}
