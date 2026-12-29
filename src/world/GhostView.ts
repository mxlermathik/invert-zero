import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CapsuleGeometry, Group, Mesh, MeshBasicMaterial,
  OctahedronGeometry, type Material, type Object3D, DoubleSide,
} from 'three'
import { emptyPose, SAMPLE_HZ, type GhostPlayback } from '../gameplay/Ghost'
import { CYAN, PINK } from './Textures'

const TRAIL = 17
export class GhostView {
  private avatar = new Group()
  private body = new Group()
  private head = new Group()
  private arms: Group[] = []
  private legs: Group[] = []
  private skin = new MeshBasicMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.38, color: CYAN,
  })
  private suit = new MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.64, color: 0x172b5c })
  private trail = new BufferGeometry()
  private vertices = new Float32Array(TRAIL * 6)
  private ribbon = new Mesh(this.trail, new MeshBasicMaterial({
    color: CYAN, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    opacity: 0.27, vertexColors: true,
  }))
  private pose = emptyPose()
  private earlier = emptyPose()

  constructor(scene: Group) {
    const shape = new CapsuleGeometry(1, 0.95, 3, 7)
    const capsule = (parent: Object3D, material: Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new Mesh(shape, material)
      m.scale.set(w, h / 2.95, d)
      m.position.set(x, y, z)
      parent.add(m)
      return m
    }
    this.avatar.add(this.body)
    this.body.add(this.head)
    capsule(this.body, this.suit, 0.224, 0.63, 0.143, 0, 0.19, 0)
    capsule(this.body, this.skin, 0.252, 0.53, 0.172, 0, 0.25, 0)
    this.head.position.set(0, 0.663, -0.07)
    capsule(this.head, this.skin, 0.144, 0.37, 0.16, 0, 0, 0)
    capsule(this.head, this.suit, 0.15, 0.125, 0.148, 0, 0, -0.05)
    const cell = new Mesh(new OctahedronGeometry(0.113), this.skin)
    cell.position.set(0, 0.31, 0.15)
    this.body.add(cell)
    for (const sign of [-1, 1]) {
      const arm = new Group(), leg = new Group()
      arm.position.set(sign * 0.243, 0.418, 0)
      leg.position.set(sign * 0.111, -0.06, 0)
      capsule(arm, this.skin, 0.079, 0.365, 0.08, 0, -0.146, 0)
      capsule(arm, this.suit, 0.065, 0.38, 0.07, 0, -0.38, -0.13).rotation.x = 1.09
      capsule(leg, this.suit, 0.092, 0.42, 0.097, 0, -0.173, -0.03)
      capsule(leg, this.skin, 0.072, 0.45, 0.076, 0, -0.541, 0.004).rotation.x = -0.24
      capsule(leg, this.skin, 0.075, 0.136, 0.143, 0, -0.739, -0.01)
      this.body.add(arm, leg)
      this.arms.push(arm)
      this.legs.push(leg)
    }
    const indices = [], colors = []
    for (let i = 0; i < TRAIL; i++) {
      const f = 1 - i / TRAIL, j = i * 2
      colors.push(f, f, f, f, f, f)
      if (i) indices.push(j - 2, j - 1, j + 1, j - 2, j + 1, j)
    }
    this.trail.setAttribute('position', new BufferAttribute(this.vertices, 3))
    this.trail.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
    this.trail.setIndex(indices)
    this.ribbon.frustumCulled = false
    scene.add(this.avatar, this.ribbon)
  }

  update(ghost: GhostPlayback | null, seconds: number, camera: { x: number, y: number, z: number }) {
    this.avatar.visible = this.ribbon.visible = false
    if (!ghost || seconds > ghost.count / SAMPLE_HZ) return
    const pose = ghost.at(seconds, this.pose)
    const p = pose.position
    const d = Math.hypot(p.x - camera.x, p.y - camera.y, p.z - camera.z)
    if (d < 1.2) return
    this.avatar.visible = this.ribbon.visible = true
    this.avatar.position.copy(p)
    this.avatar.rotation.set(0, -pose.yaw, pose.gravity === 1 ? Math.PI : 0, 'YXZ')
    this.head.rotation.x = -pose.gravity * pose.pitch + 0.12
    this.skin.color.setHex(pose.gravity === 1 ? PINK : CYAN)
    this.ribbon.material.color.copy(this.skin.color)
    this.skin.opacity = 0.43 * Math.min(1, (d - 1.2) / 2)
    this.suit.opacity = this.skin.opacity * 1.25
    const velocity = p.distanceTo(ghost.at(seconds - 0.1, this.earlier).position) * 10
    const gait = Math.sin(seconds * 10.1) * Math.min(0.75, velocity * 0.075)
    this.body.rotation.x = -Math.min(0.41, velocity * 0.024)
    this.legs[0].rotation.x = this.arms[1].rotation.x = gait + 0.14
    this.legs[1].rotation.x = this.arms[0].rotation.x = -gait + 0.14
    for (let i = 0; i < TRAIL; i++) {
      const a = ghost.at(seconds - i * 0.026, this.earlier)
      const w = (1 - i / TRAIL) * 0.13
      const k = i * 6
      const v = this.vertices
      if (i > 0 && Math.hypot(a.position.x - v[k - 6], a.position.y - v[k - 5], a.position.z - v[k - 4]) > 3) {
        this.trail.setDrawRange(0, (i - 1) * 6)
        break
      }
      v[k] = a.position.x - Math.cos(a.yaw) * w
      v[k + 3] = a.position.x + Math.cos(a.yaw) * w
      v[k + 1] = a.position.y - w
      v[k + 4] = a.position.y + w
      v[k + 2] = a.position.z - Math.sin(a.yaw) * w
      v[k + 5] = a.position.z + Math.sin(a.yaw) * w
      if (i === TRAIL - 1) this.trail.setDrawRange(0, i * 6)
    }
    this.trail.getAttribute('position').needsUpdate = true
  }
}
