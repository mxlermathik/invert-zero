import {
  BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh,
  Matrix4, ShaderMaterial, Vector3, type Group,
} from 'three'
import { randomSource } from '../../core/Random'
import type { Platform } from '../../gameplay/PlatformBehaviors'
import type { EndlessChunk } from '../EndlessGenerator'
import { heading } from '../ProceduralCourseGenerator'
import { ATMOSPHERE } from './Config'
import type { DayCycle } from './DayCycle'

// A tuft is one instance of six tapered, bent blades. The base stays fixed in the wind.
function tuft() {
  const shape = new BufferGeometry()
  const positions: number[] = [], indices: number[] = []
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, c = Math.cos(a), s = Math.sin(a)
    const h = 1 - i * 0.065
    const stem = (r: number, y: number, w: number) => positions.push(c * r - s * w, y * h, s * r + c * w)
    const n = positions.length / 3
    stem(0.018, 0, -0.01)
    stem(0.018, 0, 0.01)
    stem(0.032, 0.55, -0.008)
    stem(0.032, 0.55, 0.008)
    stem(0.052 + 0.009 * i, 1, 0)
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4)
  }
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.setIndex(indices)
  return shape
}

function blades(cycle: DayCycle) {
  return new ShaderMaterial({
    side: DoubleSide, uniforms: cycle.uniforms,
    vertexShader: `
      uniform float uTime;
      uniform vec3 uPhase;
      varying vec3 vTint;
      void main() {
        vec3 root = instanceMatrix[3].xyz;
        vec3 delta = root-cameraPosition;
        float range = dot(delta,delta);
        if (range > 1156.) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        float seed = fract(dot(root.xz,vec2(13.71,37.19)));
        float wave = dot(root.xz,vec2(.89,.56));
        float bend = .022*sin(uTime*1.86+wave)+.011*sin(uTime*3.1+wave*1.8+seed);
        vec3 p = (instanceMatrix * vec4(position,1.)).xyz;
        p.xz += vec2(1.,.51)*bend*position.y*position.y;
        p = mix(p,root,smoothstep(400.,1156.,range));
        vec3 tips = vec3(.57,.81,.31)*uPhase.x + vec3(.88,.65,.25)*uPhase.y + vec3(.21,.56,.51)*uPhase.z;
        vTint = mix(vec3(.045,.15,.105),tips,position.y)*(.74+.34*seed);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      void main() { gl_FragColor = vec4(vTint,1.); }
    `,
  })
}

/** One draw for the authored course plus the rolling window. Only rebuild the
 * tail when chunks enter or leave. Never attach decoration to a collision object. */
export class Grass {
  readonly mesh: InstancedMesh
  private readonly matrix = new Matrix4()
  private readonly scale = new Vector3()
  private readonly fixedCount: number

  constructor(parent: Group, route: readonly Platform[], cycle: DayCycle) {
    // At most four streamed sectors with <= 12 new decks each. Ten metres
    // bounds the sides of every eligible deck, including the start.
    const capacity = (route.length + 4 * 12) * 4 * 10 * ATMOSPHERE.tuftsPerMetre
    const mesh = this.mesh = new InstancedMesh(tuft(), blades(cycle), capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.raycast = () => {}
    this.plant(route)
    this.fixedCount = mesh.count
    parent.add(mesh)
  }

  setChunks(chunks: readonly EndlessChunk[] | undefined) {
    const mesh = this.mesh
    mesh.count = this.fixedCount
    if (!chunks?.length) return
    for (const chunk of chunks) {
      this.plant(chunk.route)
      // The endpoints belong to the main route and already carry markings.
      this.plant(chunk.bypass, 1, chunk.bypass.length - 1)
    }
    const buffer = mesh.instanceMatrix
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(this.fixedCount * 16, (mesh.count - this.fixedCount) * 16)
    buffer.needsUpdate = true
  }

  private plant(route: readonly Platform[], start = 0, end = route.length) {
    for (let i = start; i < end; i++) {
      const p = route[i]
      if (p.gravity !== -1 || p.motion || (p.kind !== 'stone' && p.kind !== 'checkpoint')) continue
      const yaw = route[i + 1] ? heading(p, route[i + 1]) : 0
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const random = randomSource(Math.imul(p.id + 11, 2654435761))
      const inset = p.kind === 'checkpoint' ? 0.77 : 0.45
      for (let side = 0; side < 4; side++) {
        const alongX = side < 2, sign = side % 2 ? -1 : 1
        const length = (alongX ? p.width : p.depth) - 2 * inset - 0.28
        const patches = Math.floor(length * ATMOSPHERE.tuftsPerMetre / 4)
        for (let j = 0; j < patches; j++) {
          const middle = ((j + random()) / patches - 0.5) * length
          const margin = inset + random() * 0.25
          for (let k = 0; k < 4; k++) {
            const along = middle + (random() - 0.5) * 0.28
            const offset = margin + random() * 0.22
            const x = alongX ? along : sign * (p.width / 2 - offset)
            const z = alongX ? sign * (p.depth / 2 - offset) : along
            // Keep the entire outgoing lane, including the two ticked rails, clear.
            if (Math.abs(x * c + z * s) < p.width * 0.29 + 0.43) continue
            const size = 0.64 + random() * 0.48
            this.scale.set(size, 0.09 + random() * 0.14, size)
            this.matrix.makeRotationY(random() * Math.PI * 2).scale(this.scale)
            this.matrix.setPosition(p.center.x + x, p.top, p.center.z + z)
            if (this.mesh.count >= this.mesh.instanceMatrix.count) return
            this.mesh.setMatrixAt(this.mesh.count++, this.matrix)
          }
        }
      }
    }
  }
}
