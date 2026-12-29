import { describe, expect, it } from 'vitest'
import { STEP } from '../core/Simulation'
import { PHYSICS as P } from '../gameplay/PlayerController'
import { formatDelta } from '../gameplay/SpeedrunTimer'
import { driveClimb, driveCourse } from '../../scripts/driveCourse'
import type { Platform } from '../gameplay/PlatformBehaviors'
import { COURSE_VERSION, ProceduralCourseGenerator, SECTORS } from './ProceduralCourseGenerator'
import { ARCHETYPES, EndlessGenerator } from './EndlessGenerator'

const course = new ProceduralCourseGenerator().generate()

async function digest(text: string) {
  const bytes = new TextEncoder().encode(text)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, n => n.toString(16).padStart(2, '0')).join('')
}

it('preserves the original 01–05 course, ring geometry, motion, checkpoint order and controller constants', async () => {
  // Captured from the authored v1 course before the addition of Endless Climb.
  expect(await digest(JSON.stringify({ COURSE_VERSION, SECTORS, PHYSICS: P, course })))
    .toBe('d8c3f890bace9f7ea93e35d2ab5dc652efe6d9580d252ae38f7d80656982775b')
})

it('keeps the five speedrun splits, deltas and full ghost without any altitude cues', async () => {
  const best = driveCourse(12)
  const chase = driveCourse(12, 72)
  expect(best.times.splits.map(t => Math.round(t / STEP))).toEqual([1678, 3598, 5746, 8026, 10182])
  expect(chase.times.splits.map((t, i) => formatDelta(t - best.times.splits[i])))
    .toEqual(['+0.60s', '+0.60s', '+0.50s', '+0.50s', '+0.50s'])
  expect(best.milestones).toEqual([])
  expect(chase.milestones).toEqual([])
  // Full serialized 20 Hz recording from the same input before milestone feedback.
  expect(await digest(best.ghost))
    .toBe('fd0b6136909cf4b479f4ca6aca9a929a11d5920ccf115b948d9b0debe03ba153')
})

function bounds(a: Platform, b: Platform, phaseA: number, phaseB: number) {
  const x = b.origin.x + phaseB * (b.motion?.x ?? 0) - a.origin.x - phaseA * (a.motion?.x ?? 0)
  const z = b.origin.z + phaseB * (b.motion?.z ?? 0) - a.origin.z - phaseA * (a.motion?.z ?? 0)
  const distance = Math.hypot(x, z)
  // Half-length of the intersection of the centre line with an inset rectangle.
  const span = (p: Platform, margin: number) => distance * Math.min(
    (p.width / 2 - margin) / Math.abs(x), (p.depth / 2 - margin) / Math.abs(z))
  const g = P.gravity
  const rise = (b.face - a.face) * -a.gravity
  const flipTime = (height: number) => (Math.sqrt(P.flipImpulse ** 2 + 2 * g * height) - P.flipImpulse) / g
  let flight = 0, clearance = 0
  if (b.action === 'flip') {
    expect(a.gravity).toBe(-b.gravity)
    expect(rise).toBeGreaterThan(2 * P.halfHeight)
    flight = flipTime(rise - 2 * P.halfHeight)
  } else if (b.action === 'cancel') {
    expect(a.gravity).toBe(-1)
    expect(b.gravity).toBe(-1)
    const t = 0.59
    const apex = P.flipImpulse * t + g * t * t / 2
    expect(apex).toBeGreaterThan(rise)
    flight = t + (Math.sqrt(P.cancelImpulse ** 2 + 2 * g * (apex - rise)) - P.cancelImpulse) / g
    clearance = flipTime(rise)
  } else {
    expect(a.gravity).toBe(b.gravity)
    expect(a.kind === 'boost').toBe(b.action === 'bounce')
    const v = b.action === 'bounce' ? P.bounceVelocity : P.jumpVelocity
    const square = v * v - 2 * g * rise
    expect(square).toBeGreaterThan(0)
    flight = (v + Math.sqrt(square)) / g
    clearance = Math.max(0, (v - Math.sqrt(square)) / g)
  }
  const travel = (t: number) => P.runSpeed * t + (b.action === 'dash' ? P.dashDistance * Math.min(1, t / P.dashDuration) : 0)
  // The upper bound also prevents intersecting the leading wall before clearing its lip.
  const takeoff = span(a, P.radius)
  const landing = span(b, P.radius + 0.15)
  const runup = P.runSpeed ** 2 / (2 * P.groundAcceleration)
  const low = Math.max(-takeoff + runup, distance - landing - travel(flight))
  const high = Math.min(takeoff, distance + landing - travel(flight),
    clearance > 0 ? distance - span(b, -P.radius) - travel(clearance) : Infinity)
  return high - low
}

