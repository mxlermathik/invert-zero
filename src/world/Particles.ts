import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Points, PointsMaterial, type Group,
} from 'three'
import { AMBER, BLUE, CYAN, GOLD, PINK, randomSource, type Materials } from './Textures'
import { createMotes } from './atmosphere/Motes'
import type { DayCycle } from './atmosphere/DayCycle'
import type { GameEvent } from '../core/EventBus'

const COUNT = 352
const shades = {
  jump: CYAN, land: CYAN, step: 0, flip: CYAN, cancel: CYAN, ring: BLUE, checkpoint: GOLD, finish: GOLD,
  break: AMBER, bounce: AMBER, reset: 0, dash: CYAN, warning: 0, milestone: 0,
}

export class Particles {
  private readonly tone = new Color()
  private pos = new Float32Array(COUNT * 3)
  private speed = new Float32Array(COUNT * 3)
  private color = new Float32Array(COUNT * 3)
  private initial = new Float32Array(COUNT * 3)
  private life = new Float32Array(COUNT)
  private burst = new BufferGeometry()
  private index = 0
  private random = randomSource(43753)

  constructor(scene: Group, materials: Materials, cycle: DayCycle) {
    this.burst.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage))
    this.burst.setAttribute('color', new BufferAttribute(this.color, 3).setUsage(DynamicDrawUsage))
    const sparks = new Points(this.burst, new PointsMaterial({
      size: 0.21, map: materials.halo, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false,
    }))
    sparks.frustumCulled = false
    sparks.raycast = () => {}
    scene.add(createMotes(cycle), sparks)
  }

  emit(e: GameEvent) {
    const shade = e.type === 'flip' && e.amount === 1 ? PINK : shades[e.type]
    if (!shade) {
      if (e.type === 'reset') this.reset()
      return
    }
    const tone = this.tone.setHex(shade)
    const count = e.type === 'finish' ? COUNT : e.type === 'land' || e.type === 'jump' ? 12 : 65
    for (let n = 0; n < count; n++) {
      const k = this.index++ % COUNT
      const i = k * 3
      const angle = this.random() * Math.PI * 2
      const speed = this.random() * 6 + 2
      const radius = e.type === 'ring' || e.type === 'break' ? 1.5 : 0.5
      this.pos[i] = e.x + Math.cos(angle) * radius
      this.pos[i + 1] = e.y + this.random() * radius * 2 - radius
      this.pos[i + 2] = e.z + Math.sin(angle) * radius
      this.speed[i] = speed * Math.cos(angle)
      this.speed[i + 1] = (this.random() - 0.4) * 9 + (e.type === 'bounce' ? 8 : e.type === 'finish' ? 6 : 0)
      this.speed[i + 2] = speed * Math.sin(angle)
      this.life[k] = (0.32 + this.random() * 0.46) * (e.type === 'finish' ? 2 : 1)
      tone.toArray(this.initial, i)
    }
  }

  reset() {
    this.life.fill(0)
    this.color.fill(0)
    this.burst.getAttribute('color').needsUpdate = true
  }

  update(dt: number) {
    let dirty = false
    for (let k = 0; k < COUNT; k++) {
      if (!this.life[k]) continue
      this.life[k] = Math.max(0, this.life[k] - dt)
      const i = k * 3
      this.speed[i + 1] -= dt * 13
      for (let j = i; j < i + 3; j++) {
        this.pos[j] += this.speed[j] * dt
        this.color[j] = this.initial[j] * Math.min(this.life[k] * 5, 1)
      }
      dirty = true
    }
    if (dirty) {
      this.burst.getAttribute('position').needsUpdate = true
      this.burst.getAttribute('color').needsUpdate = true
    }
  }
}
