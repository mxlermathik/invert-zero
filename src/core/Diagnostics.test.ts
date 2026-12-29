import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUILD, diagnostic, observeErrors } from './Diagnostics'
import { Lifetime } from './Lifetime'

describe('Runtime boundaries', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  it('records build, component, name and line numbers without queries or exception data', () => {
    const cause = new TypeError('private-test-input')
    cause.stack = 'TypeError: private-test-input\n    at update (https://test.invalid/assets/main-123.js?code=secret:3:42)'
    const data = diagnostic('frame', cause)
    expect(data).toEqual({ build: BUILD, name: 'TypeError', area: 'frame', locations: ['main-123.js:3:42'] })
    expect(JSON.stringify(data)).not.toMatch(/secret|private|invalid/)
  })

  it('reports both global errors, keeps releasing resources after a cleanup error and removes all listeners', () => {
    vi.stubGlobal('window', new EventTarget())
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const life = new Lifetime()
    observeErrors(life.signal)
    const released: number[] = []
    life.onDispose(() => { released.push(1) })
    life.onDispose(() => { throw new Error('test') })
    life.own({ dispose: () => { released.push(2) } })
    window.dispatchEvent(new Event('error'))
    window.dispatchEvent(new Event('unhandledrejection'))
    life.dispose()
    life.dispose()
    window.dispatchEvent(new Event('error'))
    expect(log).toHaveBeenCalledTimes(3)
    expect(released).toEqual([2, 1])
  })
})
