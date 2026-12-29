import {
  BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Scene,
  Vector3, type PerspectiveCamera,
} from 'three'
import { Architecture, Geometry } from './Geometry'
import { cityShader } from './Shaders'
import { buildPark } from './Park'
import { buildDock } from './Solar'
import { Lighting } from './Lighting'
import { createSky } from './atmosphere/Sky'
import type { DayCycle } from './atmosphere/DayCycle'
import type { SceneId } from './Scenes'
import { CYAN, PINK, randomSource, type Mark, type Materials } from './Textures'
import type { Course } from './ProceduralCourseGenerator'

const TAU = Math.PI * 2

export class Environment {
  private readonly sky: ReturnType<typeof createSky>
  private readonly lights: Lighting
  private readonly animate?: (time: number, menu: boolean) => void

  constructor(scene: Scene, course: Course, materials: Materials, id: SceneId, private cycle: DayCycle) {
    this.lights = new Lighting(scene, id, materials.glow)
    this.sky = createSky(materials.noise, cycle, id)
    scene.add(this.sky)
    if (id === 'neon') {
      this.metropolis(scene)
      this.core(scene, course, materials)
      this.suspended(scene, materials)
    } else {
      this.animate = (id === 'park' ? buildPark : buildDock)(scene, course, materials, cycle)
    }
  }

  update(camera: PerspectiveCamera, time: number, orbit: number | null) {
    this.sky.position.copy(camera.position)
    this.lights.update(this.cycle)
    this.animate?.(time, orbit !== null)
  }

