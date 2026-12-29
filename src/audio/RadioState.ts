import type { Cue } from '../core/EventBus'
import type { Surface } from '../core/Simulation'
import type { SceneId } from '../world/Scenes'

export const STATIONS = [
  { id: 'drift', name: 'Lo-Fi Synth Drift', bpm: 78 },
  { id: 'tape', name: 'Ambient Tape Pads', bpm: 62 },
  { id: 'pulse', name: 'Minimal Pulse', bpm: 112 },
] as const

export const SOURCES = ['synth', 'local', 'spotify', 'youtube'] as const
export type RadioSource = typeof SOURCES[number]
export type Station = typeof STATIONS[number]['id']

export interface RadioState {
  enabled: boolean
  source: RadioSource
  station: Station
  volume: number
}

export function radioSettings(raw?: Partial<RadioState> | null): RadioState {
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : true,
    source: SOURCES.find(source => source === raw?.source) ?? 'synth',
    station: STATIONS.find(station => station.id === raw?.station)?.id ?? 'drift',
    volume: Number.isFinite(raw?.volume) ? Math.min(1, Math.max(0, raw!.volume!)) : 0.46,
  }
}

// Decide which source may feed the mixer BEFORE mounting an external player.
// This is deliberately independent of cross-origin iframe playback events.
export function internalSource(state: RadioState) {
  if (!state.enabled) return null
  if (state.source === 'synth') return state.station
  return state.source === 'local' ? 'local' : null
}

export function footMaterial(scene: SceneId, surface: Surface = 'stone') {
  if (surface === 'crumble') return 'glass'
  if (surface === 'boost' || surface === 'moving' || scene === 'solar') return 'metal'
  return scene === 'park' ? 'grass' : 'concrete'
}

export const DUCKS: Partial<Record<Cue, { floor: number, hold: number, release: number }>> = {
  bounce: { floor: 0.44, hold: 0.18, release: 0.16 },
  ring: { floor: 0.66, hold: 0.1, release: 0.13 },
  checkpoint: { floor: 0.32, hold: 0.38, release: 0.25 },
  finish: { floor: 0.2, hold: 1.65, release: 0.52 },
  reset: { floor: 0.5, hold: 0.24, release: 0.24 },
}

export class Ducker {
  private until = 0
  private floor = 1
  private release = 0

  constructor(private readonly param: Pick<AudioParam, 'cancelScheduledValues' | 'setTargetAtTime'>) {}

  reset(now: number) {
    this.until = this.release = 0
    this.floor = 1
    this.param.cancelScheduledValues(now)
    this.param.setTargetAtTime(1, now, 0.025)
  }

  trigger(cue: Cue, now: number) {
    const duck = DUCKS[cue]
    if (!duck) return
    const overlapping = this.until > now
    this.floor = Math.min(overlapping ? this.floor : 1, duck.floor)
    this.release = Math.max(overlapping ? this.release : 0, duck.release)
    this.until = Math.max(this.until, now + duck.hold)
    // Keep the current exponential segment continuous when two impacts overlap.
    this.param.cancelScheduledValues(now)
    this.param.setTargetAtTime(this.floor, now, 0.014)
    this.param.setTargetAtTime(1, this.until, this.release)
  }
}
