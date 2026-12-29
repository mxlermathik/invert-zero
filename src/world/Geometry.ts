import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial, type Material, type Object3D } from 'three'
import { MARKS, type Mark, type Materials } from './Textures'

type Point = [number, number, number]
type UVBox = [number, number, number, number]

function subImage(mark: Mark): UVBox {
  const idx = MARKS.indexOf(mark)
  const x = (idx % 4) * 0.25, y = 0.75 - Math.floor(idx / 4) * 0.25
  return [x + 0.002, y + 0.002, x + 0.248, y + 0.248]
}

export function contour(x: number, z: number, width: number, depth: number, bevel: number) {
  const w = width / 2, d = depth / 2
  const b = Math.min(bevel, w * 0.95, d * 0.95)
  const points = b > 0 ? [
    [-w + b, -d], [w - b, -d], [w, -d + b], [w, d - b],
    [w - b, d], [-w + b, d], [-w, d - b], [-w, -d + b],
  ] : [[-w, -d], [w, -d], [w, d], [-w, d]]
  return points.map(([a, c]) => [x + a, z + c])
}

// A narrow camera-facing strip gives a luminous edge a soft penumbra without
// softening the entire frame. Its width scales with distance for thin rails.
export const spillMaterial = new ShaderMaterial({
  depthWrite: false, transparent: true, blending: AdditiveBlending, side: DoubleSide,
  vertexShader: `
    attribute vec3 along, tint;
    attribute vec4 offset;
    varying float vOffset, vIntensity;
    varying vec2 vEnd;
    varying vec3 vColor;
    void main() {
      vec3 p = (modelViewMatrix * vec4(position,1.)).xyz;
      vec3 axis = normalize(mat3(modelViewMatrix)*along);
      vec3 crossLine = cross(axis,normalize(p));
      float weight = length(crossLine);
      float distanceFade = 1.-smoothstep(42.,155.,-p.z);
      float width = (.36 + clamp(-p.z*.006,0.,.74))*offset.y;
      vOffset = offset.x;
      vEnd = offset.zw * length(along) / width;
      vIntensity = distanceFade*smoothstep(.04,.31,weight)*.62;
      vColor = tint;
      p += crossLine/max(weight,.01)*width*offset.x;
      p -= normalize(p)*.065;
      gl_Position = projectionMatrix*vec4(p,1.);
    }
  `,
  fragmentShader: `
    varying float vOffset, vIntensity;
    varying vec2 vEnd;
    varying vec3 vColor;
    void main() {
      float cap = mix(.16,1.,smoothstep(0.,max(.01,abs(vOffset)*.44),min(vEnd.x,vEnd.y)));
      gl_FragColor = vec4(vColor, exp(-abs(vOffset)*4.1)*vIntensity*cap);
    }
  `,
})

export class LightRibbons {
  private points: number[] = []
  private directions: number[] = []
  private offsets: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private tint = new Color()

  add(a: Point, b: Point, color: number, width = 1) {
    const n = this.points.length / 3
    this.tint.setHex(color).convertLinearToSRGB()
    this.points.push(...a, ...a, ...b, ...b)
    for (let i = 0; i < 4; i++) {
      this.directions.push(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      this.colors.push(this.tint.r, this.tint.g, this.tint.b)
      this.offsets.push(i % 2 ? 1 : -1, width, i < 2 ? 0 : 1, i < 2 ? 1 : 0)
    }
    this.indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
  }

  attach(parent: Object3D) {
    if (!this.points.length) return
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.points, 3))
    geo.setAttribute('along', new Float32BufferAttribute(this.directions, 3))
    geo.setAttribute('offset', new Float32BufferAttribute(this.offsets, 4))
    geo.setAttribute('tint', new Float32BufferAttribute(this.colors, 3))
    geo.setIndex(this.indices)
    const mesh = new Mesh(geo, spillMaterial)
    mesh.renderOrder = 2
    parent.add(mesh)
  }
}

/** Static architectural details are accumulated directly in indexed buffers. */
export class Geometry {
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private indices: number[] = []
  private tint = new Color()

  private vertex([x, y, z]: Point, u: number, v: number) {
    this.positions.push(x, y, z)
    this.colors.push(this.tint.r, this.tint.g, this.tint.b)
    this.uvs.push(u, v)
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: number, uv: UVBox = [0, 0, 1, 1]) {
    const n = this.positions.length / 3
    this.tint.setHex(color)
    this.vertex(a, uv[0], uv[1])
    this.vertex(b, uv[2], uv[1])
    this.vertex(c, uv[2], uv[3])
    this.vertex(d, uv[0], uv[3])
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }

