import { describe, expect, it } from 'vitest'
import { driveCourse } from '../../scripts/driveCourse'
import { SaveSystem } from '../core/SaveSystem'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { GhostPlayback, MAX_GHOST_LENGTH } from './Ghost'
import { GhostRace, importGhost } from './GhostRace'
import { PHYSICS } from './PlayerController'

const course = new ProceduralCourseGenerator().generate()
const pb = driveCourse(12)
const chase = driveCourse(12, 72)

describe('Speedrun ghost exchange', () => {
  it('imports unmodified PB strings, including runs with respawn cuts', () => {
    for (const { ghost, times } of [pb, chase, driveCourse(4, 0, 0, true), driveCourse(20)]) {
      const replay = importGhost('  ' + ghost + '\n', course)
      expect(replay.count).toBe(Math.floor(times.time * 20) + 1)
      expect(replay.at(2.38)).toEqual(new GhostPlayback(ghost).at(2.38))
    }
  })

  it('rejects invalid base64, extra bytes, overflow, unplayed and truncated routes', () => {
    for (const value of ['', ' \t ', '???', 'AA=', 'a'.repeat(MAX_GHOST_LENGTH + 20), 'A'.repeat(44),
      btoa(atob(pb.ghost) + 'x'), btoa(atob(pb.ghost).slice(0, -110)), pb.ghost.slice(4), pb.ghost + '='])
      expect(() => importGhost(value, course)).toThrow()
  })

  it('rejects impossible angles, flags, starts, respawns and unexplained jumps', () => {
    const change = (i: number, value: number) => {
      const raw = atob(pb.ghost)
      return btoa(raw.slice(0, i) + String.fromCharCode(value) + raw.slice(i + 1))
    }
    for (const code of [change(10, 4), change(0, 23), change(10, 1), change(9, 100),
      change(11 * 20 + 10, 2), change(11 * 20 + 3, 5), change(11 * 20 + 1, 120)])
      expect(() => importGhost(code, course)).toThrow()
  })

  it('never promotes a guest to PB, keeps a valid guest on failed import and removes it on demand', () => {
    const data = new Map<string, string>()
    const store = { getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => data.delete(key) }
    const save = new SaveSystem(store)
    save.submit(chase.times, chase.ghost)
    const snapshot = new Map(data)
    save.raceGuest(pb.ghost, course)
    const guest = save.opponent
    expect(guest).not.toBe(save.playback)
    expect(save.racingGuest).toBe(true)
    expect(() => save.raceGuest('Bad', course)).toThrow()
    expect(save.opponent).toBe(guest)
    expect(data).toEqual(snapshot)
    expect(save.best?.ghost).toBe(chase.ghost)
    const fresh = new SaveSystem(store)
    expect(fresh.opponent).toBe(fresh.playback)
    expect(fresh.racingGuest).toBe(false)
    save.settings.ghost = false
    expect(save.opponent).toBeNull()
    save.settings.ghost = true
    save.removeGuest()
    expect(save.opponent).toBe(save.playback)
    expect(save.board.speedrun).toEqual([chase.times.time])
  })
})

describe('Live pace against the ghost', () => {
  it('shows a lead and a deficit before the first split and while inverted, with a neutral dead zone', () => {
    const gap = new GhostRace(course)
    const fast = new GhostPlayback(pb.ghost), slow = new GhostPlayback(chase.ghost)
    for (const time of [0.6, 2, 5, 12, 21, 33, 55, 74, 81]) {
      const a = fast.at(time).position, b = slow.at(time).position
      expect(gap.lead(a, time, fast)).toBe(0)
      expect(gap.lead(b, time, fast)).toBeLessThan(0)
      expect(gap.lead(a, time, slow)).toBeGreaterThan(0)
    }
    const start = course.platforms[0].origin.clone()
    start.y = course.platforms[0].face + PHYSICS.halfHeight + 1.8
    expect(gap.lead(start, 0, fast)).toBe(0)
  })
})
