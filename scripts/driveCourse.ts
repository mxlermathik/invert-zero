import { NEUTRAL } from '../src/core/Simulation'
import { Run } from '../src/gameplay/Run'
import { PHYSICS } from '../src/gameplay/PlayerController'
import type { Platform } from '../src/gameplay/PlatformBehaviors'
import { ProceduralCourseGenerator } from '../src/world/ProceduralCourseGenerator'

/** Generate a stream of ordinary keyboard and integer mouse inputs for browser QA. */
export function driveCourse(ticksPerFrame = 6, initialDelay = 0, aimOffset = 0, restartAtCheckpoints = false) {
  const { run, ...recording } = drive(ticksPerFrame, initialDelay, aimOffset, restartAtCheckpoints)
  if (!run.result) throw new Error('Failed to finish')
  return { ...recording, times: run.result, totalRings: run.course.rings.length, ghost: run.recorder.serialize() }
}

export function driveClimb(seed: number, chunks: number, ticksPerFrame = 6, bypass = false, respawn = false) {
  return drive(ticksPerFrame, 0, 0, respawn, { seed, chunks, bypass })
}

function drive(ticksPerFrame: number, initialDelay: number, aimOffset: number, restartAtCheckpoints: boolean,
  climb?: { seed: number, chunks: number, bypass: boolean }) {
  const run = new Run(new ProceduralCourseGenerator().generate())
  run.start(climb ? 'endless' : 'speedrun', climb?.seed)
  const p = run.player
  const frames: { dx: number, dy: number, keys: string[], id: number, tick: number }[] = []
  const milestones: number[] = []
  const exits: number[] = []
  let rings = 0, resets = 0, recoveries = 0
  run.bus.on(e => {
    if (e.type === 'ring') rings++
    if (e.type === 'reset') resets++
    if (e.type === 'milestone') milestones.push(e.amount)
  })
  for (let i = 0; i < initialDelay; i++) run.tick(NEUTRAL)
  let previous = run.course.platforms[0]
  function visit(target: Platform) {
    let launched = target.action === 'bounce', cancelled = false, landed = false
    const path = []
    const launchDistance = { jump: 9.0, dash: 14.45, flip: target.gravity === 1 ? 7.9 : 6.95,
      cancel: 12.35, start: 0, bounce: 0 }[target.action] + aimOffset
    for (let tick = 0; tick < 330 && !landed && !resets; tick += ticksPerFrame) {
      const x = target.center.x - p.position.x
      const z = target.center.z - p.position.z
      const d = Math.hypot(x, z)
      const delta = Math.atan2(x, -z) - p.yaw
      const dx = Math.round(Math.atan2(Math.sin(delta), Math.cos(delta)) / (0.002 * p.gravity.up))
      const tilt = target.action === 'flip' && !launched ? 0.39 * p.gravity.up : -0.17 * p.gravity.up
      const dy = Math.round(Math.max(-0.15, Math.min(0.15, p.pitch - tilt)) / (0.002 * p.gravity.up))
      p.look(dx, dy, 1)
      const input = { ...NEUTRAL, forward: 1 }
      const keys: string[] = []
      if (!run.hitStop) {
        if (!launched && d <= launchDistance) {
          launched = true
          input.jump = target.action === 'jump' || target.action === 'dash'
          input.dash = target.action === 'dash'
          input.flip = !input.jump
        }
        if (target.action === 'cancel' && p.gravity.inverted && !cancelled &&
            p.position.y >= previous.face + PHYSICS.halfHeight + 9.15) {
          input.flip = cancelled = true
        }
      }
      if (input.jump) keys.push('Space')
      if (input.dash) keys.push('ShiftLeft')
      if (input.flip) keys.push('KeyE')
      frames.push({ dx, dy, keys, id: target.id, tick })
      if (tick % 12 === 0 || keys.length) path.push([tick, d.toFixed(1), p.position.y.toFixed(1), keys.join('+')].join('/'))
      for (let i = 0; i < ticksPerFrame; i++) {
        run.tick(i === 0 ? input : { ...NEUTRAL, forward: 1 })
        if (p.touched === target && p.gravity.direction === target.gravity) landed = true
      }
    }
    if (!landed || resets)
      throw new Error('Failed to reach ' + target.id + ' ' + target.action + ' ' + (run.climb?.current?.type ?? '') + ' ' + path.join(' '))
    previous = target
    if (restartAtCheckpoints && (target.kind === 'checkpoint' || (climb && target.kind === 'finish'))) {
      run.respawn()
      if (p.support !== target) throw new Error('Wrong respawn at checkpoint ' + target.id)
      recoveries++
      resets--
    }
  }
  run.course.platforms.slice(1).forEach(visit)
  if (climb) {
    for (let i = 0; i < climb.chunks; i++) {
      const { route, bypass, exit } = run.climb!.current!
      exits.push(exit.id)
      const path = route.slice()
      if (climb.bypass && bypass.length)
        path.splice(path.indexOf(bypass[0]), path.indexOf(bypass.at(-1)!) + 1 - path.indexOf(bypass[0]), ...bypass)
      for (const target of path) {
        if (run.checkpoints.target !== target && target !== bypass[1]) throw new Error('Wrong guide at ' + previous.id)
        visit(target)
      }
    }
  }
  return { frames, rings, run, ticksPerFrame, recoveries, milestones, exits }
}
