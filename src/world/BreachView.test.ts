import {
  CanvasTexture, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Vector3, type BufferGeometry, type ShaderMaterial,
} from 'three'
import { describe, expect, it } from 'vitest'
import { BreachRun } from '../gameplay/breach/BreachRun'
import { fleetLimit } from '../gameplay/breach/Drones'
import { GroundStalker } from '../gameplay/breach/GroundStalkers'
import { BREACH } from '../gameplay/breach/Tuning'
import { Platform } from '../gameplay/PlatformBehaviors'
import { BreachView } from './BreachView'
import { ProceduralCourseGenerator } from './ProceduralCourseGenerator'
import { SCENES } from './Scenes'

function setup() {
  const game = new BreachRun(new ProceduralCourseGenerator().generate())
  game.start(true)
  game.inventory.select('sword')
  const camera = new PerspectiveCamera(87, 16 / 9, 0.045, 660)
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 0.55 })
  const light = new MeshBasicMaterial({ vertexColors: true })
  const view = new BreachView({ metal, light, halo: new CanvasTexture() })
  view.scene('neon')
  const batch = (name: string) => view.root.getObjectByName(name) as InstancedMesh<BufferGeometry, MeshStandardMaterial>
  const energy = (name: string) => view.root.getObjectByName(name) as Mesh<BufferGeometry, ShaderMaterial>
  return { view, game, camera, metal, light, batch, energy }
}

describe('BREACH world rendering', () => {
  it('updates both enemy finishes and a live focus cut without tinting the course', () => {
    const { view, game, camera, energy, batch, metal, light } = setup()
    game.inventory.sword.swing(game.track.player, [], [], true, () => {})
    const core = (name: string): Color => energy(name).material.uniforms.core.value
    const wing = batch('Drone wings').material, armor = batch('Stalker armor').material
    const palettes = SCENES.map(({ id }) => {
      view.scene(id)
      view.draw(game, camera, false)
      expect(core('Katana')).toBe(core('Slash'))
      expect(energy('Focus slash').visible).toBe(true)
      expect(wing.emissive.equals(wing.color)).toBe(true)
      expect(armor.emissive.equals(armor.color)).toBe(true)
      expect(wing.color.equals(armor.color)).toBe(false)
      expect(wing.metalness).toBe(metal.metalness)
      return [core('Katana').getHex(), core('Focus slash').getHex(), wing.color.getHex(),
        armor.color.getHex(), wing.emissiveIntensity, batch('Chassis').material.color.getHex()]
    })
    for (let i = 0; i < palettes[0].length; i++) expect(new Set(palettes.map(p => p[i])).size).toBe(3)
    view.scene('neon')
    expect(core('Katana').getHex()).toBe(palettes[0][0])
    expect(metal.color.getHex()).toBe(0xffffff)
    expect(metal.vertexColors && light.vertexColors && light.fog).toBe(true)
    view.draw(game, camera, true)
    expect(energy('Slash').parent!.visible).toBe(false)
  })

  it('reuses the same meshes, materials and buffers up to a full Endless formation', () => {
    const { view, game, camera, batch } = setup()
    const identities = () => {
      const ids: string[] = []
      view.root.traverse(node => {
        if (node instanceof Mesh) ids.push(node.uuid, node.geometry.uuid, node.material.uuid)
      })
      return ids
    }
    const initial = identities()
    expect(batch('Drone wings').geometry).toBe(batch('Stalker armor').geometry)
    expect(batch('Drone pods').geometry).toBe(batch('Drone eyes').geometry)
    for (let i = 0; i < 6; i++) game.drones.enter(game.track, 22, true)
    expect(game.drones.live.length).toBe(fleetLimit)
    expect(game.stalkers.live.length).toBe(2)
    for (const { id } of SCENES) {
      view.scene(id)
      view.draw(game, camera, false)
      const groups = view.root.children.filter(n => n instanceof InstancedMesh).filter(n => n.name)
      expect(groups).toHaveLength(10)
      for (const mesh of groups) {
        expect(mesh.count).toBe(mesh.instanceMatrix.count)
        if (mesh.instanceColor) expect(mesh.instanceColor.count).toBe(mesh.count)
      }
      expect(identities()).toEqual(initial)
    }
    game.drones.reset()
    game.stalkers.live.length = 0
    view.draw(game, camera, false)
    expect(batch('Chassis').visible).toBe(false)
    expect(identities()).toEqual(initial)
  })

  it('anchors both gravity directions to their decks and isolates windup signals by instance', () => {
    const { view, game, camera, batch } = setup()
    game.drones.reset()
    const units = game.stalkers.live
    for (const [i, gravity] of ([-1, 1] as const).entries()) {
      const deck = new Platform(i, new Vector3(3, 5, 6), 8, 2, 8, 'stone', gravity)
      units[i] = new GroundStalker(deck, game.track.checkpoints.active)
    }
    units[0].windup = BREACH.groundAttackWindup
    const pose = new Matrix4(), color = new Color()
    for (const { id } of SCENES) {
      view.scene(id)
      view.draw(game, camera, false)
      for (const [i, unit] of units.entries()) {
        batch('Foot contact').getMatrixAt(i, pose)
        expect(pose.elements[13]).toBeCloseTo(unit.support.face - unit.support.gravity * 0.023)
        expect(Math.sign(pose.elements[5])).toBe(-unit.support.gravity)
        batch('Lens glow').getColorAt(i, color)
        expect(color.getHex() === 0xff3416).toBe(i === 0)
      }
    }
  })

  it('keeps the blade, ribbon and focus echo in frame on both strokes at minimum focus FOV', () => {
    const { game, view, energy, camera } = setup()
    const sword = game.inventory.sword, point = new Vector3()
    const pieces = [energy('Katana'), energy('Slash'), energy('Focus slash')]
    camera.fov = 75 - 9
    for (const aspect of [320 / 880, 320 / 640, 1, 16 / 9]) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
      let extent = 0
      for (let swing = 0; swing < 2; swing++) {
        sword.swing(game.track.player, [], [], true, () => {})
        for (let i = 0; i <= 20; i++) {
          view.draw(game, camera, false)
          view.root.updateMatrixWorld()
          for (const mesh of pieces) {
            if (!mesh.visible) continue
            const vertices = mesh.geometry.getAttribute('position')
            for (let j = 0; j < vertices.count; j++) {
              point.fromBufferAttribute(vertices, j).applyMatrix4(mesh.matrixWorld).project(camera)
              extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y))
            }
          }
          sword.advance(BREACH.swordTrailDuration / 20, BREACH.swordTrailDuration / 20)
        }
        sword.advance(1, 1)
      }
      expect(extent).toBeLessThan(1)
    }
  })
})
