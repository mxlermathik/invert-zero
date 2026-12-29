import { Vector3, type PerspectiveCamera } from 'three'
import type { MotionFeedback } from '../world/MotionFeedback'
import type { Lifetime } from '../core/Lifetime'
import type { Playtest } from '../core/Playtest'
import type { GameEvent } from '../core/EventBus'
import type { SaveSystem } from '../core/SaveSystem'
import type { GameState } from '../core/StateMachine'
import { PHYSICS } from '../gameplay/PlayerController'
import { formatDelta, formatTime, type RunTimes } from '../gameplay/SpeedrunTimer'
import { formatAltitude, type Run } from '../gameplay/Run'
import { LAST_SECTOR, type BreachRun } from '../gameplay/breach/BreachRun'
import { SECTORS } from '../world/ProceduralCourseGenerator'
import { randomSource } from '../core/Random'
import { get } from './dom'
import { ModePicker } from './ModePicker'
import { BreachHud } from './BreachHud'
import { GhostPanel } from './GhostPanel'
import { SCENES, type SceneId } from '../world/Scenes'
import { cycleMode } from '../world/atmosphere/Config'

export type Action = 'play' | 'resume' | 'restart' | 'respawn' | 'menu'

const pad = (n: number) => String(n).padStart(2, '0')
const update = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) node.textContent = value
}
const showNotice = (node: HTMLElement, label: string) => {
  update(node, label)
  node.getAnimations().forEach(animation => animation.cancel())
  node.animate([{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], 1650)
}
const deltaClass = (delta: number) => delta > 0 ? 'behind' : delta < 0 ? 'ahead' : ''

export class Interface {
  readonly modes: ModePicker
  private ghosts: GhostPanel
  private combat = new BreachHud()
  private panels = { MENU: get('menu'), PLAYING: get('hud'), PAUSED: get('paused'), FINISHED: get('finished') }
  private sector = get('sector')
  private altitude = get('altitude')
  private bestAltitude = get('best-altitude')
  private milestone = get('alt-toast')
  private timer = get('timer')
  private delta = get('delta')
  private speed = get('speed')
  private gravity = get('gravity')
  private reticle = get('reticle')
  private flip = get('flip-meter')
  private dash = get('dash-meter')
  private dashCount = get('dash-count')
  private impact = get('impact')
  private ringFlash = get('ring-flash')
  private lines = get('speedlines')
  private toast = get('toast')
  private guide = get('guide')
  private guideText = get('guide-text')
  private reset = get<HTMLButtonElement>('clear-best')
  private vector = new Vector3()
  private confirmUntil = 0
  private confirmTimer?: number
  private hudTime = -1

  private get run() { return this.breach.active ? this.breach.track : this.standard }

  constructor(life: Lifetime, private standard: Run, private save: SaveSystem, playtest: Playtest, act: (name: Action) => void,
    volume: (level: number) => void, choose: (scene: SceneId) => void, seed: number, private breach: BreachRun) {
    const run = standard
    this.modes = new ModePicker(life, run, save, playtest, seed, breach)
    this.ghosts = new GhostPanel(life, run, save)
    for (const id of ['play', 'restart', 'respawn'] as const) life.listen(get(id), 'click', () => act(id))
    life.listen(get('resume'), 'click', () => act(this.modes.changed ? 'restart' : 'resume'))
    life.listen(get('again'), 'click', () => act('play'))
    for (const id of ['back', 'end-menu']) life.listen(get(id), 'click', () => act('menu'))
    for (const scene of SCENES) {
      document.querySelectorAll<HTMLButtonElement>('[data-environment="' + scene.id + '"]').forEach(button => {
        life.listen(button, 'click', () => choose(scene.id))
      })
    }
    this.scene(save.settings.scene)
    life.listen(this.reset, 'click', () => {
      window.clearTimeout(this.confirmTimer)
      if (this.confirmUntil > performance.now()) {
        const saved = this.save.clearBest()
        this.reset.disabled = true
        update(this.reset, saved ? 'Record cleared' : 'Cleared for this session only')
        this.confirmUntil = 0
      } else {
        this.confirmUntil = performance.now() + 4000
        update(this.reset, 'Confirm reset?')
        this.confirmTimer = window.setTimeout(() => {
          if (this.confirmUntil <= performance.now() && !this.reset.disabled) update(this.reset, 'Reset times & PB ghost')
        }, 4100)
      }
    })
    const settings = save.settings
    const cycles = document.querySelectorAll<HTMLButtonElement>('[data-cycle]')
    const showCycle = () => cycles.forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.cycle === settings.cycleMode)))
    showCycle()
    cycles.forEach(button => life.listen(button, 'click', () => {
      settings.cycleMode = cycleMode(button.dataset.cycle)
      showCycle()
      save.saveSettings()
    }))
    for (const key of ['headBob', 'ghost', 'screenShake', 'speedEffects', 'flashes'] as const) {
      const field = get<HTMLInputElement>(key)
      field.checked = settings[key]
      life.listen(field, 'change', () => {
        settings[key] = field.checked
        save.saveSettings()
      })
    }
    for (const key of ['volume', 'sensitivity', 'fov', 'shakeStrength', 'ringBrightness'] as const) {
      const field = get<HTMLInputElement>(key)
      const output = get(key + '-value')
      const toggle = key === 'shakeStrength' ? get<HTMLInputElement>('screenShake') :
        key === 'ringBrightness' ? get<HTMLInputElement>('flashes') : null
      const render = () => {
        field.disabled = !!toggle && !toggle.checked
        const v = settings[key]
        const label = field.disabled ? 'Off' : key === 'sensitivity' ? v.toFixed(2) :
          key === 'fov' ? v + '°' : Math.round(v * 100) + '%'
        update(output, label)
        field.setAttribute('aria-valuetext', label)
      }
      field.value = String(settings[key])
      render()
      if (toggle) life.listen(toggle, 'change', render)
      life.listen(field, 'input', () => {
        settings[key] = field.valueAsNumber
        render()
        if (key === 'volume') volume(settings.volume)
        save.saveSettings()
      })
    }
    this.lines.replaceChildren()
    const random = randomSource(7063)
    for (let i = 0; i < 128; i++) {
      const a = i * Math.PI / 64 + random() * 0.036
      const ray = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      const r = 282 + random() * 195
      ray.setAttribute('d', 'M' + (Math.cos(a) * r) + ' ' + (Math.sin(a) * r) + 'L' + (Math.cos(a) * 725) + ' ' + (Math.sin(a) * 725))
      ray.setAttribute('stroke-width', String(random() * 1.4 + 0.55))
      ray.setAttribute('opacity', String(0.13 + random() * 0.56))
      this.lines.appendChild(ray)
    }
    life.onDispose(run.bus.on(this.feedback))
    life.onDispose(breach.track.bus.on(this.feedback))
    life.onDispose(() => {
      window.clearTimeout(this.confirmTimer)
      this.clear()
      get('scene-toast').getAnimations().forEach(animation => animation.cancel())
    })
    this.show('MENU')
  }

  private get sectorName() {
    return this.run.climb?.current?.type.replaceAll('_', ' ') ?? SECTORS[this.run.checkpoints.sector]
  }

  show(state: GameState) {
    for (const [key, element] of Object.entries(this.panels)) element.hidden = state !== key
    document.body.dataset.state = state
    this.confirmUntil = 0
    window.clearTimeout(this.confirmTimer)
    this.hudTime = -1
    this.modes.show(state)
    document.body.toggleAttribute('data-breach', this.breach.active)
    if (state === 'FINISHED') {
      const { active, score, clears, kills } = this.breach
      get('split-table').hidden = get('finish-ghost').hidden = active
      get('breach-summary').hidden = !active
      update(get('finish-heading'), active ? 'BREACH // SECTOR 10 SECURED' : 'APEX REACHED')
      update(get('again-label'), active ? 'PLAY AGAIN' : 'RACE AGAIN')
      if (active) {
        get('save-warning').hidden = true
        update(get('final-time'), score + ' PTS')
        update(get('result-message'), clears + ' CLEAR   /   ' + (LAST_SECTOR - clears) + ' RUSH')
        update(get('breach-summary'), kills + ' enemies destroyed')
      }
    }
    if (state === 'PAUSED') {
      update(get('paused-cp'), (this.run.rules.options.noCheckpoints ? 'Gate ' : 'Checkpoint ') + pad(this.run.checkpoints.index + 1))
      const time = formatTime(this.breach.active ? this.breach.elapsed : this.run.timer.time)
      update(this.timer, time)
      update(get('paused-time'), time)
      this.reset.disabled = !this.save.best && !this.save.board.speedrun.length
      update(this.reset, 'Reset times & PB ghost')
    }
    if (state === 'PLAYING') (document.activeElement as HTMLElement | null)?.blur()
  }

  scene(id: SceneId) {
    const current = SCENES.find(s => s.id === id)!
    document.body.dataset.scene = id
    update(get('menu-scene'), current.name)
    document.querySelectorAll<HTMLButtonElement>('[data-environment]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.environment === id)))
    if (document.body.dataset.state === 'PLAYING')
      showNotice(get('scene-toast'), '0' + current.key + '  //  ' + current.name)
  }

  clear() {
    this.hudTime = -1
    this.toast.classList.remove('show')
    this.milestone.getAnimations().forEach(animation => animation.cancel())
    update(this.milestone, '')
  }

  private notify(label: string, color: string) {
    update(this.toast, label)
    this.toast.style.color = color
    this.toast.classList.remove('show')
    void this.toast.offsetWidth
    this.toast.classList.add('show')
  }

  private feedback = (e: GameEvent) => {
    switch (e.type) {
      case 'milestone': showNotice(this.milestone, '▲ ' + e.amount + ' m'); break
      case 'reset': {
        this.hudTime = -1
        if (this.run.rules.options.noCheckpoints) {
          this.clear()
          this.notify('Restarted · Sector 01', 'var(--gold)')
        } else this.notify('Checkpoint ' + pad(this.run.checkpoints.index + 1), 'var(--gold)')
        break
      }
      case 'checkpoint': {
        const cp = this.run.checkpoints
        const label = this.run.rules.options.noCheckpoints ? 'Gate ' : 'Checkpoint '
        this.notify(label + pad(cp.index + 1) + '  //  ' + this.sectorName, 'var(--gold)')
        break
      }
    }
  }

  private route(camera: PerspectiveCamera) {
    const player = this.run.player
    const cp = this.run.checkpoints
    const target = cp.target
    const { x, z } = target.center
    const at = this.vector.set(x, target.face - target.gravity * 0.92, z)
    at.applyMatrix4(camera.matrixWorldInverse)
    const behind = at.z >= -0.02
    if (behind) at.z = -0.05
    at.applyMatrix4(camera.projectionMatrix)
    const nx = at.x * innerWidth / 2, ny = -at.y * innerHeight / 2
    const limitX = Math.max(50, innerWidth / 2 - 103), limitY = Math.max(60, innerHeight / 2 - 109)
    const extent = Math.max(Math.abs(nx) / limitX, Math.abs(ny) / limitY, 1)
    const guide = this.guide
    guide.style.transform = 'translate(' + Math.round(innerWidth / 2 + nx / extent) + 'px,' + Math.round(innerHeight / 2 + ny / extent) + 'px)'
    guide.classList.toggle('offscreen', extent > 1)
    if (extent > 1) guide.style.setProperty('--angle', Math.atan2(ny, nx) + 'rad')
    let prompt = ''
    let color = target.gravity === -1 ? '#bffbff' : '#ff86c0'
    if (target.kind === 'checkpoint' || target.kind === 'finish') {
      color = 'var(--gold)'
      prompt = target.kind === 'finish' ? (this.run.climb ? 'Sector 06' : 'Finish') :
        this.run.rules.options.noCheckpoints ? 'Gate' : 'Checkpoint'
      if (this.breach.active && !this.breach.endless && this.breach.sector === LAST_SECTOR &&
          target === this.run.climb?.current?.exit) prompt = 'Finish'
    }
    if (target.action === 'flip' && player.gravity.direction !== target.gravity) {
      prompt = 'E  ·  Flip'
      color = target.gravity === 1 ? '#ff80b8' : 'var(--cyan)'
    } else if (target.action === 'dash' && player.grounded) {
      prompt = 'Space + Shift'
    } else if (target.action === 'cancel') {
      if (player.gravity.inverted) {
        const ready = player.position.y > target.face + PHYSICS.halfHeight + 0.36
        prompt = ready ? 'E  ·  Cancel now' : 'Rise'
        color = ready ? 'var(--cyan)' : '#ff93c2'
      } else if (player.grounded) {
        prompt = 'E  ·  Flip & cancel'
        color = '#ff93c2'
      }
    } else if (target.kind === 'boost') {
      color = 'var(--gold)'
      prompt = 'Bounce'
    }
    if (!target.solid) prompt = 'Reforming'
    guide.style.color = color
    update(this.guideText, prompt)
    const distance = Math.hypot(player.position.x - x, player.position.z - z)
    const atReticle = Math.hypot(nx, ny)
    guide.hidden = (distance < 3.2 && !player.grounded && target.action !== 'cancel') ||
      (!prompt && atReticle < (this.breach.active ? 80 : 27))
  }

  hud(camera: PerspectiveCamera, motion: MotionFeedback) {
    // Effects and projection interpolate every frame. Statistics change only on a tick.
    this.impact.style.opacity = motion.flash.toFixed(3)
    this.ringFlash.style.opacity = motion.ring.toFixed(3)
    this.lines.style.opacity = motion.lines.toFixed(3)
    this.route(camera)
    if (this.breach.active) this.combat.draw(this.breach, this.save.settings.flashes)
    const { player, timer, checkpoints } = this.run
    if (this.hudTime === timer.time) return
    this.hudTime = timer.time
    const inv = player.gravity.inverted
    this.panels.PLAYING.classList.toggle('inverted', inv)
    const limit = this.breach.active && !this.breach.endless ? ' / ' + LAST_SECTOR : ''
    update(this.sector, 'SECTOR ' + pad(checkpoints.sector + 1) + limit + ' // ' + this.sectorName)
    update(this.timer, formatTime(timer.time))
    update(this.altitude, formatAltitude(this.run.altitude))
    const record = !this.breach.active && this.run.rules.ranked ? this.save.bestAltitude(this.run) : 0
    update(this.bestAltitude, formatAltitude(Math.max(this.run.peak, record)))
    const delta = this.run.climb ? null : timer.delta(this.save.best)
    update(this.delta, delta !== null ? formatDelta(delta) : '')
    const tone = deltaClass(delta ?? 0)
    if (this.delta.className !== tone) this.delta.className = tone
    if (this.breach.active) get('ghost-gap').hidden = true
    else this.ghosts.hud()
    update(this.speed, player.speed.toFixed(1))
    update(this.gravity, inv ? 'UP' : 'DOWN')
    this.reticle.classList.toggle('empty', !player.gravity.charged)
    const reserve = this.run.rules.reserve
    this.reticle.classList.toggle('cooling', player.dashCooldown > 0 && !reserve)
    this.dashCount.hidden = !this.run.rules.options.doubleDash
    if (!this.dashCount.hidden) update(this.dashCount, '×' + (player.dashCooldown <= 1e-8 ? 2 : Number(reserve)))
    this.flip.style.transform = 'scaleX(' + Number(player.gravity.charged) + ')'
    this.dash.style.transform = 'scaleX(' + (1 - player.dashCooldown / PHYSICS.dashCooldown) + ')'
    this.lines.toggleAttribute('hidden', !this.save.settings.speedEffects)
  }

  finish(times: RunTimes, previous: RunTimes | null, isBest: boolean) {
    update(get('final-time'), formatTime(times.time))
    update(get('result-message'), isBest ? 'NEW PERSONAL BEST!' :
      'PB  ' + formatTime(previous!.time) + '   /   ' + formatDelta(times.time - previous!.time))
    const rows = get('results')
    rows.replaceChildren()
    const toTime = (n: number) => formatTime(n)
    times.splits.forEach((value, i) => {
      const row = document.createElement('tr')
      const delta = previous ? value - previous.splits[i] : null
      const values = [pad(i + 1) + '  ' + SECTORS[i], toTime(value - (times.splits[i - 1] ?? 0)),
        toTime(value), delta === null ? '—' : formatDelta(delta)]
      values.forEach((text, col) => {
        const cell = document.createElement('td')
        if (col === 3 && delta !== null) cell.className = deltaClass(delta)
        cell.textContent = text
        row.appendChild(cell)
      })
      rows.appendChild(row)
    })
    get('save-warning').hidden = !isBest || this.save.saved
  }
}
