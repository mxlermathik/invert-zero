import { MathUtils, Vector3 } from 'three'
import { HZ } from '../core/Simulation'
import type { Gravity } from './GravitySystem'
import type { PlayerController } from './PlayerController'

export const SAMPLE_HZ = 20
const STRIDE = 11
const MAX_FRAMES = SAMPLE_HZ * 60 * 90
export const MAX_GHOST_LENGTH = Math.ceil(MAX_FRAMES * STRIDE / 3) * 4
const ANGLE = 32767 / Math.PI

export interface Pose {
  position: Vector3
  yaw: number
  pitch: number
  gravity: Gravity
  cut: boolean
}

export function emptyPose(): Pose {
  return { position: new Vector3(), yaw: 0, pitch: 0, gravity: -1, cut: false }
}

export class GhostRecorder {
  // Reuse the backing store across attempts. A normal race fits in the initial allocation.
  private frames = new Uint8Array(STRIDE * 2048)
  private written = 0
  private tick = 0
  private cut = false
  get count() { return this.written / STRIDE }

  reset() {
    this.written = this.tick = 0
    this.cut = false
  }

  discontinuity() { this.cut = true }

  private add(n: number) {
    const value = MathUtils.clamp(Math.round(n), -32768, 32767)
    this.frames[this.written++] = value
    this.frames[this.written++] = value >> 8
  }

  /** Five signed 16-bit values (centimetres, angles) followed by two flag bits. */
  sample(player: PlayerController) {
    if (this.tick++ % (HZ / SAMPLE_HZ) || this.count >= MAX_FRAMES) return
    if (this.written === this.frames.length) {
      const next = new Uint8Array(Math.min(this.written * 2, MAX_FRAMES * STRIDE))
      next.set(this.frames)
      this.frames = next
    }
    const p = player.position
    this.add(p.x * 100)
    this.add(p.y * 100)
    this.add(p.z * 100)
    this.add(Math.atan2(Math.sin(player.yaw), Math.cos(player.yaw)) * ANGLE)
    this.add(player.pitch * ANGLE)
    this.frames[this.written++] = Number(player.gravity.inverted) | (this.cut ? 2 : 0)
    this.cut = false
  }

  serialize() {
    let binary = ''
    for (let i = 0; i < this.written; i += 8192) {
      binary += String.fromCharCode(...this.frames.subarray(i, Math.min(this.written, i + 8192)))
    }
    return btoa(binary)
  }
}

export class GhostPlayback {
  private data: DataView
  readonly count: number
  private a = emptyPose()
  private b = emptyPose()

  constructor(encoded: string) {
    if (encoded.length > MAX_GHOST_LENGTH) throw new Error('Ghost too long')
    const raw = atob(encoded)
    if (!raw.length || raw.length % STRIDE || btoa(raw) !== encoded) throw new Error('Invalid ghost data')
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0))
    for (let i = STRIDE - 1; i < bytes.length; i += STRIDE)
      if (bytes[i] > 3) throw new Error('Invalid ghost flags')
    this.data = new DataView(bytes.buffer)
    this.count = bytes.length / STRIDE
  }

  read(index: number, out: Pose) {
    const o = index * STRIDE
    const d = this.data
    out.position.set(d.getInt16(o, true) / 100, d.getInt16(o + 2, true) / 100, d.getInt16(o + 4, true) / 100)
    out.yaw = d.getInt16(o + 6, true) / ANGLE
    out.pitch = d.getInt16(o + 8, true) / ANGLE
    const flags = d.getUint8(o + 10)
    out.gravity = flags & 1 ? 1 : -1
    out.cut = !!(flags & 2)
  }

  at(seconds: number, out: Pose = emptyPose()) {
    const frame = MathUtils.clamp(seconds * SAMPLE_HZ, 0, this.count - 1)
    const n = Math.floor(frame)
    const a = this.a, b = this.b
    this.read(n, a)
    this.read(Math.min(n + 1, this.count - 1), b)
    const t = b.cut ? 0 : frame - n
    out.position.lerpVectors(a.position, b.position, t)
    const diff = b.yaw - a.yaw
    out.yaw = a.yaw + Math.atan2(Math.sin(diff), Math.cos(diff)) * t
    out.pitch = MathUtils.lerp(a.pitch, b.pitch, t)
    out.gravity = t < 0.5 ? a.gravity : b.gravity
    out.cut = a.cut
    return out
  }
}
