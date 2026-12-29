import { afterEach, describe, expect, it, vi } from 'vitest'
import { Run } from '../gameplay/Run'
import { ProceduralCourseGenerator } from '../world/ProceduralCourseGenerator'
import { GameLoop } from './GameLoop'
import { InputBuffer } from './InputBuffer'
import { STEP } from './Simulation'

function play(hz: number) {
  const run = new Run(new ProceduralCourseGenerator().generate())
  run.start()
  const input = new InputBuffer()
  input.key(0, 'KeyW', true)
  input.look(7, 12, 3)
  input.key(28, 'Space', true)
  input.action(50, 'flip')
  input.look(108, -5, 28)
  input.action(167, 'flip')
  input.key(180, 'ShiftLeft', true)
  input.key(411, 'KeyW', false)
  input.key(517, 'KeyD', true)
  input.key(1721, 'KeyD', false)
  const trace: string[] = []
  run.bus.on(event => trace.push(run.timer.time + '-' + event.type))
  const loop = new GameLoop(until => {
    const sample = input.take(until, run.hitStop)
    run.player.look(sample.dx, sample.dy, 1)
    if (run.tick(sample)) input.clearActions(until)
  }, () => {})
  for (let i = 0; i < hz * 3; i++) loop.advance(1 / hz)
  return { trace, ghost: run.recorder.serialize(), position: run.player.position, time: run.timer.time }
}

describe('Tick input and display clocks', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('replays identical timestamped movement, flip/cancel, jumps, dashes and falls across display rates', () => {
    const reference = play(120)
    expect(reference.time).toBe(3)
    for (const event of ['jump', 'flip', 'cancel', 'dash', 'reset'])
      expect(reference.trace.some(entry => entry.endsWith('-' + event))).toBe(true)
    for (const hz of [30, 60, 75, 144, 240]) expect(play(hz)).toEqual(reference)
  })

  it('queues edges across hitstop, drops stale actions at respawn, and preserves movement and later events', () => {
    const buffer = new InputBuffer()
    buffer.action(1, 'flip')
    buffer.key(2, 'KeyW', true)
    buffer.action(3, 'flip')
    buffer.action(8, 'dash')
    buffer.look(15, 2, 4)
    expect(buffer.take(5, true)).toMatchObject({ flip: false, forward: 1 })
    expect(buffer.take(8)).toMatchObject({ flip: true, dash: false })
    buffer.clearActions(8)
    expect(buffer.take(16)).toMatchObject({ flip: false, forward: 1, dash: true, dx: 2, dy: 4 })
    expect(buffer.take(20)).toMatchObject({ dash: false, dx: 0 })
    buffer.action(21, 'jump')
    buffer.reset()
    expect(buffer.take(32)).toMatchObject({ jump: false, forward: 0 })
  })

  it('drops non-finite, negative and suspended time, bounds backlog and clears partial steps', () => {
    const times: number[] = []
    const loop = new GameLoop(t => times.push(t), (alpha, elapsed) => {
      expect(alpha).toBeGreaterThanOrEqual(0)
      expect(alpha).toBeLessThan(1)
      expect(elapsed).toBeLessThanOrEqual(0.25)
    })
    for (const dt of [NaN, Infinity, -1, 0, STEP * 0.6]) loop.advance(dt)
    expect(times).toEqual([])
    loop.resetClock()
    loop.advance(STEP * 0.6)
    expect(times).toEqual([])
    loop.advance(30)
    expect(times).toHaveLength(30)
    expect(times[0]).toBeGreaterThan(29750)
  })

  it('ignores stale callbacks, stops even inside draw and never rearms on a failed frame', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const draw = vi.fn(() => loop.stop())
    const loop: GameLoop = new GameLoop(() => {}, draw)
    loop.start()
    loop.start()
    frames[0](performance.now())
    expect(draw).not.toHaveBeenCalled()
    frames[1](performance.now())
    expect(draw).toHaveBeenCalledTimes(1)
    expect(frames).toHaveLength(2)
    const failed = vi.fn()
    new GameLoop(() => {}, () => { throw Error('renderer') }, failed).start()
    frames[2](performance.now())
    expect(failed).toHaveBeenCalledOnce()
    expect(frames).toHaveLength(3)
  })
})
