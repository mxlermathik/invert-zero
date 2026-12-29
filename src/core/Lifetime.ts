import { reportError } from './Diagnostics'

/** One owner for page listeners and resources. Also unwinds partially constructed apps. */
export class Lifetime {
  private readonly controller = new AbortController()
  private readonly cleanup: (() => void)[] = []
  readonly signal = this.controller.signal

  onDispose(release: () => void) {
    if (this.signal.aborted) release()
    else this.cleanup.push(release)
  }

  own<T extends { dispose(): void }>(resource: T): T {
    this.onDispose(() => resource.dispose())
    return resource
  }

  listen<K extends keyof HTMLElementEventMap>(element: HTMLElement, type: K,
    callback: (event: HTMLElementEventMap[K]) => void) {
    element.addEventListener(type, callback, { signal: this.signal })
  }

  dispose = () => {
    if (this.signal.aborted) return
    this.controller.abort()
    while (this.cleanup.length) {
      try { this.cleanup.pop()!() }
      catch (error) { reportError('dispose', error) }
    }
  }
}
