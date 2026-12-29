import { radioSettings, type RadioState } from '../audio/RadioState'
import { sceneId, type SceneId } from '../world/Scenes'
import { ATMOSPHERE, cycleMode, type CycleMode } from '../world/atmosphere/Config'
import { record, type SafeStorage } from './Storage'

export interface Settings {
  sensitivity: number
  fov: number
  volume: number
  headBob: boolean
  screenShake: boolean
  shakeStrength: number
  speedEffects: boolean
  flashes: boolean
  ringBrightness: number
  ghost: boolean
  scene: SceneId
  cycleMode: CycleMode
  radio: RadioState
}

export const DEFAULTS: Settings = {
  sensitivity: 1, fov: 87, volume: 0.54, headBob: true, ghost: true,
  screenShake: true, shakeStrength: 1, speedEffects: true, flashes: true, ringBrightness: 1,
  scene: 'neon', cycleMode: ATMOSPHERE.defaultMode, radio: radioSettings(),
}

const KEY = 'invert-zero.settings'
const VERSION = 2
const bounded = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback

function normalize(s: Record<string, unknown>): Settings {
  return {
    sensitivity: bounded(s.sensitivity, 0.2, 3, DEFAULTS.sensitivity),
    fov: bounded(s.fov, 75, 110, DEFAULTS.fov),
    volume: bounded(s.volume, 0, 1, DEFAULTS.volume),
    headBob: typeof s.headBob === 'boolean' ? s.headBob : DEFAULTS.headBob,
    screenShake: typeof s.screenShake === 'boolean' ? s.screenShake : DEFAULTS.screenShake,
    shakeStrength: bounded(s.shakeStrength, 0, 1, DEFAULTS.shakeStrength),
    speedEffects: typeof s.speedEffects === 'boolean' ? s.speedEffects : DEFAULTS.speedEffects,
    flashes: typeof s.flashes === 'boolean' ? s.flashes : DEFAULTS.flashes,
    ringBrightness: bounded(s.ringBrightness, 0, 1, DEFAULTS.ringBrightness),
    ghost: typeof s.ghost === 'boolean' ? s.ghost : DEFAULTS.ghost,
    scene: sceneId(s.scene),
    cycleMode: cycleMode(s.cycleMode),
    radio: radioSettings(record(s.radio) ? s.radio : undefined),
  }
}

export function readSettings(storage: SafeStorage) {
  const data = storage.read(KEY)
  if (data === undefined) return normalize({})
  if (!record(data)) {
    storage.issue('schema', KEY)
    return normalize({})
  }
  if (data.version !== undefined && data.version !== 1 && data.version !== VERSION) {
    storage.protect(KEY, 'version')
    return normalize({})
  }
  const settings = normalize(data)
  for (const [key, value] of Object.entries(settings)) {
    const original = data[key]
    if (original === undefined) continue
    const valid = key === 'radio' ? record(original) &&
      Object.entries(settings.radio).every(([k, v]) => !(k in original) || original[k] === v) : value === original
    if (!valid) storage.issue('schema', KEY)
  }
  return settings
}

export function writeSettings(storage: SafeStorage, settings: Settings) {
  return storage.write(KEY, { version: VERSION, ...normalize({ ...settings }) })
}
