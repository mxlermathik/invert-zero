import {
  Group, Mesh, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, type Scene,
} from 'three'
import { Architecture, Geometry } from './Geometry'
import { glazing } from './Glazing'
import type { DayCycle } from './atmosphere/DayCycle'
import { Planting } from './Planting'
import { PARK, randomSource, type Mark, type Materials } from './Textures'
import type { Course } from './ProceduralCourseGenerator'

const TAU = Math.PI * 2

function lake(scene: Scene, materials: Materials, cycle: DayCycle) {
  const water = new Mesh(new PlaneGeometry(610, 610), new ShaderMaterial({
    uniforms: { ...cycle.uniforms, uNoise: { value: materials.noise } },
    vertexShader: `
      varying vec3 vPosition;
      void main() {
        vPosition = (modelMatrix*vec4(position,1.)).xyz;
        gl_Position = projectionMatrix*viewMatrix*vec4(vPosition,1.);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition;
      uniform sampler2D uNoise;
      uniform float uTime, uDensity;
      uniform vec3 uSun, uMoon, uPhase, uHaze;
      void main() {
        vec3 ray = normalize(vPosition-cameraPosition);
        vec2 uv = vPosition.xz*vec2(.029,.092);
        float ripple = texture2D(uNoise,uv+vec2(.002,-.006)*uTime).r
          + texture2D(uNoise,uv*.64+vec2(-.005,.004)*uTime).r-1.;
        vec3 n = normalize(vec3(.05*ripple,1.,.165*ripple));
        vec3 r = reflect(ray,n);
        float gleam = pow(max(0.,dot(uSun,r)),128.)*(1.-uPhase.z);
        vec3 ink = mix(vec3(.19,.478,.452), vec3(.559,.793,.731),.35+ripple*.58);
        ink *= 1.-.33*uPhase.y-.8*uPhase.z;
        ink = mix(ink,uHaze,pow(1.-abs(ray.y),3.7));
        ink += vec3(1.,.888,.49)*gleam;
        ink += vec3(.52,.72,.92)*pow(max(0.,dot(uMoon,r)),94.)*uPhase.z;
        float mist = 1.-exp(-pow(length(vPosition-cameraPosition)*uDensity,2.));
        gl_FragColor = vec4(mix(ink,uHaze,mist),1.);
      }
    `,
  }))
  water.position.y = -29
  water.rotation.x = -Math.PI / 2
  scene.add(water)
}

function skyline(scene: Scene, windows: Geometry, stone: Geometry) {
  const random = randomSource(1824)
  const city = new Geometry()
  for (let i = 0; i < 162; i++) {
    const a = i * 2.39996323
    const radius = 129 + random() * 105
    const x = Math.cos(a) * radius, z = -Math.sin(a) * radius
    const w = 9 + random() * 16, d = 8 + random() * 16
    const corridor = Math.max(0, ((x - 34) * 0.5 - z * 0.866) / Math.hypot(x - 34, z))
    const y = -14 + random() ** 2 * 112 + (i % 7 ? 0 : 44) - corridor ** 8 * 58
    if (y < -20) continue
    const h = 32 + y, color = [0xebc99e, 0x9ebdba, 0xe6ded0, 0xc5927b][i % 4]
    const inset = i % 2 ? 0.54 : 1.5
    city.block(x, y - h / 2, z, w, h, d, color, inset)
    if (i % 7) {
      windows.block(x, y - h / 2 - 1, z, w * 0.77, h - 1.6, d + 0.18, 0xffffff, 0, 3.2)
      windows.block(x, y - h / 2 - 1, z, w + 0.18, h - 1.6, d * 0.73, 0xffffff, 0, 3.2)
    }
    const crown = 3 + random() * 8
    city.block(x, y + crown / 2, z, w * 0.64, crown, d * 0.68, color)
    if (i % 4 === 1) stone.block(x - 1.9, y + crown + 3, z, 0.32, 7, 0.32, 0x668181)
    for (let j = 0; j < 4; j++)
      city.block(x, y - 2.7 - 3.1 * j, z, w + 0.4, 0.4, d + 0.4, color, inset)
  }
  city.attach(scene, new MeshLambertMaterial({ vertexColors: true }))
}

