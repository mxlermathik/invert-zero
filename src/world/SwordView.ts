import {
  BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, MathUtils,
  Mesh, MeshBasicMaterial, ShaderMaterial, Vector3, type Color, type Material, type PerspectiveCamera,
} from 'three'
import type { Sword } from '../gameplay/breach/Sword'
import type { BreachMaterials } from './BreachMaterials'

const axis = new Vector3(0, 1, 0), direction = new Vector3()
const rest = new Vector3(), tip = new Vector3()
// The point is offset from the grip axis by the curve of the spine.
const pointX = 0.043 * 0.75 + 0.061, pointY = 0.98 + 0.043 * 1.65
const lengthSq = pointX * pointX + pointY * pointY, curve = Math.atan2(pointX, pointY)

/** Facets store weights for energy, steel and white light. Scene changes only touch uniforms. */
function energy(core: Color, steel: Color, trail = false) {
  return new ShaderMaterial({
    side: DoubleSide, transparent: trail, depthWrite: !trail, depthTest: !trail, forceSinglePass: true,
    uniforms: { core: { value: core }, steel: { value: steel }, alpha: { value: 1 } },
    vertexShader: `
      uniform vec3 core, steel;
      attribute vec4 weights;
      varying vec4 vTint;
      void main() {
        vTint = vec4(core * weights.x + steel * weights.y + vec3(weights.z), weights.w);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float alpha;
      varying vec4 vTint;
      void main() {
        gl_FragColor = vec4(vTint.rgb, alpha * vTint.a);
        #include <colorspace_fragment>
      }
    `,
  })
}

