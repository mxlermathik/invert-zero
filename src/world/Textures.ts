import {
  AdditiveBlending, CanvasTexture, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace,
} from 'three'
import type { SceneId } from './Scenes'
import { randomSource } from '../core/Random'
export { randomSource } from '../core/Random'

export const CYAN = 0x00f0ff
export const PINK = 0xff2e88
export const GOLD = 0xffc662
export const BLUE = 0x318cff
export const WHITE = 0xfff9e3
export const AMBER = 0xff9f1c

// Architectural finishes shared by the environments and their BREACH equipment.
export const NEON_STONE = 0x1b2230
export const PARK = { wall: 0xe5cfab, bronze: 0x6b4737, pine: 0x153d39, lamp: 0xffd189 } as const
export const SOLAR = { ice: 0xe7f7ff, seam: 0x375979, steel: 0x99b9d1, amber: 0xffb669, rail: 0xacebff } as const

export function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const map = new CanvasTexture(canvas)
  map.anisotropy = 4
  if (color) map.colorSpace = SRGBColorSpace
  return map
}

/** Tileable value noise, shared by the sky and the cast concrete. */
function field(size: number, seed: number, persistence: number) {
  const random = randomSource(seed)
  const output = new Float32Array(size * size)
  let weight = 1, total = 0
  for (let cells = 4; cells <= size; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, random)
    for (let y = 0; y < size; y++) {
      const fy = y * cells / size
      const row = Math.floor(fy) * cells
      const row2 = (row + cells) % grid.length
      let v = fy % 1
      v = v * v * (3 - 2 * v)
      for (let x = 0; x < size; x++) {
        const fx = x * cells / size
        const a = Math.floor(fx), b = (a + 1) % cells
        let u = fx % 1
        u = u * u * (3 - 2 * u)
        const first = grid[row + a] * (1 - u) + grid[row + b] * u
        const second = grid[row2 + a] * (1 - u) + grid[row2 + b] * u
        output[x + y * size] += weight * (first + (second - first) * v)
      }
    }
    total += weight
    weight *= persistence
  }
  for (let i = 0; i < output.length; i++) output[i] /= total
  return output
}

function grayscale(size: number, data: Float32Array, bias: number, contrast: number, color = false) {
  const tex = paint(size, size, ctx => {
    const out = ctx.createImageData(size, size)
    for (let i = 0; i < data.length; i++) {
      const value = bias + (data[i] - 0.5) * contrast
      out.data[4 * i] = out.data[4 * i + 1] = out.data[4 * i + 2] = value
      out.data[4 * i + 3] = 255
    }
    ctx.putImageData(out, 0, 0)
  }, color)
  tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

export function atmosphereNoise() {
  return grayscale(512, field(512, 9802, 0.57), 128, 315)
}

function concrete() {
  const size = 512
  const noise = field(size, 182, 0.79)
  const random = randomSource(596)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = x + y * size
      noise[i] += (random() - 0.5) * 0.37
      if (random() < 0.035) noise[i] -= random() * 0.54
      const u = x % 256, v = y % 256
      if (u < 2 || v < 2) noise[i] -= 0.63
      else if (u === 2 || v === 2) noise[i] += 0.29
      const dist = Math.hypot(Math.abs(u - 128) - 109, Math.abs(v - 128) - 109)
      if (dist < 3.5) noise[i] -= 0.62
      else if (dist < 4.5) noise[i] += 0.24
    }
  }
  const albedo = grayscale(size, noise, 215, 260, true)
  const relief = grayscale(size, noise, 187, 179)
  return new MeshStandardMaterial({
    vertexColors: true, map: albedo, bumpMap: relief, bumpScale: 0.051,
    roughnessMap: relief, roughness: 1, metalness: 0.14,
  })
}

