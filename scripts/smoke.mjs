import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { output, openBrowser } from './browser.mjs'

const { browser, server, url } = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', error => { console.error(error); errors.push(String(error)) })
  page.on('console', message => {
    if (message.type() === 'error' || /shader error|invalid_operation|invalid_value|context lost/i.test(message.text())) {
      console.error(message.text())
      errors.push(message.text())
    }
  })
  page.on('requestfailed', req => errors.push('Failed request ' + req.url()))
  await page.addInitScript(() => {
    const stats = window.probe = { programs: 0, draws: 0, audio: [], errors: [], oscillators: 0 }
    const gl = WebGL2RenderingContext.prototype
    const link = gl.linkProgram
    gl.linkProgram = function(program) {
      link.call(this, program)
      if (!this.getProgramParameter(program, this.LINK_STATUS)) stats.errors.push(this.getProgramInfoLog(program))
      stats.programs++
    }
    const draw = gl.drawElements
    gl.drawElements = function(...args) {
      stats.draws++
      draw.apply(this, args)
    }
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function() {
      if (!stats.audio.includes(this)) stats.audio.push(this)
      stats.oscillators++
      return create.call(this)
    }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function(target, ...args) {
      if (target instanceof AudioDestinationNode) {
        stats.monitor = this.context.createAnalyser()
        stats.monitor.fftSize = 4096
        connect.call(this, stats.monitor)
      }
      return connect.call(this, target, ...args)
    }
  })
  await page.goto(url, { waitUntil: 'load' })
  const shot = name => page.screenshot({ path: resolve(output, name + '.png'), timeout: 45000 })
  const state = name => page.waitForFunction(value => document.body.dataset.state === value, name)
  const frames = async count => page.evaluate(count => new Promise(resolve => {
    function next() { if (--count <= 0) resolve(); else requestAnimationFrame(next) }
    requestAnimationFrame(next)
  }), count)
  await state('MENU')
  await page.waitForFunction(() => window.probe.draws > 10 || !document.querySelector('#error').hidden)
  assert.equal(await page.locator('#error').isVisible(), false)
  await shot('menu')
  const draws = await page.evaluate(() => window.probe.draws)
  await frames(2)
  assert.ok(await page.evaluate(() => window.probe.draws) > draws, 'menu orbit must render continuously')
  console.log('Live menu rendered')
  await page.click('#play')
  await state('PLAYING')
  await page.waitForFunction(() => document.querySelector('#timer').textContent !== '00:00.00')
  await page.waitForFunction(() => window.probe.audio.some(ctx => ctx.state === 'running'))
  await shot('start')
  const locked = await page.evaluate(() => document.pointerLockElement?.id === 'world')
  assert.equal(locked, true, 'Pointer lock was not granted')
  const peak = await page.evaluate(() => {
    const buffer = new Float32Array(window.probe.monitor.fftSize)
    window.probe.monitor.getFloatTimeDomainData(buffer)
    return buffer.reduce((high, n) => Math.max(high, Math.abs(n)), 0)
  })
  assert.ok(peak > 0.00001 && peak < 1, 'Expected a non-silent, unclipped drone')
  console.log('Web Audio master peak:', peak.toFixed(5), 'pointer lock:', locked)
  await page.mouse.click(720, 450)
  await page.waitForFunction(() => document.querySelector('#gravity').textContent === 'UP')
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.querySelector('#gravity').textContent === 'DOWN')
  await page.keyboard.press('r')
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('01'))
  await page.keyboard.press('f')
  // Walk sideways into open space. A stationary flip can land on the next winding.
  await page.keyboard.down('d')
  await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 12)
  await page.waitForFunction(() => document.querySelector('#gravity').textContent === 'DOWN' &&
    document.querySelector('#toast').classList.contains('show'))
  await page.keyboard.up('d')
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) >= 1)
  await page.keyboard.press('f')
  await frames(2)
  assert.ok(Number(await page.textContent('#speed')) > 0, 'Restart should respect held movement keys')
  await page.keyboard.up('w')
  await page.keyboard.press('f')
  await frames(2)
  await page.keyboard.press('Escape')
  await state('PAUSED')
  const time = await page.textContent('#timer')
  await shot('pause')
  await frames(2)
  assert.equal(time, await page.textContent('#timer'))
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-playtest')])
  assert.equal(download.suggestedFilename(), 'invert-zero-playtest.json')
  const report = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.equal(report.version, 2)
  assert.deepEqual(report.leaderboard, { ranked: { speedrun: [], endless: [], daily: {} } })
  assert.deepEqual(report.session.unranked, [])
  assert.deepEqual(report.session.runsStarted, { speedrun: 4, endless: 0, daily: 0 })
  assert.deepEqual(report.session.modesPlayed, ['speedrun'])
  assert.equal(report.session.respawns, report.session.fallOutCount + 1, 'R counts only as a respawn')
  assert.ok(report.session.fallOuts.length > 0)
  const fall = report.session.fallOuts[0]
  assert.equal(fall.mode, 'speedrun')
  assert.equal(fall.sector, 1)
  assert.ok(fall.height < 0, 'Expected the fall height before returning to the checkpoint')
  assert.equal(time, await page.textContent('#timer'))
  console.log('Local playtest download OK', report.session)
  await page.locator('#fov').focus()
  await page.keyboard.press('End')
  assert.equal(await page.textContent('#fov-value'), '110°')
  await page.locator('label:has(#headBob)').click()
  await page.locator('label:has(#ghost)').click()
  const preferences = await page.evaluate(() => JSON.parse(localStorage.getItem('invert-zero.settings')))
  assert.equal(preferences.version, 2)
  assert.equal(preferences.fov, 110)
  assert.equal(preferences.ghost, false)
  assert.equal(preferences.headBob, false)
  await page.click('#resume')
  await state('PLAYING')
  await frames(2)
  await page.keyboard.press('Shift')
  await page.keyboard.press('Space')
  await frames(3)
  await page.keyboard.press('Escape')
  await state('PAUSED')
  await page.keyboard.press('r')
  await state('PLAYING')
  await frames(2)
  await page.keyboard.press('Escape')
  await state('PAUSED')
  await page.keyboard.press('f')
  await state('PLAYING')
  await frames(2)
  await page.keyboard.press('Escape')
  await state('PAUSED')
  await page.click('#back')
  await state('MENU')
  await frames(2)
  const result = await page.evaluate(() => {
    const p = window.probe
    const gl = document.querySelector('#world').getContext('webgl2')
    return { programs: p.programs, draws: p.draws, audioContexts: p.audio.length,
      oscillators: p.oscillators, errors: p.errors, glError: gl.getError(), contextLost: gl.isContextLost() }
  })
  assert.ok(result.draws > 100 && result.programs >= 8)
  assert.ok(result.oscillators >= 10)
  assert.equal(result.audioContexts, 1)
  assert.equal(result.glError, 0)
  assert.equal(result.contextLost, false)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(errors, [])
  console.log('Production smoke OK', JSON.stringify(result))
} finally {
  await browser?.close()
  await server.close()
}
