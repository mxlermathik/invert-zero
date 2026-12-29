import {
  AdditiveBlending, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhongMaterial, OctahedronGeometry, Sprite, SpriteMaterial, Vector3, type Material,
  type PerspectiveCamera, type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { BreachRun } from '../gameplay/breach/BreachRun'
import { MUZZLE } from '../gameplay/breach/Pulse'
import { BREACH } from '../gameplay/breach/Tuning'
import type { SceneId } from './Scenes'
import type { Materials } from './Textures'
import { BreachMaterials } from './BreachMaterials'
import { BreachEnemies } from './BreachEnemies'
import { SwordView } from './SwordView'

const axis = new Vector3(0, 1, 0), direction = new Vector3()
const shell = (color: number) => new MeshPhongMaterial({ color, specular: 0x879db5, shininess: 42 })
const light = (color: number) => new MeshBasicMaterial({ color })

function panel(parent: Group, material: Material, w: number, h: number, d: number,
  x: number, y: number, z: number, bevel = 0.008) {
  const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 1, bevel), material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

/** Local -Z points out of the muzzle. A pair of ceramic rails encloses the live coil. */
function pistol(halo: Texture) {
  const gun = new Group()
  const frame = shell(0x121b2c), casing = shell(0xb9cbd6), metal = shell(0x364458)
  const pulse = light(0x50faff), warning = light(0xff8346)
  panel(gun, frame, 0.115, 0.118, 0.383, 0, -0.035, 0.22, 0.019)
  panel(gun, metal, 0.105, 0.16, 0.125, 0, -0.118, 0.347).rotation.x = -0.26
  for (const [radius, z, depth, material] of [
    [0.061, 0.038, 0.076, frame], [0.055, 0.079, 0.009, pulse], [0.048, 0.185, 0.2, pulse],
  ] as const) {
    const barrel = new Mesh(new CylinderGeometry(radius, radius, depth, 8), material)
    barrel.rotation.x = Math.PI / 2
    barrel.position.z = z
    gun.add(barrel)
  }
  for (const side of [-1, 1]) {
    panel(gun, casing, 0.047, 0.092, 0.23, side * 0.046, 0.012, 0.187, 0.012)
    panel(gun, metal, 0.027, 0.018, 0.194, side * 0.042, 0.058, 0.194)
    panel(gun, pulse, 0.009, 0.005, 0.155, side * 0.042, 0.068, 0.18)
    panel(gun, frame, 0.026, 0.045, 0.058, side * 0.045, 0.064, 0.333)
    panel(gun, pulse, 0.012, 0.009, 0.005, side * 0.045, 0.076, 0.363)
    for (let i = 0; i < 4; i++)
      panel(gun, frame, 0.007, 0.05, 0.011, side * 0.069, 0.009, 0.133 + i * 0.026).rotation.x = -0.4
  }
  panel(gun, metal, 0.139, 0.104, 0.122, 0, 0.001, 0.34, 0.016)
  panel(gun, frame, 0.11, 0.056, 0.016, 0, 0, 0.4)
  for (let i = 0; i < 3; i++)
    panel(gun, warning, 0.006, 0.045, 0.012, -0.07, 0, 0.31 + 0.022 * i).rotation.x = -0.43
  const charge = panel(gun, pulse, 0.081, 0.012, 0.005, 0, 0.004, 0.41)
  const flash = new Sprite(new SpriteMaterial({
    map: halo, blending: AdditiveBlending, color: 0x57faff, transparent: true, depthWrite: false,
  }))
  flash.scale.setScalar(0.44)
  flash.position.set(-0.02, 0.024, -0.035)
  gun.add(flash)
  return { gun, flash, charge }
}

function beam(coreShape: CylinderGeometry, bloomShape: CylinderGeometry) {
  const group = new Group()
  const core = new MeshBasicMaterial({ color: 0xf2ffff, transparent: true, depthWrite: false })
  const bloom = new MeshBasicMaterial({
    color: 0x13dfee, transparent: true, blending: AdditiveBlending, depthWrite: false,
  })
  group.add(new Mesh(coreShape, core), new Mesh(bloomShape, bloom))
  return { group, core, bloom }
}

function projectile(halo: Texture) {
  const bolt = new Mesh(new OctahedronGeometry(0.18, 1), light(0xff743e))
  const tail = new Mesh(new CylinderGeometry(0.03, 0.125, 0.82, 6), light(0xff3926))
  tail.position.y = 0.41
  const glow = new Sprite(new SpriteMaterial({
    map: halo, color: 0xff5523, blending: AdditiveBlending, transparent: true, depthWrite: false,
  }))
  glow.scale.setScalar(1.7)
  bolt.add(glow, tail)
  return bolt
}

/** Lives under SceneHost.common, so scene changes and disposal also cover combat meshes. */
export class BreachView {
  readonly root = new Group()
  private readonly model: ReturnType<typeof pistol>
  private readonly sword: SwordView
  private readonly finishes: BreachMaterials
  private readonly enemies: BreachEnemies
  private readonly beams: ReturnType<typeof beam>[]
  private readonly bolts: ReturnType<typeof projectile>[]
  private readonly sparks = new InstancedMesh(new OctahedronGeometry(1), light(0xffc67f), 320)
  private readonly matrix = new Matrix4()

  constructor(materials: Pick<Materials, 'metal' | 'light' | 'halo'>) {
    this.finishes = new BreachMaterials(materials)
    this.enemies = new BreachEnemies(this.root, this.finishes, materials.halo)
    this.model = pistol(materials.halo)
    this.sword = new SwordView(this.finishes)
    this.sparks.frustumCulled = false
    this.root.add(this.model.gun, this.sword.root, this.sparks)
    // A trace lives in world time while the trigger follows the real-time clock.
    const count = Math.ceil(BREACH.traceDuration / (BREACH.fireInterval * BREACH.slowMoScale))
    const core = new CylinderGeometry(0.026, 0.005, 1, 6), bloom = new CylinderGeometry(0.088, 0.019, 1, 6)
    this.beams = Array.from({ length: count }, () => beam(core, bloom))
    for (const trace of this.beams) this.root.add(trace.group)
    // At most five 2 s bolts can overlap at the fleet's fastest 0.44 s cadence.
    const first = projectile(materials.halo)
    this.bolts = Array.from({ length: 5 }, (_, i) => i ? first.clone() : first)
    this.root.add(...this.bolts)
  }

  scene(id: SceneId) { this.finishes.scene(id) }

  draw(game: BreachRun, camera: PerspectiveCamera, photo: boolean) {
    this.enemies.draw(game, camera)
    for (let i = 0; i < this.bolts.length; i++) {
      const mesh = this.bolts[i], bolt = game.drones.bolts[i]
      mesh.visible = !!bolt
      if (!bolt) continue
      mesh.position.copy(bolt.position)
      mesh.quaternion.setFromUnitVectors(axis, direction.copy(bolt.velocity).normalize().negate())
    }
    const { weapon, inventory } = game
    this.sword.root.visible = !photo && !game.finished && (inventory.active === 'sword' || inventory.sword.sweep < 1)
    if (this.sword.root.visible) this.sword.draw(inventory.sword, camera, inventory.active === 'sword')
    const { gun, flash, charge } = this.model
    gun.visible = !photo && !game.finished && game.inventory.active === 'pulse'
    gun.position.copy(MUZZLE)
    gun.position.z += 0.024 * weapon.recoil
    gun.position.applyQuaternion(camera.quaternion).add(camera.position)
    gun.quaternion.copy(camera.quaternion)
    gun.rotateY(0.072)
    gun.rotateX(0.093 + 0.07 * weapon.recoil)
    flash.material.opacity = Math.max(0, weapon.recoil * 2 - 1)
    charge.scale.x = weapon.energy / BREACH.magazine
    for (let i = 0; i < this.beams.length; i++) {
      const { group, core, bloom } = this.beams[i]
      const shot = weapon.traces[i]
      group.visible = !!shot
      if (!shot) continue
      direction.subVectors(shot.to, shot.from)
      group.scale.y = direction.length()
      group.quaternion.setFromUnitVectors(axis, direction.normalize())
      group.position.lerpVectors(shot.from, shot.to, 0.5)
      core.opacity = Math.min(1, shot.life / BREACH.traceDuration * 2)
      bloom.opacity = core.opacity * 0.45
    }
    this.sparks.count = 0
    for (const slot of inventory.slots) for (const spark of slot.sparks) {
      if (this.sparks.count >= this.sparks.instanceMatrix.count) break
      const size = Math.min(0.08, spark.life * 0.55)
      this.sparks.setMatrixAt(this.sparks.count++, this.matrix.makeScale(size, size, size).setPosition(spark.position))
    }
    this.sparks.instanceMatrix.needsUpdate = true
  }
}
