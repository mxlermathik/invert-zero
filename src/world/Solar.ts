import {
  BoxGeometry, CylinderGeometry, Group, MeshStandardMaterial, TorusGeometry, Mesh, MeshBasicMaterial, Vector3, type Scene,
} from 'three'
import { Architecture, Geometry } from './Geometry'
import { glazing } from './Glazing'
import type { DayCycle } from './atmosphere/DayCycle'
import { Instances } from './Instances'
import type { Course } from './ProceduralCourseGenerator'
import { randomSource, SOLAR, type Mark, type Materials } from './Textures'

const TAU = Math.PI * 2
const { ice, seam, steel, amber, rail } = SOLAR
const point = (r: number, y: number, a: number) => new Vector3(Math.cos(a) * r, y, -Math.sin(a) * r)

export function buildDock(scene: Scene, course: Course, materials: Materials, cycle: DayCycle) {
  const panel = new MeshStandardMaterial({ metalness: 0.21, roughness: 0.37, vertexColors: true })
  const paint = panel.clone()
  paint.vertexColors = false
  const pylons = new Instances(new BoxGeometry(), paint)
  const struts = new Instances(new CylinderGeometry(1, 1, 1, 8), paint)
  const kit = new Architecture(), facade = new Geometry(), glass = new Geometry()
  const roof = course.finish.face
  const seeded = randomSource(670)
  const windows = glazing(cycle, false)

  // Open, four-spined elevator with glazed lift shafts, service bridges and sun shields.
  glass.block(0, 40, 0, 11.6, 215, 11.6, ice, 2.45, 2.9)
  for (let side = 0; side < 4; side++) {
    const a = side * TAU / 4
    const c = Math.cos(a), s = Math.sin(a)
    const spine = (u: number, y: number, depth: number, w: number, h: number, d: number, color: number) =>
      pylons.at(c * u - s * depth, y, s * u + c * depth, w, h, d, color, -a)
    for (const k of [-1, 1]) {
      spine(k * 6.2, 36, 7.8, 1.26, 213, 2.4, steel)
      spine(k * 6.2, 36, 9.2, 0.52, 214, 0.61, seam)
      for (let i = 0; i < 13; i++) {
        const y = i * 16.4 - 62
        spine(k * 6.2, y, 9.8, 2.75, 15.92, 1.24, ice)
        spine(k * 6.2, y + 5.7, 10.49, 2.47, 0.66, 0.3, i % 4 === 1 ? amber : steel)
        spine(k * 5.02, y - 0.5, 10.49, 0.28, 12.35, 0.36, steel)
        for (let j = 0; j < 5; j++) spine(k * 6.27, y - 5.4 + j * 0.39, 10.5, 1.31, 0.18, 0.21, seam)
      }
    }
    const mid = (r: number, y: number, w: number, h: number, mark: Mark) =>
      kit.print.facade(-s * r, y, c * r, w, h, a, ice, mark)
    for (const p of course.checkpoints.filter((p, i, all) => i === 0 || p.sector !== all[i - 1].sector)) {
      spine(0, p.face + 4.65, 9.13, 8.66, 9.21, 0.66, seam)
      mid(9.49, p.face + 4.67, 6.94, 7.04, ('0' + (p.sector + 1)) as Mark)
      spine(0, p.face + 0.13, 9.5, 7.7, 0.31, 0.15, amber)
    }
    spine(0, roof - 5.31, 8.13, 9.32, 13.95, 1, seam)
    mid(8.67, roof - 3.92, 7.85, 7.3, 'logo')
    mid(8.67, roof - 8.77, 5.8, 2.38, 'serial')
    for (let j = 0; j < 7; j++) {
      const h = 2.2 + seeded() * 9.4
      spine(-3.54 + j * 1.18, roof + 1.66 + h / 2, 7.44, 0.36, h, 0.45, steel)
    }
  }
  for (const y of [-20, 1, 32, 66, 91, 112, roof + 3.1]) {
    const r = y > roof ? 13.77 : 11.69
    facade.arc(r, y, 3.15, 1.36, 0, TAU, ice)
    glass.arc(r, y - 1.11, 3.12, 0.86, 0, TAU, ice)
    facade.arc(r, y - 1.76, 2.85, 0.58, 0, TAU, steel)
    for (let k = 0; k < 16; k++) {
      const a = k * TAU / 16
      kit.light.arc(r + 1.58, y + 0.12, 0.028, 0.13, a + 0.084, a + 0.34, k % 4 ? rail : amber)
      struts.between(point(9, y - 5.6, a), point(r, y - 1.24, a), 0.21, steel)
    }
  }

  // The outside habitat leaves the entire race volume and menu orbit open.
  for (let k = 0; k < 12; k++) {
    const a = TAU * (k + 0.17) / 12
    const r = 112 + (k % 3) * 9
    const pos = point(r, 0, a)
    const height = 114 + seeded() * 104
    pylons.at(pos.x, height * 0.5 - 45, pos.z, 7.36, height, 8.32, ice, a)
    pylons.at(pos.x * 0.97, height * 0.5 - 52, pos.z * 0.97, 3.2, height, 5.94, seam, a)
    for (const s of [-1, 1]) {
      const wing = point(r - 3.38, 0, a + s * 0.044)
      pylons.at(wing.x, height * 0.5 - 39, wing.z, 3.14, height + 4.3, 1.63, steel, a)
      for (let i = 0; i < 4; i++) {
        const y = -24 + 46 * i
        struts.between(point(r, y + 13, a + s * 0.01), point(112, y, a + s * 0.157), 0.85, ice)
      }
    }
    for (let i = 0; i < 6; i++)
      pylons.at(pos.x * 0.945, -27 + i * 26, pos.z * 0.945, 2.31, 2.33, 6.2, i % 2 ? ice : amber, a)
    for (let i = 0; i < 4; i++) {
      const y = -24 + 46 * i
      if ((i + k) % 4 === 1) continue
      const end = a + TAU / 12 - 0.033
      facade.arc(112, y, 8.75, 2.34, a, end, ice)
      glass.arc(112, y + 2.94, 8.32, 3.65, a, end, ice)
      facade.arc(112, y + 5.24, 8.73, 1.12, a, end, steel)
      kit.light.arc(107.47, y, 0.41, 0.42, a + 0.022, end - 0.035, i % 2 ? 0xffd690 : 0xbcf6ff)
    }
  }

  const array = new Group()
  const panels = new Geometry()
  const mount = new Geometry()
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7
    const p = point(169, 16 + (i % 3) * 47, a)
    for (let k = -3; k <= 3; k++) {
      mount.block(p.x + k * 5.4, p.y, p.z, 5.3, 32, 0.84, steel)
      for (let j = -2; j <= 2; j++)
        panels.block(p.x + k * 5.4, p.y + j * 6.28, p.z, 5, 5.93, 1, ice, 0, 1.1)
    }
    mount.block(p.x, p.y - 17.1, p.z, 48, 1.44, 1.74, ice)
  }
  panels.attach(array, windows)
  mount.attach(array, panel)
  array.rotation.z = -0.21
  scene.add(array)
  const crown = new Group()
  for (let i = 0; i < 3; i++) {
    const arc = new Mesh(new TorusGeometry(12.4, 0.34, 8, 61, 1.82), new MeshBasicMaterial({ color: i === 1 ? 0xffd496 : 0xc3eeff }))
    arc.rotation.set(Math.PI / 2, 0, i * TAU / 3)
    crown.add(arc)
  }
  crown.position.y = roof + 11.3
  crown.rotation.z = 0.18
  scene.add(crown)
  glass.attach(scene, windows)
  facade.attach(scene, panel)
  struts.attach(scene)
  pylons.attach(scene)
  kit.build(materials, scene)
  return (time: number) => {
    array.rotation.y = 0.22 + time * 0.003
    crown.rotation.y = time * 0.112
  }
}
