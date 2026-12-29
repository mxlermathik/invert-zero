export type GameState = 'MENU' | 'PLAYING' | 'PAUSED' | 'FINISHED'

const edges: Record<GameState, GameState[]> = {
  MENU: ['PLAYING'],
  PLAYING: ['PAUSED', 'FINISHED'],
  PAUSED: ['PLAYING', 'MENU'],
  FINISHED: ['PLAYING', 'MENU'],
}

export class StateMachine {
  private current: GameState = 'MENU'
  get state() { return this.current }

  constructor(private readonly onChange: (next: GameState) => void) {}

  enter(next: GameState) {
    if (!edges[this.current].includes(next)) return false
    this.current = next
    this.onChange(next)
    return true
  }
}
