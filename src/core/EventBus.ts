import type { Surface } from './Simulation'

export type Cue =
  | 'jump' | 'step' | 'land' | 'flip' | 'cancel' | 'dash'
  | 'bounce' | 'warning' | 'break' | 'ring' | 'checkpoint' | 'milestone' | 'reset' | 'finish'

export interface GameEvent {
  type: Cue
  x: number
  y: number
  z: number
  amount: number
  surface?: Surface
}

export class EventBus {
  private listeners = new Set<(event: GameEvent) => void>()

  on(listener: (event: GameEvent) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  emit(type: Cue, p: { x: number, y: number, z: number }, amount = 1, surface?: Surface) {
    const event = { type, x: p.x, y: p.y, z: p.z, amount, surface }
    for (const listener of this.listeners) listener(event)
  }
}
