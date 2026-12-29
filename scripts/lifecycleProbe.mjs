// Browser-side instrumentation only. Observe the production bundle through public APIs.
export function lifecycleProbe() {
  const fromBundle = () => new Error().stack.includes('/assets/')
  const listeners = new Set(), observers = new Set(), urls = new Set()
  const timers = new Set(), intervals = new Set(), nodes = new Set(), contexts = new Set()
  const events = EventTarget.prototype
  const add = events.addEventListener, remove = events.removeEventListener
  events.addEventListener = function(type, callback, options) {
    if ((this === window || this === document || this instanceof HTMLElement) && fromBundle()) {
      listeners.add({ target: this, type, callback, signal: options?.signal })
    }
    return add.call(this, type, callback, options)
  }
  events.removeEventListener = function(type, callback, options) {
    for (const row of listeners) {
      if (row.target === this && row.type === type && row.callback === callback) listeners.delete(row)
    }
    return remove.call(this, type, callback, options)
  }
  const observe = ResizeObserver.prototype.observe, disconnect = ResizeObserver.prototype.disconnect
  ResizeObserver.prototype.observe = function(...args) {
    if (fromBundle()) observers.add(this)
    return observe.apply(this, args)
  }
  ResizeObserver.prototype.disconnect = function() {
    observers.delete(this)
    return disconnect.call(this)
  }
  const create = URL.createObjectURL, revoke = URL.revokeObjectURL
  URL.createObjectURL = function(file) {
    const url = create.call(this, file)
    if (fromBundle()) urls.add(url)
    return url
  }
  URL.revokeObjectURL = function(url) {
    urls.delete(url)
    return revoke.call(this, url)
  }
  const timeout = window.setTimeout, clear = window.clearTimeout
  window.setTimeout = (fn, delay, ...args) => {
    if (!fromBundle()) return timeout(fn, delay, ...args)
    const handle = timeout(() => { timers.delete(handle); fn(...args) }, delay)
    timers.add(handle)
    return handle
  }
  window.clearTimeout = id => { timers.delete(id); clear(id) }
  const interval = window.setInterval, stop = window.clearInterval
  window.setInterval = (...args) => {
    const id = interval(...args)
    if (fromBundle()) intervals.add(id)
    return id
  }
  window.clearInterval = id => { intervals.delete(id); stop(id) }
  const connect = AudioNode.prototype.connect, detach = AudioNode.prototype.disconnect
  AudioNode.prototype.connect = function(...args) {
    nodes.add(this)
    contexts.add(this.context)
    return connect.apply(this, args)
  }
  AudioNode.prototype.disconnect = function(...args) {
    if (!args.length) nodes.delete(this)
    return detach.apply(this, args)
  }
  window.resources = () => ({
    listeners: [...listeners].filter(row => !row.signal?.aborted).map(row => row.type).sort(),
    observers: observers.size, timers: timers.size, intervals: intervals.size, urls: urls.size,
    nodes: nodes.size, contexts: [...contexts].map(ctx => ctx.state), frames: window.pendingFrames(),
    iframes: document.querySelectorAll('iframe').length,
  })
}