export function haloTexture() {
  return paint(128, 128, ctx => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.13, 'rgba(255,255,255,.62)')
    g.addColorStop(0.37, 'rgba(255,255,255,.21)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
}

function lawn() {
  const size = 512
  const random = randomSource(99254)
  const turf = field(size, 51, 0.81)
  const map = paint(size, size, ctx => {
    const data = ctx.createImageData(size, size)
    for (let i = 0; i < turf.length; i++) {
      const stripe = Math.cos(2 * Math.PI * (i % size) / size) > 0 ? 1 : 0
      const t = turf[i] + random() * 0.36 + stripe * 0.065
      data.data[i * 4] = 15 + t * 70
      data.data[i * 4 + 1] = 52 + t * 108
      data.data[i * 4 + 2] = 28 + t * 40
      data.data[i * 4 + 3] = 255
    }
    ctx.putImageData(data, 0, 0)
    for (let i = 0; i < 24500; i++) {
      const x = random() * size, y = random() * size, len = 2 + random() * 6
      ctx.strokeStyle = ['#defa7952', '#142c154d', '#a8dd553d', '#315d254d'][i % 4]
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + (random() - 0.41) * len, y - len)
      ctx.stroke()
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  return map
}

function panels() {
  const random = randomSource(94)
  const map = paint(512, 512, ctx => {
    ctx.fillStyle = '#4d697f'
    ctx.fillRect(0, 0, 512, 512)
    for (let y = 0; y < 512; y++) {
      ctx.fillStyle = random() > 0.55 ? '#ffffff09' : '#0815280b'
      ctx.fillRect(0, y, 512, 1)
    }
    for (let i = 0; i < 4; i++) {
      ctx.save()
      ctx.translate(i % 2 * 256, Math.floor(i / 2) * 256)
      ctx.strokeStyle = '#23374c'
      ctx.lineWidth = 3
      ctx.strokeRect(0, 0, 256, 256)
      ctx.strokeStyle = '#86abbc'
      ctx.lineWidth = 1
      ctx.strokeRect(2.5, 2.5, 251, 251)
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = '#1c364a'
        ctx.beginPath()
        ctx.arc(13, 13, 3.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.translate(256, 0)
        ctx.rotate(Math.PI / 2)
      }
      if (i % 3 === 0) {
        ctx.fillStyle = '#9db7c7'
        for (let j = 0; j < 8; j++) ctx.fillRect(33 + j * 6, 12, 3, 5)
        ctx.fillRect(91, 13, 120, 2)
      }
      ctx.restore()
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  return map
}

export class Materials {
  readonly stone = concrete()
  readonly deck = this.stone.clone()
  readonly noise = atmosphereNoise()
  private grass?: CanvasTexture
  private alloy?: CanvasTexture
  readonly metal = new MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.59 })
  readonly light = new MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  readonly print = new MeshBasicMaterial({ vertexColors: true, map: decals(), transparent: true, alphaTest: 0.05, depthWrite: false })
  readonly halo = haloTexture()
  readonly glow = new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.48,
    map: paint(4, 64, ctx => {
      const g = ctx.createLinearGradient(0, 0, 0, 64)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, 'rgba(255,255,255,.24)')
      g.addColorStop(0.85, 'rgba(255,255,255,.68)')
      g.addColorStop(1, 'white')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 4, 64)
    }),
  })

  scene(id: SceneId) {
    const deck = this.deck
    deck.map = id === 'neon' ? this.stone.map : id === 'park' ? this.grass ??= lawn() : this.alloy ??= panels()
    deck.color.setHex(id === 'neon' ? NEON_STONE : 0xffffff)
    deck.bumpMap = id === 'neon' ? this.stone.bumpMap : deck.map
    deck.bumpScale = id === 'park' ? 0.028 : id === 'solar' ? 0.016 : 0.051
    deck.roughnessMap = id === 'neon' ? this.stone.roughnessMap : null
    deck.roughness = id === 'solar' ? 0.46 : 1
    deck.metalness = id === 'solar' ? 0.29 : id === 'park' ? 0 : 0.14
    deck.needsUpdate = true
  }
}

// A single atlas keeps stencils on the entire course in one draw per section.
export const MARKS = ['arrow', 'flip', 'dash', 'cancel', 'boost', 'crumble', 'move', 'checkpoint',
  '01', '02', '03', '04', '05', 'logo', 'stripe', 'serial'] as const
export type Mark = typeof MARKS[number]
function decals() {
  return paint(2048, 2048, ctx => {
    const path = (d: string) => ctx.fill(new Path2D(d))
    const text = (s: string, y: number, size: number) => {
      ctx.font = '900 ' + size + 'px Arial, sans-serif'
      ctx.fillText(s, 0, y)
    }
    MARKS.forEach((mark, i) => {
      ctx.save()
      ctx.translate(256 + 512 * (i % 4), 256 + 512 * Math.floor(i / 4))
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff'
      if (mark === 'stripe') {
        for (let k = -4; k <= 3; k++) {
          const x = 48 * k
          path('M' + x + ' -200h27l-44 400h-27z')
        }
      } else if (mark === 'logo') {
        path('M-207 -130h77L5 130h-77zM-89 -130h77L123 130H46zM62 -130h151L138 15z')
      } else if (mark === 'serial') {
        text('IZ   /   01      ▲', -75, 58)
        for (let k = -198; k < 198; k += 10) ctx.fillRect(k, -35, 2 + Math.abs(k % 7), 96)
        text('INVERT      //      ZERO', 130, 35)
      } else if (mark.startsWith('0')) {
        ctx.scale(0.78, 1)
        text(mark, 144, 491)
        ctx.fillRect(-240, 178, 480, 8)
      } else if (mark === 'checkpoint') {
        path('M0 -216L217 0 0 216 -217 0ZM0 -160L-160 0 0 160 160 0Z')
        path('M-114 0L-78 -33 -14 29 78 -71 112 -38 -14 95Z')
      } else {
        const n = mark === 'boost' ? 3 : 2
        for (let k = 0; k < n; k++) {
          ctx.save()
          ctx.translate(0, -117 + k * 100)
          path('M-190 50L0 -56 190 50 190 113 0 7 -190 113Z')
          ctx.restore()
        }
        const label = { arrow: '', flip: 'FLIP', dash: 'DASH', cancel: 'FLIP  ×  2', boost: '', crumble: '1.2 SEC', move: '↔' }[mark as 'arrow' | 'flip' | 'dash' | 'cancel' | 'boost' | 'crumble' | 'move']
        if (label) text(label, 215, 79)
      }
      ctx.restore()
    })
  })
}