describe('Ballistic reachability with real jump, dash and inversion constants', () => {
  for (const [sector, name] of SECTORS.entries()) {
    const targets = course.platforms.filter(b => b.id > 0 && b.sector === sector)
    describe(name, () => {
      for (const b of targets) {
        const a = course.platforms[b.id - 1]
        it(a.id + ' → ' + b.id + ' (' + b.action + ')', () => {
          for (const phaseA of a.motion ? [-1, -0.5, 0, 0.5, 1] : [0]) {
            for (const phaseB of b.motion ? [-1, -0.5, 0, 0.5, 1] : [0]) {
              expect(bounds(a, b, phaseA, phaseB)).toBeGreaterThan(2 * STEP * P.runSpeed)
            }
          }
        })
      }
    })
  }
})

it('produces the same course, with no overlapping solids or hidden sector transitions', () => {
  expect(new ProceduralCourseGenerator().generate()).toEqual(course)
  expect(new Set(course.checkpoints.map(p => p.sector)).size).toBe(5)
  for (const a of course.platforms) {
    for (const b of course.platforms.slice(a.id + 1)) {
      if (a.bottom >= b.top || a.top <= b.bottom) continue
      // The signed separations are linear functions of the oscillation phase.
      // Test their intersection over the entire interval, including between ticks.
      let first = -1, last = 1
      for (const axis of ['x', 'z'] as const) {
        const dist = a.origin[axis] - b.origin[axis]
        const speed = (a.motion?.[axis] ?? 0) - (b.motion?.[axis] ?? 0)
        const size = axis === 'x' ? (a.width + b.width) / 2 : (a.depth + b.depth) / 2
        if (speed === 0) {
          if (Math.abs(dist) >= size) first = 2
        } else {
          const begin = (-size - dist) / speed, end = (size - dist) / speed
          first = Math.max(first, Math.min(begin, end))
          last = Math.min(last, Math.max(begin, end))
        }
      }
      expect(first >= last, 'intersecting platforms ' + a.id + ' and ' + b.id).toBe(true)
    }
  }
})

// Constructive witnesses. Vary timing, the phase of the moving platforms and
// the rate at which a human can change direction. Physics stays at 120 Hz.
it.each([
  [1, 0, 0], [2, 0, 0], [4, 20, -0.5], [6, 60, 1], [6, 190, -1.25],
  [6, 250, 1], [6, 375, -0.8], [8, 0, 0], [12, 0, 0], [20, 0, 0],
])('finishes every leg with commands every %i ticks, delay %i, offset %f', (ticks, delay, offset) => {
  const { times, frames, rings } = driveCourse(ticks, delay, offset)
  expect(new Set(frames.map(f => f.id)).size).toBe(course.platforms.length - 1)
  expect(times.splits).toHaveLength(5)
  expect(rings).toBe(course.rings.length)
})

it('can leave every activated checkpoint at rest after a manual respawn and still finish', () => {
  const { times, recoveries } = driveCourse(4, 0, 0, true)
  expect(recoveries).toBe(course.checkpoints.length - 1)
  expect(times.splits).toHaveLength(5)
})

