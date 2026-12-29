import { afterEach, describe, expect, it, vi } from 'vitest'
import { SpotifyApi } from './Api'
import { SpotifyAuth } from './Auth'
import { loadSdk, SpotifyDevice } from './Sdk'

const events = () => ({ ready: vi.fn(), message: vi.fn(), state: vi.fn(), fallback: vi.fn() })
const pending = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

describe('Offline player lifecycle', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('cancels the shared script, global callback and deadline only after the last consumer leaves', async () => {
    vi.useFakeTimers()
    const script = { remove: vi.fn() }
    const appendChild = vi.fn()
    vi.stubGlobal('window', { setTimeout, clearTimeout })
    vi.stubGlobal('document', { createElement: () => script, head: { appendChild } })
    const a = new AbortController(), b = new AbortController()
    const results = Promise.allSettled([loadSdk(a.signal), loadSdk(b.signal)])
    expect(appendChild).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(1)
    a.abort()
    expect(script.remove).not.toHaveBeenCalled()
    b.abort()
    expect((await results).map(r => r.status)).toEqual(['rejected', 'rejected'])
    expect(window.onSpotifyWebPlaybackSDKReady).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
    expect(script.remove).toHaveBeenCalledOnce()
  })

  it('registers once, detaches every SDK listener and ignores late connection and auth responses', async () => {
    vi.useFakeTimers()
    const request = pending<boolean>(), token = pending<string>()
    const listeners = new Map<string, () => void>()
    const disconnect = vi.fn(), provide = vi.fn()
    class Player {
      constructor(options: { getOAuthToken: (provide: (token: string) => void) => void }) {
        options.getOAuthToken(provide)
      }
      addListener(type: string, handler: () => void) { listeners.set(type, handler) }
      removeListener(type: string) { listeners.delete(type) }
      connect() { return request.promise }
      disconnect = disconnect
    }
    vi.stubGlobal('window', { setTimeout, clearTimeout, Spotify: { Player } })
    const auth = new SpotifyAuth()
    const access = vi.spyOn(auth, 'access').mockReturnValue(token.promise)
    const calls = events()
    const device = new SpotifyDevice(auth, calls)
    const active = device.connect(0)
    await device.connect(0)
    expect(access).toHaveBeenCalledOnce()
    expect(listeners.size).toBe(8)
    expect(vi.getTimerCount()).toBe(1)
    const late = listeners.get('not_ready')!
    device.dispose()
    device.dispose()
    late()
    token.resolve('unused')
    request.resolve(false)
    await active
    expect(disconnect).toHaveBeenCalledOnce()
    expect(device.signal.aborted).toBe(true)
    expect(listeners.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    expect(provide).not.toHaveBeenCalled()
    expect(calls.fallback).not.toHaveBeenCalled()
  })

  it('aborts in-flight refreshes and refuses stale responses after disconnect', async () => {
    const key = 'invert-zero.spotify.session'
    const values = new Map([[key, JSON.stringify({
      access: 'unused', refresh: 'unused', clientId: 'a'.repeat(32), expiresAt: 1,
    })]])
    const auth = new SpotifyAuth({
      getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k),
    })
    const response = pending<Response>()
    const fetch = vi.fn((_url: string, _init: RequestInit) => response.promise)
    vi.stubGlobal('fetch', fetch)
    const requests = Promise.allSettled([auth.access(), auth.access()])
    expect(fetch).toHaveBeenCalledOnce()
    const signal = fetch.mock.calls[0][1].signal
    auth.disconnect()
    expect(signal?.aborted).toBe(true)
    response.resolve(Response.json({ access_token: 'stale', expires_in: 100 }))
    expect((await requests).map(result => result.status)).toEqual(['rejected', 'rejected'])
    expect(auth.clientId).toBeUndefined()
    expect(values.has(key)).toBe(false)
  })

  it('does not send a stale device request when auth settles after removal', async () => {
    const auth = new SpotifyAuth(), token = pending<string>()
    vi.spyOn(auth, 'access').mockReturnValue(token.promise)
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const controller = new AbortController()
    const request = new SpotifyApi(auth).send('test-device', { type: 'pause' }, controller.signal)
    controller.abort()
    token.resolve('unused')
    await expect(request).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).not.toHaveBeenCalled()
  })
})
