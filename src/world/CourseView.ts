import {
  AdditiveBlending, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  NormalBlending, PlaneGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector3,
} from 'three'
import { Architecture, contour } from './Geometry'
import { AMBER, CYAN, GOLD, PINK, WHITE, paint, type Mark, type Materials } from './Textures'
import { heading, SECTORS, type Course } from './ProceduralCourseGenerator'
import type { EndlessChunk } from './EndlessGenerator'
import { columnShader, finishShader } from './Shaders'
import { Grass } from './atmosphere/Grass'
import type { DayCycle } from './atmosphere/DayCycle'
import type { EnergyRing, Platform } from '../gameplay/PlatformBehaviors'
import type { Run } from '../gameplay/Run'
import type { SceneId } from './Scenes'

function platform(kit: Architecture, p: Platform, next: Platform | undefined, local: boolean, tint?: number) {
  const { stone, metal, light, glow, print } = kit
  const { x, y, z } = local ? new Vector3() : p.center
  const w = p.width, d = p.depth, h = p.height
  const gate = p.kind === 'checkpoint' || p.kind === 'finish'
  const cracked = p.kind === 'crumble', boost = p.kind === 'boost'
  const trim = cracked ? 0.26 : gate ? 0.65 : 0.4
  const yaw = next ? heading(p, next) : 0
  const special = cracked || boost || p.kind === 'moving'
  stone.block(x, y, z, w, h, d, 0x1b2230, trim, 4, special ? metal : kit.deck,
    special ? (cracked ? 0x446175 : 0x38485c) : 0xffffff)
  metal.block(x, y, z, w + 0.028, h * 0.43, d + 0.028, 0x0c111c, trim)
  for (const up of [1, -1]) {
    const top = y + up * h / 2
    const base = up === 1 ? CYAN : PINK
    const accent = gate ? GOLD : boost ? AMBER : cracked ? 0xff5238 : tint ?? base
    const color = gate && up === 1 ? GOLD : base
    metal.trim(x, top + up * 0.003, z, w + 0.033, d + 0.033, trim, up, 0.16, 0.28, 0x0b1623)
    light.trim(x, top + up * 0.008, z, w + 0.045, d + 0.045, trim, up, 0.086, 0.085, color)
    light.trim(x, top + up * 0.012, z, w - 0.42, d - 0.42, trim * 0.83, up, 0, 0.02, accent)
    glow.trim(x, top, z, w + 0.066, d + 0.066, trim, up, 0.42, 0, color, true)
    const ring = contour(x, z, w + 0.06, d + 0.06, trim)
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = ring[i], [c, e] = ring[(i + 1) % ring.length]
      const sy = top - up * 0.021
      kit.ribbons.add([a, sy, b], [c, sy, e], gate ? GOLD : color, gate ? 1.65 : 1.17)
    }
    const plate = top + up * 0.021
    if (gate || boost) {
      light.trim(x, plate, z, w - 0.88, d - 0.88, 0.64, up, 0, 0.11, accent)
      light.trim(x, top - up * 0.22, z, w + 0.044, d + 0.044, trim, up, 0.085, 0, GOLD)
    }
    const marker: Mark = boost ? 'boost' : next?.action === 'cancel' ? 'cancel' :
      next?.action === 'flip' ? 'flip' : next?.action === 'dash' ? 'dash' :
      cracked ? 'crumble' : p.kind === 'moving' ? 'move' : 'arrow'
    if (next) {
      const advance = (gate ? 0.29 : 0.214) * w
      const ax = x + Math.sin(yaw) * advance
      const az = z - Math.cos(yaw) * advance
      const size = boost ? 3.85 : marker === 'arrow' ? 1.8 : 2.45
      const icon = marker === 'flip' || marker === 'cancel' ? (up === 1 ? PINK : CYAN) : accent
      print.flat(ax, plate, az, size, size, yaw, icon, up, marker)
      for (let k = -1; k <= 1; k += 2) {
        const offset = w * 0.29 * k
        const stripeX = x + Math.cos(yaw) * offset, stripeZ = z + Math.sin(yaw) * offset
        light.flat(stripeX, plate, stripeZ, 0.046, w * 0.51, yaw, accent, up)
        for (let i = 0; i < 6; i++) {
          const t = (i - 3) * 0.26
          light.flat(stripeX + Math.sin(yaw) * t + Math.cos(yaw) * k * 0.13, plate,
            stripeZ - Math.cos(yaw) * t + Math.sin(yaw) * k * 0.13, i % 3 === 0 ? 0.205 : 0.095, 0.047,
            yaw, accent, up)
        }
      }
    }
    if (gate && p.kind !== 'finish') print.flat(x, plate, z, 2.68, 2.68, yaw, WHITE, up, 'checkpoint')
    if (cracked) {
      for (const k of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const angle = k * (i % 2 ? 0.74 : -0.21)
          light.flat(x + k * (1.29 + 0.28 * i), plate, z + (i - 2) * 0.89, 0.018, 1.16, angle, 0x91c6df, up)
        }
      }
      for (const dz of [-1, 1]) print.flat(x, plate, z + dz * (d / 2 - 0.53), w - 1.4, 0.58, 0, AMBER, up, 'stripe')
    }
    if (boost) {
      for (const dx of [-1, 1]) print.flat(x + dx * (w / 2 - 0.74), plate, z, d - 2, 0.7, Math.PI / 2, AMBER, up, 'stripe')
    }
    if (!gate && !boost) {
      print.flat(x - Math.sin(yaw) * 1.3, plate, z + Math.cos(yaw) * 1.3, 1.1, 0.78, yaw, 0x7d8c9b, up, 'serial')
    }
  }
  for (let side = 0; side < 4; side++) {
    const a = side * Math.PI / 2
    const nx = -Math.sin(a), nz = Math.cos(a)
    const sx = x + nx * (w / 2 + 0.024), sz = z + nz * (d / 2 + 0.024)
    const color = gate ? GOLD : cracked ? 0xff5038 : boost ? AMBER : tint ?? 0xb8c3d6
    print.facade(sx, y, sz, gate ? 2.12 : 1.34, h * 0.53, a, color, gate ? 'logo' : 'serial')
    for (const k of [-1, 1]) {
      const dx = sx + Math.cos(a) * k * w * 0.31
      const dz = sz + Math.sin(a) * k * w * 0.31
      const length = w * 0.23
      metal.block(dx, y, dz, side % 2 ? 0.075 : length, h * 0.45, side % 2 ? length : 0.075, 0x252e40)
      if (cracked || gate || boost) {
        print.facade(dx + nx * 0.047, y, dz + nz * 0.047, length, h * 0.33, a, color, 'stripe')
      } else {
        light.facade(dx + nx * 0.047, y + 0.01, dz + nz * 0.047, 0.29, 0.075, a, k > 0 ? CYAN : PINK)
      }
    }
  }
}

