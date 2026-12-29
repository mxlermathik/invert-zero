import { STEP } from '../core/Simulation'
import type { PlayerController } from './PlayerController'

export type Mutators = Readonly<{ noCheckpoints: boolean, doubleDash: boolean }>
export const STANDARD: Mutators = Object.freeze({ noCheckpoints: false, doubleDash: false })

/** Snapshot the menu selection at the start. Only climb runs can opt in. */
export class ClimbRules {
  readonly options: Mutators
  private spent = false
  get ranked() { return !this.options.doubleDash && !this.options.noCheckpoints }

  constructor(options: Mutators = STANDARD) {
    this.options = Object.freeze({ ...options })
  }

  refill() { this.spent = false }

  get reserve() { return this.options.doubleDash && !this.spent }

  // Both charges refill together after the normal cooldown or a ring.
  // Never interrupt a running dash, which would shorten its travel.
  beforeStep(player: PlayerController, dash: boolean) {
    if (!this.options.doubleDash) return
    if (player.dashCooldown <= STEP + 1e-8) this.refill()
    else if (dash && !player.dashing && !this.spent) {
      this.spent = true
      player.dashCooldown = 0
    }
  }
}
