import { describe, expect, it } from 'vitest'
import { InputBuffer } from '../../core/InputBuffer'
import { STEP } from '../../core/Simulation'
import { ProceduralCourseGenerator } from '../../world/ProceduralCourseGenerator'
import { BreachButtons } from './BreachButtons'
import { BreachRun } from './BreachRun'
import { Inventory } from './Inventory'
import { BREACH } from './Tuning'

describe('BREACH inventory', () => {
  it('orders direct slots, quick switches and wheel bursts on half-open ticks', () => {
    const buttons = new BreachButtons(), inventory = new Inventory()
    const sample = (until: number) => {
      buttons.take(until, inventory)
      return inventory.active
    }
    expect(buttons.key(1, 'Digit3')).toBe(false)
    expect(buttons.key(1, 'KeyE')).toBe(false)
    expect(buttons.key(1, 'Digit2')).toBe(true)
    buttons.key(3, 'Digit1')
    buttons.key(4, 'Numpad2')
    buttons.key(5, 'Numpad1')
    buttons.key(5, 'KeyQ')
    buttons.wheel(7, 100)
    buttons.wheel(10, 4)
    buttons.wheel(105, 100)
    buttons.wheel(110, -100)
    expect(sample(1)).toBe('pulse')
    expect(sample(3)).toBe('sword')
    expect(sample(4)).toBe('pulse')
    expect(sample(6)).toBe('sword')
    expect(sample(11)).toBe('pulse')
    expect(sample(106)).toBe('sword')
    expect(sample(111)).toBe('pulse')
  })

  it('drops queued switches on pause and preserves the selected slot on a checkpoint return', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    const input = new InputBuffer()
    game.start(false)
    game.buttons.key(0, 'Digit2')
    game.step(8, input, 1)
    game.buttons.key(9, 'KeyQ')
    game.buttons.change(10, 0, true)
    game.buttons.clear()
    game.step(16, input, 1)
    expect(game.inventory.active).toBe('sword')
    expect(game.buttons.firing).toBe(false)
    game.respawn()
    expect(game.inventory.active).toBe('sword')
    game.start(true)
    expect(game.inventory.active).toBe('pulse')
  })

  it('keeps focus held and recharges the holstered Pulse without firing it', () => {
    const game = new BreachRun(new ProceduralCourseGenerator().generate())
    const input = new InputBuffer()
    game.start(false)
    game.weapon.energy = 3
    game.buttons.key(1, 'Digit2')
    game.buttons.change(2, 0, true)
    game.buttons.change(3, 2, true)
    input.key(4, 'Space', true)
    game.step(8, input, 1)
    expect(game.focus.active).toBe(true)
    expect(game.weapon.energy).toBeCloseTo(3 + STEP * BREACH.energyPerSecond)
    expect(game.weapon.traces).toHaveLength(0)
    game.buttons.wheel(9, -1)
    game.step(16, input, 1)
    expect(game.focus.active).toBe(true)
    expect(game.weapon.traces).toHaveLength(1)
    game.buttons.key(19, 'KeyQ')
    game.buttons.key(20, 'Digit1')
    game.step(24, input, 1)
    expect(game.weapon.traces).toHaveLength(1)
  })
})