function ringMap() {
  return paint(512, 512, ctx => {
    ctx.translate(256, 256)
    const circle = (radius: number, width: number, color: string, a = 0, b = 2 * Math.PI) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.arc(0, 0, radius, a, b)
      ctx.stroke()
    }
    ctx.shadowColor = '#126bff'
    ctx.shadowBlur = 38
    circle(185, 16, '#147aff')
    circle(185, 10, '#25baff')
    ctx.shadowBlur = 8
    circle(182, 3.5, '#d7faff')
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3
      circle(214, 4, '#73beff', a, a + 1.82)
      circle(202, 9, '#0f7fff', a + 0.13, a + 0.68)
      circle(160, 2, '#4fa6ff', a, a + 1.02)
    }
    for (let i = 0; i < 48; i++) {
      const a = i * Math.PI / 24
      circle(199, i % 4 === 0 ? 12 : 6, '#abdeff', a, a + 0.013)
    }
  })
}

function markerMap() {
  return paint(256, 256, ctx => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 122)
    g.addColorStop(0, '#000c')
    g.addColorStop(0.7, '#050518aa')
    g.addColorStop(1, '#0000')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 6
    ctx.translate(128, 128)
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2)
      ctx.beginPath()
      ctx.arc(0, 0, 86, 0.14, 1.43)
      ctx.stroke()
      ctx.fillStyle = '#fff'
      ctx.fillRect(-3, 64, 6, 43)
    }
    ctx.fillRect(-6, -6, 12, 12)
  })
}

class Section {
  readonly root = new Group()
  readonly architecture = new Group()
  readonly dynamics: { p: Platform, group: Group }[] = []
  readonly rings: { ring: EnergyRing, mesh: Mesh }[] = []
  readonly columns: { id: number, group: Group }[] = []

