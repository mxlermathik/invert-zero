interface DocumentPiP {
  requestWindow(size: { width: number, height: number }): Promise<Window>
}

/** Reparent existing controls. The device, its audio and the session stay in the original tab. */
export class MiniPlayer {
  private api = (window as Window & { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture
  private popup?: Window
  private events?: AbortController
  private marker = document.createComment('transport')
  private generation = 0

  constructor(private transport: HTMLElement, private button: HTMLButtonElement, private onError: () => void) {
    transport.before(this.marker)
    button.onclick = () => this.popup ? this.close() : void this.open()
    button.hidden = !this.api
  }

  private async open() {
    if (!this.api) return
    const generation = ++this.generation
    this.button.disabled = true
    try {
      const pip = await this.api.requestWindow({ width: 376, height: 236 })
      if (generation !== this.generation) return pip.close()
      this.popup = pip
      this.events = new AbortController()
      pip.addEventListener('pagehide', () => {
        if (pip === this.popup) this.restore()
      }, { once: true, signal: this.events.signal })
      const doc = pip.document
      doc.title = document.title
      doc.documentElement.lang = document.documentElement.lang
      // Reuse already-loaded local styles even after the tab loses its network.
      for (const sheet of document.styleSheets) {
        if (sheet.href && new URL(sheet.href).origin !== location.origin) continue
        const style = doc.createElement('style')
        style.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join('\n')
        doc.head.append(style)
      }
      doc.body.className = 'mini-player'
      const brand = document.querySelector('.brand-link')!.cloneNode(true)
      doc.body.append(brand, this.transport)
      this.button.textContent = 'Return player'
      this.button.setAttribute('aria-pressed', 'true')
    } catch {
      if (generation !== this.generation) return
      this.close()
      this.onError()
    } finally { if (generation === this.generation) this.button.disabled = false }
  }

  private restore() {
    this.events?.abort()
    this.marker.after(this.transport)
    this.popup = undefined
    this.button.textContent = 'Mini player'
    this.button.setAttribute('aria-pressed', 'false')
  }

  close() {
    this.generation++
    this.button.disabled = false
    const pip = this.popup
    if (!pip) return
    this.restore()
    pip.close()
  }

  dispose() {
    this.close()
    this.button.onclick = null
    this.marker.remove()
  }
}
