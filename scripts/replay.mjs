import assert from 'node:assert/strict'

export async function replayControls(page) {
  // Deterministic clock for a software-rendered WebGL browser.
  await page.addInitScript(() => {
    let now = 0, id = 0
    const callbacks = new Map()
    // Resizing the capture window can recenter the OS pointer. Keep those
    // unrelated mouse deltas out of the deterministic input recording.
    window.addEventListener('mousemove', event => {
      if (event.isTrusted) event.stopImmediatePropagation()
    }, { capture: true })
    document.addEventListener('pointerlockchange', () => { window.lockReady = !!document.pointerLockElement })
    performance.now = () => now
    window.requestAnimationFrame = fn => {
      callbacks.set(++id, fn)
      return id
    }
    window.cancelAnimationFrame = handle => callbacks.delete(handle)
    window.pendingFrames = () => callbacks.size
    window.stepDisplay = dt => {
      now += dt
      const frame = Array.from(callbacks.values())
      callbacks.clear()
      frame.forEach(fn => fn(now))
    }
    window.sendKey = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
  })
  const step = dt => page.evaluate(dt => window.stepDisplay(dt), dt)
  const click = async id => {
    await page.evaluate(id => document.getElementById(id).scrollIntoView({ block: 'center', behavior: 'instant' }), id)
    const box = await page.locator('#' + id).boundingBox()
    assert.ok(box, id + ' is not visible')
    assert.ok(box.y + box.height / 2 < page.viewportSize().height, id + ' outside viewport')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }
  const replay = (recording, start, end) => page.evaluate(({ input, dt }) => {
      for (const frame of input) {
        document.dispatchEvent(new MouseEvent('mousemove', { movementX: frame.dx, movementY: frame.dy }))
        for (const key of frame.keys) {
          window.sendKey(key, true)
          window.sendKey(key, false)
        }
        window.stepDisplay(dt)
      }
      return { state: document.body.dataset.state, sector: document.querySelector('#sector').textContent,
        gravity: document.querySelector('#gravity').textContent, timer: document.querySelector('#timer').textContent,
        delta: document.querySelector('#delta').textContent }
    }, { input: recording.frames.slice(start, end), dt: recording.ticksPerFrame * 1000 / 120 })
  return { step, click, replay }
}
