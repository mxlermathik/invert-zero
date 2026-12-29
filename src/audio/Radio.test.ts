import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { Ducker, footMaterial, internalSource, radioSettings, STATIONS } from './RadioState'
import { Transport, hz } from './Sequencer'
import { safetyCurve } from './Mixer'
import { SaveSystem } from '../core/SaveSystem'
import type { GameEvent } from '../core/EventBus'
import { NEUTRAL } from '../core/Simulation'
import { Platform } from '../gameplay/PlatformBehaviors'
import { PlayerController } from '../gameplay/PlayerController'

describe('Radio state and storage', () => {
  it('only routes one internal source and silences both on external selections', () => {
    const defaults = radioSettings()
    expect(internalSource(defaults)).toBe('drift')
    for (const { id } of STATIONS) expect(internalSource({ ...defaults, station: id })).toBe(id)
    expect(internalSource({ ...defaults, source: 'local' })).toBe('local')
    for (const source of ['spotify', 'youtube'] as const) expect(internalSource({ ...defaults, source })).toBeNull()
    for (const source of ['synth', 'local', 'spotify', 'youtube'] as const)
      expect(internalSource({ ...defaults, enabled: false, source })).toBeNull()
  })

  it('migrates existing controls, persists volume and isolates settings across instances', () => {
    let value = '{"sensitivity":1.25,"headBob":false,"volume":0.74}'
    const storage = {
      getItem: (key: string) => key.endsWith('settings') ? value : null,
      setItem: (_key: string, v: string) => { value = v },
      removeItem() {},
    }
    const save = new SaveSystem(storage)
    expect(save.settings).toMatchObject({ scene: 'neon', sensitivity: 1.25, headBob: false, volume: 0.74 })
    save.settings.scene = 'solar'
    save.settings.radio.station = 'pulse'
    save.settings.radio.source = 'youtube'
    save.settings.radio.enabled = false
    save.settings.radio.volume = 0.31
    save.saveSettings()
    expect(new SaveSystem(storage).settings).toEqual(save.settings)
    value = '{"radio":{"source":"https://unknown","station":"missing","enabled":5,"volume":4},"scene":17}'
    expect(new SaveSystem(storage).settings).toMatchObject({ scene: 'neon', radio: { ...radioSettings(), volume: 1 } })
    value = '{'
    expect(new SaveSystem(storage).settings.radio).toEqual(radioSettings())
  })
})

describe('Ducking and master ceiling', () => {
  it('holds the most prominent cue through overlapping pickups and schedules a smooth recovery', () => {
    const events: number[][] = []
    const automation = {
      cancelScheduledValues(time: number) {
        while (events.length && events.at(-1)![1] >= time) events.pop()
        return this as unknown as AudioParam
      },
      setTargetAtTime(target: number, when: number, constant: number) {
        events.push([target, when, constant])
        return this as unknown as AudioParam
      },
    }
    const duck = new Ducker(automation)
    duck.trigger('step', 0)
    expect(events).toHaveLength(0)
    duck.trigger('bounce', 0)
    expect(events[0][0]).toBeLessThan(0.5)
    expect(events[1][0]).toBe(1)
    duck.trigger('checkpoint', 1)
    duck.trigger('ring', 1.1)
    expect(events.at(-2)![0]).toBe(0.32)
    expect(events.at(-1)).toEqual([1, 1.38, 0.25])
    duck.trigger('finish', 2)
    duck.trigger('bounce', 2.2)
    expect(events.at(-2)![0]).toBe(0.2)
    expect(events.at(-1)).toEqual([1, 3.65, 0.52])
    expect(events.every(([, , seconds]) => seconds > 0)).toBe(true)
  })

  it('has a linear center, symmetric monotone knee and reserve above its maximum', () => {
    const curve = safetyCurve()
    expect(curve[2048]).toBe(0)
    expect(curve[1024]).toBe(-0.5)
    expect(curve[3072]).toBe(0.5)
    expect(curve[0]).toBe(-curve.at(-1)!)
    expect(curve.every((x, i) => Math.abs(x) < 0.94 && (i === 0 || x >= curve[i - 1]))).toBe(true)
  })
})

describe('Web Audio transport', () => {
  it('tunes to A440', () => {
    expect(hz(69)).toBe(440)
    expect(hz(57)).toBe(220)
  })
  for (const { id, bpm } of STATIONS) {
    it('schedules ' + id + ' identically with irregular wakeups and with one offline render', () => {
      const expected: number[][] = [], actual: number[][] = []
      const end = 16 * 60 / bpm
      const clock = new Transport(id, 0)
      clock.fill(0, end, (...args) => expected.push(args))
      expect(expected).toHaveLength(64)
      const live = new Transport(id, 0)
      for (let t = 0; t < end; t += 0.03 + 0.08 * Math.abs(Math.cos(t * 3))) {
        live.fill(t, Math.min(end, t + 0.24), (...args) => actual.push(args))
      }
      expect(actual).toEqual(expected)
      expect(actual[16]).toEqual([60 * 4 / bpm, 1, 0])
      const resumed: number[] = []
      live.fill(1200, 1200.24, time => resumed.push(time))
      expect(resumed.length).toBeLessThan(4)
      expect(resumed.every(t => t >= 1200 && t < 1200.24)).toBe(true)
    })
  }
})

describe('Footstep dispatch', () => {
  it('keeps task-specific materials on both sides of environmental decks', () => {
    expect(footMaterial('neon', 'stone')).toBe('concrete')
    expect(footMaterial('park', 'checkpoint')).toBe('grass')
    expect(footMaterial('solar', 'stone')).toBe('metal')
    for (const scene of ['neon', 'park', 'solar'] as const) {
      expect(footMaterial(scene, 'boost')).toBe('metal')
      expect(footMaterial(scene, 'moving')).toBe('metal')
      expect(footMaterial(scene, 'crumble')).toBe('glass')
    }
  })
  it('propagates physical surface and speed at contact rather than inferring the next platform', () => {
    const platform = new Platform(1, new Vector3(), 22, 1, 22, 'crumble')
    const p = new PlayerController()
    const events: GameEvent[] = []
    p.bus.on(e => events.push(e))
    p.spawn(platform, 0)
    p.support = null
    p.position.y += 1
    for (let i = 0; i < 93; i++) p.tick({ ...NEUTRAL, forward: 1 }, [platform])
    expect(events.find(e => e.type === 'land')).toMatchObject({ surface: 'crumble' })
    expect(events.find(e => e.type === 'step')).toMatchObject({ surface: 'crumble', amount: 1 })
  })
})
