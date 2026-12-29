import { Run, type GameMode } from '../Run'
import type { Course } from '../../world/ProceduralCourseGenerator'
import { STEP, type Controls } from '../../core/Simulation'
import type { InputBuffer } from '../../core/InputBuffer'
import { BreachButtons } from './BreachButtons'
import { FocusClock } from './FocusClock'
import { Inventory } from './Inventory'
import type { Target } from './Combat'
import { Drones } from './Drones'
import { GroundStalkers } from './GroundStalkers'
import { BREACH, type BreachCue } from './Tuning'

// Keep the record/playtest formats and the three ranked modes independent.
export type PlayMode = GameMode | 'breach'
export const BREACH_SEED = 2026
export const LAST_SECTOR = 10

/** The tower supplies only traversal. This run never enters RunSession or SaveSystem. */
export class BreachRun {
  readonly track: Run
  readonly buttons = new BreachButtons()
  readonly inventory = new Inventory()
  readonly weapon = this.inventory.pulse
  readonly drones = new Drones()
  readonly stalkers = new GroundStalkers()
  readonly focus = new FocusClock()
  elapsed = 0
  shield = 4
  damage = 0
  private immunity = 0
  private freeze = 0
  get hitStop() { return this.freeze > 0 }
  active = false
  endless = false
  finished = false
  sector = 1
  score = 0
  kills = 0
  clears = 0

  constructor(course: Course, private sound: (cue: BreachCue) => void = () => {}) {
    this.track = new Run(course)
    this.track.bus.on(event => {
      if (event.type === 'flip') this.weapon.recharge(BREACH.energyPerFlip)
      if (event.type === 'flip' || event.type === 'cancel') this.drones.flip(event.amount)
      if (event.type === 'reset') {
        this.focus.reset()
        this.inventory.reset(true)
        this.freeze = 0
        this.shield = 4
        this.immunity = 2
        this.damage = 0
        this.drones.ceaseFire()
      }
    })
  }

  start(endless: boolean) {
    this.active = true
    this.endless = endless
    this.finished = false
    this.sector = 1
    this.score = this.kills = this.clears = 0
    this.buttons.clear()
    this.inventory.reset()
    this.focus.reset()
    this.elapsed = 0
    this.shield = 4
    this.damage = this.immunity = this.freeze = 0
    this.drones.reset()
    this.track.start('endless', BREACH_SEED)
    this.drones.enter(this.track, this.sector, endless)
    this.stalkers.enter(this.track, this.sector)
  }

  leave() {
    this.active = false
    this.freeze = 0
    this.buttons.clear()
    this.focus.reset()
    this.inventory.reset()
    this.drones.reset()
    this.stalkers.live.length = 0
  }

  respawn() {
    this.buttons.clear()
    this.track.respawn()
  }

  step(until: number, input: InputBuffer, sensitivity: number) {
    this.buttons.take(until, this.inventory, this.hitStop)
    // Sample mouse motion on every tick. Defer action edges until physics can consume them.
    const controls = input.take(until, this.hitStop || !this.focus.worldDue || this.track.hitStop)
    this.focus.look(this.track.player, controls.dx, controls.dy, sensitivity)
    const event = this.tick(controls)
    if (event === 'fall') {
      input.clearActions(until)
      this.buttons.clear(until)
    }
    return event
  }

  private kill(target: Target) {
    this.kills++
    this.score += 100
    this.focus.reward()
    if (this.inventory.active === 'sword') this.weapon.recharge(BREACH.swordKillEnergyBonus)
    // Platform guards are optional. The existing clear bonus belongs to the pursuing fleet.
    if (this.stalkers.remove(target)) return
    this.drones.remove(target, this.track)
    if (!this.drones.remaining) {
      this.clears++
      this.score += 400
      this.drones.ceaseFire()
    }
  }

  private attack() {
    const { player, platforms } = this.track
    const targets = [...this.drones.live, ...this.stalkers.live]
    if (this.inventory.active === 'pulse') {
      const hit = this.weapon.fire(player, platforms, targets, this.sound)
      if (hit && !hit.health) this.kill(hit)
      return
    }
    const hits = this.inventory.sword.swing(player, platforms, targets, this.focus.active, this.sound)
    if (!hits?.length) return
    this.freeze = Math.round(BREACH.swordHitStop / STEP)
    player.previous.copy(player.position)
    for (const hit of hits) if (!hit.health) this.kill(hit)
  }

  tick(controls: Controls): 'finish' | 'fall' | undefined {
    if (!this.active || this.finished) return
    this.elapsed += STEP
    if (this.hitStop) {
      this.freeze--
      this.focus.update(this.track.player, this.buttons.aiming, this.sound)
      return
    }
    const worldDt = STEP * this.focus.timeScale
    if (this.focus.accumulate() && this.track.tick(controls)) return 'fall'
    this.focus.update(this.track.player, this.buttons.aiming, this.sound)
    this.inventory.advance(STEP, worldDt)
    if (this.buttons.firing) this.attack()
    // The gate belongs to both sectors. Only ordered checkpoint touches advance the tower.
    const next = this.track.checkpoints.sector + 1
    if (next === this.sector) {
      this.immunity = Math.max(0, this.immunity - worldDt)
      this.damage = Math.max(0, this.damage - STEP)
      const shot = this.drones.update(this.track, worldDt)
      const melee = this.stalkers.update(this.track.player, worldDt)
      if ((shot || melee) && !this.immunity) {
        this.shield--
        this.damage = 0.34
        this.immunity = 1.2
        this.sound('damage')
        if (!this.shield) {
          this.track.respawn()
          return 'fall'
        }
      }
      return
    }
    this.score += 250
    if (!this.endless && this.sector === LAST_SECTOR) {
      this.finished = true
      this.track.bus.emit('finish', this.track.player.position)
      return 'finish'
    }
    this.sector = next
    this.shield = Math.min(4, this.shield + 1)
    this.drones.enter(this.track, this.sector, this.endless)
    this.stalkers.enter(this.track, this.sector)
    return undefined
  }
}
