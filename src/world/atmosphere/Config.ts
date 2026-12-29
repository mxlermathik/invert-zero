export type CycleMode = 'time-based' | 'altitude-based'

export const ATMOSPHERE = {
  defaultMode: 'time-based' as CycleMode,
  cycleSeconds: 160,
  tuftsPerMetre: 8,
  particleCount: 768,
} as const

export function cycleMode(value: unknown): CycleMode {
  return value === 'time-based' || value === 'altitude-based' ? value : ATMOSPHERE.defaultMode
}
