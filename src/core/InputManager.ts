import { sceneKey, type SceneId } from '../world/Scenes'
import { InputBuffer } from './InputBuffer'

export type Command = 'pause' | 'respawn' | 'restart' | 'unlock' | 'blur' | 'radio' | SceneId
interface CombatButtons {
  change(at: number, button: number, down: boolean): void
  key(at: number, code: string): boolean
  wheel(at: number, delta: number): void
  clear(): void
}
const gameKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'ShiftLeft', 'ShiftRight'])

export class InputManager {
  readonly buffer = new InputBuffer()
  private readonly events = new AbortController()
  private readonly down = new Set<string>()
  private captured = false
  private fallback = false
  private active = false
  private lockRevision = 0
  private buttons?: CombatButtons

  constructor(private readonly canvas: HTMLCanvasElement, command: (name: Command) => void) {
    const { signal } = this.events
    window.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing || event.defaultPrevented) return
      const code = event.code
      const field = event.target
      if (field instanceof HTMLElement && (field.isContentEditable ||
        field.matches('textarea, select, input:not([type=range],[type=checkbox],[type=file],[type=button])'))) {
        if (code === 'Escape') field.blur()
        return
      }
      if (this.buttons?.key(performance.now(), code)) {
        event.preventDefault()
        return
      }
      const scene = sceneKey(code)
      if (scene || code === 'KeyM') {
        event.preventDefault()
        command(scene ?? 'radio')
        return
      }
      if (code === 'Escape') {
        event.preventDefault()
        command('pause')
        return
      }
      if (code === 'KeyR' || code === 'KeyF') {
        command(code === 'KeyR' ? 'respawn' : 'restart')
        return
      }
      if (!this.active || !gameKeys.has(code)) return
      event.preventDefault()
      if (this.down.has(code)) return
      this.down.add(code)
      this.buffer.key(performance.now(), code, true)
    }, { signal })
    window.addEventListener('keyup', e => {
      if (this.down.delete(e.code)) this.buffer.key(performance.now(), e.code, false)
    }, { signal })
    window.addEventListener('blur', () => command('blur'), { signal })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) command('blur')
    }, { signal })
    document.addEventListener('pointerlockchange', () => {
      const wasCaptured = this.captured
      this.captured = document.pointerLockElement === this.canvas
      if (this.captured) {
        this.fallback = false
        if (!this.active) document.exitPointerLock()
      } else if (wasCaptured && this.active) command('unlock')
    }, { signal })
    document.addEventListener('pointerlockerror', () => {
      if (this.active && !this.captured) this.fallback = true
    }, { signal })
    document.addEventListener('mousemove', e => {
      if (this.active && (this.captured || this.fallback))
        this.buffer.look(performance.now(), e.movementX, e.movementY)
    }, { signal })
    canvas.addEventListener('mousedown', e => {
      if (this.active && this.buttons && (e.button === 0 || e.button === 2)) {
        if (!this.captured) this.lock()
        this.buttons.change(performance.now(), e.button, true)
        return
      }
      if (!this.active || e.button !== 0) return
      if (!this.captured) this.lock()
      this.buffer.action(performance.now(), 'flip')
    }, { signal })
    window.addEventListener('mouseup', e => this.buttons?.change(performance.now(), e.button, false), { signal })
    canvas.addEventListener('wheel', e => {
      if (!this.buttons || !e.deltaY || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      e.preventDefault()
      this.buttons.wheel(performance.now(), e.deltaY)
    }, { signal, passive: false })
    canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal })
  }

  private lock() {
    const revision = ++this.lockRevision
    try {
      this.canvas.requestPointerLock()?.then(() => {
        if (!this.active && document.pointerLockElement === this.canvas) document.exitPointerLock()
      }).catch(() => {
        if (revision === this.lockRevision && !this.captured) this.fallback = true
      })
    } catch { this.fallback = true }
  }

  enable(active: boolean, buttons?: CombatButtons) {
    this.active = active && !this.events.signal.aborted
    this.buttons?.clear()
    this.buttons = this.active ? buttons : undefined
    this.lockRevision++
    this.fallback = false
    this.down.clear()
    this.buffer.reset()
    if (this.active) this.lock()
    else {
      this.captured = false
      if (document.pointerLockElement === this.canvas) document.exitPointerLock()
    }
  }

  dispose() {
    this.events.abort()
    this.enable(false)
  }
}
