import { EventBus } from '../core/EventBus'
import { validSeed } from '../core/Random'
import { STEP, type Controls } from '../core/Simulation'
import type { Course } from '../world/ProceduralCourseGenerator'
import { EndlessClimb } from '../world/EndlessClimb'
import { CheckpointSystem } from './CheckpointSystem'
import { dailySeed } from './Daily'
import { GhostRecorder } from './Ghost'
import { ClimbRules, STANDARD, type Mutators } from './Mutators'
import { PlayerController } from './PlayerController'
import { SpeedrunTimer, type RunTimes } from './SpeedrunTimer'

export type GameMode = 'speedrun' | 'endless' | 'daily'
export interface FallOut { mode: GameMode, sector: number, height: number }
const MILESTONE_METERS = 100

export function climbSeed(value: string | null) {
  if (value !== null && /^\d{1,10}$/.test(value) && Number(value) <= 0xffffffff) return Number(value)
  return Math.floor(Math.random() * 0x100000000)
}

export function formatAltitude(meters: number) {
  return (Math.round(meters * 10) / 10).toFixed(1) + ' m'
}

export class Run {
  readonly bus = new EventBus()
  readonly player = new PlayerController(this.bus)
  readonly checkpoints: CheckpointSystem
  readonly timer = new SpeedrunTimer()
  readonly recorder = new GhostRecorder()
  private activeRules = new ClimbRules()
  get rules() { return this.activeRules }
  result: RunTimes | null = null
  private freeze = 0
  private worldTime = 0
  private startY = 0
  peak = 0
  get hitStop() { return this.freeze > 0 }
  get altitude() { return this.player.position.y - this.startY }
  get climb() { return this.checkpoints.climb }
  private currentMode: GameMode = 'speedrun'
  get mode() { return this.currentMode }
  get platforms() { return this.climb?.platforms ?? this.course.platforms }
  get rings() { return this.climb?.rings ?? this.course.rings }

  constructor(readonly course: Course) {
    this.checkpoints = new CheckpointSystem(course)
  }

  start(mode: GameMode = this.mode, seed = mode === this.mode ? this.climb?.seed ?? 0 : 0,
    mutators: Mutators = mode === this.mode ? this.rules.options : STANDARD) {
    if (mode === 'endless' && !validSeed(seed))
      throw new RangeError('Invalid Endless seed')
    const tower = mode === 'speedrun' ? null : new EndlessClimb(this.course, mode === 'daily' ? dailySeed() : seed)
    this.currentMode = mode
    this.activeRules = new ClimbRules(mode === 'speedrun' ? STANDARD : mutators)
    this.result = null
    this.worldTime = this.freeze = 0
    for (const p of this.course.platforms) p.reset()
    for (const r of this.course.rings) r.cooldown = 0
    this.checkpoints.reset(this.player, tower)
    this.startY = this.player.position.y
    this.peak = 0
    this.timer.start()
    this.recorder.reset()
    if (!this.climb) this.recorder.sample(this.player)
  }

  respawn() {
    if (this.rules.options.noCheckpoints) {
      this.start()
      this.bus.emit('reset', this.player.position)
      return
    }
    this.rules.refill()
    this.freeze = 0
    this.checkpoints.spawn(this.player)
    for (const p of this.platforms) if (p.kind === 'crumble') p.reset()
    for (const r of this.rings) r.cooldown = 0
    if (!this.climb) this.recorder.discontinuity()
    this.bus.emit('reset', this.player.position)
  }

  tick(input: Controls): FallOut | undefined {
    if (this.result) return undefined
    let fall: FallOut | undefined
    this.timer.tick()
    if (this.freeze > 0) {
      this.freeze--
      this.player.previous.copy(this.player.position)
    } else {
      this.worldTime += STEP
      for (const p of this.platforms) p.update(this.worldTime, STEP, this.bus)
      const player = this.player
      const previousSector = this.checkpoints.sector
      this.rules.beforeStep(player, input.dash)
      player.tick(input, this.platforms)
      for (const r of this.rings) {
        if (r.update(STEP, player.position)) {
          player.recharge()
          this.rules.refill()
          this.freeze = Math.round(0.04 / STEP)
          this.bus.emit('ring', r.position)
        }
      }
      const cp = this.checkpoints
      if (player.touched) {
        const sector = cp.sector
        const event = cp.touch(player.touched, player)
        if (event === 'checkpoint') {
          if (!this.climb && cp.sector !== sector) this.timer.split(sector)
          this.bus.emit('checkpoint', player.position, cp.index)
        } else if (event === 'finish') {
          this.result = this.timer.finish()
          this.bus.emit('finish', player.position)
        }
      }
      if (!this.result && cp.fellOut(player)) {
        // previous is the last in-bounds position, before spawn resets both poses.
        fall = { mode: this.mode, sector: previousSector + 1, height: player.previous.y - this.startY }
        this.respawn()
      }
    }
    const previousPeak = this.peak
    this.peak = Math.max(previousPeak, this.altitude)
    // The run peak survives respawns and resets only on start. Check it before HUD rounding.
    if (this.climb && this.peak > previousPeak) {
      const next = (Math.floor(previousPeak / MILESTONE_METERS) + 1) * MILESTONE_METERS
      for (let mark = next; mark <= this.peak; mark += MILESTONE_METERS)
        this.bus.emit('milestone', this.player.position, mark)
    }
    if (!this.climb) this.recorder.sample(this.player)
    return fall
  }
}
