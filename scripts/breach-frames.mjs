import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { openBrowser } from './browser.mjs'
import { replayControls } from './replay.mjs'

const original = ['speedrun', 'endless', 'daily']
const labels = { speedrun: 'Speedrun', endless: 'Endless Climb', daily: 'Daily Climb', breach: 'Breach' }
const { browser, server, url } = await openBrowser({ hardware: true })
const errors = []

async function setup(origin, fixed) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', e => {
    if (e.type() === 'error' || /shader error|invalid_operation|context lost/i.test(e.text())) errors.push(e.text())
  })
  const controls = fixed ? await replayControls(page) : null
  await page.goto(origin + '/?seed=9')
  const wait = condition => page.waitForFunction(condition, null, { polling: 40, timeout: 15000 })
  await wait(() => !!document.body.dataset.scene)
  await controls?.step(0)
  async function play(mode) {
    const menu = await page.getAttribute('body', 'data-state') === 'MENU'
    if (!menu) {
      await page.keyboard.press('Escape')
      await wait(() => !document.pointerLockElement && document.body.dataset.state === 'PAUSED')
      await controls?.step(0)
    }
    const panel = menu ? '#menu' : '#paused'
    await page.locator(panel + ' [data-mode=' + mode + ']').evaluate(node => node.click())
    const id = menu ? 'play' : 'resume'
    if (controls) await controls.click(id)
    else await page.click('#' + id)
    await wait(() => document.pointerLockElement && document.body.dataset.state === 'PLAYING')
    await controls?.step(0)
    assert.equal(await page.textContent('#hud-mode'), labels[mode])
    assert.deepEqual(errors, [])
  }
  return { page, play }
}

// Production build, native RAF and real display timestamps. No clock or renderer instrumentation.
async function measureFrames() {
  const { page, play } = await setup(url, false)
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  })
  console.log('1920 x 1080, native RAF, 60 warm-up intervals per mode:', gpu)
  for (const mode of [...original, 'breach']) {
    await play(mode)
    if (mode === 'breach') await page.mouse.down()
    const metrics = await page.evaluate(combat => new Promise(resolve => {
      const gaps = []
      const key = code => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code }))
        window.dispatchEvent(new KeyboardEvent('keyup', { code }))
      }
      let last, index = -60
      function frame(now) {
        if (last !== undefined && index++ >= 0) gaps.push(now - last)
        last = now
        document.dispatchEvent(new MouseEvent('mousemove', { movementX: 4 * Math.sign(Math.cos(index / 20)) }))
        if (index % 90 === 0) key('Space')
        if (combat && index % 36 === 0) key('KeyQ')
        if (gaps.length < 1200) return requestAnimationFrame(frame)
        gaps.sort((a, b) => a - b)
        const pct = p => +gaps[Math.ceil(gaps.length * p) - 1].toFixed(2)
        resolve({
          frames: gaps.length, fps: +(1000 * gaps.length / gaps.reduce((a, b) => a + b)).toFixed(1),
          p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), maxMs: pct(1),
          over16ms: gaps.filter(dt => dt > 16.7).length, over33ms: gaps.filter(dt => dt > 33.4).length,
          width: document.querySelector('#world').width, height: document.querySelector('#world').height,
        })
      }
      requestAnimationFrame(frame)
    }), mode === 'breach')
    if (mode === 'breach') await page.mouse.up()
    assert.deepEqual(errors, [])
    assert.equal(await page.getAttribute('body', 'data-state'), 'PLAYING')
    console.log(mode, JSON.stringify(metrics))
  }
  await page.close()
}

// Instrument the development modules only. Check both sides of a visit to BREACH
// with identical controls and simulation cadence, including Three's scene traversal.
async function checkGating() {
  const dev = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null, hmr: false } })
  try {
    await dev.listen()
    const { page, play } = await setup('http://127.0.0.1:' + dev.httpServer.address().port, true)
    await page.evaluate(async () => {
      const { World } = await import('/src/world/World.ts')
      const calls = {}
      const watch = (obj, method, label) => {
        const fn = obj[method]
        calls[label] = 0
        obj[method] = function(...args) {
          calls[label]++
          return fn.apply(this, args)
        }
      }
      for (const [module, method] of [
        ['gameplay/breach/BreachRun', 'step'], ['gameplay/breach/BreachButtons', 'take'],
        ['gameplay/breach/Inventory', 'advance'], ['gameplay/breach/Drones', 'update'],
        ['gameplay/breach/GroundStalkers', 'update'], ['ui/BreachHud', 'draw'],
        ['world/BreachView', 'draw'], ['world/BreachEnemies', 'draw'], ['world/SwordView', 'draw'],
      ]) {
        const name = module.split('/').pop()
        const source = await import('/src/' + module + '.ts')
        watch(source[name].prototype, method, name)
      }
      let world, root
      const draw = World.prototype.draw
      World.prototype.draw = function(...args) {
        world = this
        if (world.combat && !root) {
          root = world.combat.root
          watch(root, 'updateMatrixWorld', 'matrixTraversal')
        }
        return draw.apply(this, args)
      }
      window.sampleRun = () => {
        for (const name in calls) calls[name] = 0
        const draws = []
        for (let i = 0; i < 120; i++) {
          window.stepDisplay(1000 / 60)
          const { calls, triangles } = world.renderer.info.render
          draws.push([calls, triangles])
        }
        return { calls, draws, created: !!world.combat, attached: !!root?.parent,
          reused: !root || root === world.combat?.root }
      }
    })
    const before = {}
    for (const mode of [...original, 'breach', ...original, 'breach']) {
      await play(mode)
      if (mode === 'breach') await page.keyboard.press('2')
      const stats = await page.evaluate(() => window.sampleRun())
      assert.equal(stats.attached, mode === 'breach')
      assert.ok(stats.reused)
      assert.deepEqual(errors, [])
      if (mode === 'breach') {
        assert.ok(Object.values(stats.calls).every(n => n > 0), JSON.stringify(stats.calls))
        assert.equal(stats.calls.matrixTraversal, 120)
        console.log('Active control', JSON.stringify(stats.calls))
      } else {
        assert.ok(Object.values(stats.calls).every(n => n === 0), JSON.stringify(stats.calls))
        assert.equal(stats.created, !!before[mode])
        if (before[mode]) {
          assert.deepEqual(stats.draws, before[mode], mode + ' draw calls or triangles changed')
          console.log(mode, '2 x 120 frames, 0 combat calls, identical draw and triangle counts')
        } else before[mode] = stats.draws
      }
    }
    await page.close()
  } finally { await dev.close() }
}

try {
  await measureFrames()
  await checkGating()
} finally {
  await browser.close()
  await server.close()
}
