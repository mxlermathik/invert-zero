import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { openBrowser, output } from './browser.mjs'
import { replayControls } from './replay.mjs'

// Calculate an input recording in Node. The browser only gets integer mouse deltas,
// key events and display timestamps. It has no test-only access to the game state.
const loader = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom',
  optimizeDeps: { noDiscovery: true }, // SSR-only reference driver, no client scan to outlive the loader.
})
let plan, chase
try {
  const { driveCourse } = await loader.ssrLoadModule('/scripts/driveCourse.ts')
  plan = driveCourse(12)
  chase = driveCourse(12, 72)
} finally { await loader.close() }
assert.equal(plan.rings, plan.totalRings)
assert.equal(chase.rings, chase.totalRings)
assert.ok(chase.times.time > plan.times.time)
const { browser, server, url } = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 320 } })
  const errors = []
  page.on('pageerror', e => { console.error(e); errors.push(String(e)) })
  page.on('console', e => {
    if (e.type() === 'error' || /shader error|invalid_operation|invalid_value|context lost/i.test(e.text())) {
      if (!errors.length) console.error(e.text())
      errors.push(e.text())
    }
  })
  const { step, click, replay } = await replayControls(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(value) {
        if (window.denyCopy) throw new DOMException('Denied', 'NotAllowedError')
        window.copied = value
      },
    } })
  })
  const board = () => page.evaluate(() => JSON.parse(localStorage.getItem('invert-zero.records.v2')).leaderboard)
  const shot = async name => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.evaluate(() => {
      window.dispatchEvent(new Event('resize'))
      window.stepDisplay(0)
    })
    await page.screenshot({ path: resolve(output, name + '.png') })
    await page.setViewportSize({ width: 512, height: 320 })
    await page.evaluate(() => window.dispatchEvent(new Event('resize')))
  }
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForFunction(() => !!document.body.dataset.scene, null, { polling: 50 })
  await step(0)
  await click('play')
  await page.waitForFunction(() => window.lockReady, null, { polling: 50, timeout: 5000 })
  assert.equal(await page.isVisible('#ghost-gap'), false)
  await page.evaluate(() => window.sendKey('KeyW', true))
  const snapshots = new Map([[4, 'first-checkpoint'], [5, 'inverted'], [14, 'inversion'], [32, 'bounce'], [51, 'fracture'], [72, 'apex'], [81, 'final-approach']])
  const sceneChanges = new Map([[4, 2], [5, 3], [14, 1], [32, 2], [51, 3], [72, 1]])
  let start = 0
  for (const [platform, name] of [...snapshots, [82, 'finish']]) {
    const end = plan.frames.findLastIndex(f => f.id === platform) + 1
    const info = await replay(plan, start, end)
    console.log('After platform ' + platform, JSON.stringify(info))
    assert.deepEqual(errors.slice(0, 3), [])
    if (platform === 5) assert.equal(info.gravity, 'UP')
    const sector = [0, 14, 30, 47, 65].filter(index => platform >= index).length
    assert.ok(info.sector.startsWith('SECTOR 0' + sector), 'Unexpected sector on approach to ' + platform)
    if (platform === 82) assert.equal(info.state, 'FINISHED')
    else assert.equal(info.state, 'PLAYING')
    await shot(name)
    if (sceneChanges.has(platform)) {
      const scene = sceneChanges.get(platform)
      const snapshot = await page.evaluate(index => {
        window.sendKey('Digit' + index, true)
        window.sendKey('Digit' + index, false)
        window.stepDisplay(0)
        return { scene: document.body.dataset.scene, timer: document.querySelector('#timer').textContent,
          gravity: document.querySelector('#gravity').textContent, sector: document.querySelector('#sector').textContent }
      }, scene)
      assert.equal(snapshot.scene, ['neon', 'park', 'solar'][scene - 1])
      for (const key of ['timer', 'gravity', 'sector']) assert.equal(snapshot[key], info[key])
    }
    start = end
  }
  assert.equal(await page.locator('#results tr').count(), 5)
  assert.equal(await page.textContent('#hud-mode'), 'Speedrun')
  assert.equal(await page.textContent('#alt-toast'), '')
  assert.equal(await page.textContent('#result-message'), 'NEW PERSONAL BEST!')
  const best = await page.textContent('#final-time')
  const record = await page.evaluate(() => {
    const { best: saved, version, courseVersion } = JSON.parse(localStorage.getItem('invert-zero.records.v2'))
    if (version !== 2 || courseVersion !== 1) throw Error('Wrong save or course version')
    return { time: saved.time, splits: saved.splits, samples: atob(saved.ghost).length / 11 }
  })
  assert.equal(record.time, plan.times.time)
  assert.deepEqual(record.splits, plan.times.splits)
  assert.equal(record.samples, Math.floor(record.time * 20) + 1)
  assert.deepEqual((await board()).speedrun, [plan.times.time])
  assert.ok(await page.evaluate(ghost => JSON.parse(localStorage.getItem('invert-zero.records.v2')).best.ghost === ghost,
    plan.ghost), 'Browser ghost differs from the reference input recording')
  await click('again')
  await step(50)
  assert.equal(await page.getAttribute('body', 'data-state'), 'PLAYING')
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!document.body.dataset.scene, null, { polling: 50 })
  await step(0)
  assert.equal(await page.textContent('#best-time'), best)
  await click('play')
  await page.waitForFunction(() => window.lockReady, null, { polling: 50, timeout: 5000 })
  for (let i = 0; i < 6; i++) await step(100)
  assert.equal(await page.textContent('#gap-label'), 'Behind PB')
  assert.equal(await page.getAttribute('#ghost-gap', 'class'), 'behind')
  await shot('ghost')
  const storedBest = () => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('invert-zero.records.v2')).best))
  const original = await storedBest()
  await page.evaluate(() => window.sendKey('KeyW', true))
  const deltas = chase.times.splits.map((split, i) => '+' + (split - record.splits[i]).toFixed(2) + 's')
  let first = 0
  for (const [i, platform] of [14, 30, 47, 65, 82].entries()) {
    const end = chase.frames.findLastIndex(f => f.id === platform) + 1
    const info = await replay(chase, first, end)
    if (i < 4) assert.equal(info.delta, deltas[i])
    else assert.equal(info.state, 'FINISHED')
    first = end
  }
  await shot('race-result')
  assert.equal(await page.textContent('#alt-toast'), '')
  assert.deepEqual(await page.locator('#results tr td:last-child').allTextContents(), deltas)
  assert.ok((await page.textContent('#result-message')).includes(best))
  assert.equal(await storedBest(), original, 'A slower run must preserve the PB and its ghost')
  assert.deepEqual((await board()).speedrun, [plan.times.time, chase.times.time])
  console.log('Second race preserved original PB. Sector deltas:', deltas.join(', '))
  await click('finish-ghost')
  await click('copy-ghost')
  assert.equal(await page.evaluate(() => window.copied), plan.ghost)
  assert.equal(await page.textContent('#ghost-status'), 'Personal best copied.')
  const paste = async value => {
    await page.focus('#ghost-code')
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(value)
    await click('import-ghost')
  }
  await paste(chase.ghost)
  assert.match(await page.textContent('#ghost-status'), /Guest active/)
  await paste('not a complete recording')
  assert.equal(await page.getAttribute('#ghost-code', 'aria-invalid'), 'true')
  assert.equal(await page.isDisabled('#remove-ghost'), false)
  assert.equal(await storedBest(), original)
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('#ghost-dialog'), false)
  await click('again')
  await page.waitForFunction(() => window.lockReady, null, { polling: 50, timeout: 5000 })
  await page.evaluate(() => window.sendKey('KeyW', true))
  await step(200)
  await step(200)
  await page.evaluate(() => window.sendKey('KeyW', false))
  assert.equal(await page.textContent('#gap-label'), 'Ahead of Guest')
  assert.equal(await page.getAttribute('#ghost-gap', 'class'), 'ahead')
  await shot('guest-ahead')
  await page.evaluate(() => window.sendKey('Escape', true))
  await step(0)
  await click('pause-ghost')
  await page.evaluate(() => { window.denyCopy = true })
  await click('copy-ghost')
  assert.deepEqual(await page.locator('#ghost-code').evaluate(el => [el.selectionStart, el.selectionEnd]), [0, plan.ghost.length])
  await shot('ghost-dialog')
  await click('remove-ghost')
  assert.match(await page.textContent('#ghost-status'), /Guest removed/)
  await page.keyboard.press('Escape')
  assert.equal(await storedBest(), original)
  assert.deepEqual((await board()).speedrun, [plan.times.time, chase.times.time])
  console.log('PB and guest live gaps, clipboard, fallback, validation and score isolation OK')
  await click('clear-best')
  await click('clear-best')
  assert.deepEqual((await board()).speedrun, [])
  assert.equal(await storedBest(), 'null')
  assert.deepEqual(await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    return [gl.getError(), gl.isContextLost()]
  }), [0, false])
  assert.deepEqual(errors.slice(0, 3), [])
  console.log('Browser race, persistence and reset OK', JSON.stringify(record))
} finally {
  await browser.close()
  await server.close()
}
