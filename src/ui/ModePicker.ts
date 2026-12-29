import type { Lifetime } from '../core/Lifetime'
import type { Playtest } from '../core/Playtest'
import type { GameState } from '../core/StateMachine'
import type { SaveSystem } from '../core/SaveSystem'
import { dailySeed } from '../gameplay/Daily'
import { STANDARD, type Mutators } from '../gameplay/Mutators'
import { formatAltitude, type Run } from '../gameplay/Run'
import type { BreachRun, PlayMode } from '../gameplay/breach/BreachRun'
import { formatTime } from '../gameplay/SpeedrunTimer'
import { get } from './dom'
import { dailyLabel, mutatorLabel, RecordsPanel } from './RecordsPanel'
import { formatSeed, showSeedLink } from './SeedShare'

const names = { speedrun: 'Speedrun', endless: 'Endless Climb', daily: 'Daily Climb', breach: 'Breach' }

export class ModePicker {
  selected: PlayMode = 'speedrun'
  endlessBreach = false
  private draft = { ...STANDARD }
  get options(): Mutators { return this.selected === 'speedrun' || this.selected === 'breach' ? STANDARD : this.draft }
  get changed() {
    if (this.breach.active || this.selected === 'breach')
      return !this.breach.active || this.selected !== 'breach' || this.endlessBreach !== this.breach.endless
    const active = this.run.rules.options
    return this.run.mode !== this.selected || this.options.doubleDash !== active.doubleDash ||
      this.options.noCheckpoints !== active.noCheckpoints
  }
  private today = dailySeed()
  private checked = 0
  private records: RecordsPanel

  private paused = false

  constructor(life: Lifetime, private run: Run, private save: SaveSystem, playtest: Playtest, private seed: number,
    private breach: BreachRun) {
    this.records = new RecordsPanel(life, save, playtest, () => this.day)
    life.onDispose(() => { get('copy-seed').onclick = null })
    const template = get<HTMLTemplateElement>('mutator-controls')
    for (const group of document.querySelectorAll('.mutators')) group.replaceChildren(template.content.cloneNode(true))
    for (const key of ['noCheckpoints', 'doubleDash'] as const) {
      document.querySelectorAll<HTMLButtonElement>('[data-mutator="' + key + '"]').forEach(button => {
        life.listen(button, 'click', () => {
          this.draft[key] = !this.draft[key]
          this.select(this.selected)
        })
      })
    }
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-breach-endless]')) {
      life.listen(button, 'click', () => {
        this.endlessBreach = !this.endlessBreach
        this.select('breach')
      })
    }
    for (const mode of ['speedrun', 'endless', 'daily', 'breach'] as const) {
      document.querySelectorAll<HTMLButtonElement>('[data-mode="' + mode + '"]').forEach(button => {
        life.listen(button, 'click', () => this.select(mode))
      })
    }
  }

  // A paused Daily belongs to the day on which it started, even after midnight.
  private get day() {
    return this.paused && !this.breach.active && this.run.mode === 'daily' ?
      this.run.climb!.seed : this.today
  }

  refreshDay() {
    const now = Math.floor(Date.now() / 1000)
    if (this.checked === now) return
    this.checked = now
    if (dailySeed() !== this.today) this.select(this.selected)
  }

  show(state: GameState) {
    this.paused = state === 'PAUSED'
    get('copy-seed').onclick = null
    const { climb, rules } = this.breach.active ? this.breach.track : this.run
    const mode = this.breach.active ? 'breach' : this.run.mode
    this.endlessBreach = this.breach.active && this.breach.endless
    this.draft = { ...rules.options }
    const { noCheckpoints } = rules.options
    const status = get('run-modifiers')
    status.hidden = rules.ranked
    status.textContent = rules.ranked ? '' : 'Unranked · ' + mutatorLabel(rules.options)
    get('alt-label').textContent = rules.ranked ? 'BEST ALT' : 'RUN PEAK'
    get('respawn-label').textContent = noCheckpoints ? 'Return to sector 01' : 'Respawn at checkpoint'
    if (mode === 'endless' && this.paused) showSeedLink(climb!.seed)
    get('hud-mode').textContent = this.endlessBreach ? 'Endless Breach' : names[mode]
    this.select(mode)
  }

  private select(mode: PlayMode) {
    this.selected = mode
    this.today = dailySeed()
    const daily = mode === 'daily', climb = daily || mode === 'endless', change = this.changed
    const combat = mode === 'breach'
    get('menu').classList.toggle('breach-selected', combat)
    get('menu-records').hidden = combat
    for (const group of document.querySelectorAll<HTMLElement>('.breach-options')) group.hidden = !combat
    for (const button of document.querySelectorAll<HTMLElement>('[data-breach-endless]'))
      button.setAttribute('aria-pressed', String(this.endlessBreach))
    const goal = this.endlessBreach ? 'Endless sectors' : 'Sectors 01–10'
    get('breach-goal').textContent = goal
    const share = mode === 'endless' && !change
    const label = daily ? dailyLabel(this.today) : formatSeed(this.seed, location.href).label
    const { board, heights, best } = this.save
    document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode)))
    const unranked = this.options.doubleDash || this.options.noCheckpoints
    for (const group of document.querySelectorAll<HTMLElement>('.climb-options, .mutators')) group.hidden = !climb
    for (const button of document.querySelectorAll<HTMLElement>('[data-mutator]'))
      button.setAttribute('aria-pressed', String(this.options[button.dataset.mutator as keyof Mutators]))
    for (const status of document.querySelectorAll<HTMLElement>('.rank-status')) {
      status.textContent = unranked ? 'Unranked' : 'Ranked'
      status.classList.toggle('unranked', unranked)
    }
    get('record-label').textContent = daily ? 'DAILY BEST' : climb ? 'BEST ALT' : 'BEST TIME'
    get('best-time').textContent = climb ? formatAltitude(daily ? board.bestDaily(this.today) : heights.endless) :
      best ? formatTime(best.time) : '--:--.--'
    get('menu-seed').hidden = !climb
    get('menu-seed').textContent = label
    get('resume-label').textContent = change ? 'START RUN' : 'RESUME'
    get('seed-share').hidden = !share
    get('pause-seed').hidden = !climb || share
    get('pause-seed').textContent = daily && !change ? dailyLabel(this.day) : label
    get('mode-note').hidden = share || (daily && !change && this.day === this.today)
    get('mode-note').textContent = change ? 'Start at 01 · Esc keeps current run' :
      combat ? goal : daily ? 'Restart for today’s seed ' + this.today : '5 sectors · 5 splits'
    this.records.refresh()
  }
}
