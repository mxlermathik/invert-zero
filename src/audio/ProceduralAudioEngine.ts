import { reportWarning } from '../core/Diagnostics'
import { Lifetime } from '../core/Lifetime'
import type { GameEvent } from '../core/EventBus'
import type { GameState } from '../core/StateMachine'
import type { Settings } from '../core/Settings'
import type { Archetype } from '../world/EndlessGenerator'
import type { SceneId } from '../world/Scenes'
import { Atmosphere } from './Atmosphere'
import { BreachAudio } from './BreachAudio'
import type { BreachCue } from '../gameplay/breach/Tuning'
import { Effects } from './Effects'
import { approach, createMixer, type Mixer } from './Mixer'
import { Radio } from './Radio'

/** One graph for the lifetime of the game. It is unlocked by the first user gesture. */
export class ProceduralAudioEngine {
  private mixer?: Mixer
  private atmosphere?: Atmosphere
  private effects?: Effects
  private breach?: BreachAudio
  private state: GameState = 'MENU'
  private context?: AudioContext
  private readonly graph = new Lifetime()
  private suspended = false
  radio?: Radio
  onRadioChange?: () => void

  constructor(private settings: Readonly<Settings>) {}

  unlock() {
    if (!window.AudioContext || this.graph.signal.aborted || this.suspended) return
    try {
      if (!this.context) {
        const ctx = this.context = new AudioContext({ latencyHint: 'interactive' })
        this.graph.onDispose(() => { void ctx.close().catch(error => reportWarning('audio.close', error)) })
        const mixer = this.mixer = this.graph.own(createMixer(ctx))
        this.atmosphere = this.graph.own(new Atmosphere(mixer))
        this.effects = this.graph.own(new Effects(mixer))
        this.radio = this.graph.own(new Radio(mixer, () => this.onRadioChange?.()))
        this.volume(this.settings.volume)
        this.scene(this.settings.scene)
        this.mode(this.state)
      }
      if (this.context?.state === 'suspended')
        void this.context.resume().catch(error => reportWarning('audio.resume', error))
    } catch (error) { this.fail('unlock', error) }
  }

  private fail(area: string, error: unknown) {
    reportWarning('audio.' + area, error)
    this.dispose()
  }

  volume(v: number) {
    if (this.mixer) approach(this.mixer.master.gain, Math.min(1, Math.max(0, v)), this.mixer.ctx.currentTime, 0.021)
  }

  scene(id: SceneId) { this.atmosphere?.scene(id) }

  mode(state: GameState) {
    this.state = state
    if (!this.mixer) return
    if (state !== 'PLAYING') this.breach?.play('release')
    const { ctx, ambient, fx } = this.mixer
    approach(ambient.gain, state === 'PLAYING' ? 1 : 0, ctx.currentTime, state === 'PLAYING' ? 0.13 : 0.056)
    approach(fx.gain, state === 'PAUSED' ? 0.14 : state === 'MENU' ? 0 : 0.76, ctx.currentTime, 0.029)
    this.syncRadio()
  }

  syncRadio() {
    if (this.suspended) return
    const radio = this.settings.radio
    try { this.radio?.apply(this.state === 'MENU' ? { ...radio, enabled: false } : radio) }
    catch (error) { this.fail('radio', error) }
  }

  update(speed: number, height: number, inverted: boolean, archetype?: Archetype) {
    if (this.state !== 'PLAYING' || this.context?.state !== 'running') return
    try { this.atmosphere?.update(speed, height, inverted, this.settings.scene, archetype) }
    catch (error) { this.fail('atmosphere', error) }
  }

  combat(cue: BreachCue) {
    if (!this.mixer || this.context?.state !== 'running') return
    try {
      this.breach ??= this.graph.own(new BreachAudio(this.mixer))
      this.breach.play(cue)
    } catch (error) { this.fail('breach', error) }
  }

  reset() {
    this.effects?.reset()
    this.breach?.dispose()
  }

  feedback = (event: GameEvent) => {
    try {
      if (event.type === 'reset') this.reset()
      if (this.settings.volume > 0 && this.context?.state === 'running') this.effects?.play(event, this.settings.scene)
    } catch (error) { this.fail('effects', error) }
  }

  suspend() {
    if (this.suspended || this.graph.signal.aborted) return
    this.suspended = true
    this.radio?.suspend()
    this.reset()
    void this.context?.suspend().catch(error => reportWarning('audio.suspend', error))
  }

  restore() {
    if (!this.suspended || this.graph.signal.aborted) return
    this.suspended = false
    void this.context?.resume().catch(error => reportWarning('audio.restore', error))
    this.syncRadio()
  }

  dispose() {
    this.onRadioChange = undefined
    this.graph.dispose()
    this.breach = undefined
    this.radio = this.effects = this.atmosphere = this.mixer = this.context = undefined
  }
}