  constructor(parent: Group) {
    this.root.add(this.architecture)
    parent.add(this.root)
  }

  dispose() {
    this.root.removeFromParent()
    // Only the architecture owns buffers. Rings, beams, sprites and all
    // materials share resources with the permanent five sectors.
    this.architecture.traverse(node => {
      if (node instanceof Mesh) node.geometry.dispose()
    })
    this.root.clear()
  }

  update(time: number, checkpointId: number) {
    for (const { p, group } of this.dynamics) {
      group.visible = p.solid
      group.position.copy(p.center)
      if (p.warning) {
        group.position.x += Math.sin(time * 93) * 0.082
        group.position.z += Math.sin(time * 63) * 0.071
        group.rotation.z = Math.cos(time * 72) * 0.016
      } else group.rotation.z = 0
    }
    for (const { mesh, ring } of this.rings) {
      mesh.visible = !ring.cooldown
      mesh.rotation.z = time * 0.84 + ring.target
    }
    for (const { id, group } of this.columns) group.visible = id > checkpointId
  }
}

// Continue the central lift through the new floors, well inside the playable radius.
function lift(kit: Architecture, chunk: EndlessChunk) {
  const { entry, exit, accent, route, bypass } = chunk
  const height = exit.face - entry.face
  const mid = entry.face + height / 2
  kit.metal.block(0, mid, 0, 9.6, height, 9.6, 0x121e30, 2.4)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    const x = 7.6 * Math.cos(a), z = 7.6 * Math.sin(a)
    kit.stone.block(x, mid, z, 1.65, height, 1.65, 0x26374a, 0.29)
    kit.light.block(x * 1.12, mid, z * 1.12, 0.11, height - 1.6, 0.11, accent)
    kit.metal.arc(8.35, exit.face - 1.3, 5, 1.2, a, a + 0.74, 0x202c40)
    kit.light.arc(10.88, exit.face - 1, 0.1, 0.12, a, a + 0.57, accent)
  }
  // The outgoing marker belongs to the new chunk, including the original gate.
  const mark = (p: Platform, to: Platform, icon: Mark, color: number) => {
    const yaw = heading(p, to), r = p.width * 0.32
    kit.print.flat(p.center.x + Math.sin(yaw) * r, p.face + 0.062, p.center.z - Math.cos(yaw) * r,
      2.15, 2.15, yaw, color, 1, icon)
  }
  const action = route[0].action
  mark(entry, route[0], action === 'cancel' || action === 'flip' || action === 'dash' ? action : 'arrow', accent)
  if (bypass.length) mark(bypass[0], bypass[1], 'arrow', CYAN)
}

