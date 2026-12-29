import type { Lifetime } from '../core/Lifetime'
import type { Playtest } from '../core/Playtest'
import { importPlaytest, MAX_REPORT_BYTES, type PlaytestReport } from '../core/PlaytestSchema'
import type { SaveSystem } from '../core/SaveSystem'
import { dayLabel } from '../gameplay/Daily'
import type { Mutators } from '../gameplay/Mutators'
import { formatAltitude } from '../gameplay/Run'
import { formatTime } from '../gameplay/SpeedrunTimer'
import { get } from './dom'

export function dailyLabel(day: number) {
  return dayLabel(day) + ' · SEED ' + day
}

export function mutatorLabel({ noCheckpoints, doubleDash }: Mutators) {
  return [noCheckpoints && 'No checkpoints', doubleDash && 'Double dash'].filter(Boolean).join(' · ')
}

export class RecordsPanel {
  private dialog = get<HTMLDialogElement>('records')

  private readonly downloads = new Map<number, string>()

  constructor(life: Lifetime, private save: Pick<SaveSystem, 'board' | 'recordsSaved'>,
    private playtest: Playtest, private day: () => number) {
    life.listen(this.dialog, 'keydown', e => e.stopPropagation())
    for (const id of ['menu-records', 'pause-records']) life.listen(get(id), 'click', () => {
      this.render()
      this.dialog.showModal()
    })
    life.listen(get('export-playtest'), 'click', () => {
      const error = get('export-error')
      error.hidden = true
      try { this.download(playtest.snapshot(save.board), 'invert-zero-playtest.json') }
      catch { error.hidden = false }
    })
    this.setupImport(life)
    life.onDispose(() => {
      this.dialog.close()
      for (const [timer, url] of this.downloads) {
        window.clearTimeout(timer)
        URL.revokeObjectURL(url)
      }
      this.downloads.clear()
    })
  }

  private download(report: PlaytestReport, name: string) {
    const json = JSON.stringify(report, null, 2)
    const link = document.createElement('a')
    link.download = name
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const timer = window.setTimeout(() => {
      this.downloads.delete(timer)
      URL.revokeObjectURL(url)
    }, 1000)
    this.downloads.set(timer, url)
    link.href = url
    link.click()
  }

  private setupImport(life: Lifetime) {
    const file = get<HTMLInputElement>('playtest-file')
    const status = get('import-status'), convert = get('convert-playtest')
    const hint = status.textContent
    let current: PlaytestReport | undefined, revision = 0
    const reset = () => {
      revision++
      current = undefined
      file.value = ''
      convert.hidden = true
      status.textContent = hint
    }
    life.listen(this.dialog, 'close', reset)
    life.onDispose(reset)
    life.listen(get('import-playtest'), 'click', () => file.click())
    life.listen(file, 'change', async () => {
      const source = file.files?.[0]
      reset()
      const request = revision
      if (!source) return
      if (source.size > MAX_REPORT_BYTES) {
        status.textContent = 'File too large. Choose a report up to 4 MiB.'
        return
      }
      try {
        const json = await source.text()
        if (revision !== request || !this.dialog.open) return
        current = importPlaytest(json)
        const { session, leaderboard: { ranked } } = current
        const scores = ranked.speedrun.length + ranked.endless.length + Object.keys(ranked.daily).length
        status.textContent = 'Validated · ' + scores + ' ranked · ' + (session.modesPlayed.join(', ') || 'no modes') +
          ' · ' + session.respawns + ' respawns · ' + session.fallOutCount + ' fall-outs'
        convert.hidden = false
      } catch {
        if (revision === request) status.textContent = 'Invalid report. Choose a complete v1 or v2 playtest JSON file.'
      }
    })
    life.listen(convert, 'click', () => {
      if (!current) return
      try { this.download(current, 'invert-zero-playtest-v2.json') }
      catch { status.textContent = 'Allow downloads and try again.' }
    })
  }

  refresh() {
    if (this.dialog.open) this.render()
  }

  private render() {
    const { board, recordsSaved: saved } = this.save
    const { playtest } = this
    const { speedrun, endless } = board
    const day = this.day(), best = board.bestDaily(day)
    get('records-day').textContent = dailyLabel(day)
    get('records-daily').textContent = best ? formatAltitude(best) : '—'
    const rows = get('rankings')
    rows.replaceChildren()
    for (let i = 0; i < 5; i++) {
      const row = document.createElement('tr')
      const peak = endless[i]
      for (const value of ['0' + (i + 1), speedrun[i] ? formatTime(speedrun[i]) : '—',
        peak ? formatAltitude(peak.height) : '—', peak ? String(peak.seed) : '—']) {
        const cell = document.createElement('td')
        cell.textContent = value
        row.appendChild(cell)
      }
      rows.appendChild(row)
    }
    get('records-info').textContent = saved ? 'Top 5 on this browser · Daily best by local date' :
      'Storage unavailable. New scores are kept for this session.'
    const attempts = get('unranked-runs')
    attempts.replaceChildren()
    get('unranked-empty').hidden = playtest.unranked.length > 0
    for (const { mode, seed, height, mutators } of playtest.unranked) {
      const row = document.createElement('li')
      const title = document.createElement('span')
      title.textContent = mode === 'daily' ? 'Daily · ' + dayLabel(seed) : 'Endless · Seed ' + seed
      const rules = document.createElement('small')
      rules.textContent = mutatorLabel(mutators)
      title.appendChild(rules)
      const score = document.createElement('strong')
      score.textContent = formatAltitude(height)
      row.append(title, score)
      attempts.appendChild(row)
    }
  }
}