  block(x: number, y: number, z: number, width: number, height: number, depth: number, color: number,
    bevel = 0, tile = 5, caps: Geometry = this, faceColor = color) {
    const ring = contour(x, z, width, depth, bevel)
    const top = y + height / 2, bottom = y - height / 2
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length]
      this.quad([c, bottom, d], [a, bottom, b], [a, top, b], [c, top, d], color,
        [0, 0, Math.hypot(c - a, d - b) / tile, height / tile])
    }
    caps.tint.setHex(faceColor)
    for (const h of [top, bottom]) {
      const n = caps.positions.length / 3
      for (const [a, b] of ring) caps.vertex([a, h, b], (a - x) / tile + 0.5, (b - z) / tile + 0.5)
      for (let j = 1; j < ring.length - 1; j++) {
        if (h === top) caps.indices.push(n, n + j + 1, n + j)
        else caps.indices.push(n, n + j, n + j + 1)
      }
    }
  }

  /** Bevel following light rail, with a top inlay or a fading side spill. */
  trim(x: number, y: number, z: number, w: number, d: number, bevel: number, up: number,
    height: number, inset: number, color: number, glow = false) {
    const outer = contour(x, z, w, d, bevel)
    const inner = contour(x, z, w - 2 * inset, d - 2 * inset, bevel * 0.93)
    const y2 = y - up * height
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length
      const [a, b] = outer[i], [c, e] = outer[j], [f, g] = inner[i], [h, k] = inner[j]
      if (height) {
        const lo = Math.min(y, y2), hi = Math.max(y, y2)
        this.quad([c, lo, e], [a, lo, b], [a, hi, b], [c, hi, e], color,
          glow && up === 1 ? [0, 1, 1, 0] : [0, 0, 1, 1])
      }
      if (!inset) continue
      if (up > 0) this.quad([c, y, e], [a, y, b], [f, y, g], [h, y, k], color)
      else this.quad([a, y, b], [c, y, e], [h, y, k], [f, y, g], color)
    }
  }

  flat(x: number, y: number, z: number, w: number, d: number, yaw: number, color: number, up = 1, mark?: Mark) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const pt = (u: number, v: number): Point =>
      [x + cos * u * w * up + sin * v * d, y, z + sin * u * w * up - cos * v * d]
    this.quad(pt(-0.5, -0.5), pt(0.5, -0.5), pt(0.5, 0.5), pt(-0.5, 0.5), color, mark && subImage(mark))
  }

  /** Annular extrusions for garden terraces and the segmented orbital gantry. */
  arc(radius: number, y: number, width: number, height: number, from: number, to: number, color: number) {
    const segments = Math.ceil((to - from) * Math.max(12, radius / 5))
    const lo = y - height / 2, hi = y + height / 2
    const inner = radius - width / 2, outer = radius + width / 2
    for (let i = 0; i < segments; i++) {
      const step = (to - from) / segments
      const a = from + step * i, b = a + step
      const point = (r: number, h: number, angle: number): Point => [r * Math.cos(angle), h, -r * Math.sin(angle)]
      const a0 = point(inner, lo, a), a1 = point(outer, lo, a), a2 = point(outer, hi, a), a3 = point(inner, hi, a)
      const b0 = point(inner, lo, b), b1 = point(outer, lo, b), b2 = point(outer, hi, b), b3 = point(inner, hi, b)
      this.quad(a3, a2, b2, b3, color)
      this.quad(a0, b0, b1, a1, color)
      this.quad(a1, b1, b2, a2, color)
      this.quad(b0, a0, a3, b3, color)
      if (i === 0) this.quad(a0, a1, a2, a3, color)
      if (i === segments - 1) this.quad(b1, b0, b3, b2, color)
    }
  }

  facade(x: number, y: number, z: number, width: number, height: number, yaw: number, color: number, mark?: Mark) {
    const a = Math.cos(yaw) * width / 2, b = Math.sin(yaw) * width / 2
    const lo = y - height / 2, hi = y + height / 2
    this.quad([x - a, lo, z - b], [x + a, lo, z + b], [x + a, hi, z + b], [x - a, hi, z - b], color, mark && subImage(mark))
  }

  attach(parent: Object3D, material: Material) {
    if (!this.positions.length) return
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const mesh = new Mesh(geo, material)
    parent.add(mesh)
    return mesh
  }
}

export class Architecture {
  deck = new Geometry()
  stone = new Geometry()
  metal = new Geometry()
  light = new Geometry()
  glow = new Geometry()
  print = new Geometry()
  ribbons = new LightRibbons()

  build(materials: Materials, parent: Object3D) {
    const group = new Group()
    for (const key of ['stone', 'deck', 'metal', 'light', 'glow', 'print'] as const) {
      this[key].attach(group, materials[key])
    }
    this.ribbons.attach(group)
    parent.add(group)
    return group
  }
}