export class CourseView {
  private base: Section
  private readonly grass: Grass
  private chunks = new Map<EndlessChunk, Section>()
  private markerTime?: number
  private ringMat = new MeshBasicMaterial({
    map: ringMap(), side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
  })
  private ringGeo = new PlaneGeometry(1, 1)
  private columnGeo = new CylinderGeometry(0.21, 0.71, 12, 24, 1, true)
  private coreGeo = new CylinderGeometry(0.018, 0.091, 11, 6)
  private core = new MeshBasicMaterial({ color: WHITE })
  private halo: SpriteMaterial
  private beam = columnShader()
  private finish = finishShader()
  private marker = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({
    transparent: true, depthWrite: false, map: markerMap(), side: DoubleSide,
  }))

  constructor(private parent: Group, private materials: Materials, course: Course, cycle: DayCycle) {
    this.halo = new SpriteMaterial({ color: GOLD, map: materials.halo, blending: AdditiveBlending, depthWrite: false })
    this.base = this.build(course.platforms, course.rings)
    this.grass = new Grass(parent, course.platforms, cycle)
    const f = course.finish
    const finish = new Mesh(new CircleGeometry(6.31, 96), this.finish)
    finish.rotation.x = -Math.PI / 2
    finish.position.set(f.center.x, f.top + 0.04, f.center.z)
    const gate = new Group()
    const gold = new MeshBasicMaterial({ color: GOLD })
    gate.rotation.y = -heading(course.platforms[f.id - 1], f)
    for (let i = 0; i < 3; i++) {
      const arc = new Mesh(new TorusGeometry(5.2 + i * 0.38, i === 1 ? 0.19 : 0.066, 8, 84, Math.PI), i === 1 ? gold : this.core)
      arc.position.z = -i * 0.4
      gate.add(arc)
    }
    gate.position.set(f.center.x, f.top, f.center.z)
    this.base.root.add(finish, gate)
    parent.add(this.marker)
  }

  private build(route: Platform[], rings: EnergyRing[], chunk?: EndlessChunk) {
    const section = new Section(this.parent)
    const batches = Array.from({ length: chunk ? 1 : SECTORS.length }, () => new Architecture())
    const add = (p: Platform, next: Platform | undefined, tint?: number) => {
      const dynamic = p.kind === 'moving' || p.kind === 'crumble'
      const kit = dynamic ? new Architecture() : batches[chunk ? 0 : p.sector]
      platform(kit, p, next, dynamic, tint)
      if (dynamic) {
        const group = kit.build(this.materials, section.architecture)
        group.position.copy(p.center)
        section.dynamics.push({ p, group })
      }
      if (p.kind !== 'checkpoint' && p.kind !== 'finish') return
      const group = new Group()
      const column = new Mesh(this.columnGeo, this.beam)
      column.position.y = 6
      const core = new Mesh(this.coreGeo, this.core)
      core.position.y = 5.5
      const sprite = new Sprite(this.halo)
      sprite.scale.set(4.5, 6.2, 1)
      sprite.position.y = 0.72
      group.add(column, core, sprite)
      group.position.set(p.center.x, p.face, p.center.z)
      section.columns.push({ id: p.id, group })
      section.root.add(group)
    }
    route.forEach((p, i) => add(p, route[i + 1], chunk?.accent))
    if (chunk) {
      const { bypass } = chunk
      for (let i = 1; i < bypass.length - 1; i++) add(bypass[i], bypass[i + 1], CYAN)
      lift(batches[0], chunk)
    }
    for (const batch of batches) batch.build(this.materials, section.architecture)
    for (const ring of rings) {
      const mesh = new Mesh(this.ringGeo, this.ringMat)
      mesh.position.copy(ring.position)
      mesh.scale.setScalar(2.78 * ring.radius)
      mesh.rotation.order = 'YXZ'
      mesh.rotation.y = -ring.yaw
      section.root.add(mesh)
      section.rings.push({ ring, mesh })
    }
    return section
  }

  scene(id: SceneId) {
    const blend = id === 'neon' ? AdditiveBlending : NormalBlending
    this.ringMat.blending = blend
    this.core.color.setHex(id === 'neon' ? WHITE : 0xffae26)
    this.beam.blending = blend
  }

  invalidateMarker() { this.markerTime = undefined }

  update(time: number, run: Run, menu: boolean) {
    const { climb, player, checkpoints } = run
    this.beam.uniforms.uTime.value = this.finish.uniforms.uTime.value = time
    const checkpointId = menu ? -1 : checkpoints.active.id
    this.base.update(time, checkpointId)
    let changed = false
    for (const [chunk, view] of this.chunks) {
      if (!climb?.chunks.includes(chunk)) {
        view.dispose()
        this.chunks.delete(chunk)
        changed = true
      }
    }
    if (climb) for (const chunk of climb.chunks) {
      let view = this.chunks.get(chunk)
      if (!view) {
        view = this.build(chunk.route, chunk.rings, chunk)
        this.chunks.set(chunk, view)
        changed = true
      }
      view.update(time, checkpointId)
    }
    if (changed) this.grass.setChunks(climb?.chunks)
    // The marker follows the simulated pose. Photo mode and extra display
    // frames between physics ticks cannot change which surface is underneath.
    const timeKey = menu ? -1 : run.timer.time
    if (this.markerTime === timeKey) return
    this.markerTime = timeKey
    const p = menu ? null : player.surfaceBelow(run.platforms)
    this.marker.visible = !!p
    if (p) {
      const dir = player.gravity.up
      const h = dir === 1 ? p.top : p.bottom
      const dist = Math.abs(h - player.position.y)
      this.marker.position.set(player.position.x, h + dir * 0.061, player.position.z)
      this.marker.rotation.x = -dir * Math.PI / 2
      this.marker.scale.setScalar(Math.min(2.65, 1.34 + dist * 0.092))
      this.marker.material.color.setHex(dir === 1 ? CYAN : PINK)
    }
  }
}

