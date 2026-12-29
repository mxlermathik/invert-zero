import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { openBrowser, output } from './browser.mjs'
import { replayControls } from './replay.mjs'

const seed = 2026
const loader = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom',
  optimizeDeps: { noDiscovery: true }, // SSR-only reference driver, no client scan to outlive the loader.
})
let plan
try {
  const { driveClimb } = await loader.ssrLoadModule('/scripts/driveCourse.ts')
  plan = driveClimb(seed, 8, 20)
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
  const ready = () => page.waitForFunction(() => window.lockReady, null, { polling: 50, timeout: 5000 })
  const pause = async () => {
    await page.evaluate(() => window.sendKey('Escape', true))
    await step(0)
    await page.waitForFunction(() => !window.lockReady, null, { polling: 50 })
    assert.equal(await page.getAttribute('body', 'data-state'), 'PAUSED')
  }
  const shot = name => page.screenshot({ path: resolve(output, name + '.png') })
  const choose = (panel, mode) => page.locator('#' + panel + ' [data-mode="' + mode + '"]').evaluate(b => b.click())
  const alt = () => page.textContent('#altitude')
  await page.addInitScript(() => {
    // Keep the OS clipboard untouched while exercising both browser permission paths.
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(text) {
        if (window.denyCopy) throw new DOMException('Denied', 'NotAllowedError')
        window.copied = text
      },
    } })
    window.marks = []
    const animate = Element.prototype.animate
    Element.prototype.animate = function(...args) {
      if (this.id === 'alt-toast') window.marks.push(this.textContent)
      return animate.apply(this, args)
    }
    const proto = WebGL2RenderingContext.prototype
    const link = proto.linkProgram
    window.programs = 0
    proto.linkProgram = function(program) {
      link.call(this, program)
      if (!this.getProgramParameter(program, this.LINK_STATUS)) throw Error(this.getProgramInfoLog(program))
      window.programs++
    }
  })
  await page.goto(url + '/?seed=000' + seed + '&unused=1#fragment')
  await page.waitForFunction(() => !!document.body.dataset.scene, null, { polling: 50 })
  await step(0)
  await choose('menu', 'endless')
  assert.equal(await page.textContent('#menu-seed'), 'SEED ' + seed)
  assert.equal(await page.textContent('#record-label'), 'BEST ALT')
  await shot('climb-menu')
  await choose('menu', 'speedrun')
  await click('play')
  await ready()
  await step(0)
  assert.equal(await page.textContent('#hud-mode'), 'Speedrun')
  assert.equal(await alt(), '0.0 m')
  await page.keyboard.press('Space')
  await step(200)
  assert.ok(parseFloat(await alt()) > 1)
  console.log('Speedrun started. Jump ALT', await alt())
  await shot('climb-speedrun')
  await pause()
  assert.equal(await page.isVisible('#seed-share'), false)
  await choose('paused', 'endless')
  assert.equal(await page.textContent('#resume-label'), 'START RUN')
  assert.equal(await page.isVisible('#seed-share'), false)
  await shot('climb-pause')
  await click('resume')
  await ready()
  await step(0)
  assert.equal(await page.textContent('#hud-mode'), 'Endless Climb')
  assert.equal(await alt(), '0.0 m')
  assert.equal(await page.textContent('#best-altitude'), '0.0 m')
  await pause()
  assert.equal(await page.textContent('#seed-link'), '?seed=' + seed)
  await shot('climb-seed')
  await click('copy-seed')
  assert.equal(await page.evaluate(() => window.copied), url + '/?seed=' + seed)
  assert.equal(await page.textContent('#copy-status'), 'Copied')
  await page.setViewportSize({ width: 320, height: 640 })
  await page.evaluate(() => { window.denyCopy = true })
  await click('copy-seed')
  assert.equal(await page.textContent('#copy-status'), 'Copy manually')
  const selected = await page.evaluate(() => getSelection().toString())
  assert.equal(selected, url + '/?seed=' + seed)
  assert.ok(await page.locator('.pause-mode').evaluate(el => el.scrollWidth <= el.clientWidth))
  await shot('climb-copy-fallback')
  await page.setViewportSize({ width: 1280, height: 720 })
  await click('resume')
  await ready()
  await step(0)
  console.log('Endless started from sector 01. Replaying keyboard and mouse inputs.')
  await page.setViewportSize({ width: 512, height: 320 })
  await page.evaluate(() => window.sendKey('KeyW', true))
  let start = 0
  const patterns = []
  for (const id of [14, 30, 47, 65, 67, 82, ...plan.exits]) {
    const end = plan.frames.findLastIndex(f => f.id === id) + 1
    const info = await replay(plan, start, end)
    start = end
    console.log(info.state, info.sector, 'ALT', await alt())
    assert.equal(info.state, 'PLAYING')
    assert.deepEqual(errors.slice(0, 3), [])
    if (id >= 82) patterns.push(info.sector.split(' // ')[1])
    if (id === 67) {
      assert.equal(await page.textContent('#alt-toast'), '▲ 100 m')
      await shot('climb-100m')
    }
    if (id === 82) {
      assert.match(info.sector, /^SECTOR 06 \/\/ FLIP SLALOM$/)
      assert.equal(await alt(), '131.5 m')
      assert.equal(await page.textContent('#alt-toast'), '▲ 100 m')
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.evaluate(() => { window.dispatchEvent(new Event('resize')); window.stepDisplay(0) })
      await shot('climb-06')
      await page.setViewportSize({ width: 512, height: 320 })
    }
  }
  assert.match(await page.textContent('#sector'), /^SECTOR 14 /)
  assert.equal(new Set(patterns.slice(0, 8)).size, 8)
  assert.notEqual(patterns[7], patterns[8])
  assert.ok(patterns.includes('MOVING FRACTURE') && patterns.includes('BOOST CHICANE'))
  assert.ok(parseFloat(await alt()) > 200)
  assert.equal(await page.textContent('#alt-toast'), '▲ 200 m')
  assert.equal(await page.textContent('#delta'), '')
  await page.evaluate(() => { window.sendKey('KeyW', false); window.sendKey('KeyR', true) })
  await step(50)
  assert.deepEqual(await page.evaluate(() => window.marks), ['▲ 100 m', '▲ 200 m'])
  await page.evaluate(() => window.sendKey('KeyF', true))
  await step(0)
  assert.equal(await page.textContent('#alt-toast'), '')
  assert.equal(await alt(), '0.0 m')
  await pause()
  assert.equal(await page.textContent('#seed-link'), '?seed=' + seed)
  assert.equal(await page.textContent('#copy-status'), 'Copy link')
  const board = await page.evaluate(() => JSON.parse(localStorage.getItem('invert-zero.records.v2')).leaderboard)
  assert.deepEqual(board.endless, [{ seed, height: plan.run.peak }])
  assert.deepEqual(board.daily, {})
  assert.deepEqual(board.speedrun, [])
  await click('pause-records')
  assert.equal(await page.textContent('#rankings tr:first-child td:last-child'), String(seed))
  assert.equal(await page.textContent('#rankings tr:first-child td:nth-child(3)'), plan.run.peak.toFixed(1) + ' m')
  await shot('climb-records')
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('#records'), false)
  assert.equal(await page.getAttribute('body', 'data-state'), 'PAUSED')
  const result = await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    const { heights, best } = JSON.parse(localStorage.getItem('invert-zero.records.v2'))
    return { programs: window.programs, glError: gl.getError(), lost: gl.isContextLost(),
      speedrun: heights.speedrun, endless: heights.endless, bestTime: best }
  })
  assert.ok(result.programs > 0 && result.glError === 0 && !result.lost)
  assert.ok(result.speedrun > 1 && result.speedrun < 2 && result.endless > 200)
  assert.equal(result.bestTime, null)
  assert.deepEqual(errors, [])
  console.log('Climb smoke OK', result)
} finally {
  await browser.close()
  await server.close()
}