// A stepped glass conservatory replaces the central monolith. Its largest
// balcony, including the planted edge, fits inside the non-playable core.
function conservatory(scene: Scene, course: Course, kit: Architecture, gardens: Geometry, glass: Geometry) {
  const random = randomSource(886)
  const plants = new Planting()
  const roof = course.finish.face + 1
  const { wall, bronze, pine, lamp } = PARK
  glass.block(0, 50, 0, 17.4, 165, 17.4, 0xffffff, 3.1, 2.9)
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + Math.PI / 8
    const x = Math.cos(a) * 9.4, z = -Math.sin(a) * 9.4
    kit.stone.block(x, 51, z, 1.6, 166, 1.6, wall, 0.26)
    kit.metal.block(x * 1.061, 51, z * 1.061, 0.85, 166.3, 0.85, bronze, 0.12)
  }
  for (let y = -21; y <= roof; y += 14) {
    kit.stone.arc(11.25, y - 0.64, 7.2, 1.25, 0, TAU, wall)
    kit.metal.arc(11.95, y - 1.55, 4.3, 0.72, 0, TAU, pine)
    kit.light.arc(14.86, y - 0.86, 0.108, 0.104, 0, TAU, lamp)
    gardens.arc(11.82, y, 5.94, 0.18, 0, TAU, 0x699641)
    for (let k = 0; k < 15; k++) {
      const a = k * TAU / 15 + y * 0.014
      const x = 12.17 * Math.cos(a), z = -12.17 * Math.sin(a)
      if (k % 5 === 0) plants.lamp(x, y + 0.1, z, a + Math.PI)
      else plants.tree(x, y + 0.1, z, 4.5 + random() * 3.7, k % 7 === 0 ? 3 : k % 3, k % 3 === 1)
      if (k % 3 === 0) continue
      gardens.arc(14.24, y + 0.57, 1.18, 1.25, a, a + 0.31, 0x407138)
      for (let j = 0; j < 4; j++) {
        const angle = a + 0.02 + random() * 0.25, len = 1.44 + random() * 3.85
        gardens.block(Math.cos(angle) * 14.94, y + 0.37 - len / 2, -Math.sin(angle) * 14.94,
          0.32, len, 0.44, j % 2 ? 0x547d2d : 0x84a541)
      }
    }
  }
  for (let side = 0; side < 4; side++) {
    const a = side * Math.PI / 2
    const x = -Math.sin(a) * 8.86, z = Math.cos(a) * 8.86
    kit.print.facade(x, roof - 5.8, z, 6.81, 5.42, a, 0xffe6ba, 'logo')
    const starts = course.checkpoints.filter((p, i, all) => i === 0 || p.sector !== all[i - 1].sector)
    for (const p of starts) {
      const y = Math.floor((p.face + 21) / 14) * 14 - 14
      kit.print.facade(x, y, z, 5.4, 6.2, a, 0xffebc5, ('0' + (p.sector + 1)) as Mark)
    }
  }
  kit.stone.block(0, roof, 0, 20, 1.04, 20, wall, 4)
  gardens.block(0, roof + 0.56, 0, 19.52, 0.18, 19.52, 0x8cad48, 4)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 14) * 8
    plants.tree(Math.sin(a) * r, roof + 0.65, Math.cos(a) * r, 12 - i * 0.45, i % 4, i % 3 === 0)
  }
  plants.attach(scene)
}

export function buildPark(scene: Scene, course: Course, materials: Materials, cycle: DayCycle) {
  const kit = new Architecture(), gardens = new Geometry(), glass = new Geometry()
  const random = randomSource(8665)
  const terraces = new Group()
  const banks = new Architecture(), hedges = new Geometry()
  const plants = new Planting()
  const greenery = new MeshLambertMaterial({ vertexColors: true })
  lake(scene, materials, cycle)
  skyline(scene, glass, kit.stone)
  conservatory(scene, course, kit, gardens, glass)

  // A waterfront park at the base, then staggered promenades as the run climbs.
  for (const [level, y] of [-5, 28, 62, 94, 128].entries()) {
    const radius = level === 0 ? 69 : 75 + (level % 2) * 9
    const width = level === 0 ? 27 : 15
    for (let i = 0; i < 12; i++) {
      if (level && ((i + level * 2) % 4 < 2 || (level === 1 && i === 1))) continue
      const a = i * TAU / 12 + level * 0.44
      const b = a + TAU / 12 - (level ? 0.057 : 0.007)
      banks.stone.arc(radius, y - 1.19, width, 2.2, a, b, 0xd7b899)
      banks.metal.arc(radius, y - 2.8, width - 2.2, 1.17, a, b, 0x496669)
      banks.light.arc(radius - width / 2, y - 0.55, 0.12, 0.142, a, b, 0xffde9d)
      hedges.arc(radius, y - 0.05, width - 0.2, 0.1, a, b, 0x75a14c)
      hedges.arc(radius - 1, y + 0.014, 3.15, 0.022, a, b, 0xefce9f)
      hedges.arc(radius - width / 2 + 0.87, y + 0.53, 1.12, 1.06, a + 0.027, b - 0.027, 0x41733d)
      const r = radius - 3.36
      for (const t of [a + 0.07, b - 0.07]) {
        plants.lamp(r * Math.cos(t), y, -r * Math.sin(t), t + Math.PI)
        if (!level) banks.stone.block(radius * Math.cos(t), -19, -radius * Math.sin(t), 4, 26, 4, 0xc6aa91, 0.5)
      }
      const m = (a + b) / 2
      plants.bench(r * Math.cos(m), y, -r * Math.sin(m), m + Math.PI)
      for (let j = 0; j < (level ? 9 : 18); j++) {
        const angle = a + 0.041 + (b - a - 0.082) * random()
        const distance = radius + (j % 4 ? 1.4 + random() * (width * 0.5 - 2.4) : -width * 0.5 + 2.45)
        const height = 5.3 + random() * (level ? 9.7 : 13.4)
        const index = j % 6 === 1 ? 3 : j % 7 === 4 ? 4 : (i + j) % 3
        plants.tree(Math.cos(angle) * distance, y, -Math.sin(angle) * distance, height, index, j % 5 === 0)
      }
    }
  }
  glass.attach(scene, glazing(cycle, true))
  gardens.attach(scene, greenery)
  kit.build(materials, scene)
  hedges.attach(terraces, greenery)
  plants.attach(terraces)
  banks.build(materials, terraces)
  scene.add(terraces)
  return (_time: number, menu: boolean) => {
    // Keep the entire turntable orbit clear of the upper promenades.
    terraces.visible = !menu
  }
}
