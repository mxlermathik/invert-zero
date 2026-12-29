import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { openBrowser, output } from './browser.mjs'
import { replayControls } from './replay.mjs'

const loader = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
let route, quarter
try {
  const { driveClimb } = await loader.ssrLoadModule('/scripts/driveCourse.ts')
  const { ATMOSPHERE } = await loader.ssrLoadModule('/src/world/atmosphere/Config.ts')
  route = driveClimb(2026, 0, 20)
  quarter = ATMOSPHERE.cycleSeconds / 4
} finally { await loader.close() }

// Read the production shaders' actual WebGL uniforms without a game debug interface.
const { browser, server, url } = await openBrowser({ hardware: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', e => {
    if (e.type() === 'error' || /shader error|invalid_operation|invalid_value|context lost/i.test(e.text()))
      errors.push(e.text())
  })
  const { step, click, replay } = await replayControls(page)
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const link = gl.linkProgram
    const programs = {}
    gl.linkProgram = function(program) {
      link.call(this, program)
      if (!this.getProgramParameter(program, this.LINK_STATUS)) throw Error(this.getProgramInfoLog(program))
      const code = this.getAttachedShaders(program).map(s => this.getShaderSource(s)).join(' ')
      if (!code.includes('uPhase')) return
      if (code.includes('vRay')) programs.sky = program
      if (code.includes('gl_PointSize')) programs.particles = program
      if (code.includes('instanceMatrix[3]')) programs.grass = program
    }
    window.readCycle = () => {
      const ctx = document.querySelector('#world').getContext('webgl2')
      const get = (program, name) => Array.from(ctx.getUniform(program, ctx.getUniformLocation(program, name)))
      return {
        sky: get(programs.sky, 'uPhase'), particles: get(programs.particles, 'uPhase'), grass: get(programs.grass, 'uPhase'),
        sun: get(programs.sky, 'uSun'), moon: get(programs.sky, 'uMoon'),
        time: ctx.getUniform(programs.grass, ctx.getUniformLocation(programs.grass, 'uTime')),
        error: ctx.getError(), lost: ctx.isContextLost(),
      }
    }
  })
  const wait = condition => page.waitForFunction(condition, null, { polling: 40, timeout: 10000 })
  const select = selector => page.locator(selector).evaluate(node => node.click())
  const sample = async (expected, tolerance = .0001) => {
    assert.deepEqual(errors, [])
    const state = await page.evaluate(() => window.readCycle())
    assert.equal(state.error, 0)
    assert.equal(state.lost, false)
    for (const layer of ['sky', 'grass', 'particles']) {
      assert.equal(state[layer].length, 3)
      state[layer].forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < tolerance, JSON.stringify(state)))
      assert.deepEqual(state[layer], state.sky)
    }
    return state
  }
  const shot = name => page.screenshot({ path: resolve(output, 'atmosphere-' + name + '.png') })
  const day = [1, 0, 0], dusk = [0, 1, 0], night = [0, 0, 1]
  const capture = async (label, phase) => {
    for (const [i, id] of ['neon', 'park', 'solar'].entries()) {
      await page.keyboard.press(String(i + 1))
      await step(0)
      assert.equal(await page.getAttribute('body', 'data-scene'), id)
      const state = await sample(phase)
      if (label === 'day') assert.ok(state.sun[1] > .4)
      if (label === 'sunset') assert.ok(state.sun[1] > 0 && state.sun[1] < .2)
      if (label === 'night') assert.ok(state.sun[1] < 0 && state.moon[1] > .3)
      await shot(id + '-' + label)
    }
    console.log(label, 'all three skies, grass and motes agree')
  }
  const advance = async seconds => {
    await page.setViewportSize({ width: 480, height: 300 })
    await page.evaluate(seconds => {
      window.dispatchEvent(new Event('resize'))
      for (let i = 0; i < seconds * 4; i++) window.stepDisplay(250)
    }, seconds)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); window.stepDisplay(0) })
  }
  await page.goto(url)
  await wait(() => !!document.body.dataset.scene)
  await step(0)
  await click('play')
  await wait(() => window.lockReady)
  await step(0)
  await capture('day', day)
  await advance(quarter)
  await capture('sunset', dusk)
  await advance(quarter)
  await capture('night', night)
  await page.evaluate(() => window.sendKey('Escape', true))
  await wait(() => !window.lockReady && document.body.dataset.state === 'PAUSED')
  const timer = await page.textContent('#timer')
  const frozen = await sample(night)
  const switchCycle = async (mode, phase) => {
    const selector = '[data-cycle="' + mode + '"]'
    await select(selector)
    await step(250)
    assert.equal(await page.getAttribute(selector, 'aria-pressed'), 'true')
    assert.equal(await page.textContent('#timer'), timer)
    assert.equal((await sample(phase)).time, frozen.time)
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('invert-zero.settings')).cycleMode), mode)
  }
  await switchCycle('altitude-based', day)
  await page.setViewportSize({ width: 320, height: 640 })
  await step(0)
  assert.ok(await page.locator('.day-cycle').evaluate(el => el.scrollWidth <= el.clientWidth))
  await shot('selector')
  await switchCycle('time-based', night)
  await click('resume')
  await wait(() => window.lockReady)
  await advance(quarter)
  await sample(dusk)
  await advance(quarter)
  await sample(day)
  assert.deepEqual(errors, [])
  console.log('Full cycle, paused mode switch at zero altitude, settings, 320 px layout and frozen clock OK')

  // Persist the choice, then play the same authored approach in every mode.
  await page.evaluate(() => window.sendKey('Escape', true))
  await wait(() => !window.lockReady && document.body.dataset.state === 'PAUSED')
  await select('[data-cycle="altitude-based"]')
  for (const mode of ['speedrun', 'endless', 'daily', 'breach']) {
    await page.reload()
    await wait(() => !!document.body.dataset.scene)
    await step(0)
    assert.equal(await page.getAttribute('[data-cycle="altitude-based"]', 'aria-pressed'), 'true')
    await select('#menu [data-environment="neon"]')
    await select('#menu [data-mode="' + mode + '"]')
    await click('play')
    await wait(() => window.lockReady)
    await step(0)
    await sample(day)
    await page.evaluate(() => window.sendKey('KeyW', true))
    let first = 0
    for (const id of [47, 81, 82]) {
      await page.setViewportSize({ width: 512, height: 320 })
      const end = route.frames.findLastIndex(f => f.id === id) + 1
      const info = await replay(route, first, end)
      first = end
      assert.equal(info.state, id === 82 && mode === 'speedrun' ? 'FINISHED' : 'PLAYING')
      await sample(id === 47 ? dusk : night, id === 47 ? .12 : .001)
      if (mode === 'breach' && id !== 82) {
        await page.setViewportSize({ width: 1280, height: 800 })
        await page.evaluate(() => { window.dispatchEvent(new Event('resize')); window.stepDisplay(0) })
        await shot(id === 47 ? 'breach-sunset' : 'breach-night')
      }
    }
    await page.evaluate(() => window.sendKey('KeyW', false))
    if (mode !== 'speedrun') assert.match(await page.textContent('#sector'), /^SECTOR 06 /)
    console.log(mode, 'altitude-based day, sunset, night and APEX OK')
  }
} finally {
  await browser.close()
  await server.close()
}
