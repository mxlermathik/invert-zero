import { Color, type MeshStandardMaterial } from 'three'
import type { SceneId } from './Scenes'
import { AMBER, BLUE, CYAN, GOLD, NEON_STONE, PARK, PINK, SOLAR, WHITE, type Materials } from './Textures'

// Keep a dark outline against sky/fog and a bright signal against the deck.
const finishes = {
  neon: {
    frame: NEON_STONE, trim: 0xaaa1df, blade: 0xab54ff, echo: CYAN,
    wing: PINK, lens: 0xff417c, plate: AMBER, visor: CYAN, emission: 0.32,
  },
  park: {
    frame: PARK.pine, trim: PARK.bronze, blade: AMBER, echo: 0x53ffb1,
    wing: 0xc54325, lens: PARK.lamp, plate: PARK.wall, visor: GOLD, emission: 0.12,
  },
  solar: {
    frame: SOLAR.seam, trim: SOLAR.steel, blade: BLUE, echo: SOLAR.rail,
    wing: SOLAR.ice, lens: 0xff5523, plate: SOLAR.amber, visor: SOLAR.rail, emission: 0.18,
  },
} as const satisfies Record<SceneId, object>

/** Private copies of the world finishes. No shared course material is ever tinted. */
export class BreachMaterials {
  readonly frame: MeshStandardMaterial
  readonly trim: MeshStandardMaterial
  readonly wing: MeshStandardMaterial
  readonly plate: MeshStandardMaterial
  readonly light
  readonly blade = new Color()
  readonly echo = new Color()
  readonly lens = new Color()
  readonly visor = new Color()
  readonly alert = new Color(0xff3416)
  readonly white = new Color(WHITE)

  constructor(materials: Pick<Materials, 'metal' | 'light'>) {
    this.frame = materials.metal.clone()
    this.frame.vertexColors = false
    this.trim = this.frame.clone()
    this.wing = this.frame.clone()
    this.plate = this.frame.clone()
    this.light = materials.light.clone()
    this.light.vertexColors = false
    this.light.fog = false
  }

  scene(id: SceneId) {
    const palette = finishes[id]
    this.frame.color.setHex(palette.frame).multiplyScalar(id === 'neon' ? 1 : 0.27)
    this.trim.color.setHex(palette.trim)
    this.wing.color.setHex(palette.wing)
    this.plate.color.setHex(palette.plate)
    for (const armor of [this.wing, this.plate]) {
      armor.emissive.copy(armor.color)
      armor.emissiveIntensity = palette.emission
    }
    this.blade.setHex(palette.blade)
    this.echo.setHex(palette.echo)
    this.lens.setHex(palette.lens)
    this.visor.setHex(palette.visor)
  }
}
