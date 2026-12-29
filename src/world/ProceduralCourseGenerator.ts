import { Vector3 } from 'three'
import { EnergyRing, Platform, type Maneuver, type Surface } from '../gameplay/PlatformBehaviors'
import type { Gravity } from '../gameplay/GravitySystem'
import { PHYSICS } from '../gameplay/PlayerController'

export const SECTORS = ['INITIATION', 'INVERSION', 'MOMENTUM', 'FRACTURE', 'APEX'] as const
export const COURSE_VERSION = 1

export interface Course {
  platforms: Platform[]
  rings: EnergyRing[]
  checkpoints: Platform[]
  finish: Platform
}

interface Leg {
  action: Maneuver
  rise: number
  length: number
  width: number
  kind: Surface
  ring?: boolean
}

const jump = (rise = 0.65, length = 10.8, width = 7.2, kind: Surface = 'stone'): Leg =>
  ({ action: 'jump', rise, length, width, kind })
const cp = (length = 11.6) => jump(0.65, length, 9, 'checkpoint')
const up = (ring = false, rise = 12.2): Leg =>
  ({ action: 'flip', rise, length: 10.1, width: 8.6, kind: 'stone', ring })
const down = (kind: Surface = 'stone'): Leg =>
  ({ action: 'flip', rise: -8.4, length: 9.45, width: 8.5, kind })
const dash = (ring = false, kind: Surface = 'stone', length = 17): Leg =>
  ({ action: 'dash', rise: 0.45, length, width: 7.8, kind, ring })
const bounce = (ring = false, kind: Surface = 'stone'): Leg =>
  ({ action: 'bounce', rise: 5.65, length: 10.6, width: 8.3, kind, ring })
const cancel = (ring = false, rise = 6.4): Leg =>
  ({ action: 'cancel', rise, length: 12.7, width: 8.5, kind: 'stone', ring })
const move = () => jump(0.65, 10.15, 5.8, 'moving')
const crack = () => jump(0.7, 10.35, 6.8, 'crumble')
const pad = () => jump(0.4, 10.5, 7.25, 'boost')

// Each leg describes the intended landing face relative to the preceding one.
// Checkpoint landings close the previous sector and open the next one.
const ROUTE: Leg[][] = [
  [
    { action: 'start', rise: 0, length: 0, width: 10, kind: 'checkpoint' },
    jump(0.4, 10.4, 8.2), jump(0.8, 10.7, 7.8), jump(1), cp(),
    up(), jump(-0.4, 10.3, 8), down(), cp(),
    jump(1.05), up(), down(), jump(0.8), jump(1.05),
  ],
  [
    cp(), up(true), down(), up(), jump(-0.65, 10.8, 7.4), down('checkpoint'),
    dash(true), jump(0.85), up(true, 13.2), down(), cp(),
    up(), dash(true), down(), up(true), down(),
  ],
  [
    cp(), pad(), bounce(true), move(), jump(1), dash(true, 'checkpoint'),
    move(), pad(), bounce(), dash(true), move(), cp(),
    dash(), pad(), bounce(true), jump(0.8), dash(true),
  ],
  [
    cp(), crack(), crack(), jump(0.9), cp(),
    cancel(true), jump(0.75), crack(), crack(), cp(),
    up(), down('crumble'), jump(), cancel(true, 7.2), cp(),
    crack(), cancel(), jump(1.05),
  ],
  [
    cp(), dash(true), up(true), down('boost'), bounce(), move(), cp(),
    cancel(true), dash(true), crack(), crack(), up(true), down('checkpoint'),
    pad(), bounce(true), dash(true), cancel(true), dash(true, 'finish', 18),
  ],
]

export function heading(from: Platform, to: Platform) {
  return Math.atan2(to.center.x - from.center.x, from.center.z - to.center.z)
}

export function placeRing(a: Platform, b: Platform) {
  const P = PHYSICS
  const fraction = b.action === 'cancel' ? 0.52 : b.action === 'flip' ? 0.53 : 0.54
  const pos = a.origin.clone().lerp(b.origin, fraction)
  const dist = Math.hypot(a.origin.x - b.origin.x, a.origin.z - b.origin.z)
  const t = (dist * fraction - (b.action === 'dash' ? P.dashDistance : b.action === 'bounce' ? -2.7 : 1.65)) / P.runSpeed
  const dir = -a.gravity
  const velocity = b.action === 'flip' || b.action === 'cancel' ? P.flipImpulse : b.action === 'bounce' ? P.bounceVelocity : P.jumpVelocity
  const gravity = b.action === 'flip' || b.action === 'cancel' ? P.gravity : -P.gravity
  pos.y = a.face + dir * (P.halfHeight + velocity * t + gravity * t * t / 2)
  return new EnergyRing(pos, heading(a, b), b.id, b.action === 'flip' || b.action === 'cancel' ? 2.45 : 1.94)
}

export class ProceduralCourseGenerator {
  generate(): Course {
    const platforms: Platform[] = []
    const rings: EnergyRing[] = []
    let angle = 0, radius = 34, face = 0
    let gravity: Gravity = -1
    ROUTE.forEach((legs, sector) => {
      for (const leg of legs) {
        const id = platforms.length
        const nextRadius = 34 + 3.7 * Math.sin(id * 0.44) + 1.2 * Math.sin(id * 0.83)
        // The chord stays exactly the authored length, even when the path bends outwards.
        if (id) angle += Math.acos((radius ** 2 + nextRadius ** 2 - leg.length ** 2) / (2 * radius * nextRadius))
        radius = nextRadius
        if (leg.action === 'flip') gravity = gravity === -1 ? 1 : -1
        face += leg.rise
        const finish = leg.kind === 'finish'
        const width = finish ? 14 : leg.width
        const height = finish ? 3 : leg.kind === 'checkpoint' ? 2.2 : leg.kind === 'crumble' ? 0.92 : 1.46
        const origin = new Vector3(Math.cos(angle) * radius, face + gravity * height / 2, -Math.sin(angle) * radius)
        const p = new Platform(id, origin, width, height, width, leg.kind, gravity, sector, leg.action)
        if (p.kind === 'moving') {
          p.motion = { x: 2.35 * Math.cos(angle), y: 0, z: -2.35 * Math.sin(angle), rate: 1.42 + id % 3 * 0.22 }
        }
        if (leg.ring) rings.push(placeRing(platforms[id - 1], p))
        platforms.push(p)
      }
    })
    return { platforms, rings, checkpoints: platforms.filter(p => p.kind === 'checkpoint'), finish: platforms.at(-1)! }
  }
}