  private core(scene: Scene, course: Course, materials: Materials) {
    const kit = new Architecture()
    const { stone, metal, light, print } = kit
    const random = randomSource(7924)
    const roof = course.finish.face + 1
    const bottom = -107
    const height = roof - bottom
    const mid = bottom + height / 2
    stone.block(0, mid, 0, 17.4, height, 17.4, 0x11151c, 1.15)
    const sectors = course.checkpoints.filter((p, i, arr) => !i || p.sector !== arr[i - 1].sector)
    const wires: number[] = []
    for (let side = 0; side < 4; side++) {
      const yaw = side * Math.PI / 2
      const cos = Math.round(Math.cos(yaw)), sin = Math.round(Math.sin(yaw))
      const face = (u: number, v: number) => [u * cos - v * sin, u * sin + v * cos]
      const block = (geo: Geometry, u: number, y: number, v: number, w: number, h: number, d: number, c: number, cut = 0) => {
        const [x, z] = face(u, v)
        geo.block(x, y, z, side % 2 ? d : w, h, side % 2 ? w : d, c, cut)
      }
      const stencil = (u: number, y: number, v: number, w: number, h: number, c: number, mark: Mark) => {
        const [x, z] = face(u, v)
        print.facade(x, y, z, w, h, yaw, c, mark)
      }
      const edge = side % 2 === 0 ? CYAN : PINK
      block(stone, -7.65, mid - 1.5, 8.3, 3.8, height + 3, 4.1, 0x1b2230, 0.46)
      block(metal, -5.42, mid - 0.45, 9.33, 0.54, height + 0.9, 1.9, 0x222836)
      block(stone, -0.22, mid, 9.35, 8.45, height, 2.45, 0x1a2030, 0.3)
      block(metal, 4.95, mid - 1.8, 8.98, 1.25, height + 1.2, 1.53, 0x141a28)
      block(stone, 6.8, mid - 2.9, 9.5, 1.55, height - 3.5, 2.72, 0x1b2230, 0.25)
      block(light, 4.27, mid - 0.4, 9.66, 0.14, height - 1, 0.22, edge)
      block(light, -5.94, mid - 4.2, 10.37, 0.085, height - 7.8, 0.11, 0x668eb2)
      const [railX, railZ] = face(4.27, 9.83)
      const [lampX, lampZ] = face(-4.15, 10.63)
      block(light, -4.15, mid - 3.2, 10.6, 0.135, height - 6, 0.047, edge)
      for (let start = bottom; start < roof - 2; start += 7) {
        kit.ribbons.add([railX, start, railZ], [railX, Math.min(roof, start + 7), railZ], edge, 2.7)
        kit.ribbons.add([lampX, start, lampZ], [lampX, Math.min(roof - 6, start + 7), lampZ], edge, 1.9)
      }
      stencil(0, roof - 9.6, 10.64, 6.35, 7.3, edge, 'logo')
      stencil(0, roof - 13.6, 10.64, 4.9, 1.7, 0xa2b8ca, 'serial')
      block(metal, -0.25, roof - 1.68, 10.63, 8.53, 1.57, 0.65, 0x161b26)
      block(light, -0.25, roof - 1.24, 10.98, 7.84, 0.12, 0.1, edge)
      for (let k = 0; k < 16; k++) block(metal, -3.88 + 0.48 * k, roof - 1.97, 10.97, 0.27, 0.61, 0.17, 0x313d51)
      block(metal, 0.68, mid - 3.2, 10.58, 0.065, height - 6, 0.04, 0x090b0f)
      for (let j = 0; j < sectors.length; j++) {
        const markY = sectors[j].face + 5.2
        stencil(-0.25, markY, 10.62, 7.5, 7.45, 0xb5c4d2, ('0' + (j + 1)) as Mark)
        stencil(-2.85, markY + 4.17, 10.62, 2.25, 1.25, edge, 'logo')
        stencil(2.42, markY + 4.14, 10.62, 2.15, 1.22, 0xb9c3cf, 'serial')
        block(metal, -0.25, markY - 5.44, 10.72, 8.7, 0.81, 0.54, 0x0c101a)
        block(light, -2.72, markY - 5.28, 11.01, 3.24, 0.105, 0.08, edge)
        for (let k = 0; k < 5; k++) block(metal, 1 + k * 0.46, markY - 5.44, 11.04, 0.14, 0.65, 0.08, 0x33394d)
      }
      for (let y = -71; y < roof - 5; y += 6.6) {
        const bright = random() > 0.46
        block(metal, -7.76, y, 10.37, 2.63, 5.8, 0.3, 0x0e121b)
        for (let i = 0; i < 6; i++)
          block(metal, -7.76, y - 2.1 + 0.79 * i, 10.62, 2.55, 0.22, 0.31, 0x242b3d)
        if (bright) block(light, -7.76, y + 2.46, 10.58, 2.43, 0.15, 0.19, 0xff5258)
        block(metal, 6.75, y, 10.95, 1.35, 0.46, 0.34, 0x0f1422)
        block(light, 6.75, y + 1.53, 10.9, 0.09, random() * 2.6 + 0.44, 0.09, bright ? edge : 0x7183b5)
      }
      // Hanging cable bundles and angular outriggers stay inside the central void.
      for (let j = 0; j < 5; j++) {
        const y0 = j * 38 - 47 + side * 4
        block(stone, -3.1, y0, 11.86, 2.18, 1.2, 5.9, 0x1b2230, 0.17)
        block(light, -3.1, y0 - 0.26, 14.85, 1.92, 0.135, 0.09, edge)
        for (let k = 0; k < 4; k++) {
          const point = (t: number) => {
            const [x, z] = face(-3.85 + t * 9.7 + k * 0.34, 14.55 - 3.64 * t)
            return [x, y0 - 0.46 - 18 * t - (7 + k * 1.8) * Math.sin(t * Math.PI), z]
          }
          for (let s = 0; s < 20; s++) wires.push(...point(s / 20), ...point((s + 1) / 20))
        }
      }
    }
    const cable = new BufferGeometry()
    cable.setAttribute('position', new Float32BufferAttribute(wires, 3))
    scene.add(new LineSegments(cable, new LineBasicMaterial({ color: 0x090c16 })))

    // A cutaway crown, its silhouette broken by antenna masts.
    for (let i = 0; i < 24; i++) {
      const a = i * TAU / 24
      const h = random() ** 2 * 11 + 0.75
      const r = 5.5 + random() * 3.6
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      const w = 0.43 + random() * 1.62
      stone.block(x, roof + h / 2, z, w, h, 1.72, 0x161b26, 0.14)
      if (i % 3 === 0) {
        const extra = random() * 7
        metal.block(x, roof + h + extra / 2, z, 0.12, extra + 1, 0.12, 0x0a0c15)
        light.block(x, roof + h + extra, z, 0.2, 0.36, 0.2, 0xff4a5e)
      }
    }
    stone.block(0, roof + 2.25, 0, 6, 6, 6, 0x11151c, 0.4)
    light.trim(0, roof + 5.28, 0, 6.05, 6.05, 0.4, 1, 0.22, 0.2, CYAN)
    kit.build(materials, scene)
  }

