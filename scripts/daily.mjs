import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { openBrowser, output } from './browser.mjs'
import { replayControls } from './replay.mjs'

// Use an independently simulated tower as a reference. Only send normal input to Chrome.
const loader = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom',
  optimizeDeps: { noDiscovery: true }, // SSR-only reference driver, no client scan to outlive the loader.
})
let plan
try {
  const { driveClimb } = await loader.ssrLoadModule('/scripts/driveCourse.ts')
  plan = driveClimb(20261227, 8, 20)
} finally { await loader.close() }

const { browser, server, url } = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', e => {
    if (e.type() === 'error' || /shader error|invalid_operation|invalid_value|context lost/i.test(e.text()))
      errors.push(e.text())
  })
  const { step, click, replay } = await replayControls(page)
  await page.addInitScript(() => {
    const LocalDate = Date
    window.today = new LocalDate(2026, 11, 27, 23, 58).getTime()
    window.Date = class extends LocalDate {
      constructor(...args) { super(...(args.length ? args : [window.today])) }
      static now() { return window.today }
    }
    // Read the actual view and projection uploaded to WebGL without a game debug interface.
    const gl = WebGL2RenderingContext.prototype
    const location = gl.getUniformLocation, upload = gl.uniformMatrix4fv, link = gl.linkProgram
    const cells = new WeakMap(), dust = new WeakSet()
    window.lens = {}
    // The permanent dust layer has identity model transform, so its
    // modelViewMatrix is the view even in scenes without a viewMatrix uniform.
    gl.linkProgram = function(program) {
      if (this.getAttachedShaders(program).some(shader => {
        const code = this.getShaderSource(shader)
        return code.includes('gl_PointSize') && code.includes('uniform float uTime')
      })) dust.add(program)
      return link.call(this, program)
    }
    gl.getUniformLocation = function(program, name) {
      const handle = location.call(this, program, name)
      if (handle && dust.has(program)) {
        if (name === 'modelViewMatrix') cells.set(handle, 'viewMatrix')
        if (name === 'projectionMatrix') cells.set(handle, name)
      }
      return handle
    }
    gl.uniformMatrix4fv = function(handle, transpose, values, ...rest) {
      const name = cells.get(handle)
      if (name) window.lens[name] = Array.from(values)
      return upload.call(this, handle, transpose, values, ...rest)
    }
  })
  const locked = value => page.waitForFunction(value => !!document.pointerLockElement === value, value, { polling: 50, timeout: 5000 })
  const lens = () => page.evaluate(() => window.lens)
  const press = key => page.keyboard.press(key)
  const shot = name => page.screenshot({ path: resolve(output, name + '.png') })
  const text = selector => page.textContent(selector)
  const setting = selector => page.locator(selector).evaluate(node => node.click())
  const board = () => page.evaluate(() => JSON.parse(localStorage.getItem('invert-zero.records.v2')).leaderboard)
  const pause = async () => {
    await page.evaluate(() => window.sendKey('Escape', true))
    await step(0)
    await locked(false)
    assert.equal(await page.getAttribute('body', 'data-state'), 'PAUSED')
  }
  const start = async id => {
    await click(id)
    await locked(true)
    await step(0)
    assert.equal(await page.getAttribute('body', 'data-state'), 'PLAYING')
  }
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); window.stepDisplay(0) })
  }
  const date = '2026-12-27 · SEED 20261227'
  await page.goto(url + '/?seed=99')
  await page.waitForFunction(() => !!document.body.dataset.scene, null, { polling: 50 })
  await step(0)
  for (const id of ['menu', 'paused']) assert.equal(await page.locator('#' + id + ' [data-mode]').count(), 4)
  await setting('#menu [data-mode=daily]')
  assert.equal(await text('#menu-seed'), date)
  await shot('daily-menu')
  for (const [w, h] of [[320, 480], [320, 640], [390, 844], [512, 320], [800, 600], [1280, 720]]) {
    await resize(w, h)
    const fits = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('#menu button, #menu-seed, #menu .rank-status')]
      const clipped = nodes.filter(el => {
        const r = el.getBoundingClientRect()
        return r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight || el.scrollWidth > el.clientWidth + 2
      }).map(el => el.id || el.textContent.trim())
      for (const [left, right] of [['.wordmark', '#scene-quick'], ['.climb-options', '.controls']]) {
        const a = document.querySelector(left).getBoundingClientRect()
        const b = document.querySelector(right).getBoundingClientRect()
        if (b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
          clipped.push(left + ' overlaps ' + right)
      }
      return clipped
    })
    assert.deepEqual(fits, [], 'Daily menu clipped at ' + w)
    if (w === 320) await shot('daily-menu-narrow')
  }
  await start('play')
  assert.equal(await text('#hud-mode'), 'Daily Climb')
  await resize(512, 320)
  await page.evaluate(() => window.sendKey('KeyW', true))
  const run = await replay(plan, 0, plan.frames.length)
  await page.evaluate(() => window.sendKey('KeyW', false))
  assert.match(run.sector, /^SECTOR 14 /)
  assert.equal(run.state, 'PLAYING')
  assert.equal(run.delta, '')
  assert.equal(await page.isVisible('#ghost-gap'), false)
  await pause()
  await resize(1280, 720)
  assert.equal(await text('#pause-seed'), date)
  assert.equal(await page.isVisible('#seed-share'), false)
  assert.deepEqual(await board(), { daily: { 20261227: plan.run.peak }, endless: [], speedrun: [] })
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('invert-zero.records.v2')).heights.endless), 0)
  await shot('daily-pause')
  await click('pause-records')
  assert.equal(await text('#records-daily'), plan.run.peak.toFixed(1) + ' m')
  await shot('daily-records')
  await press('Escape')
  assert.equal(await page.getAttribute('body', 'data-state'), 'PAUSED')
  await page.evaluate(() => { window.today += 180000 })
  await step(16)
  assert.equal(await text('#pause-seed'), date)
  assert.match(await text('#mode-note'), /20261228/)
  await start('restart')
  assert.equal(await text('#best-altitude'), '0.0 m')
  await press('e')
  await step(200)
  await step(110)
  assert.equal(await text('#gravity'), 'UP')
  await pause()
  assert.match(await text('#pause-seed'), /2026-12-28 · SEED 20261228/)
  const before = await text('#paused-time')
  console.log('Daily Climb reached sector 14 at', plan.run.peak.toFixed(1), 'm. Records and midnight OK.')

  for (const scene of ['neon', 'park', 'solar']) {
    await setting('#paused [data-environment=' + scene + ']')
    await step(0)
    const source = await lens()
    assert.equal(source.viewMatrix.length, 16)
    assert.equal(source.projectionMatrix.length, 16)
    await click('photo-mode')
    await step(0)
    assert.deepEqual(await lens(), source)
    assert.equal(await page.getAttribute('body', 'data-photo'), 'controls')
    assert.equal(await page.isVisible('#paused'), false)
    assert.equal(await page.isVisible('#hud'), false)
    for (const key of ['m', '1', 'r', 'f']) await press(key)
    assert.equal(await page.getAttribute('body', 'data-radio'), 'on')
    assert.equal(await page.getAttribute('body', 'data-scene'), scene)
    await page.mouse.move(640, 350)
    await page.mouse.down()
    await page.mouse.move(780, 300, { steps: 4 })
    await page.mouse.up()
    await step(16)
    assert.notDeepEqual((await lens()).viewMatrix, source.viewMatrix)
    await page.mouse.wheel(0, -120)
    await page.keyboard.down('w')
    await page.keyboard.down('e')
    await page.keyboard.down('Shift')
    await step(230)
    await step(230)
    for (const key of ['Shift', 'e', 'w']) await page.keyboard.up(key)
    const moved = await lens()
    assert.notDeepEqual(moved.viewMatrix, source.viewMatrix)
    assert.notDeepEqual(moved.projectionMatrix, source.projectionMatrix)
    await shot('photo-' + scene)
    await press('l')
    await step(0)
    assert.notDeepEqual((await lens()).viewMatrix, moved.viewMatrix)
    await press('h')
    await step(200)
    assert.equal(await page.isVisible('#photo-controls'), false)
    assert.equal(await page.isVisible('#vignette'), false)
    await shot('photo-clean-' + scene)
    await press('h')
    await click('photo-reset')
    await step(0)
    assert.deepEqual(await lens(), source)
    await page.keyboard.down('ArrowLeft')
    await step(200)
    await page.keyboard.up('ArrowLeft')
    assert.notDeepEqual((await lens()).viewMatrix, source.viewMatrix)
    if (scene === 'neon') await click('photo-exit')
    else { await press('h'); await press('Escape') }
    await step(150)
    assert.equal(await page.getAttribute('body', 'data-photo'), null)
    assert.equal(await page.isVisible('#paused'), true)
    assert.equal(await page.isVisible('#hud'), false)
    assert.equal(await text('#paused-time'), before)
    assert.equal(await text('#timer'), before)
    assert.equal(await page.evaluate(() => document.pointerLockElement), null)
    assert.deepEqual(await lens(), source)
    assert.deepEqual(errors, [])
  }
  console.log('Photo mode OK in all scenes. Exact WebGL camera matrices, inverted pose, HUD, pause and pointer lock restored.')
  await setting('#paused [data-mutator=doubleDash]')
  assert.equal(await text('#resume-label'), 'START RUN')
  await press('Escape')
  await locked(true)
  await step(0)
  assert.equal(await text('#timer'), before)
  assert.equal(await page.isVisible('#run-modifiers'), false)
  assert.equal(await page.isVisible('#hud'), true)
  await pause()
  const ranked = await board()
  for (const key of ['screenShake', 'speedEffects', 'flashes']) await setting('#' + key)
  for (const key of ['doubleDash', 'noCheckpoints']) await setting('#paused [data-mutator=' + key + ']')
  await start('resume')
  assert.match(await text('#run-modifiers'), /Unranked · No checkpoints · Double dash/)
  assert.equal(await text('#dash-count'), '×2')
  const baseFov = (await lens()).projectionMatrix
  for (const charges of ['×1', '×0']) {
    await press('Shift')
    await step(160)
    assert.equal(await text('#dash-count'), charges)
    assert.deepEqual((await lens()).projectionMatrix, baseFov)
    assert.equal(await page.isVisible('#speedlines'), false)
    assert.equal(await page.locator('#impact').evaluate(el => getComputedStyle(el).opacity), '0')
  }
  await shot('daily-mutators')
  await press('r')
  await step(0)
  assert.equal(await text('#timer'), '00:00.00')
  await press('e')
  await step(250)
  await step(250)
  await step(250)
  await pause()
  assert.deepEqual(await board(), ranked)
  await setting('#paused [data-mode=speedrun]')
  await start('resume')
  assert.equal(await text('#hud-mode'), 'Speedrun')
  assert.equal(await page.isVisible('#run-modifiers'), false)
  assert.equal(await page.isVisible('#dash-count'), false)
  await pause()
  assert.deepEqual(await board(), ranked)
  const gl = await page.evaluate(() => {
    const ctx = document.getElementById('world').getContext('webgl2')
    return [ctx.getError(), ctx.isContextLost()]
  })
  assert.deepEqual(gl, [0, false])
  assert.deepEqual(errors, [])
  console.log('Draft cancellation, mode switches, unranked rules, disabled feedback and WebGL OK.')
} finally {
  await browser.close()
  await server.close()
}
