import { Pulse } from './Pulse'
import { Sword } from './Sword'

export type Weapon = 'pulse' | 'sword'
export type Selection = Weapon | 'toggle'

/** Both slots stay live when holstered. Switching never cancels a cooldown. */
export class Inventory {
  readonly pulse = new Pulse()
  readonly sword = new Sword()
  readonly slots = [this.pulse, this.sword] as const
  active: Weapon = 'pulse'

  select(selection: Selection) {
    if (selection === 'toggle') this.active = this.active === 'pulse' ? 'sword' : 'pulse'
    else this.active = selection
  }

  reset(keepSlot = false) {
    if (!keepSlot) this.active = 'pulse'
    for (const weapon of this.slots) weapon.reset()
  }

  advance(dt: number, worldDt: number) {
    for (const weapon of this.slots) weapon.advance(dt, worldDt)
  }
}