/** A curved spine, faceted fuller and a luminous cutting edge, tapering to a chisel point. */
function katana(finishes: BreachMaterials) {
  const hilt = new Group()
  const { frame: armor, trim } = finishes
  const live = new MeshBasicMaterial()
  live.color = finishes.blade
  function band(y: number, radius: number, height: number, material: Material) {
    const piece = new Mesh(new CylinderGeometry(radius, radius, height, 8), material)
    piece.position.y = y
    piece.scale.z = 0.65
    hilt.add(piece)
    return piece
  }
  band(-0.16, 0.046, 0.32, armor)
  for (let i = 0; i < 7; i++) band(-0.045 - i * 0.041, 0.048, 0.011, i % 2 ? trim : live).rotation.z = 0.34
  band(-0.011, 0.134, 0.028, armor)
  band(0.007, 0.131, 0.009, live)
  band(0.022, 0.116, 0.022, trim)
  band(0.053, 0.068, 0.051, armor)
  band(0.081, 0.063, 0.008, live)

  const points: number[] = [], weights: number[] = []
  const profile = [
    [-0.054, 0], [-0.051, 0.004], [-0.043, 0.009], [-0.033, 0.013], [-0.025, 0.016],
    [-0.02, 0.016], [0.004, 0.017], [0.009, 0.017], [0.027, 0.013], [0.037, 0.007],
    [0.043, 0.006], [0.043, 0],
  ]
  const facets = [
    [0, 0.04, 0.003], [0.3, 0, 0.97], [0.95, 0, 0.32], [1, 0, 0.04], [0.28, 0, 0.008],
    [1, 0, 0], [1, 0, 0.6], [0, 0.12, 0.015], [0, 0.52, 0.05], [0, 1, 0.16], [0, 0.04, 0.008],
  ]
  for (const side of [-1, 1]) for (const [j, shade] of facets.entries()) {
    for (let i = 0; i < 16; i++) {
      for (const [k, edge] of [[0, 0], [1, 0], [1, 1], [1, 1], [0, 1], [0, 0]]) {
        const t = (i + k) / 16, [x, z] = profile[j + edge]
        const taper = 1 - t * 0.25
        points.push(x * taper + 0.061 * t * t, 0.07 + t * (0.91 + x * 1.65), t === 1 ? 0 : side * z * taper)
        weights.push(...shade, 1)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('weights', new Float32BufferAttribute(weights, 4))
  const blade = new Mesh(geometry, energy(finishes.blade, trim.color))
  blade.name = 'Katana'
  hilt.add(blade)
  return hilt
}

const steps = 64
function arc(out: Vector3, t: number) {
  const a = (1 - 2 * t) * 1.1
  return out.set(1.14 * Math.sin(a), 0.35 * Math.sin(a) + 0.36 - 0.39 * Math.cos(a), -0.18 - Math.cos(a))
}

/** Precompute a tapered ribbon. Draw ranges reveal its tip and trim its tail without new meshes. */
function ribbon(finishes: BreachMaterials) {
  const points: number[] = [], weights: number[] = [], indices: number[] = []
  const bands = [
    [-0.16, 0.45, 0, 0], [-0.05, 1, 0, 0.61], [-0.012, 1, 0.24, 0.94],
    [0, 0.4, 1, 1], [0.009, 0.4, 1, 0.95], [0.036, 1, 0, 0],
  ]
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = arc(direction, t), width = Math.sin(t * Math.PI) ** 0.7
    for (const [j, [offset, core, white, alpha]] of bands.entries()) {
      points.push(p.x, p.y + width * offset, p.z - offset * width)
      weights.push(core, 0, white, alpha * Math.min(1, width * 2))
      if (!i || !j) continue
      const n = i * bands.length + j, prev = n - bands.length
      indices.push(prev - 1, n - 1, n, n, prev, prev - 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('weights', new Float32BufferAttribute(weights, 4))
  geometry.setIndex(indices)
  const trail = new Mesh(geometry, energy(finishes.blade, finishes.trim.color, true))
  trail.name = 'Slash'
  trail.renderOrder = 5
  return trail
}

export class SwordView {
  readonly root = new Group()
  private readonly blade
  private readonly trail
  private readonly echo

  constructor(finishes: BreachMaterials) {
    this.blade = katana(finishes)
    this.trail = ribbon(finishes)
    this.echo = new Mesh(this.trail.geometry, energy(finishes.echo, finishes.trim.color, true))
    this.echo.name = 'Focus slash'
    this.echo.renderOrder = 4
    this.root.add(this.blade, this.trail, this.echo)
  }

  draw(sword: Sword, camera: PerspectiveCamera, equipped: boolean) {
    const { blade, trail, echo } = this
    const t = sword.sweep, side = sword.side
    this.root.position.copy(camera.position)
    this.root.quaternion.copy(camera.quaternion)
    blade.visible = equipped
    trail.visible = t < 1
    echo.visible = trail.visible && sword.focused
    // Freeze a connected swing at the reticle. Give a miss its full approach.
    const cut = MathUtils.lerp(sword.hit ? 0.5 : 0.16, 1, MathUtils.smoothstep(t, 0, 0.58))
    const recover = MathUtils.smoothstep(t, 0.52, 1)
    const height = Math.tan(camera.fov * Math.PI / 360), width = camera.aspect * height
    const span = Math.min(1, width / 1.92), idle = Math.min(1, width / 1.16)
    this.root.scale.y = Math.min(1, height / 1.04)
    const end = arc(direction, cut)
    end.x *= side * span
    blade.position.set(0.09 * idle + end.x * 0.32, -0.38 + end.y * 0.24, -0.46)
    blade.position.lerp(rest.set(0.39 * idle, -0.32, -0.54), recover)
    end.lerp(tip.set(0.83 * idle, 0.5, -1.02), recover)
    // Intersect the ray through the ribbon tip with the fixed reach of the grip.
    // This keeps the blade on the arc even in portrait and at minimum focus FOV.
    end.normalize()
    const along = end.dot(blade.position)
    end.multiplyScalar(along + Math.sqrt(along * along + lengthSq - blade.position.lengthSq()))
    end.sub(blade.position).normalize()
    blade.quaternion.setFromUnitVectors(axis, end)
    blade.rotateY(-0.37 + side * (1 - recover) * 0.45)
    blade.rotateZ(curve)
    if (!trail.visible) return
    const stride = trail.geometry.index!.count / steps
    const first = Math.floor(MathUtils.smoothstep(t, 0.26, 1) * steps)
    trail.geometry.setDrawRange(first * stride, (Math.ceil(cut * steps) - first) * stride)
    trail.scale.x = echo.scale.x = side * span
    const opacity = 1 - MathUtils.smoothstep(t, 0.42, 1)
    trail.material.uniforms.alpha.value = opacity
    echo.material.uniforms.alpha.value = opacity * 0.72
    echo.position.y = 0.064 + t * 0.082
  }
}
