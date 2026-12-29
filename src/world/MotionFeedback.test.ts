import { describe, expect, it } from 'vitest'
import { SaveSystem } from '../core/SaveSystem'
import { DEFAULTS } from '../core/Settings'
import type { Cue } from '../core/EventBus'
import { MotionFeedback } from './MotionFeedback'

const pos = { x: 1, y: 1, z: 1 }
const event = (type: Cue, amount = 1) => ({ type, ...pos, amount })

describe('Camera and HUD impulses', () => {
  it('scales shake, dip and the quadratic ring flash independently, including while paused', () => {
    const motion = new MotionFeedback()
    motion.cue(event('bounce'), DEFAULTS, pos)
    motion.cue(event('ring'), DEFAULTS, pos)
    motion.advance(0.055, 22, DEFAULTS)
    const { shake, dip, flash, ring, fov, lines } = motion
    expect(ring).toBeCloseTo(0.75 ** 2)
    motion.advance(0, 22, { ...DEFAULTS, shakeStrength: 0.37, ringBrightness: 0.2 })
    expect(motion.shake).toBeCloseTo(shake * 0.37)
    expect(motion.dip).toBeCloseTo(dip * 0.37)
    expect(motion.ring).toBeCloseTo(ring * 0.2)
    motion.advance(0, 22, { ...DEFAULTS, shakeStrength: 0 })
    expect(motion).toMatchObject({ shake: 0, dip: 0, ring, flash, fov, lines })
    motion.advance(0, 22, { ...DEFAULTS, ringBrightness: 0 })
    expect(motion).toMatchObject({ shake: 0, dip: 0, ring: 0, flash, fov, lines })
    motion.advance(0, 22, DEFAULTS)
    expect(motion.ring).toBe(0)
  })

  it('defaults old intensities to full, respects old switches, clamps values and saves zero', () => {
    let data = '{"screenShake":false,"flashes":false}'
    const store = { getItem: (key: string) => key === 'invert-zero.settings' ? data : null,
      setItem: (_: string, value: string) => { data = value }, removeItem() {} }
    expect(new SaveSystem(store).settings).toMatchObject({
      screenShake: false, flashes: false, shakeStrength: 1, ringBrightness: 1,
    })
    data = '{"shakeStrength":-1,"ringBrightness":9}'
    const save = new SaveSystem(store)
    expect(save.settings).toMatchObject({ shakeStrength: 0, ringBrightness: 1 })
    save.settings.shakeStrength = 0.42
    save.settings.ringBrightness = 0
    save.saveSettings()
    expect(new SaveSystem(store).settings).toMatchObject({ shakeStrength: 0.42, ringBrightness: 0 })
    data = '{"shakeStrength":"bad","ringBrightness":null}'
    expect(new SaveSystem(store).settings).toMatchObject({ shakeStrength: 1, ringBrightness: 1 })
  })

  it('distinguishes hard landings from footsteps and attenuates distant breaks', () => {
    const motion = new MotionFeedback()
    motion.cue(event('land', 0.55), DEFAULTS, pos)
    motion.cue(event('break'), DEFAULTS, { ...pos, y: 31 })
    motion.advance(1 / 60, 0, DEFAULTS)
    expect(motion.shake).toBe(0)
    for (const type of ['land', 'bounce', 'break'] as const) {
      motion.reset()
      motion.cue(event(type), DEFAULTS, pos)
      motion.advance(1 / 60, 0, DEFAULTS)
      expect(Math.abs(motion.shake)).toBeGreaterThan(0.001)
      expect(Math.abs(motion.shake)).toBeLessThan(0.014)
      motion.advance(0.4, 0, DEFAULTS)
      expect(Math.abs(motion.shake)).toBeLessThan(0.0001)
    }
  })

  it('adds short dash and ring impulses and sustains a bounded kick at speed', () => {
    const motion = new MotionFeedback()
    motion.advance(0.2, 10.5, DEFAULTS)
    expect(motion.fov).toBe(0)
    motion.cue(event('dash'), DEFAULTS, pos)
    motion.advance(1 / 60, 0, DEFAULTS)
    expect(motion.fov).toBeGreaterThan(1)
    expect(motion.lines).toBeGreaterThan(0.5)
    motion.cue(event('ring'), DEFAULTS, pos)
    motion.advance(0.05, 54, DEFAULTS)
    expect(motion.ring).toBeGreaterThan(0)
    const frozen = { ...motion }
    motion.advance(0, 0, DEFAULTS)
    expect(motion).toMatchObject(frozen)
    motion.advance(0.2, 54, DEFAULTS)
    expect(motion.ring).toBe(0)
    expect(motion.fov).toBeGreaterThan(5)
    expect(motion.fov).toBeLessThanOrEqual(12)
    motion.reset()
    expect(motion).toEqual(new MotionFeedback())
  })

  it('migrates existing settings and independently disables all three effects, including residual movement', () => {
    const data = new Map([['invert-zero.settings', '{"headBob":false,"screenShake":"no"}']])
    const store = { getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: () => {} }
    const save = new SaveSystem(store)
    expect(save.settings).toMatchObject({ headBob: false, screenShake: true, speedEffects: true, flashes: true })
    const motion = new MotionFeedback()
    motion.cue(event('bounce'), save.settings, pos)
    motion.cue(event('ring'), save.settings, pos)
    save.settings.screenShake = false
    motion.advance(0.01, 50, save.settings)
    expect(motion.shake).toBe(0)
    expect(motion.dip).toBe(0)
    expect(motion.ring).toBeGreaterThan(0)
    expect(motion.fov).toBeGreaterThan(0)
    save.settings.flashes = save.settings.speedEffects = false
    save.saveSettings()
    const settings = new SaveSystem(store).settings
    motion.cue(event('dash'), settings, pos)
    motion.advance(0.01, 50, settings)
    expect([motion.shake, motion.ring, motion.flash, motion.fov, motion.lines]).toEqual([0, 0, 0, 0, 0])
  })
})
