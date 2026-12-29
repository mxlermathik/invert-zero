import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { openBrowser, output } from './browser.mjs'
import { replayControls } from './replay.mjs'

// Use the original tower driver for an independent, no-kill Rush recording.
const loader = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom',
  optimizeDeps: { noDiscovery: true }, // SSR-only reference driver, no client scan to outlive the loader.
})
let plan
try {
  const { driveClimb } = await loader.ssrLoadModule('/scripts/driveCourse.ts')
  const { BREACH_SEED } = await loader.ssrLoadModule('/src/gameplay/breach/BreachRun.ts')
  plan = driveClimb(BREACH_SEED, 5, 20)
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
    // Observe the actual WebGL projection and Web Audio mix, without production test hooks.
    const gl = WebGL2RenderingContext.prototype, projections = new WeakSet()
    const location = gl.getUniformLocation, upload = gl.uniformMatrix4fv
    gl.getUniformLocation = function(program, name) {
      const handle = location.call(this, program, name)
      if (handle && name === 'projectionMatrix') projections.add(handle)
      return handle
    }
    gl.uniformMatrix4fv = function(handle, transpose, values, ...rest) {
      if (projections.has(handle)) window.fov = Math.round(Math.atan(1 / values[5]) * 360 / Math.PI)
      return upload.call(this, handle, transpose, values, ...rest)
    }
    const connect = AudioNode.prototype.connect, disconnect = AudioNode.prototype.disconnect
    AudioNode.prototype.connect = function(...args) {
      if (this instanceof BiquadFilterNode && args[0] instanceof DynamicsCompressorNode)
        window.focusFilter = this
      return connect.apply(this, args)
    }
    AudioNode.prototype.disconnect = function(...args) {
      if (this === window.focusFilter) window.focusFilter = null
      return disconnect.apply(this, args)
    }
  })
  const select = selector => page.locator(selector).evaluate(node => node.click())
  const shot = name => page.screenshot({ path: resolve(output, 'breach-' + name + '.png') })
  const text = id => page.textContent('#' + id)
  const wait = condition => page.waitForFunction(condition, null, { polling: 40, timeout: 8000 })
  const records = () => page.evaluate(() => localStorage.getItem('invert-zero.records.v2'))
  const start = async id => {
    await click(id)
    // The DOM property can change before InputManager receives pointerlockchange.
    await wait(() => window.lockReady && document.pointerLockElement && document.body.dataset.state === 'PLAYING')
    await step(0)
  }
  const pause = async () => {
    await page.evaluate(() => window.sendKey('Escape', true))
    await wait(() => !window.lockReady && !document.pointerLockElement && document.body.dataset.state === 'PAUSED')
    await step(0)
  }
  const rush = async endless => {
    await page.setViewportSize({ width: 512, height: 320 })
    await page.evaluate(() => window.sendKey('KeyW', true))
    let first = 0
    const exits = [14, 30, 47, 65, 82, ...plan.exits]
    for (const [i, id] of exits.entries()) {
      const end = plan.frames.findLastIndex(f => f.id === id) + 1
      const info = await replay(plan, first, end)
      first = end
      assert.deepEqual(errors.slice(0, 3), [])
      if (!endless && i === 9) assert.equal(info.state, 'FINISHED')
      else {
        assert.equal(info.state, 'PLAYING')
        const expected = 'SECTOR ' + String(i + 2).padStart(2, '0')
        if (!info.sector.startsWith(expected)) {
          await shot('unexpected-exit')
          assert.fail(JSON.stringify({ expected, info, altitude: await text('altitude'), notice: await text('toast') }))
        }
        assert.equal(await text('breach-score'), String(250 * (i + 1)))
      }
    }
    await page.evaluate(() => window.sendKey('KeyW', false))
    await page.evaluate(() => {
      window.resized = false
      window.addEventListener('resize', () => { window.resized = true }, { once: true })
    })
    await page.setViewportSize({ width: 1280, height: 720 })
    await wait(() => window.resized)
    const contrast = await page.evaluate(() => {
      window.stepDisplay(0)
      const gl = document.querySelector('#world').getContext('webgl2')
      const line = new Uint8Array(gl.drawingBufferWidth * 4)
      gl.readPixels(0, Math.floor(gl.drawingBufferHeight / 2), gl.drawingBufferWidth, 1, gl.RGBA, gl.UNSIGNED_BYTE, line)
      return new Set(line.filter((_, index) => index % 4 !== 3)).size
    })
    assert.ok(contrast > 20, 'Expected a rendered course at the sector exit')
  }
  await page.goto(url + '/?seed=9')
  await wait(() => !!document.body.dataset.scene)
  await step(0)
  const before = await records()
  await select('#menu [data-mode=breach]')
  await select('#menu [data-breach-endless]')
  assert.equal(await text('breach-goal'), 'Endless sectors')
  await select('#menu [data-breach-endless]')
  await shot('menu')
  await start('play')
  assert.equal(await text('hud-mode'), 'Breach')
  assert.ok(await page.isVisible('#focus-ring'))
  await shot('start')
  await page.mouse.down()
  await step(28)
  assert.equal(await text('pulse-energy'), '11')
  assert.equal(await text('gravity'), 'DOWN')
  assert.equal(await page.locator('#hitmarker').evaluate(node => node.style.opacity), '1')
  await shot('pulse')
  await step(150)
  await page.mouse.up()
  assert.equal(await text('breach-score'), '100')
  assert.equal(await text('pulse-energy'), '10')
  await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: -250, movementY: -110 })))
  await page.mouse.down()
  await step(200)
  await step(100)
  await page.mouse.up()
  assert.equal(await text('breach-score'), '600')
  assert.match(await text('breach-threats'), /clear/)
  assert.equal(await text('pulse-energy'), '09')
  await page.keyboard.press('e')
  await step(32)
  assert.equal(await text('pulse-energy'), '12')
  assert.equal(await text('gravity'), 'UP')
  await page.keyboard.press('r')
  await page.mouse.down({ button: 'right' })
  await step(160)
  assert.equal(await page.getAttribute('#focus-ring', 'aria-valuenow'), '100')
  const fov = await page.evaluate(() => window.fov)
  await page.keyboard.press('Space')
  await step(250)
  await step(250)
  assert.equal(await page.getAttribute('#focus-ring', 'aria-valuenow'), '84')
  assert.equal(await page.evaluate(() => window.fov), fov - 9)
  assert.equal(await page.locator('#focus-shade').evaluate(node => node.style.opacity), '1')
  await wait(() => window.focusFilter?.frequency.value < 1200)
  await shot('focus')
  await page.keyboard.press('e')
  await step(250)
  await step(250)
  assert.equal(await text('gravity'), 'UP')
  assert.equal(await page.getAttribute('#focus-ring', 'aria-valuenow'), '68')
  await shot('roll')
  await pause()
  await page.mouse.up({ button: 'right' })
  await wait(() => window.focusFilter?.frequency.value > 19000)
  await shot('pause')
  assert.equal(await page.isVisible('#seed-share'), false)
  await start('resume')
  await page.keyboard.press('f')
  await step(0)
  assert.equal(await page.evaluate(() => window.focusFilter), null)
  assert.equal(await text('breach-score'), '0')
  console.log('Pulse, hit, clear, recharge, focus, camera, filter, pause and restart OK')
  const scene = await page.getAttribute('body', 'data-scene')
  const checkSlot = async slot => {
    assert.equal(await page.locator('#breach-inventory [aria-current=true]').getAttribute('id'), slot + '-panel')
    assert.equal(await page.getAttribute('body', 'data-scene'), scene)
  }
  const wheel = async delta => {
    await page.evaluate(() => {
      window.wheeled = false
      window.addEventListener('wheel', () => { window.wheeled = true }, { once: true })
    })
    await page.mouse.wheel(0, delta)
    await wait(() => window.wheeled)
    await step(25)
  }
  await checkSlot('pulse')
  await page.keyboard.press('2')
  await step(25)
  await checkSlot('sword')
  await shot('sword')
  await page.keyboard.press('1')
  await step(25)
  await checkSlot('pulse')
  await page.keyboard.press('q')
  await step(25)
  await checkSlot('sword')
  await wheel(120)
  await checkSlot('pulse')
  await step(100)
  await wheel(-120)
  await checkSlot('sword')
  await page.mouse.down({ button: 'right' })
  await page.keyboard.press('e')
  await step(250)
  await step(250)
  await page.mouse.click(100, 100)
  await step(66)
  await shot('focus-slash')
  assert.equal(await text('gravity'), 'UP')
  assert.equal(await page.evaluate(() => window.fov), fov - 9)
  assert.ok(await page.locator('#focus-ring.focused').isVisible())
  assert.match(await text('sword-status'), /%/)
  assert.equal(await text('pulse-energy'), '12')
  await page.mouse.up({ button: 'right' })

  // Brake in the air so we land facing the first patrolling unit. No pose injection.
  await page.keyboard.press('f')
  await page.keyboard.press('2')
  await page.keyboard.down('w')
  await step(200)
  await step(134)
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  for (let i = 0; i < 4; i++) await step(250)
  await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 120, movementY: 40 })))
  await step(20)
  await shot('stalker')
  assert.match(await text('breach-threats'), /Drones 2 · Stalkers 2/)
  await page.mouse.down()
  await step(25)
  assert.equal(await text('sword-status'), '0%')
  assert.equal(await page.locator('#hitmarker').evaluate(node => node.style.opacity), '1')
  assert.equal(await text('breach-score'), '0')
  await shot('impact')
  await step(85)
  await shot('slash')
  await step(245)
  await page.mouse.up()
  assert.equal(await text('breach-score'), '100')
  assert.match(await text('breach-threats'), /Drones 2 · Stalkers 1/)
  await step(180)
  await shot('sword-kill')
  await page.keyboard.press('r')
  await step(25)
  await checkSlot('sword')
  assert.match(await text('breach-threats'), /Stalkers 1/)
  await page.keyboard.press('f')
  await step(0)
  await checkSlot('pulse')
  console.log('Slots 1/2, Q, native wheel, focus slash, two-hit stalker kill and checkpoint persistence OK')
  await rush(false)
  assert.equal(await text('final-time'), '2500 PTS')
  assert.match(await text('result-message'), /10 RUSH/)
  assert.equal(await page.isVisible('#finish-ghost'), false)
  assert.equal(await records(), before)
  await shot('finish')
  console.log('All ten sector exits and isolated finish OK')
  await start('again')
  await pause()
  await select('#paused [data-breach-endless]')
  assert.equal(await text('resume-label'), 'START RUN')
  await start('resume')
  assert.equal(await text('hud-mode'), 'Endless Breach')
  await rush(true)
  assert.match(await text('sector'), /^SECTOR 11 /)
  await shot('endless')
  await pause()
  assert.equal(await records(), before)
  await select('#paused [data-mode=speedrun]')
  await start('resume')
  assert.equal(await page.isVisible('#combat-reticle'), false)
  assert.equal(await page.isVisible('#breach-inventory'), false)
  assert.equal(await text('hud-mode'), 'Speedrun')
  await page.mouse.click(100, 100)
  await step(50)
  assert.equal(await text('gravity'), 'UP')
  assert.deepEqual(errors, [])
  assert.equal(await page.evaluate(() => document.querySelector('#world').getContext('webgl2').getError()), 0)
  console.log('Endless sector 11, storage, original mouse binding and WebGL OK')
} finally {
  await browser.close()
  await server.close()
}
