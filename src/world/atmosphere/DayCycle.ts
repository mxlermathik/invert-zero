import { Color, MathUtils, Vector3 } from 'three'
import type { Settings } from '../../core/Settings'
import { ATMOSPHERE, type CycleMode } from './Config'

/** One clock and one set of uniform objects for the entire view, across scene changes.
 * The phase runs from noon (0) through sunset (0.5) to midnight (1). */
export class DayCycle {
  readonly uniforms = {
    uTime: { value: 0 },
    uPhase: { value: new Vector3(1, 0, 0) }, // day, twilight, night
    uSun: { value: new Vector3() },
    uMoon: { value: new Vector3() },
    uHaze: { value: new Color() },
    uDensity: { value: 0 },
  }
  private lastTime = -1
  private phase = 0
  mode: CycleMode = ATMOSPHERE.defaultMode

  constructor(private readonly apex: number) {}

  update(settings: Pick<Settings, 'cycleMode' | 'scene'>, seconds: number, altitude: number,
    time: number, orbit: number | null, aspect: number) {
    const mode = settings.cycleMode
    // Sample the run, never camera Y or wall time. Smooth rapid flips and falls
    // in world seconds. A new run or a deliberate mode change takes effect immediately.
    const elapsed = seconds - this.lastTime
    if (orbit !== null) this.phase = 0.5
    else if (mode === 'time-based') {
      this.phase = 0.5 - 0.5 * Math.cos(seconds * (Math.PI * 2 / ATMOSPHERE.cycleSeconds))
    } else {
      const target = MathUtils.clamp(altitude / this.apex, 0, 1)
      this.phase = this.lastTime < 0 || elapsed < 0 || this.mode !== mode ? target :
        MathUtils.damp(this.phase, target, 3.5, elapsed)
    }
    this.lastTime = orbit === null ? seconds : -1
    this.mode = mode

    const p = this.phase
    const day = 1 - MathUtils.smoothstep(p, 0.06, 0.5)
    const night = MathUtils.smoothstep(p, 0.5, 0.94)
    const { uTime, uPhase, uSun, uMoon } = this.uniforms
    uTime.value = time
    uPhase.value.set(day, 1 - day - night, night)
    // The gap between the park terraces lies to the left of the city opening.
    const park = settings.scene === 'park'
    if (orbit === null) {
      const azimuth = park ? 0.19 - 0.5 * p : 0.45 + 0.06 * p
      const elevation = park ? 0.54 - 0.69 * p - 0.14 * night : 0.47 - 0.68 * p
      uSun.value.set(Math.sin(azimuth), elevation, -Math.cos(azimuth)).normalize()
    } else {
      const theta = orbit - Math.min(aspect * 0.137, 0.263)
      uSun.value.set(-Math.cos(theta), 0.146, Math.sin(theta)).normalize()
    }
    const bearing = (park ? 0.19 : 0.45) + 0.74 * (1 - p)
    uMoon.value.set(Math.sin(bearing), (park ? 1.36 : 1.25) * p - 0.82, -Math.cos(bearing)).normalize()
  }
}
