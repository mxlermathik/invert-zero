import { isDay } from '../gameplay/Daily'
import { validSeed } from './Random'
import { record } from './Storage'

export interface Peak { seed: number, height: number }
export interface Ranked { speedrun: number[], endless: Peak[], daily: Record<string, number> }
export const LIMIT = 5
export const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
export const byTime = (a: number, b: number) => a - b
export const byHeight = (a: Peak, b: Peak) => b.height - a.height
export const emptyRanked = (): Ranked => ({ speedrun: [], endless: [], daily: {} })

/** Stored scores are salvageable row by row. File imports are strict and all-or-nothing. */
export function readRanked(raw: unknown, invalid: () => void = () => { throw new Error('Invalid ranked scores') }): Ranked {
  const scores = emptyRanked()
  if (!record(raw)) {
    invalid()
    return scores
  }
  if (Array.isArray(raw.speedrun)) {
    for (const time of raw.speedrun) {
      if (positive(time)) scores.speedrun.push(time)
      else invalid()
    }
  } else invalid()
  if (Array.isArray(raw.endless)) {
    for (const peak of raw.endless) {
      if (record(peak) && validSeed(peak.seed) && positive(peak.height))
        scores.endless.push({ seed: peak.seed, height: peak.height })
      else invalid()
    }
  } else invalid()
  if (record(raw.daily)) {
    for (const [key, height] of Object.entries(raw.daily)) {
      if (isDay(key) && positive(height)) scores.daily[key] = height
      else invalid()
    }
  } else invalid()
  if (scores.speedrun.length > LIMIT || scores.endless.length > LIMIT) invalid()
  scores.speedrun.sort(byTime).splice(LIMIT)
  scores.endless.sort(byHeight).splice(LIMIT)
  return scores
}
