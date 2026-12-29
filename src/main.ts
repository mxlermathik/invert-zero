import { GameLoop } from './core/GameLoop'
import { InputManager, type Command } from './core/InputManager'
import type { Lifetime } from './core/Lifetime'
import { reportWarning } from './core/Diagnostics'
import { RunSession } from './core/RunSession'
import { SaveSystem } from './core/SaveSystem'
import { StateMachine } from './core/StateMachine'
import { climbSeed, Run } from './gameplay/Run'
import { BreachRun, type PlayMode } from './gameplay/breach/BreachRun'
import { ProceduralCourseGenerator } from './world/ProceduralCourseGenerator'
import { World } from './world/World'
import type { SceneId } from './world/Scenes'
import { ProceduralAudioEngine } from './audio/ProceduralAudioEngine'
import { Interface, type Action } from './ui/Interface'
import { RadioPanel } from './ui/RadioPanel'
import { PhotoMode } from './ui/PhotoMode'

/** Composition root. One set of adapters per page, independent of scene and attempt. */
export function launch(life: Lifetime, failed: (error: unknown) => void) {
  const canvas = document.querySelector<HTMLCanvasElement>('#world')!
  const save = new SaveSystem(undefined, (issue, key) => reportWarning('storage.' + issue + '/' + key))
  const seed = climbSeed(new URLSearchParams(location.search).get('seed'))
  const run = new Run(new ProceduralCourseGenerator().generate())
  run.start() // Menu preview only.
  const session = new RunSession(run, save)
  const breach = new BreachRun(run.course, cue => audio.combat(cue))
  const world = life.own(new World(canvas, run, save.settings, breach))
  const audio = life.own(new ProceduralAudioEngine(save.settings))
  const input = life.own(new InputManager(canvas, command))
  const ui = new Interface(life, run, save, session.playtest, action, level => audio.volume(level), chooseScene, seed, breach)
  const radio = life.own(new RadioPanel(life, save, audio))
  const photo = life.own(new PhotoMode(canvas, world.camera, save.settings))
  const state = new StateMachine(next => {
    if (next !== 'PLAYING') session.flush()
    ui.show(next)
    audio.mode(next)
    radio.show(next)
    input.enable(next === 'PLAYING', breach.active ? breach.buttons : undefined)
    if (next === 'PLAYING') loop.resetClock()
  })
  let unlockedAt = -10000
  life.onDispose(run.bus.on(audio.feedback))
  life.onDispose(breach.track.bus.on(audio.feedback))

  function start(mode: PlayMode = breach.active ? 'breach' : run.mode, mutators = run.rules.options,
    endlessBreach = breach.endless) {
    input.buffer.clearActions()
    if (mode === 'breach') breach.start(endlessBreach)
    else {
      if (breach.active) breach.leave()
      session.start(mode, seed, mutators)
    }
    audio.reset()
    world.resetCamera()
    ui.clear()
    loop.resetClock()
  }

  function action(name: Action) {
    if (state.state === 'PLAYING') return
    if (name === 'menu') {
      if (state.state === 'MENU') return
      session.flush()
      if (breach.active) {
        breach.leave()
        run.start('speedrun')
      } else run.start()
      audio.reset()
      world.resetCamera()
      ui.clear()
      state.enter('MENU')
      return
    }
    if (name !== 'play' && state.state !== 'PAUSED') return
    audio.unlock()
    if (name === 'play' || name === 'restart') start(ui.modes.selected, ui.modes.options, ui.modes.endlessBreach)
    if (name === 'respawn') (breach.active ? breach : session).respawn()
    state.enter('PLAYING')
  }

  function chooseScene(id: SceneId) {
    if (save.settings.scene === id) return
    try { world.switchTo(id) }
    catch (error) { reportWarning('scene.' + id, error); return }
    save.settings.scene = id
    audio.scene(id)
    ui.scene(id)
    save.saveSettings()
  }

  function command(name: Command) {
    if (name === 'neon' || name === 'park' || name === 'solar') return chooseScene(name)
    if (name === 'radio') return radio.toggle()
    if (state.state === 'PLAYING') {
      // Apply all due inputs before a user command, even between two slow display frames.
      if (name !== 'blur') loop.sync()
      if (life.signal.aborted || (breach.active ? breach.finished : run.result)) return
      if (name === 'respawn' || name === 'restart') {
        if (name === 'restart') start()
        else {
          input.buffer.clearActions()
          if (breach.active) breach.respawn()
          else session.respawn()
        }
      } else {
        if (name === 'unlock') unlockedAt = performance.now()
        state.enter('PAUSED')
      }
    } else if (state.state === 'PAUSED') {
      if (name === 'pause' && performance.now() - unlockedAt > 250) action('resume')
      if (name === 'restart' || name === 'respawn') action(name)
    } else if (state.state === 'FINISHED' && name === 'restart') {
      action('play')
    }
  }

  const loop = new GameLoop(until => {
    if (state.state !== 'PLAYING') return
    if (breach.active) {
      const event = breach.step(until, input.buffer, save.settings.sensitivity)
      if (event === 'finish') state.enter('FINISHED')
      return
    }
    const controls = input.buffer.take(until, run.hitStop)
    run.player.look(controls.dx, controls.dy, save.settings.sensitivity)
    const event = session.tick(controls)
    if (event?.type === 'fall') input.buffer.clearActions(until)
    if (event?.type === 'finish') {
      ui.finish(event.times, event.previous, event.isBest)
      state.enter('FINISHED')
    }
  }, (alpha, dt) => {
    world.draw(state.state, dt, alpha, save.opponent, photo.view(dt))
    if (state.state === 'MENU' || state.state === 'PAUSED') ui.modes.refreshDay()
    if (state.state === 'PAUSED') radio.update()
    if (state.state === 'PLAYING') {
      const current = breach.active ? breach.track : run
      audio.update(current.player.speed, current.player.position.y, current.player.gravity.inverted, current.climb?.current?.type)
      ui.hud(world.camera, world.motion)
    }
  }, failed)
  life.onDispose(() => loop.stop())
  life.onDispose(() => session.flush())
  let cached = false
  window.addEventListener('pagehide', event => {
    if (!event.persisted) return life.dispose()
    cached = true
    if (state.state === 'PLAYING') state.enter('PAUSED')
    loop.stop()
    audio.suspend()
  }, { signal: life.signal })
  window.addEventListener('pageshow', event => {
    if (!event.persisted || !cached) return
    cached = false
    audio.restore()
    loop.start()
  }, { signal: life.signal })
  loop.start()
}

