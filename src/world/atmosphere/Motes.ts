import { BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three'
import { randomSource } from '../../core/Random'
import { ATMOSPHERE } from './Config'
import type { DayCycle } from './DayCycle'

/** One immutable field. Wrap in world space outside the visible radius so
 * particles have parallax and continue above the last authored platform. */
export function createMotes(cycle: DayCycle) {
  const random = randomSource(43753)
  const positions = new Float32Array(ATMOSPHERE.particleCount * 3)
  for (let i = 0; i < positions.length; i++) positions[i] = random() * 54
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  const material = new ShaderMaterial({
    depthWrite: false, transparent: true, uniforms: cycle.uniforms,
    vertexShader: `
      uniform float uTime;
      uniform vec3 uPhase;
      varying vec4 vTint;
      varying float vNight;
      void main() {
        float seed = fract(position.x * 17.71);
        float night = uPhase.z;
        float t = uTime*(.43+.58*seed) + position.z;
        vec3 p = position;
        p.y += uTime*(.16+.31*seed) + sin(t)*.32;
        p.x += .09*uTime;
        p.xz += vec2(cos(t*.84), sin(position.y+t*.67))*(.45+.41*night);
        vec3 delta = mod(p-cameraPosition+27.,54.)-27.;
        // The field's model transform is identity. Delta is already camera-relative.
        vec3 view = mat3(modelViewMatrix)*delta;
        gl_Position = projectionMatrix * vec4(view,1.);
        float dist = length(delta);
        float visible = smoothstep(1.7,4.,dist)*(1.-smoothstep(17.,26.,dist));
        visible *= smoothstep(.055,.18,length(gl_Position.xy)/max(.1,gl_Position.w));
        float pulse = .63+.37*sin(t*2.7+seed*3.1);
        vec3 pollen = mix(vec3(1.,.96,.79),vec3(1.,.74,.34),uPhase.y);
        vec3 firefly = mix(vec3(.54,1.,.88),vec3(1.,.95,.43),step(.31,seed));
        vTint = vec4(mix(pollen,firefly,night),visible*mix(.24+.27*seed,pulse,night));
        vNight = night;
        gl_PointSize = clamp((.55+seed)*(42.+46.*night)/max(dist,1.),1.8,4.+5.*night);
      }
    `,
    fragmentShader: `
      varying vec4 vTint;
      varying float vNight;
      void main() {
        float r = length(gl_PointCoord-.5);
        float core = 1.-smoothstep(.05,.46-.22*vNight,r);
        float halo = vNight*.32*(1.-smoothstep(.08,.5,r));
        gl_FragColor = vec4(vTint.rgb,vTint.a*min(1.,core+halo));
      }
    `,
  })
  const motes = new Points(geometry, material)
  motes.frustumCulled = false
  motes.raycast = () => {}
  return motes
}
