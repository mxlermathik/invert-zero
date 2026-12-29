import type { PerspectiveCamera } from 'three'
import type { Settings } from '../core/Settings'
import { FreeCamera } from '../world/FreeCamera'
import { get } from './dom'

/** Subview of PAUSED. Pointer capture during a drag doesn't acquire pointer lock. */
export class PhotoMode {
  private free?: FreeCamera
  private controls = get('photo-controls')
  private openButton = get('photo-mode')
  private close?: () => void

  constructor(canvas: HTMLCanvasElement, camera: PerspectiveCamera, settings: Settings) {
    this.openButton.onclick = () => {
      if (this.free || document.body.dataset.state !== 'PAUSED') return
      const free = this.free = new FreeCamera(camera)
      const events = new AbortController()
      const { signal } = events
      const pause = get('paused')
      const dock = get('youtube-dock')
      const pauseInert = pause.inert, dockInert = dock.inert
      pause.inert = dock.inert = true
      const speed = get('photo-speed'), fov = get('photo-fov')
      const readout = () => {
        speed.textContent = free.speed + ' m/s'
        fov.textContent = Math.round(free.camera.fov * 10) / 10 + '°'
      }
      readout()
      const overlay = (shown: boolean) => {
        this.controls.hidden = !shown
        document.body.dataset.photo = shown ? 'controls' : 'clean'
      }
      overlay(true)

      let pointer: number | null = null
      const release = () => {
        if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
        pointer = null
      }
      const exit = this.close = () => {
        release()
        events.abort()
        this.free = this.close = undefined
        this.controls.hidden = true
        delete document.body.dataset.photo
        pause.inert = pauseInert
        dock.inert = dockInert
        this.openButton.focus({ preventScroll: true })
      }
      const toggle = () => overlay(this.controls.hidden)
      const reset = () => {
        release()
        free.reset()
        readout()
      }
      get('photo-exit').addEventListener('click', exit, { signal })
      get('photo-hide').addEventListener('click', toggle, { signal })
      get('photo-reset').addEventListener('click', reset, { signal })
      get('photo-level').addEventListener('click', () => free.level(), { signal })
      window.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
        e.stopImmediatePropagation()
        if (['Tab', 'Space', 'Enter'].includes(e.code)) return
        e.preventDefault()
        if (e.repeat) return
        if (e.code === 'Escape') exit()
        else if (e.code === 'KeyH') toggle()
        else if (e.code === 'KeyL') free.level()
        else if (e.code === 'Home') reset()
        else free.keys.add(e.code)
        if (e.code.startsWith('Shift')) readout()
      }, { signal, capture: true })
      window.addEventListener('keyup', e => {
        free.keys.delete(e.code)
        if (e.code.startsWith('Shift')) readout()
      }, { signal })
      window.addEventListener('blur', () => { free.keys.clear(); release(); readout() }, { signal })
      canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0 || pointer !== null) return
        canvas.setPointerCapture(e.pointerId)
        pointer = e.pointerId
      }, { signal })
      canvas.addEventListener('pointermove', e => {
        if (e.pointerId === pointer) {
          const factor = 0.002 * settings.sensitivity
          free.look(e.movementX * factor, e.movementY * factor)
        }
      }, { signal })
      canvas.addEventListener('lostpointercapture', release, { signal })
      canvas.addEventListener('wheel', e => {
        e.preventDefault()
        free.zoom(Math.sign(e.deltaY) * 3)
        readout()
      }, { signal, passive: false })
    }
  }

  view(dt: number) { return this.free?.advance(dt) }

  dispose() {
    this.close?.()
    this.openButton.onclick = null
  }
}
