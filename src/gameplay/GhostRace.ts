import { Vector3 } from 'three'
import type { Course } from '../world/ProceduralCourseGenerator'
import { emptyPose, GhostPlayback, MAX_GHOST_LENGTH, SAMPLE_HZ } from './Ghost'
import { PHYSICS as P } from './PlayerController'
import type { Platform } from './PlatformBehaviors'

// A dash can begin on a moving platform. Include the maximum support velocity.
const travel = (P.runSpeed + P.dashDistance / P.dashDuration + 5) / SAMPLE_HZ + 0.04
const vertical = P.terminal / SAMPLE_HZ + 0.04

function nearGate(p: Vector3, gate: Platform) {
  return Math.abs(p.x - gate.origin.x) <= gate.width / 2 + P.radius + travel &&
    Math.abs(p.z - gate.origin.z) <= gate.depth / 2 + P.radius + travel &&
    Math.abs(p.y - (gate.face - gate.gravity * P.halfHeight)) <= vertical
}

/** Validate an untrusted, unwrapped v1 recording. No imported times or splits enter the PB. */
export function importGhost(value: string, course: Course) {
  if (typeof value !== 'string' || value.length > MAX_GHOST_LENGTH + 16) throw Error('Invalid size')
  const ghost = new GhostPlayback(value.trim())
  const pose = emptyPose(), last = new Vector3()
  const start = course.checkpoints[0]
  let gate = 0, descent = 0
  for (let i = 0; i < ghost.count; i++) {
    ghost.read(i, pose)
    const p = pose.position
    const radius = Math.hypot(p.x, p.z)
    if (radius < 16.98 || radius > 56.02 || p.y < start.face - 16 || p.y > course.finish.face + 22 ||
      Math.abs(pose.pitch) > 1.511 || Math.abs(pose.yaw) > Math.PI + 1e-6) throw Error('Invalid pose')
    if (!i) {
      if (pose.cut || pose.gravity !== start.gravity ||
        Math.hypot(p.x - start.origin.x, p.y - start.face - P.halfHeight, p.z - start.origin.z) > 0.01)
        throw Error('Wrong start')
    } else if (pose.cut) {
      if (!course.checkpoints.some(cp => nearGate(p, cp))) throw Error('Invalid respawn')
    } else if (Math.hypot(p.x - last.x, p.z - last.z) > travel || Math.abs(p.y - last.y) > vertical) {
      throw Error('Invalid displacement')
    }
    if (gate < course.checkpoints.length && nearGate(p, course.checkpoints[gate])) gate++
    descent = last.y - p.y
    last.copy(p)
  }
  // The recorder may stop up to one sample before contact. A runner still
  // rising high above the gate cannot have landed within that interval.
  const remainingDrop = last.y - course.finish.face - P.halfHeight
  const dropLimit = Math.max(P.flipImpulse / SAMPLE_HZ, descent) + P.gravity / SAMPLE_HZ ** 2 + 0.02
  if (gate !== course.checkpoints.length || !nearGate(last, course.finish) || remainingDrop > dropLimit)
    throw Error('Incomplete course')
  return ghost
}

/** Project both runners onto the authored centre line. Height disambiguates
 * stacked laps, but a jump straight up must not count as passing the other runner. */
export class GhostRace {
  private readonly legs: { start: Vector3, dx: number, dy: number, dz: number, length: number, offset: number }[] = []
  private readonly pose = emptyPose()

  constructor(course: Course) {
    let offset = 0
    const points = course.platforms.map(p =>
      new Vector3(p.origin.x, p.face - p.gravity * P.halfHeight, p.origin.z))
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1], end = points[i]
      const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z
      const length = Math.hypot(dx, dz)
      this.legs.push({ start, dx, dy, dz, length, offset })
      offset += length
    }
  }

  private progress(p: Vector3) {
    let distance = Infinity, progress = 0
    for (const { start, dx, dy, dz, length, offset } of this.legs) {
      const x = p.x - start.x, z = p.z - start.z
      const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (length * length)))
      const d = (x - t * dx) ** 2 + (z - t * dz) ** 2 + ((p.y - start.y - t * dy) * 0.55) ** 2
      if (d < distance) {
        distance = d
        progress = offset + length * t
      }
    }
    return progress
  }

  /** Signed metres ahead, with a small dead zone for 20 Hz sampling and centimetre rounding. */
  lead(player: Vector3, time: number, ghost: GhostPlayback) {
    const difference = this.progress(player) - this.progress(ghost.at(time, this.pose).position)
    return Math.abs(difference) < 0.25 ? 0 : difference
  }
}