describe('Endless connections including the APEX gate and both fracture lanes', () => {
  it.each([[1420, 'MOVING_FRACTURE'], [1770, 'BOOST_CHICANE']] as const)(
    'can start sector 06 with seed %i and traverse %s at all five motion phases', (seed, type) => {
      const first = new EndlessGenerator(seed).next(course.finish)
      expect(first.type).toBe(type)
      if (type === 'MOVING_FRACTURE') {
        expect(first.route.filter(p => p.kind === 'crumble' && p.motion)).toHaveLength(2)
      } else {
        expect(first.route.filter(p => p.kind === 'boost' && p.width < 6.5)).toHaveLength(3)
        expect(first.route.some(p => p.kind === 'boost' && p.action === 'bounce')).toBe(true)
      }
      let a = first.entry
      for (const b of first.route) {
        for (const x of a.motion ? [-1, -0.5, 0, 0.5, 1] : [0]) {
          for (const z of b.motion ? [-1, -0.5, 0, 0.5, 1] : [0]) {
            expect(bounds(a, b, x, z)).toBeGreaterThan(2 * STEP * P.runSpeed)
          }
        }
        a = b
      }
      expect(driveClimb(seed, 1, 6, false, true).run.checkpoints.sector).toBe(6)
    })

  it('replays a seed exactly and changes the geometry with a different seed', () => {
    const sequence = (seed: number) => {
      const generator = new EndlessGenerator(seed)
      let entry = course.finish
      return Array.from({ length: 12 }, () => {
        const chunk = generator.next(entry)
        entry = chunk.exit
        return chunk
      })
    }
    expect(sequence(42)).toEqual(sequence(42))
    expect(sequence(42)).not.toEqual(sequence(43))
  })

  it.each([0, 1, 2026, 1138, 7654321, 0xffffffff, 20261227, 20270101])('keeps clear takeoff and landing windows for seed %i', seed => {
    const generator = new EndlessGenerator(seed)
    let entry = course.finish, previous = ''
    const bag = new Set<string>()
    const history = course.platforms.slice(-36)
    for (let i = 0; i < 72; i++) {
      const chunk = generator.next(entry)
      const { route, bypass, exit, type } = chunk
      expect(chunk.sector).toBe(SECTORS.length + i)
      expect(type).not.toBe(previous)
      bag.add(type)
      if ((i + 1) % ARCHETYPES.length === 0) {
        expect(bag).toEqual(new Set(ARCHETYPES))
        bag.clear()
      }
      expect(exit.kind).toBe('checkpoint')
      expect(exit.gravity).toBe(-1)
      expect(exit.face).toBeGreaterThan(entry.face)
      if (type === 'FRACTURE_STAIRS') {
        expect(route).toContain(bypass[0])
        expect(route).toContain(bypass.at(-1))
        expect(bypass.slice(1, -1).every(p => p.kind === 'stone')).toBe(true)
      }
      for (const path of [[entry, ...route], bypass]) {
        for (let j = 1; j < path.length; j++) {
          const a = path[j - 1], b = path[j]
          for (const x of a.motion ? [-1, -0.5, 0, 0.5, 1] : [0]) {
            for (const z of b.motion ? [-1, -0.5, 0, 0.5, 1] : [0]) {
              expect(bounds(a, b, x, z), type + ' → ' + b.id).toBeGreaterThan(2 * STEP * P.runSpeed)
            }
          }
        }
      }
      for (const p of [...route, ...bypass.slice(1, -1)]) {
        // Independent phases: even the bounding boxes swept out by each
        // moving platform must stay disjoint from all nearby solid volumes.
        for (const q of history) {
          if (p.bottom >= q.top || p.top <= q.bottom) continue
          const clear = (axis: 'x' | 'z') => Math.abs(p.origin[axis] - q.origin[axis]) >=
            (p.width + q.width) / 2 + Math.abs(p.motion?.[axis] ?? 0) + Math.abs(q.motion?.[axis] ?? 0)
          expect(clear('x') || clear('z'), p.id + ' intersects ' + q.id).toBe(true)
        }
        history.push(p)
      }
      history.splice(0, history.length - 36)
      previous = type
      entry = exit
    }
  })

  it.each([[0, false], [42, true], [2026, false], [94811, true]] as const)(
    'climbs with real input beyond the cleanup window (seed %i, bypass %s)', (seed, bypass) => {
      const { run, milestones } = driveClimb(seed, 24, 6, bypass, bypass)
      expect(run.result).toBeNull()
      expect(run.checkpoints.sector).toBe(29)
      expect(run.altitude).toBeGreaterThan(450)
      expect(milestones).toEqual(Array.from({ length: Math.floor(run.peak / 100) }, (_, i) => (i + 1) * 100))
      expect(run.climb!.chunks).toHaveLength(4)
      expect(run.platforms.length).toBeLessThan(50)
      expect(run.platforms).not.toContain(run.course.finish)
      expect(run.platforms).toContain(run.checkpoints.active)
      expect(run.rings.every(r => r.target > run.climb!.chunks[0].entry.id)).toBe(true)
      expect(run.timer.splits).toHaveLength(0)
      expect(run.recorder.count).toBe(0)
      run.respawn()
      expect(run.player.support).toBe(run.checkpoints.active)
      expect(run.checkpoints.target).toBe(run.climb!.current!.route[0])
    })
})
