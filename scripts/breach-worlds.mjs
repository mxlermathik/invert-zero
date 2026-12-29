import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { openBrowser, output } from './browser.mjs'
import { replayControls } from './replay.mjs'

// Hold the same camera, targets and swing through each environment change.
const { browser, server, url } = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', e => {
    if (e.type() === 'error' || /shader error|invalid_operation|invalid_value|context lost/i.test(e.text()))
      errors.push(e.text())
  })
  const { step, click } = await replayControls(page)
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype, cores = new WeakSet()
    const location = gl.getUniformLocation, upload = gl.uniform3f
    gl.getUniformLocation = function(program, name) {
      const handle = location.call(this, program, name)
      if (handle && name === 'core') cores.add(handle)
      return handle
    }
    gl.uniform3f = function(handle, r, g, b) {
      if (cores.has(handle)) window.bladeCore = [r, g, b]
      return upload.call(this, handle, r, g, b)
    }
  })
  const wait = condition => page.waitForFunction(condition, null, { polling: 40, timeout: 10000 })
  const select = selector => page.locator(selector).evaluate(node => node.click())
  const start = async id => {
    await click(id)
    await wait(() => window.lockReady && document.pointerLockElement && document.body.dataset.state === 'PLAYING')
    await step(0)
  }
  const capture = async (scene, pose) => {
    if (await page.getAttribute('body', 'data-scene') !== scene) {
      await page.evaluate(() => window.sendKey('Escape', true))
      await wait(() => !window.lockReady && !document.pointerLockElement && document.body.dataset.state === 'PAUSED')
      await step(0)
      await select('#paused [data-environment=' + scene + ']')
      await step(0)
      await start('resume')
    }
    assert.equal(await page.getAttribute('body', 'data-scene'), scene)
    assert.equal(await page.getAttribute('#sword-panel', 'aria-current'), 'true')
    assert.match(await page.textContent('#breach-threats'), /Drones 2 · Stalkers 2/)
    await page.screenshot({ path: resolve(output, 'breach-' + scene + '-' + pose + '.png') })
    assert.deepEqual(errors, [])
    const core = await page.evaluate(() => window.bladeCore)
    assert.equal(core?.length, 3)
    return core
  }
  await page.goto(url)
  await wait(() => !!document.body.dataset.scene)
  await step(0)
  await select('#menu [data-mode=breach]')
  await start('play')
  await page.keyboard.press('2')
  await page.keyboard.down('w')
  await step(200)
  await step(134)
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  for (let i = 0; i < 4; i++) await step(250)
  await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 120, movementY: 40 })))
  await step(20)
  const scenes = ['neon', 'park', 'solar']
  const cores = {}
  for (const id of scenes) cores[id] = await capture(id, 'katana')
  assert.equal(new Set(Object.values(cores).map(String)).size, 3)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.evaluate(() => { window.dispatchEvent(new Event('resize')); window.stepDisplay(0) })
  await capture('solar', 'narrow')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.evaluate(() => { window.dispatchEvent(new Event('resize')); window.stepDisplay(0) })
  await page.mouse.click(100, 100)
  await step(25)
  assert.equal(await page.locator('#hitmarker').evaluate(node => node.style.opacity), '1')
  await step(85)
  for (const id of ['solar', 'neon', 'park', 'solar']) {
    assert.deepEqual(await capture(id, 'slash'), cores[id])
    assert.match(await page.textContent('#sword-status'), /%/)
  }
  console.log('BREACH world round trip with two drones, two stalkers, katana, narrow viewport and live slash OK')
} finally {
  await browser.close()
  await server.close()
}
