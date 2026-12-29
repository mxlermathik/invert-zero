import { Vector3 } from 'three'
import { Platform, type EnergyRing, type Maneuver, type Surface } from '../gameplay/PlatformBehaviors'
import { placeRing, SECTORS } from './ProceduralCourseGenerator'
import { randomSource } from '../core/Random'

export const ARCHETYPES = [
  'FLIP_SLALOM', 'RING_CHAIN', 'MOVING_BRIDGE', 'BOUNCE_CHIMNEY', 'FRACTURE_STAIRS', 'APEX_SPIRAL',
  'MOVING_FRACTURE', 'BOOST_CHICANE',
] as const
export type Archetype = typeof ARCHETYPES[number]

export interface EndlessChunk {
  sector: number
  type: Archetype
  entry: Platform
  route: Platform[]
  bypass: Platform[]
  rings: EnergyRing[]
  exit: Platform
  accent: number
}

const hues: Record<Archetype, number[]> = {
  FLIP_SLALOM: [0xff85c4, 0xcb8fff],
  RING_CHAIN: [0x528eff, 0x7dbaff],
  MOVING_BRIDGE: [0x4af9d3, 0x9cffec],
  BOUNCE_CHIMNEY: [0xffaa44, 0xffdf83],
  FRACTURE_STAIRS: [0xff694c, 0xff9982],
  APEX_SPIRAL: [0xd3c0ff, 0x95acff],
  MOVING_FRACTURE: [0xff567b, 0xff807e],
  BOOST_CHICANE: [0xf8ed60, 0xffba57],
}

interface Step {
  radius?: number
  width?: number
  rise?: number
  ring?: boolean
  height?: number
  drift?: number
}

/** Entry and exit are the same object on both sides of each sector boundary.
 * Only the new landings belong to this chunk. The optional bypass includes
 * both junctions so guidance can follow either lane back to the main route. */
export class EndlessGenerator {
  private random: () => number
  private bag: Archetype[] = []
  private previous?: Archetype
  private sector = SECTORS.length as number

  constructor(readonly seed: number) {
    this.random = randomSource(seed)
  }

  private draw() {
    if (!this.bag.length) this.bag = [...ARCHETYPES]
    const choices = this.bag.filter(type => type !== this.previous)
    const type = choices[Math.floor(this.random() * choices.length)]
    this.bag.splice(this.bag.indexOf(type), 1)
    this.previous = type
    return type
  }

