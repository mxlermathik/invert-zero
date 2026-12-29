import { describe, expect, it } from 'vitest'
import { Group, Matrix4, MeshBasicMaterial, Raycaster, Scene, Texture, Vector3 } from 'three'
import { SaveSystem } from '../../core/SaveSystem'
import { coverDistance } from '../../gameplay/breach/Combat'
import { EndlessClimb } from '../EndlessClimb'
import { Lighting } from '../Lighting'
import { ProceduralCourseGenerator, heading } from '../ProceduralCourseGenerator'
import { SCENES } from '../Scenes'
import { ATMOSPHERE } from './Config'
import { DayCycle } from './DayCycle'
import { Grass } from './Grass'
import { createMotes } from './Motes'
import { createSky } from './Sky'

const timed = { scene: 'neon', cycleMode: 'time-based' } as const
const byHeight = { scene: 'neon', cycleMode: 'altitude-based' } as const
const apex = 131.5

describe('Atmospheric cycle', () => {
  it('passes smoothly through dusk and dawn, without depending on height or time spent in the menu', () => {
    const cycle = new DayCycle(apex)
    const { uPhase, uSun, uMoon } = cycle.uniforms
    cycle.update(timed, 0, 0, 230, -0.5, 1)
    expect(uPhase.value.y).toBe(1)
    const previous = new Vector3(1, 0, 0)
    for (let i = 0; i <= 1600; i++) {
      const t = i * ATMOSPHERE.cycleSeconds / 1600
      cycle.update(timed, t, 2000, t + 230, null, 2)
      const phase = uPhase.value
      expect(phase.x + phase.y + phase.z).toBeCloseTo(1)
      expect(previous.distanceTo(phase)).toBeLessThan(0.01)
      expect(uSun.value.length()).toBeCloseTo(1)
      expect(uMoon.value.length()).toBeCloseTo(1)
      if (i === 0 || i === 1600) expect(phase.x).toBe(1)
      if (i % 800 === 400) expect(phase.y).toBeCloseTo(1)
      if (i === 800) expect(phase.z).toBe(1)
      previous.copy(phase)
    }
  })

  it('clamps at the base and APEX, smooths altitude in run seconds and freezes during photos', () => {
    const cycle = new DayCycle(apex)
    const phase = cycle.uniforms.uPhase.value
    cycle.update(byHeight, 0, -20, 0, null, 1)
    expect(phase.x).toBe(1)
    cycle.update(byHeight, 10, apex / 2, 10, null, 1)
    expect(phase.y).toBeCloseTo(1)
    cycle.update(byHeight, 10.1, 5000, 10.1, null, 1)
    expect(phase.z).toBeGreaterThan(0)
    expect(phase.z).toBeLessThan(1)
    const frozen = phase.clone()
    cycle.update(byHeight, 10.1, 5000, 10.1, null, 0.6)
    expect(phase).toEqual(frozen)
    cycle.update(byHeight, 12, 5000, 12, null, 1)
    expect(phase.z).toBe(1)
    cycle.update(timed, 12, 5000, 12, null, 1)
    expect(phase.x).toBe(1)
    cycle.update(byHeight, 12, apex, 12, null, 1)
    expect(phase.z).toBe(1)
    cycle.update(byHeight, 0, 0, 12, null, 1)
    expect(phase.x).toBe(1)
  })

  it.each(SCENES)('synchronizes $id fog, key light, sky and rails without replacing resources', ({ id }) => {
    const scene = new Scene(), glow = new MeshBasicMaterial()
    const cycle = new DayCycle(apex), lights = new Lighting(scene, id, glow)
    const sky = createSky(new Texture(), cycle, id)
    const { uPhase, uHaze, uSun, uMoon, uDensity } = cycle.uniforms
    const sample = (quarter: number) => {
      cycle.update({ ...timed, scene: id }, quarter * ATMOSPHERE.cycleSeconds / 4, 0, 0, null, 1)
      lights.update(cycle)
      expect(sky.material.uniforms.uPhase).toBe(uPhase)
      expect(scene.fog).toBe(lights.fog)
      expect(uHaze.value).toEqual(lights.fog.color.clone().convertLinearToSRGB())
      expect(uDensity.value).toBe(lights.fog.density)
      expect(lights.sun.position).toEqual(uSun.value)
      expect(lights.moon.position).toEqual(uMoon.value)
      expect(lights.ambient.intensity).toBeGreaterThan(1)
    }
    sample(0)
    const noon = lights.sun.position.y, density = lights.fog.density, opacity = glow.opacity
    expect(lights.sun.intensity).toBeGreaterThan(0)
    expect(lights.moon.intensity).toBe(0)
    sample(1)
    expect(lights.sun.position.y).toBeLessThan(noon)
    expect(lights.fog.density).toBeGreaterThan(density)
    sample(2)
    expect(lights.sun.intensity).toBe(0)
    expect(lights.moon.intensity).toBeGreaterThan(0)
    expect(lights.moon.position.y).toBeGreaterThan(0)
    expect(glow.opacity).toBeGreaterThan(opacity)
    expect(lights.fog.density).toBeLessThan(density)
  })

  it('keeps the setting out of records and defaults legacy or invalid values', () => {
    let raw = '{"version":2,"scene":"park"}'
    const store = { getItem: (key: string) => key === 'invert-zero.settings' ? raw : null,
      setItem(key: string, value: string) { expect(key).toBe('invert-zero.settings'); raw = value }, removeItem() {} }
    const save = new SaveSystem(store)
    expect(save.settings.cycleMode).toBe(ATMOSPHERE.defaultMode)
    save.settings.cycleMode = 'altitude-based'
    save.saveSettings()
    expect(new SaveSystem(store).settings).toMatchObject({ scene: 'park', cycleMode: 'altitude-based' })
    raw = '{"cycleMode":"unknown"}'
    expect(new SaveSystem(store).settings.cycleMode).toBe(ATMOSPHERE.defaultMode)
  })
})

