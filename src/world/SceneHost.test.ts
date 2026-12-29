import { describe, expect, it } from 'vitest'
import {
  BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, Scene, ShaderMaterial, Texture,
} from 'three'
import { NEUTRAL } from '../core/Simulation'
import { Run } from '../gameplay/Run'
import { ProceduralCourseGenerator } from './ProceduralCourseGenerator'
import { SceneHost } from './SceneHost'
import { SCENES, sceneId, sceneKey } from './Scenes'

const view = { update() {} }

describe('Scene switching', () => {
  it('uses the three keyboard shortcuts and rejects unknown saved scenes', () => {
    expect(SCENES.map(({ key }) => sceneKey('Digit' + key))).toEqual(['neon', 'park', 'solar'])
    expect(sceneKey('Numpad2')).toBe('park')
    expect(sceneKey('Digit4')).toBeUndefined()
    expect(sceneId('park')).toBe('park')
    expect(sceneId('prototype')).toBe('neon')
    expect(sceneId(null)).toBe('neon')
  })

  it('carries the live course, its checkpoint, cooldowns and recording between scenes', () => {
    const run = new Run(new ProceduralCourseGenerator().generate())
    run.start()
    const checkpoint = run.checkpoints.next
    run.player.spawn(checkpoint, -0.5)
    run.tick(NEUTRAL)
    for (let i = 0; i < 10; i++) run.tick({ ...NEUTRAL, forward: 1 })
    run.course.rings[4].cooldown = 1.24
    const slab = run.course.platforms.find(p => p.kind === 'crumble')!
    slab.hidden = 0.79
    const before = {
      position: run.player.position.clone(), speed: run.player.velocity.clone(), time: run.timer.time,
      ghost: run.recorder.serialize(),
    }
    const group = new Group()
    group.userData.run = run
    const host = new SceneHost(group, () => view, () => [])
    for (const id of ['neon', 'park', 'solar', 'neon'] as const) {
      expect(host.switchTo(id)).toBe(true)
      expect(host.id).toBe(id)
      expect(group.parent).toBe(host.scene)
      expect(group.userData.run).toBe(run)
      expect(run.checkpoints.active).toBe(checkpoint)
      expect(run.player.support).toBe(checkpoint)
      expect(run.timer.time).toBe(before.time)
      expect(run.player.position).toEqual(before.position)
      expect(run.player.velocity).toEqual(before.speed)
      expect(run.recorder.serialize()).toBe(before.ghost)
      expect(run.course.rings[4].cooldown).toBe(1.24)
      expect(slab.hidden).toBe(0.79)
    }
    run.respawn()
    expect(run.player.support).toBe(checkpoint)
    host.dispose()
  })

  it('releases private geometry, shader textures and instance buffers once, preserving shared assets', () => {
    const group = new Group()
    const shared = new MeshBasicMaterial({ map: new Texture() })
    group.add(new Mesh(new BoxGeometry(), shared))
    const disposed: string[] = []
    const skyNoise = new Texture()
    shared.addEventListener('dispose', () => disposed.push('shared'))
    shared.map!.addEventListener('dispose', () => disposed.push('atlas'))
    skyNoise.addEventListener('dispose', () => disposed.push('noise'))
    const host = new SceneHost(group, (id, scene) => {
      const geometry = new BoxGeometry()
      const map = new Texture()
      const material = new ShaderMaterial({ uniforms: { uSky: { value: map }, uWeather: { value: skyNoise } } })
      const mesh = new InstancedMesh(geometry, material, 3)
      geometry.addEventListener('dispose', () => disposed.push(id + '-geometry'))
      map.addEventListener('dispose', () => disposed.push(id + '-map'))
      material.addEventListener('dispose', () => disposed.push(id + '-shader'))
      mesh.addEventListener('dispose', () => disposed.push(id + '-instances'))
      scene.add(mesh, new Mesh(geometry, [shared, material]))
      return view
    }, () => [skyNoise])
    host.switchTo('park')
    expect(host.switchTo('park')).toBe(false)
    expect(disposed).toEqual([])
    const previous = host.scene
    host.switchTo('solar')
    expect(previous.children).toHaveLength(0)
    expect(disposed.sort()).toEqual(['park-geometry', 'park-instances', 'park-map', 'park-shader'])
    host.dispose()
    host.dispose()
    expect(host.switchTo('neon')).toBe(false)
    expect(disposed).toHaveLength(11)
    expect(new Set(disposed).size).toBe(11)
  })

  it('keeps the previous scene usable on an interrupted rebuild', () => {
    let count = 0
    const host = new SceneHost(new Group(), (id, scene: Scene) => {
      const box = new BoxGeometry()
      box.addEventListener('dispose', () => count++)
      scene.add(new Mesh(box, new MeshBasicMaterial()))
      if (id === 'solar') throw new Error('incomplete')
      return view
    }, () => [])
    host.switchTo('park')
    const valid = host.scene
    expect(() => host.switchTo('solar')).toThrow('incomplete')
    expect(host.scene).toBe(valid)
    expect(host.common.parent).toBe(valid)
    expect(count).toBe(1)
    host.dispose()
    expect(count).toBe(2)
  })
})
