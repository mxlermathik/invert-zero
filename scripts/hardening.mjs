import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { openBrowser } from './browser.mjs'
import { lifecycleProbe } from './lifecycleProbe.mjs'
import { replayControls } from './replay.mjs'

const legacy = JSON.parse(await readFile('src/core/fixtures/playtest-v1.json', 'utf8'))
const { browser, server, url } = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } })
  const errors = [], external = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.route('https://**', route => {
    external.push(route.request().url())
    return route.abort('blockedbyclient')
  })
  const { step, click } = await replayControls(page)
  await page.addInitScript(lifecycleProbe)
  await page.addInitScript(ranked => {
    if (localStorage.getItem('invert-zero.records.v2')) return
    localStorage.setItem('invert-zero.leaderboard.v1', JSON.stringify(ranked))
    localStorage.setItem('invert-zero.run.v1', JSON.stringify({ time: 84.85, splits: [14, 30, 48, 67, 84.85], ghost: '' }))
    localStorage.setItem('invert-zero.altitude.endless', '310')
    localStorage.setItem('invert-zero.settings', '{"fov":97,"volume":0.5}')
  }, legacy.leaderboard.ranked)
  const wait = fn => page.waitForFunction(fn, null, { polling: 30, timeout: 10000 })
  const snapshot = () => page.evaluate(() => window.resources())
  const select = selector => page.locator(selector).evaluate(el => el.click())
  const press = code => page.evaluate(code => {
    window.sendKey(code, true)
    window.sendKey(code, false)
  }, code)
  const storage = () => page.evaluate(() => JSON.parse(localStorage.getItem('invert-zero.records.v2')))
  const download = async id => {
    const [file] = await Promise.all([page.waitForEvent('download'), select('#' + id)])
    const data = await readFile(await file.path(), 'utf8')
    return JSON.parse(data)
  }
  const load = async seed => {
    await page.goto(url + '/?seed=' + seed + '&private=never-export')
    await wait(() => !!document.body.dataset.scene)
    await step(0)
    assert.equal((await snapshot()).frames, 1)
  }
  const pause = async () => {
    await press('Escape')
    await wait(() => document.body.dataset.state === 'PAUSED' && !document.pointerLockElement)
  }
  const play = async id => {
    await click(id)
    await wait(() => document.body.dataset.state === 'PLAYING' && !!document.pointerLockElement)
    await step(20)
  }
  const transition = (type, persisted) => page.evaluate(([type, persisted]) => {
    window.dispatchEvent(new PageTransitionEvent(type, { persisted }))
  }, [type, persisted])

  await load(0)
  const initial = await storage()
  assert.equal(initial.version, 2)
  assert.equal(initial.courseVersion, 1)
  assert.deepEqual(initial.leaderboard, legacy.leaderboard.ranked)
  assert.equal(initial.heights.endless, 310)
  assert.equal(initial.best.time, 84.85)
  assert.equal(await page.inputValue('#fov'), '97')
  await play('play')
  await pause()
  const first = await download('export-playtest')
  assert.deepEqual(first.session.modesPlayed, ['speedrun'], 'Old ranked modes cannot become session events')
  assert.equal(first.session.fallOutCount, 0)
  for (const mode of ['endless', 'daily']) {
    await select('#paused [data-mode=' + mode + ']')
    await play('resume')
    if (mode === 'endless') {
      await press('KeyF')
      await press('KeyR')
      await step(25)
    }
    await pause()
    if (mode === 'endless') assert.equal(await page.textContent('#seed-link'), '?seed=0')
  }
  const report = await download('export-playtest')
  assert.deepEqual(report.session, {
    modesPlayed: ['speedrun', 'endless', 'daily'], runsStarted: { speedrun: 1, endless: 2, daily: 1 },
    respawns: 1, fallOutCount: 0, fallOuts: [], unranked: [],
  })
  assert.equal(report.version, 2)
  assert.equal(JSON.stringify(report).includes('never-export'), false)
  assert.deepEqual(await download('export-playtest'), report)
  assert.deepEqual(await storage(), initial)
  await select('#pause-records')
  const importFile = json => page.setInputFiles('#playtest-file', {
    name: 'report.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)),
  })
  await importFile(legacy)
  await wait(() => !document.getElementById('convert-playtest').hidden)
  const migrated = await download('convert-playtest')
  assert.deepEqual(migrated, {
    version: 2, leaderboard: { ranked: legacy.leaderboard.ranked },
    session: { ...legacy.session, unranked: legacy.leaderboard.unranked, runsStarted: null },
  })
  await importFile(report)
  await wait(() => document.getElementById('import-status').textContent.includes('0 fall-outs'))
  assert.deepEqual(await download('convert-playtest'), report)
  await importFile({ ...report, version: 99 })
  await wait(() => document.getElementById('import-status').textContent.includes('Invalid'))
  assert.equal(await page.isVisible('#convert-playtest'), false)
  await page.keyboard.press('Escape')
  assert.deepEqual(await download('export-playtest'), report)
  assert.deepEqual(await storage(), initial)
  assert.deepEqual(external, [])
  console.log('Legacy records, no-fall multi-mode runs, v1/v2 file import, repeat download and isolation OK')

  const baseline = await snapshot()
  assert.ok(baseline.listeners.length > 30 && baseline.nodes > 10)
  assert.equal(baseline.intervals, 1)
  for (let i = 0; i < 3; i++) {
    await select('#photo-mode')
    await step(10)
    await select('#photo-exit')
    await step(10)
    await select('#paused [data-environment=' + ['park', 'solar', 'neon'][i] + ']')
    await step(0)
    assert.deepEqual((await snapshot()).listeners, baseline.listeners)
  }
  await transition('pagehide', true)
  await wait(() => window.resources().contexts[0] === 'suspended')
  const cached = await snapshot()
  assert.equal(cached.frames, 0)
  assert.equal(cached.intervals, 0)
  await transition('pageshow', true)
  await transition('pageshow', true)
  await wait(() => window.resources().contexts[0] === 'running')
  const restored = await snapshot()
  assert.equal(restored.frames, 1)
  assert.equal(restored.intervals, 1)
  assert.deepEqual(restored.listeners, baseline.listeners)
  assert.deepEqual(await download('export-playtest'), report)

  // Teardown during a download, a confirmation timeout, local replacement, and station fades.
  await page.evaluate(() => {
    document.getElementById('clear-best').click()
    for (let i = 0; i < 3; i++) {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(64)], 'probe.wav', { type: 'audio/wav' }))
      const input = document.getElementById('local-file')
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
    }
    for (const id of ['pulse', 'drift', 'tape']) document.querySelector('[data-station=' + id + ']').click()
    window.beforeClose = window.resources()
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
  })
  const during = await page.evaluate(() => window.beforeClose)
  assert.ok(during.urls >= 3 && during.timers >= 3)
  await wait(() => window.resources().contexts[0] === 'closed')
  const empty = { listeners: [], observers: 0, timers: 0, intervals: 0, urls: 0, nodes: 0, contexts: ['closed'], frames: 0, iframes: 0 }
  assert.deepEqual(await snapshot(), empty)
  console.log('One loop on cache restore, all listeners, audio connections, timers, observers, URLs and frames released')

  await load(4294967295)
  await select('#menu [data-mode=endless]')
  await play('play')
  await pause()
  assert.equal(await page.textContent('#seed-link'), '?seed=4294967295')
  const fresh = await download('export-playtest')
  assert.deepEqual(fresh.session.modesPlayed, ['endless'])
  assert.deepEqual(fresh.leaderboard, first.leaderboard)
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('Seed switch 0 → 4294967295, reload and clean session OK')

  // Fail optional audio before unlock, then inject one renderer exception. Neither
  // path should leave a scheduled callback or expose the exception's payload.
  await load(13)
  await page.evaluate(() => {
    window.diagnostics = []
    console.warn = console.error = (prefix, data) => window.diagnostics.push({ prefix, data })
    window.AudioContext = class { constructor() { throw new Error('private-audio-data') } }
  })
  await play('play')
  await step(100)
  assert.notEqual(await page.textContent('#timer'), '00:00.00')
  assert.equal((await snapshot()).frames, 1)
  await page.evaluate(() => {
    WebGL2RenderingContext.prototype.drawElements = () => { throw new Error('private-frame-data') }
    window.stepDisplay(10)
  })
  assert.equal(await page.isVisible('#error'), true)
  const diagnostics = await page.evaluate(() => window.diagnostics)
  assert.deepEqual(diagnostics.map(entry => entry.data.area), ['audio.unlock', 'frame'])
  assert.ok(diagnostics.every(entry => entry.data.build && entry.data.locations.length))
  assert.equal(JSON.stringify(diagnostics).includes('private-'), false)
  assert.deepEqual(await snapshot(), { ...empty, contexts: [] })
  assert.deepEqual(errors, [])
  console.log('Denied Web Audio, fatal frame cleanup and redacted build diagnostics OK')
} finally {
  await browser.close()
  await server.close()
}