describe('Visual-only grass and airborne particles', () => {
  it('plants on stable tops clear of route markings and never changes bounds or blocks a ray', () => {
    const { platforms } = new ProceduralCourseGenerator().generate()
    const before = JSON.stringify(platforms)
    const root = new Group(), cycle = new DayCycle(apex)
    const { mesh } = new Grass(root, platforms, cycle)
    const motes = createMotes(cycle)
    root.add(motes)
    expect(root.children).toEqual([mesh, motes])
    expect(mesh.count).toBeGreaterThan(0)
    expect(motes.geometry.getAttribute('position').count).toBe(ATMOSPHERE.particleCount)
    const matrix = new Matrix4(), point = new Vector3()
    let minClearance = Infinity
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      point.setFromMatrixPosition(matrix)
      const p = platforms.find(p => Math.abs(p.top - point.y) < 0.00001 &&
        p.minX < point.x && p.maxX > point.x && p.minZ < point.z && p.maxZ > point.z)!
      if (p.motion || p.gravity !== -1 || (p.kind !== 'stone' && p.kind !== 'checkpoint'))
        throw Error('Decoration on an unsuitable platform')
      const a = heading(p, platforms[p.id + 1])
      const lateral = (point.x - p.center.x) * Math.cos(a) + (point.z - p.center.z) * Math.sin(a)
      minClearance = Math.min(minClearance, Math.abs(lateral) - p.width * 0.29)
    }
    expect(minClearance).toBeGreaterThan(0.42)
    expect(JSON.stringify(platforms)).toBe(before)
    mesh.getMatrixAt(0, matrix)
    point.setFromMatrixPosition(matrix).y += 1
    const ray = new Raycaster(point, new Vector3(0, -1, 0))
    ray.params.Points.threshold = 100
    expect(ray.intersectObject(root, true)).toEqual([])
    expect(coverDistance(ray.ray, platforms, 10)).toBeCloseTo(1)
  })

  it('reuses one grass batch and the same particle buffer through sector turnover and restarts', () => {
    const course = new ProceduralCourseGenerator().generate()
    const climb = new EndlessClimb(course, 2026)
    const root = new Group(), cycle = new DayCycle(apex)
    const grass = new Grass(root, course.platforms, cycle)
    const motes = createMotes(cycle)
    const positions = motes.geometry.getAttribute('position'), buffer = grass.mesh.instanceMatrix
    const fixed = grass.mesh.count, base = buffer.array.slice(0, 16 * fixed)
    climb.checkpoint(course.checkpoints.at(-1)!)
    for (let i = 0; i < 32; i++) {
      climb.checkpoint(climb.current?.exit ?? course.finish)
      grass.setChunks(climb.chunks)
      expect(grass.mesh.instanceMatrix).toBe(buffer)
      expect(grass.mesh.count).toBeGreaterThan(fixed)
      expect(grass.mesh.count).toBeLessThan(buffer.count)
      expect(root.children).toHaveLength(1)
      cycle.update(byHeight, i, climb.current!.entry.face, i, null, 1)
      expect(motes.geometry.getAttribute('position')).toBe(positions)
    }
    grass.setChunks(undefined)
    expect(grass.mesh.count).toBe(fixed)
    expect(buffer.array.slice(0, 16 * fixed)).toEqual(base)
  })
})
