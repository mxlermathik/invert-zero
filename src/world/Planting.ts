import {
  BoxGeometry, CircleGeometry, CylinderGeometry, DodecahedronGeometry, Float32BufferAttribute, MeshBasicMaterial,
  MeshLambertMaterial, Vector3, type Object3D,
} from 'three'
import { Instances } from './Instances'
import { randomSource } from './Textures'

const palettes = [
  [0x326442, 0x518846, 0x80a948, 0xa2bf4e],
  [0x225d4d, 0x317d50, 0x56a758, 0x82bd5c],
  [0x356042, 0x658235, 0x98b73d, 0xc5c958],
  [0xb7495e, 0xed7777, 0xffaaa0, 0xffd0b1],
  [0xb45828, 0xeb8d27, 0xf6b944, 0xffda66],
]

function leaves() {
  const shape = new DodecahedronGeometry(1, 0)
  const p = shape.getAttribute('position')
  const colors = []
  for (let i = 0; i < p.count; i++) {
    const t = 0.73 + p.getY(i) * 0.27
    colors.push(t, t, t)
  }
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return shape
}

export class Planting {
  private wood = new MeshLambertMaterial()
  private canopy = new Instances(leaves(), new MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  private trunks = new Instances(new CylinderGeometry(0.61, 1, 1, 7), this.wood)
  private posts = new Instances(new BoxGeometry(), this.wood)
  private lamps = new Instances(new BoxGeometry(), new MeshBasicMaterial())
  private shadows = new Instances(new CircleGeometry(1, 14).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0x163426, transparent: true, opacity: 0.31, depthWrite: false }))
  private random = randomSource(32678)

  tree(x: number, y: number, z: number, h: number, palette: number, slender = false) {
    const r = this.random, colors = palettes[palette]
    const root = new Vector3(x, y, z)
    const tip = new Vector3(x + h * (r() - 0.5) * 0.08, y + h * 0.62, z + h * (r() - 0.5) * 0.08)
    const bark = r() > 0.5 ? 0x624434 : 0x513b30
    this.trunks.between(root, tip, h * 0.036, bark)
    const width = slender ? 0.105 : 0.26
    this.shadows.at(x - h * 0.054, y + 0.026, z + h * 0.055, h * width, 1, h * (width + 0.1), 0xffffff, -0.57)
    if (slender) {
      for (let i = 0; i < 3; i++) {
        const radius = h * (0.117 - i * 0.024)
        this.canopy.at(x, y + h * (0.42 + i * 0.172), z, radius, h * 0.26, radius, colors[i], r() * 6)
      }
      return
    }
    const crown = h * (0.25 + 0.09 * r())
    this.canopy.at(tip.x, tip.y + h * 0.074, tip.z, crown, crown, crown, colors[2], r() * 6)
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4 + r() * 0.48
      const w = crown * (0.48 + 0.25 * r())
      const reach = crown * (0.54 + 0.49 * r())
      const end = new Vector3(tip.x + Math.cos(a) * reach, y + h * (0.49 + j * 0.054 + 0.06 * r()), tip.z + Math.sin(a) * reach)
      if (j < 4) this.trunks.between(root.clone().lerp(tip, 0.36 + j * 0.11), end, h * 0.016, bark)
      this.canopy.at(end.x, end.y, end.z, w * 1.17, w, w, colors[Math.floor(j * 0.62)], a)
      if (j > 2) this.canopy.at(end.x + w * 0.34, end.y + w * 0.39, end.z + w * 0.24, w * 0.7,
        w * 0.76, w * 0.88, colors[3], a + 1)
    }
  }

  lamp(x: number, y: number, z: number, yaw: number) {
    const s = Math.sin(yaw), c = Math.cos(yaw)
    const dark = 0x163d40
    this.posts.at(x, y + 2.8, z, 0.154, 5.6, 0.154, dark, yaw)
    this.posts.at(x, y + 0.43, z, 0.35, 0.86, 0.35, dark, yaw)
    this.posts.at(x - 0.58 * c, y + 5.58, z + 0.58 * s, 1.63, 0.21, 0.39, dark, yaw)
    this.lamps.at(x - 0.88 * c, y + 5.43, z + 0.88 * s, 0.97, 0.145, 0.26, 0xfff1b3, yaw)
  }

  bench(x: number, y: number, z: number, yaw: number) {
    const dx = Math.cos(yaw), dz = -Math.sin(yaw)
    for (const k of [-1, 1]) {
      this.posts.at(x + k * dz * 1.17, y + 0.32, z - k * dx * 1.17, 0.55, 0.64, 0.14, 0x273337, yaw)
    }
    for (let k = 0; k < 4; k++)
      this.posts.at(x + dx * (k - 1.5) * 0.23, y + 0.68, z + dz * (k - 1.5) * 0.23, 0.19, 0.12, 3.14, 0xaf6735, yaw)
    this.posts.at(x + dx * 0.42, y + 1.09, z + dz * 0.42, 0.14, 0.77, 3.14, 0x995831, yaw)
  }

  attach(parent: Object3D) {
    for (const batch of [this.trunks, this.canopy, this.posts, this.lamps, this.shadows]) batch.attach(parent)
  }
}
