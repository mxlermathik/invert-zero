import { Color, DirectionalLight, FogExp2, HemisphereLight, type MeshBasicMaterial, type Scene } from 'three'
import type { DayCycle } from './atmosphere/DayCycle'
import type { SceneId } from './Scenes'

const ramp = (day: number, dusk: number, night: number) =>
  [new Color(day), new Color(dusk), new Color(night)] as const
const air = ramp(0xb4dcf8, 0xbc8196, 0x182444)
const sky = ramp(0xe4f6ff, 0xf2d6ea, 0xa2c2ff)
const ground = ramp(0xa6bacd, 0xc98ca7, 0x8777aa)
const sunlight = ramp(0xffefd0, 0xff9d55, 0xff8452)

function blend(out: Color, palette: ReturnType<typeof ramp>, day: number, night: number) {
  // Day and night never overlap. Blend the middle stop toward the active end.
  out.lerpColors(palette[1], palette[0], day).lerp(palette[2], night)
}

export class Lighting {
  readonly fog = new FogExp2(air[0])
  readonly ambient = new HemisphereLight()
  readonly sun = new DirectionalLight()
  readonly moon = new DirectionalLight(0xb6d8ff)
  private readonly density: number
  private readonly railGlow: number

  constructor(scene: Scene, id: SceneId, private glow: MeshBasicMaterial) {
    this.density = id === 'park' ? 0.006 : id === 'solar' ? 0.0045 : 0.0051
    this.railGlow = id === 'neon' ? 0.47 : 0.34
    scene.fog = this.fog
    scene.add(this.ambient, this.sun, this.moon)
  }

  update({ uniforms }: DayCycle) {
    const { x: day, y: dusk, z: night } = uniforms.uPhase.value
    blend(this.ambient.color, sky, day, night)
    blend(this.ambient.groundColor, ground, day, night)
    this.ambient.intensity = 2.12 - 0.18 * dusk - 0.56 * night
    this.sun.position.copy(uniforms.uSun.value)
    this.moon.position.copy(uniforms.uMoon.value)
    blend(this.sun.color, sunlight, day, night)
    this.sun.intensity = 2.65 * day + 2.42 * dusk
    this.moon.intensity = 1.58 * night
    blend(this.fog.color, air, day, night)
    this.fog.density = this.density * (1 + 0.17 * dusk - 0.17 * night)
    // The existing custom background shaders output display-space RGB.
    uniforms.uHaze.value.copy(this.fog.color).convertLinearToSRGB()
    uniforms.uDensity.value = this.fog.density
    this.glow.opacity = this.railGlow * (0.72 + 0.17 * dusk + 0.28 * night)
  }
}