  private metropolis(scene: Scene) {
    const random = randomSource(4567)
    const openingAxis = new Vector3(0.52, 0.256, -1).normalize()
    const city = new Geometry()
    for (let i = 0; i < 540; i++) {
      const a = i * 2.39996323
      const r = 111 + random() * 179
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      const opening = Math.max(0, ((x - 34) * openingAxis.x + z * openingAxis.z) / Math.hypot(x - 34, z))
      const top = -51 + random() ** 2.3 * 152 + (i % 15 === 0 ? 53 : 0) - 156 * opening ** 18
      if (top < -121) continue
      const bottom = -142
      const w = 5 + random() * 14, d = 5 + random() * 13
      const tint = random() > 0.5 ? 0x0e1520 : 0x181729
      city.block(x, (top + bottom) / 2, z, w, top - bottom, d, tint, i % 4 === 0 ? w * 0.14 : 0, 1)
      if (i % 3 !== 2) {
        const h = random() * 14
        city.block(x, top + h / 2, z, w * 0.68, h, d * 0.85, tint, 0, 1)
        if (i % 5 === 0) city.block(x, top + h + 8, z, 0.29, 16, 0.29, tint, 0, 1)
      }
    }
    for (let i = 0; i < 155; i++) {
      const a = TAU * random(), r = Math.sqrt(random()) * 109
      const top = -34 - random() * 67
      city.block(Math.cos(a) * r, top - 48, Math.sin(a) * r, 5 + random() * 16, 96, 7 + random() * 7, 0x111322, 0, 1)
    }
    city.attach(scene, cityShader(this.cycle))
  }

  private suspended(scene: Scene, materials: Materials) {
    const random = randomSource(991)
    const kit = new Architecture()
    for (let i = 0; i < 39; i++) {
      const angle = TAU * (i + random() * 0.82) / 39
      // Reserve the entire 78–91 unit menu orbit, including the narrower views.
      const r = 105 + random() * 69
      const x = Math.sin(angle) * r, z = Math.cos(angle) * r
      const y = -2 + random() * 188
      const h = 12 + random() ** 2 * 62, w = 2.4 + random() * 5.7
      const color = i % 3 === 0 ? CYAN : i % 3 === 1 ? 0xff5264 : 0xffb978
      kit.stone.block(x, y, z, w, h, w, 0x151b29, 0.26)
      kit.metal.block(x, y - h * 0.48, z, w * 0.67, h * 0.39, w * 0.8, 0x121825, 0.15)
      kit.stone.block(x + w * 0.52, y + h * 0.15, z, w * 0.29, h * 0.84, w * 0.45, 0x1b2230)
      kit.light.trim(x, y - h * 0.45, z, w + 0.08, w + 0.08, 0.28, 1, 0.155, 0, color)
      kit.light.block(x - w * 0.49, y + h * 0.16, z + w * 0.38, 0.19, h * 0.5, 0.2, color)
      for (let j = 0; j < 3; j++) {
        const offset = (j - 1) * w * 0.31
        const rise = random() * 8
        kit.metal.block(x + offset, y + h * 0.5 + rise / 2, z, 0.13, rise, 0.13, 0x101320)
        kit.light.block(x + offset, y + h * 0.5 + rise, z, 0.21, 0.23, 0.21, color)
        const drop = random() * 10
        kit.metal.block(x + offset, y - h * 0.65 - drop / 2, z, 0.25, drop, 0.25, 0x0f131c)
      }
    }
    kit.build(materials, scene)
  }
}
