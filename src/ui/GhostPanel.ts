import type { Lifetime } from '../core/Lifetime'
import type { SaveSystem } from '../core/SaveSystem'
import { MAX_GHOST_LENGTH, SAMPLE_HZ } from '../gameplay/Ghost'
import { GhostRace, importGhost } from '../gameplay/GhostRace'
import type { Run } from '../gameplay/Run'
import { get } from './dom'

export function ghostImportError(value: string, error: unknown) {
  if (!value.trim()) return 'The field is empty. Paste a Base64 ghost from a finished Speedrun (01–05).'
  const reason = error instanceof Error ? error.message : ''
  if (reason === 'Invalid size' || reason === 'Ghost too long')
    return 'This ghost is too long. Use a single recording of up to 90 minutes.'
  if (reason === 'Incomplete course')
    return 'Incomplete run. Copy the full ghost, including all checkpoints and the finish in sector 05.'
  if (reason === 'Wrong start' || reason === 'Invalid pose' || reason === 'Invalid respawn' || reason === 'Invalid displacement')
    return 'This ghost is incompatible with Speedrun 01–05. Copy a new recording from this game version.'
  return 'Damaged or incomplete Base64. Copy the entire recording again, without extra text.'
}

export class GhostPanel {
  private race: GhostRace
  private gap = get('ghost-gap')
  private label = get('gap-label')
  private dialog = get<HTMLDialogElement>('ghost-dialog')
  private code = get<HTMLTextAreaElement>('ghost-code')
  private status = get('ghost-status')
  private remove = get<HTMLButtonElement>('remove-ghost')
  private copy = get<HTMLButtonElement>('copy-ghost')
  private revision = 0

  constructor(life: Lifetime, private run: Run, private save: SaveSystem) {
    this.race = new GhostRace(run.course)
    this.code.maxLength = MAX_GHOST_LENGTH + 17
    life.listen(this.dialog, 'keydown', e => e.stopPropagation())
    const reset = () => {
      this.code.value = ''
      this.revision++
    }
    life.listen(this.dialog, 'close', reset)
    life.onDispose(() => { reset(); this.dialog.close() })
    life.listen(this.code, 'input', () => {
      this.revision++
      this.message('')
    })
    for (const id of ['finish-ghost', 'pause-ghost']) life.listen(get(id), 'click', () => {
      this.copy.disabled = !save.best?.ghost
      this.message(save.racingGuest ? 'Guest active for Speedrun.' :
        save.best?.ghost ? 'Your personal best is available to copy.' : 'Finish a Speedrun to share your own ghost.')
      this.dialog.showModal()
    })
    life.listen(this.copy, 'click', () => this.exportBest())
    life.listen(get('import-ghost'), 'click', () => {
      this.revision++
      try {
        save.raceGuest(this.code.value, run.course)
      } catch (error) {
        this.message(ghostImportError(this.code.value, error) + ' Current ghost unchanged.', true)
        this.code.focus()
        return
      }
      this.code.value = ''
      if (!save.settings.ghost) get<HTMLInputElement>('ghost').click()
      this.message('Guest active for Speedrun. Your personal best is unchanged.')
    })
    life.listen(this.remove, 'click', () => {
      this.revision++
      save.removeGuest()
      this.message(save.playback ? 'Guest removed. Your personal best is selected.' : 'Guest removed.')
    })
  }

  private message(text: string, invalid = false) {
    this.status.textContent = text
    this.code.setAttribute('aria-invalid', String(invalid))
    this.remove.disabled = !this.save.racingGuest
    get('pause-ghost').textContent = this.save.racingGuest ? 'Guest ghost ↗' : 'Share ghost ↗'
  }

  private async exportBest() {
    const ghost = this.save.best?.ghost
    if (!ghost) return
    const revision = ++this.revision
    try { importGhost(ghost, this.run.course) }
    catch {
      this.message('This recording is incomplete and cannot be shared.')
      return
    }
    this.code.value = ghost
    this.message('')
    try {
      await navigator.clipboard.writeText(ghost)
      if (revision === this.revision) this.message('Personal best copied.')
    } catch {
      if (revision !== this.revision || !this.dialog.open) return
      this.code.focus()
      this.code.select()
      this.message('Clipboard unavailable. The recording is selected for manual copy.')
    }
  }

  hud() {
    const opponent = this.save.opponent
    this.gap.hidden = !!this.run.climb || !opponent
    if (this.gap.hidden || !opponent) return
    const time = this.run.timer.time
    const finished = time >= opponent.count / SAMPLE_HZ
    const lead = finished ? -10 : this.race.lead(this.run.player.position, time, opponent)
    const state = lead > 0 ? 'ahead' : lead < 0 ? 'behind' : 'even'
    if (this.gap.className !== state) this.gap.className = state
    this.gap.style.setProperty('--lead', Math.min(1, Math.abs(lead) / 10).toFixed(2))
    const rival = this.save.racingGuest ? 'Guest' : 'PB'
    const text = finished ? rival + ' finished' :
      (lead > 0 ? 'Ahead of ' : lead < 0 ? 'Behind ' : 'Even with ') + rival
    if (this.label.textContent !== text) this.label.textContent = text
  }
}