  next(entry: Platform): EndlessChunk {
    const type = this.draw(), sector = this.sector++
    const route: Platform[] = [], bypass: Platform[] = [], rings: EnergyRing[] = []
    const range = (lo: number, hi: number) => lo + this.random() * (hi - lo)
    const chance = () => this.random() < 0.5
    const accent = hues[type][chance() ? 0 : 1]
    const difficulty = 1 - Math.exp(-Math.max(0, entry.face - 130) / 420)
    const side = chance() ? 1 : -1
    let angle = Math.atan2(-entry.origin.z, entry.origin.x)
    let radius = Math.hypot(entry.origin.x, entry.origin.z)
    let from = entry, id = entry.id

    const make = (a: number, r: number, face: number, width: number, height: number,
      kind: Surface, gravity: -1 | 1, action: Maneuver) => {
      const pos = new Vector3(Math.cos(a) * r, face + gravity * height / 2, -Math.sin(a) * r)
      return new Platform(++id, pos, width, height, width, kind, gravity, sector, action)
    }

    // Work in chords, keeping the flight distance independent of the radial
    // weave. Leave room for the full travel of both axis-aligned landing pads.
    const add = (action: Exclude<Maneuver, 'start'>, kind: Surface, opts: Step = {}) => {
      const flip = action === 'flip', down = flip && from.gravity === 1
      const moving = kind === 'moving' || !!opts.drift, gate = kind === 'checkpoint'
      const nextRadius = opts.radius ?? range(32, 36)
      const gravity = flip ? (down ? -1 : 1) : from.gravity
      const rise = opts.rise ?? (flip ? (down ? -range(8.35, 8.85) : range(12.4, 13.25)) :
        action === 'cancel' ? range(6.05, 6.75) : action === 'bounce' ? range(5.25, 5.85) :
        action === 'dash' ? range(0.35, 0.65) : -gravity * (range(0.44, 0.78) + 0.16 * difficulty))
      const width = opts.width ?? (gate ? 8.4 : (moving ? 6.55 : action === 'jump' ? 7.3 : 8.45)
        + range(-0.2, 0.18) - difficulty * 0.48)
      const height = opts.height ?? (gate ? 2.3 : kind === 'crumble' ? 0.91 : range(1.25, 1.65))
      let length = (flip ? (down ? 9.35 : 9.95) : action === 'cancel' ? 12.65 :
        action === 'dash' ? 16.8 : action === 'bounce' ? 10.85 : moving ? 10 : 10.4)
        + range(-0.2, 0.2) + difficulty * 0.16
      const amplitude = opts.drift ?? (moving ? range(1.25, 1.46) + 0.35 * difficulty : 0)
      const gap = (from.width + width) / 2 + 0.13
      const face = from.face + rise
      let yaw: number, mx: number, mz: number
      for (;;) {
        yaw = angle + Math.acos((radius ** 2 + nextRadius ** 2 - length ** 2) / (2 * radius * nextRadius))
        mx = amplitude * Math.cos(yaw)
        mz = -amplitude * Math.sin(yaw)
        const dx = Math.abs(nextRadius * Math.cos(yaw) - from.origin.x)
        const dz = Math.abs(-nextRadius * Math.sin(yaw) - from.origin.z)
        if (Math.abs(rise) > Math.max(height, from.height) ||
          dx >= gap + Math.abs(mx) + Math.abs(from.motion?.x ?? 0) ||
          dz >= gap + Math.abs(mz) + Math.abs(from.motion?.z ?? 0)) break
        length += 0.1
      }
      angle = yaw
      radius = nextRadius
      const p = make(angle, radius, face, width, height, kind, gravity, action)
      if (moving) p.motion = { x: mx, y: 0, z: mz, rate: range(1.28, 1.58) + 0.44 * difficulty }
      if (opts.ring) rings.push(placeRing(from, p))
      route.push(p)
      from = p
    }

    // A longer first crossing clears the original 14 m wide APEX gate.
    if (entry.kind === 'finish' && type !== 'FLIP_SLALOM' && type !== 'RING_CHAIN')
      add('dash', 'stone', { ring: true, radius: range(32, 34) })

    switch (type) {
      case 'FLIP_SLALOM': {
        const pairs = chance() ? 3 : 4
        const weave = range(2.15, 3.25) * side
        for (let i = 0; i < pairs; i++) {
          add('flip', 'stone', { radius: 34 + weave, ring: i % 2 === 0 })
          if (i === 1 && chance()) add('jump', 'stone', { radius: 34 + weave / 2 })
          add('flip', i === 1 || i === pairs - 1 ? 'checkpoint' : 'stone', { radius: 34 - weave })
        }
        break
      }
      case 'RING_CHAIN': {
        const count = chance() ? 3 : 4
        for (let i = 0; i < count; i++) {
          add('cancel', i === 1 ? 'checkpoint' : 'stone',
            { radius: 34 + side * (i - 1.5) * 1.8, ring: true })
        }
        add('flip', 'stone', { ring: true })
        add('flip', 'checkpoint')
        break
      }
      case 'MOVING_BRIDGE': {
        const center = range(32, 36)
        add('cancel', 'stone', { radius: center, ring: true })
        add('jump', 'moving', { radius: center })
        add('jump', 'checkpoint', { radius: center, height: 6.8, width: 8 })
        add('jump', 'moving', { radius: center + side })
        if (chance()) {
          add('jump', 'stone', { radius: center + side })
          add('jump', 'moving', { radius: center })
        }
        add('cancel', 'checkpoint', { ring: true })
        break
      }
      case 'BOUNCE_CHIMNEY': {
        const pads = chance() ? 3 : 4
        const offset = side * range(1.95, 2.85)
        for (let i = 0; i < pads; i++) {
          add('jump', 'boost', { radius: 34 + offset, rise: 0.45 })
          add('bounce', i === 1 || i === pads - 1 ? 'checkpoint' : 'stone',
            { radius: 34 - offset, ring: i % 2 === 0 })
        }
        break
      }
      case 'FRACTURE_STAIRS': {
        // Three short-lived inside steps or four solid outside steps.
        // Both lanes share a checkpoint and keep their own forward arrows.
        const mid = range(34.85, 35.05)
        add('cancel', 'stone', { radius: mid, ring: true, width: 8 })
        const fork = from, start = angle, sweep = range(1.222, 1.244), rise = range(2.75, 3.52)
        bypass.push(fork)
        for (let i = 0; i < 4; i++) {
          const turn = 0.253 + i * (sweep - 0.506) / 3
          bypass.push(make(start + turn, mid + 5, fork.face + rise * (i + 1) / 5,
            6.67, 1.15, 'stone', -1, 'jump'))
        }
        for (let i = 0; i < 3; i++) {
          const turn = 0.291 + i * (sweep - 0.582) / 2
          route.push(make(start + turn, mid - 5, fork.face + rise * (i + 1) / 4,
            range(6.26, 6.54) - difficulty * 0.2, 0.92, 'crumble', -1, 'jump'))
        }
        angle += sweep
        from = make(angle, mid, fork.face + rise, 8, 2.1, 'checkpoint', -1, 'jump')
        route.push(from)
        bypass.push(from)
        add('cancel', 'crumble', { ring: true })
        add('jump', 'checkpoint')
        break
      }
      case 'APEX_SPIRAL': {
        const outer = range(36, 37.5)
        add('jump', 'stone', { radius: outer })
        add('flip', 'stone', { radius: outer - 2, ring: true })
        add('flip', 'stone', { radius: outer - 4.5 })
        add('cancel', 'checkpoint', { radius: outer - 6, ring: true })
        if (chance()) add('jump', 'stone', { radius: outer - 7 })
        add('cancel', 'stone', { radius: outer - 5 })
        add('dash', 'checkpoint', { radius: outer - 1, width: 9.3, height: 3.6, ring: true })
        break
      }
      case 'MOVING_FRACTURE': {
        // A swaying breakaway, a fixed breakaway, then a flip-cancel to safety.
        const center = range(33, 35)
        add('cancel', 'stone', { radius: center, ring: true })
        for (const turn of [side, -side]) {
          add('jump', 'crumble', { radius: center + turn * 0.7, drift: 1 + 0.24 * difficulty,
            width: 6.4, rise: 0.48 })
          add('jump', 'crumble', { radius: center, width: 6.7, rise: 0.52 })
          add('cancel', 'checkpoint', { radius: center, ring: true })
        }
        break
      }
      case 'BOOST_CHICANE': {
        // A linked bounce onto a second narrow pad, then change lanes via dash.
        const lane = side * range(1.15, 1.75)
        const width = 6.45 - 0.45 * difficulty
        add('jump', 'boost', { radius: 34 + lane, width, rise: 0.4 })
        add('bounce', 'boost', { radius: 34 + lane, width, rise: 4.65, ring: true })
        add('bounce', 'checkpoint', { radius: 34 - lane, rise: 5.1 })
        add('dash', 'boost', { radius: 34 - lane, width, rise: 0.42, ring: true })
        add('bounce', 'stone', { radius: 34 + lane, rise: 5.2 })
        add('cancel', 'checkpoint', { ring: true })
        break
      }
    }
    return { sector, type, entry, route, bypass, rings, exit: from, accent }
  }
}
