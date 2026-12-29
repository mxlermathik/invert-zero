import {
  AdditiveBlending, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, OctahedronGeometry,
  PlaneGeometry, TorusGeometry, Vector3, type BufferGeometry, type Color, type Group, type Material,
  type PerspectiveCamera, type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { BreachRun } from '../gameplay/breach/BreachRun'
import { fleetLimit } from '../gameplay/breach/Drones'
import { BREACH } from '../gameplay/breach/Tuning'
import type { BreachMaterials } from './BreachMaterials'

const up = new Vector3(0, 1, 0)
const guards = 2

/** One buffer per finish and shape, sized for the entire formation. */
export class BreachEnemies {
  private readonly batches: InstancedMesh[] = []
  private readonly frame
  private readonly trim
  private readonly wings
  private readonly plates
  private readonly lights
  private readonly pods
  private readonly rims
  private readonly eyes
  private readonly halos
  private readonly shadows
  private readonly body = new Matrix4()
  private readonly torso = new Matrix4()
  private readonly joint = new Matrix4()
  private readonly part = new Matrix4()
  private readonly world = new Matrix4()
  private readonly size = new Vector3()
  private readonly point = new Vector3()

  constructor(parent: Group, private finishes: BreachMaterials, halo: Texture) {
    const box = new RoundedBoxGeometry(1, 1, 1, 1, 0.13)
    const octagon = new OctahedronGeometry(1, 1)
    const batch = (name: string, shape: BufferGeometry, material: Material, limit: number, tinted = false) => {
      const mesh = new InstancedMesh(shape, material, limit)
      mesh.name = name
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      if (tinted) {
        mesh.setColorAt(0, finishes.white)
        mesh.instanceColor!.setUsage(DynamicDrawUsage)
      }
      this.batches.push(mesh)
      parent.add(mesh)
      return mesh
    }
    this.frame = batch('Chassis', box, finishes.frame, 4 * fleetLimit + 9 * guards)
    this.trim = batch('Joints', box, finishes.trim, 5 * guards)
    this.wings = batch('Drone wings', box, finishes.wing, 3 * fleetLimit)
    this.plates = batch('Stalker armor', box, finishes.plate, 6 * guards)
    this.lights = batch('Signals', box, finishes.light, 2 * fleetLimit + (7 + BREACH.groundEnemyHealth) * guards, true)
    this.pods = batch('Drone pods', octagon, finishes.frame, fleetLimit)
    this.rims = batch('Drone rings', new TorusGeometry(0.37, 0.059, 6, 16), finishes.light, fleetLimit, true)
    this.eyes = batch('Drone eyes', octagon, finishes.light, fleetLimit)
    this.halos = batch('Lens glow', new PlaneGeometry(), new MeshBasicMaterial({
      map: halo, depthWrite: false, transparent: true, blending: AdditiveBlending,
    }), fleetLimit + guards, true)
    this.shadows = batch('Foot contact', new PlaneGeometry().rotateX(-Math.PI / 2), new MeshBasicMaterial({
      map: halo, color: 0x020810, transparent: true, depthWrite: false,
    }), guards)
  }

  private place(mesh: InstancedMesh, pose: Matrix4, x: number, y: number, z: number,
    w: number, h: number, d: number, tilt = 0, tint?: Color) {
    this.part.makeRotationZ(tilt).scale(this.size.set(w, h, d)).setPosition(x, y, z)
    mesh.setMatrixAt(mesh.count, this.world.multiplyMatrices(pose, this.part))
    if (tint) mesh.setColorAt(mesh.count, tint)
    mesh.count++
  }

  private glow(pose: Matrix4, camera: PerspectiveCamera, y: number, z: number, size: number, color: Color) {
    this.point.set(0, y, z).applyMatrix4(pose)
    this.world.compose(this.point, camera.quaternion, this.size.set(size, size, 1))
    this.halos.setMatrixAt(this.halos.count, this.world)
    this.halos.setColorAt(this.halos.count++, color)
  }

  draw({ drones, stalkers, track }: BreachRun, camera: PerspectiveCamera) {
    for (const mesh of this.batches) mesh.count = 0
    const { body, torso, joint, finishes: m } = this
    for (const drone of drones.live) {
      body.lookAt(track.player.position, drone.position, up).setPosition(drone.position)
      body.multiply(this.part.makeRotationZ(drone.roll + drone.stagger * 1.8))
      const firing = drone.cooldown <= 0.36
      const eye = drone.stagger ? 0.41 : firing ? 0.29 : 0.21
      this.place(this.pods, body, 0, 0, 0, 0.65, 0.65, 0.48)
      this.place(this.rims, body, 0, 0, 0.37, 1, 1, 1, 0, m.lens)
      this.place(this.eyes, body, 0, 0, 0.44, eye, eye, eye)
      this.glow(body, camera, 0, 0.64, firing ? 2.45 : 1.12, m.lens)
      this.place(this.wings, body, 0, 0.54, 0, 0.55, 0.16, 0.53)
      for (let sign = -1; sign <= 1; sign += 2) {
        this.place(this.frame, body, sign * 0.57, 0, 0, 0.37, 0.26, 0.4)
        this.place(this.frame, body, sign * 0.49, -0.5, 0, 0.12, 0.52, 0.28, sign * 0.58)
        this.place(this.wings, body, sign * 0.72, 0.09, 0, 0.29, 0.78, 0.56, -sign * 0.42)
        this.place(this.lights, body, sign * 0.72, 0.09, 0.285, 0.105, 0.56, 0.04, -sign * 0.42, m.lens)
      }
    }
    for (const unit of stalkers.live) {
      if (!unit.support.solid) continue
      body.makeRotationY(unit.yaw).setPosition(unit.position)
      if (unit.support.gravity === 1) body.multiply(this.part.makeRotationZ(Math.PI))
      this.place(this.shadows, body, 0, -BREACH.groundEnemyHeight / 2 + 0.023, 0, 1.94, 1, 1.44)
      const reach = Math.max(0, 1 - (BREACH.groundAttackCooldown - unit.cooldown) / 0.19)
      const windup = unit.windup ? 1 - unit.windup / BREACH.groundAttackWindup : 0
      const walk = Math.min(1, unit.velocity.length() / 1.5)
      const step = Math.sin(unit.stride) * 0.41 * walk
      const signal = unit.stagger ? m.white : unit.windup ? m.alert : m.visor
      this.part.makeRotationX(0.15 * walk - unit.stagger * 1.55 - windup * 0.21 + reach * 0.39)
      torso.multiplyMatrices(body, this.part.setPosition(0, Math.abs(step) * 0.07 - windup * 0.08, 0))
      this.place(this.frame, torso, 0, 0.1, 0, 0.79, 0.78, 0.58)
      this.place(this.plates, torso, 0, 0.17, 0.26, 0.88, 0.36, 0.25)
      this.place(this.frame, torso, 0, 0.15, 0.38, 0.67, 0.14, 0.08)
      for (let j = 0; j < unit.health; j++) {
        const x = (j - (BREACH.groundEnemyHealth - 1) / 2) * 0.098
        this.place(this.lights, torso, x, 0.15, 0.423, 0.063, 0.082, 0.02, 0, signal)
      }
      this.place(this.trim, torso, 0, 0.6, 0.08, 0.63, 0.52, 0.52)
      this.place(this.plates, torso, 0, 0.77, 0.1, 0.68, 0.18, 0.56)
      this.place(this.frame, torso, 0, 0.58, 0.3, 0.61, 0.22, 0.19)
      this.place(this.lights, torso, 0, 0.59, 0.39, 0.46, 0.069, 0.04, 0, signal)
      this.glow(torso, camera, 0.59, 0.44, 1 + windup * 2.3 + reach, signal)
      for (let sign = -1; sign <= 1; sign += 2) {
        joint.multiplyMatrices(body, this.part.makeRotationX(sign * step).setPosition(sign * 0.245, -0.2, 0))
        this.place(this.trim, joint, 0, -0.31, 0, 0.27, 0.57, 0.32)
        this.place(this.frame, joint, 0, -0.43, 0.036, 0.34, 0.32, 0.39)
        this.place(this.plates, joint, 0, -0.34, 0.2, 0.28, 0.19, 0.12)
        this.place(this.frame, joint, 0, -0.6, 0.045, 0.36, 0.2, 0.53)
        this.place(this.lights, joint, 0, -0.593, 0.309, 0.22, 0.022, 0.01, 0, m.visor)
        this.part.makeRotationX(-sign * step - 0.32 - windup * 0.76 - reach * 1.12)
        joint.multiplyMatrices(torso, this.part.setPosition(sign * 0.55, 0.28, reach * 0.45))
        this.place(this.frame, joint, 0, -0.26, 0, 0.27, 0.81, 0.32)
        this.place(this.plates, joint, 0, 0.01, 0, 0.42, 0.41, 0.64, -sign * 0.28)
        this.place(this.lights, joint, 0, 0.02, 0.32, 0.28, 0.073, 0.04, -sign * 0.28, m.lens)
        this.place(this.trim, joint, 0, -0.5, 0.1, 0.36, 0.42, 0.45)
        this.place(this.lights, joint, sign * 0.115, -0.54, 0.315, 0.088, 0.46, 0.13, 0, signal)
      }
    }
    for (const mesh of this.batches) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
