import { describe, expect, it, vi } from 'vitest'
import { driveCourse } from '../../scripts/driveCourse'
import { SaveSystem } from './SaveSystem'
import { RECORDS_KEY } from './SaveSchema'
import legacy from './fixtures/playtest-v1.json'

const pb = driveCourse(12)
const oldPB = 'invert-zero.run.v1', oldBoard = 'invert-zero.leaderboard.v1'
const preferences = 'invert-zero.settings'
const snapshot = { ...pb.times, ghost: pb.ghost }

function memory() {
  const values = new Map<string, string>()
  return {
    values, getItem: (key: string) => values.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { values.set(key, value) }),
    removeItem: (key: string) => values.delete(key),
  }
}

describe('Versioned records and isolated settings', () => {
  it('migrates the original keys in a single transaction with a complete PB and no telemetry', () => {
    const store = memory()
    store.values.set(oldPB, JSON.stringify(snapshot))
    store.values.set(oldBoard, JSON.stringify({ ...legacy.leaderboard.ranked, ...legacy.session }))
    store.values.set('invert-zero.altitude.endless', '420.375')
    store.values.set('invert-zero.altitude.speedrun', '131.5')
    store.values.set(preferences, '{"volume":0,"headBob":false,"ghost":false,"radio":{"enabled":false}}')
    const save = new SaveSystem(store)
    expect(store.setItem).toHaveBeenCalledOnce()
    const json = store.values.get(RECORDS_KEY)!
    expect(JSON.parse(json)).toEqual({
      version: 2, courseVersion: 1, best: snapshot, leaderboard: legacy.leaderboard.ranked,
      heights: { speedrun: 131.5, endless: 420.375 },
    })
    expect(json).not.toMatch(/fallOuts|modesPlayed|respawns|unranked/)
    expect(save.settings).toMatchObject({ volume: 0, headBob: false, ghost: false, radio: { enabled: false } })
    expect(save.playback?.count).toBe(1698)
    save.saveSettings()
    expect(JSON.parse(store.values.get(preferences)!)).toMatchObject({ version: 2, volume: 0, ghost: false })
    expect(new SaveSystem(store).board.speedrun).toEqual(legacy.leaderboard.ranked.speedrun)
    expect(store.setItem).toHaveBeenCalledTimes(2)
    expect(save.clearBest()).toBe(true)
    const fresh = new SaveSystem(store)
    expect(fresh.best).toBeNull()
    expect(fresh.board.speedrun).toEqual([])
    expect(fresh.heights.endless).toBe(420.375)
    expect(fresh.board.bestDaily(20261227)).toBe(287.6)
    expect(store.getItem(oldPB)).toBeNull()
    expect(JSON.parse(store.values.get(oldBoard)!).speedrun).toEqual([])
  })

  it('respects future formats and never overwrites unreadable data', () => {
    for (const raw of ['{', '{"version":3}', '{"version":2,"courseVersion":99}']) {
      const store = memory(), issue = vi.fn()
      store.values.set(RECORDS_KEY, raw)
      store.values.set(preferences, '{"version":9,"fov":109}')
      store.values.set(oldPB, JSON.stringify(snapshot))
      const save = new SaveSystem(store, issue)
      expect(save.best).toEqual(snapshot)
      expect(save.settings.fov).toBe(87)
      expect(save.saveSettings()).toBe(false)
      expect(save.clearBest()).toBe(false)
      expect(store.setItem).not.toHaveBeenCalled()
      expect(store.getItem(RECORDS_KEY)).toBe(raw)
      expect(store.getItem(oldPB)).toBe(JSON.stringify(snapshot))
      expect(issue).toHaveBeenCalledWith('version', preferences)
    }
  })

  it('isolates malformed JSON and preserves valid splits if the old recording is damaged', () => {
    const store = memory(), issue = vi.fn()
    store.values.set(preferences, '{secret')
    store.values.set(oldPB, JSON.stringify({ ...pb.times, ghost: 'bad' }))
    const save = new SaveSystem(store, issue)
    expect(save.best).toEqual({ ...pb.times, ghost: '' })
    expect(save.board.speedrun).toEqual([pb.times.time])
    expect(save.playback).toBeNull()
    expect(issue).toHaveBeenCalledWith('parse', preferences)
    expect(issue).toHaveBeenCalledWith('schema', oldPB)
    expect(JSON.stringify(issue.mock.calls)).not.toContain('secret')
  })

  it('falls back to a compact atomic save on quota and keeps the full recording in memory', () => {
    const store = memory(), issue = vi.fn()
    store.setItem.mockImplementation((key, value) => {
      if (value.length > 1024) throw new DOMException('Full', 'QuotaExceededError')
      store.values.set(key, value)
    })
    const save = new SaveSystem(store, issue)
    expect(save.submit(pb.times, pb.ghost)).toBe(true)
    expect(save.best).toEqual(snapshot)
    expect(save.saved).toBe(false)
    expect(save.recordsSaved).toBe(true)
    expect(store.setItem).toHaveBeenCalledTimes(2)
    expect(issue).toHaveBeenCalledWith('quota', RECORDS_KEY)
    const fresh = new SaveSystem(store)
    expect(fresh.best).toEqual({ ...pb.times, ghost: '' })
    expect(fresh.board.speedrun).toEqual([pb.times.time])
  })

  it('leaves the previous transaction untouched if both writes fail and reports once per cause', () => {
    const store = memory(), issue = vi.fn()
    const save = new SaveSystem(store, issue)
    save.board.climb('daily', { seed: 20261227 }, 140)
    const before = store.getItem(RECORDS_KEY)
    store.setItem.mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError') })
    save.submit(pb.times, pb.ghost)
    expect(save.recordsSaved).toBe(false)
    expect(save.board.speedrun).toEqual([pb.times.time])
    expect(save.best).toEqual(snapshot)
    expect(issue).toHaveBeenCalledOnce()
    expect(store.getItem(RECORDS_KEY)).toBe(before)
    expect(new SaveSystem(store).best).toBeNull()
  })

  it('does not evict an existing ghost for altitude, accepts only finite ordered splits and ignores invalid writes', () => {
    const store = memory()
    const save = new SaveSystem(store)
    save.submit(pb.times, pb.ghost)
    const before = store.getItem(RECORDS_KEY)
    for (const split of [NaN, Infinity, -1, 0, 4, 7]) {
      expect(save.submit({ time: 6, splits: [1, 2, 3, 4, split] }, '')).toBe(false)
    }
    expect(store.setItem).toHaveBeenCalledOnce()
    store.setItem.mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError') })
    save.recordAltitude('endless', 501)
    expect(store.setItem).toHaveBeenCalledTimes(2)
    expect(store.getItem(RECORDS_KEY)).toBe(before)
    expect(new SaveSystem(store).best).toEqual(snapshot)
  })

  it('does not downgrade a PB on access errors or shadow an unreadable legacy key', () => {
    const store = memory()
    const save = new SaveSystem(store)
    store.setItem.mockImplementationOnce(() => { throw new DOMException('Denied', 'SecurityError') })
    save.submit(pb.times, pb.ghost)
    expect(store.setItem).toHaveBeenCalledOnce()
    expect(save.recordsSaved).toBe(false)
    save.recordAltitude('speedrun', 131.5)
    expect(new SaveSystem(store).best).toEqual(snapshot)
    const partial = memory()
    partial.values.set(oldBoard, JSON.stringify(legacy.leaderboard.ranked))
    const isolated = new SaveSystem({ ...partial, getItem: key => {
      if (key === oldPB) throw Error('Read failed')
      return partial.getItem(key)
    } })
    expect(isolated.board.speedrun).toEqual(legacy.leaderboard.ranked.speedrun)
    isolated.recordAltitude('speedrun', 10)
    expect(isolated.recordsSaved).toBe(false)
    expect(partial.setItem).not.toHaveBeenCalled()
  })
})
