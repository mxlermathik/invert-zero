import type { Mutators } from '../gameplay/Mutators'
import type { GameMode, Run } from '../gameplay/Run'
import type { RunTimes } from '../gameplay/SpeedrunTimer'
import type { Controls } from './Simulation'
import type { SaveSystem } from './SaveSystem'
import { Playtest } from './Playtest'

/** One session spans the menu and all attempts. Only a committed start counts. */
export class RunSession {
  readonly playtest = new Playtest()
  private recordedPeak = 0

  constructor(readonly run: Run, private readonly save: SaveSystem) {}

  start(mode: GameMode, seed: number, options: Mutators) {
    this.flush()
    this.run.start(mode, seed, options)
    this.recordedPeak = 0
    this.playtest.start(mode)
  }

  flush() {
    const { run } = this
    if (run.peak <= this.recordedPeak) return
    this.recordedPeak = run.peak
    if (run.rules.ranked) this.save.recordPeak(run)
    else this.playtest.recordUnranked(run)
  }

  respawn() {
    this.flush()
    this.run.respawn()
    this.playtest.respawn()
    if (this.run.rules.options.noCheckpoints) this.restarted()
  }

  private restarted() {
    this.recordedPeak = 0
    this.playtest.start(this.run.mode)
  }

  tick(controls: Controls) {
    const { run } = this
    if (run.result) return undefined
    const fall = run.tick(controls)
    if (fall) {
      this.playtest.respawn(fall)
      if (run.rules.options.noCheckpoints) this.restarted()
    }
    // A no-checkpoints attempt can end on ascent. Its peak stays in memory only.
    if (run.player.velocity.y <= 0 || run.rules.options.noCheckpoints || run.result) this.flush()
    if (run.result) return this.finish(run.result)
    return fall ? { type: 'fall' as const } : undefined
  }

  private finish(times: RunTimes) {
    const previous = this.save.best
    const ghost = !previous || times.time < previous.time ? this.run.recorder.serialize() : ''
    const isBest = this.save.submit(times, ghost)
    return { type: 'finish' as const, times, previous, isBest }
  }
}
