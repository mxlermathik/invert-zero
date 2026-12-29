import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { Architecture } from './Geometry'
import { SECTORS, heading, type Course } from './ProceduralCourseGenerator'
import { AMBER, CYAN, GOLD, PINK, paint, randomSource, type Materials } from './Textures'

const COLORS = [CYAN, PINK, 0x64ceff, AMBER, GOLD]

function sign(sector: number) {
  const color = '#' + COLORS[sector].toString(16).padStart(6, '0')
  const random = randomSource(sector + 419)
  return paint(512, 896, ctx => {
    ctx.fillStyle = color
    ctx.fillRect(56, 125, 395, 4)
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(58 + i * 22, 72, 12, 31)
    }
    ctx.font = 'bold 32px Arial, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('S E C T O R', 454, 100)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#e9efff'
    ctx.save()
    ctx.translate(256, 530)
    ctx.scale(0.73, 1)
    ctx.font = '900 495px Arial, sans-serif'
    ctx.fillText('0' + (sector + 1), 0, 0)
    ctx.restore()
    ctx.clearRect(0, 353, 512, 7)
    ctx.fillStyle = color
    ctx.fillRect(56, 596, 397, 79)
    ctx.fillStyle = '#081122'
    ctx.font = '900 43px Arial, sans-serif'
    ctx.fillText(SECTORS[sector].split('').join(' '), 255, 651, 348)
    ctx.fillStyle = '#61778f'
    for (let k = 0; k < 49; k++) ctx.fillRect(57 + k * 8, 759, 2 + random() * 4, 45)
    ctx.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 4600; i++) ctx.fillRect(random() * 512, random() * 896, random() * 3, 1)
  })
}

/** Free-standing mileposts, kept outside the 46-unit playable track envelope. */
export function addSectorBeacons(scene: Group, course: Course, materials: Materials) {
  const start = course.checkpoints.filter((p, i, all) => i === 0 || p.sector !== all[i - 1].sector)
  const beacons = new Group()
  const face = new PlaneGeometry(5.2, 9.1)
  for (const p of start) {
    const kit = new Architecture()
    const { stone, metal, light, ribbons } = kit
    const hue = COLORS[p.sector]
    const yaw = heading(p, course.platforms[p.id + 1])
    let lateral = 13.8
    const along = 15.6
    let x = 0, z = 0
    do {
      x = p.center.x + Math.sin(yaw) * along + Math.cos(yaw) * lateral
      z = p.center.z - Math.cos(yaw) * along + Math.sin(yaw) * lateral
      lateral += 0.3
    } while (Math.hypot(x, z) < 52)
    stone.block(0, 0, 0, 5.4, 10.1, 1.65, 0x131b29, 0.25)
    metal.block(-2.87, 0.37, 0, 0.42, 11.6, 1.74, 0x263344, 0.12)
    light.block(-2.87, 0.78, 0.89, 0.144, 9.7, 0.075, hue)
    ribbons.add([-2.87, -4.06, 0.946], [-2.87, 5.63, 0.946], hue, 1.3)
    metal.block(2.42, -1.6, 0, 0.59, 10.2, 1.78, 0x0d1523, 0.1)
    metal.block(-0.15, 4.82, 0.62, 4.97, 0.51, 0.83, 0x1b2537)
    metal.block(-0.31, -5.15, 0, 4.58, 0.62, 1.43, 0x0b121e)
    light.block(-0.31, -5.47, 0, 4.42, 0.11, 1.31, hue)
    for (let k = 0; k < 8; k++) {
      metal.block(2.47, 2.98 - 0.81 * k, 0.87, 0.47, 0.31, 0.18, 0x202c42)
      if (k <= p.sector) light.block(2.48, 3.17 - 0.81 * k, 0.93, 0.3, 0.06, 0.1, hue)
    }
    for (let k = 0; k < 3; k++) {
      const len = [3.7, 6.4, 1.92][k]
      metal.block(-1.9 + k * 1.33, -5 - len / 2, 0, 0.095, len, 0.095, 0x131b2b)
      light.block(-1.9 + k * 1.33, -5 - len, 0, 0.11, 0.21, 0.11, hue)
    }
    const group = kit.build(materials, beacons)
    const plane = new Mesh(face, new MeshBasicMaterial({ map: sign(p.sector), alphaTest: 0.32 }))
    plane.position.set(-0.18, 0, 0.845)
    group.add(plane)
    group.position.set(x, p.face + 4.2, z)
    group.rotation.y = -Math.atan2(x - p.center.x, p.center.z - z)
  }
  scene.add(beacons)
  return beacons
}
