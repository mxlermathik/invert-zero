import type { BreachRun } from '../gameplay/breach/BreachRun'
import { BREACH } from '../gameplay/breach/Tuning'
import { get } from './dom'

export class BreachHud {
  private pulse = get('pulse-panel')
  private sword = get('sword-panel')
  private swordCharge = get('sword-charge')
  private swordStatus = get('sword-status')
  private energy = get('pulse-energy')
  private charge = get('pulse-charge')
  private score = get('breach-score')
  private threats = get('breach-threats')
  private marker = get('hitmarker')
  private shield = get('breach-shield')
  private damage = get('breach-damage')
  private ring = get('focus-ring')
  private level = get('focus-level')
  private shade = get('focus-shade')

  draw(game: BreachRun, flashes: boolean) {
    const { weapon, inventory, drones, score } = game
    this.pulse.setAttribute('aria-current', String(inventory.active === 'pulse'))
    this.sword.setAttribute('aria-current', String(inventory.active === 'sword'))
    const { sword } = inventory
    const status = sword.charge === 1 ? 'Ready' : Math.floor(sword.charge * 100) + '%'
    if (this.swordStatus.textContent !== status) this.swordStatus.textContent = status
    this.swordCharge.style.transform = 'scaleX(' + sword.charge + ')'
    const impact = sword.hit > weapon.hit ? sword : weapon
    this.marker.style.opacity = String(Math.min(1, impact.hit * 18))
    this.marker.classList.toggle('kill', impact.lethal)
    this.charge.style.transform = 'scaleX(' + weapon.energy / BREACH.magazine + ')'
    const count = String(Math.floor(weapon.energy)).padStart(2, '0')
    if (this.energy.textContent !== count) this.energy.textContent = count
    if (this.score.textContent !== String(score)) this.score.textContent = String(score)
    const air = drones.remaining ? 'Drones ' + drones.remaining : 'Air clear +400'
    const ground = game.stalkers.live.length
    const text = ground ? air + ' · Stalkers ' + ground : air
    if (this.threats.textContent !== text) this.threats.textContent = text
    this.threats.classList.toggle('clear', !drones.remaining && !ground)
    this.shield.style.transform = 'scaleX(' + game.shield / 4 + ')'
    this.damage.style.opacity = String(flashes ? Math.min(1, game.damage * 4) : 0)
    const focus = game.focus
    this.level.style.strokeDashoffset = String(1 - focus.value)
    this.ring.setAttribute('aria-valuenow', String(Math.round(focus.value * 100)))
    this.ring.classList.toggle('focused', focus.active)
    this.ring.classList.toggle('low', focus.value < 0.22)
    this.shade.style.opacity = String(focus.intensity)
  }
}
