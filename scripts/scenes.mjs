import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { openBrowser, output } from './browser.mjs'

const { browser, server, url } = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', e => { console.error(e); errors.push(String(e)) })
  page.on('console', e => {
    if (e.type() === 'error' || /invalid_operation|shader error|context lost/i.test(e.text())) {
      console.error(e.text())
      errors.push(e.text())
    }
  })
  // Count actual WebGL allocations, independent of Three.js' renderer.info.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const counts = window.allocations = {}
    for (const kind of ['Texture', 'Buffer', 'VertexArray', 'Program', 'Framebuffer', 'Renderbuffer']) {
      const create = gl['create' + kind], remove = gl['delete' + kind]
      counts[kind] = 0
      gl['create' + kind] = function(...args) {
        const handle = create.apply(this, args)
        if (handle) counts[kind]++
        return handle
      }
      gl['delete' + kind] = function(handle) {
        if (handle) counts[kind]--
        return remove.call(this, handle)
      }
    }
  })
  const shot = name => page.screenshot({path: resolve(output, name + '.png'), timeout: 45000})
  const frames = () => page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
  const state = expected => page.waitForFunction(value => document.body.dataset.state === value, expected)
  const scene = async index => {
    const name = ['neon', 'park', 'solar'][index - 1]
    await page.keyboard.press(String(index))
    await page.waitForFunction(id => document.body.dataset.scene === id, name)
    await frames()
    const result = await page.evaluate(() => {
      const gl = document.querySelector('#world').getContext('webgl2')
      return { counts: window.allocations, lost: gl.isContextLost(), error: gl.getError(),
        stored: JSON.parse(localStorage.getItem('invert-zero.settings'))?.scene }
    })
    assert.deepEqual(errors, [])
    assert.equal(result.error, 0)
    assert.equal(result.lost, false)
    assert.equal(result.stored, name)
    return result.counts
  }
  await page.goto(url)
  await page.waitForFunction(() => !!document.body.dataset.scene)
  await frames()
  assert.equal(await page.getAttribute('body', 'data-scene'), 'neon')
  for (const i of [2, 3]) {
    await scene(i)
    await shot('menu-' + i)
  }
  await page.click('#play')
  await state('PLAYING')
  for (const i of [3, 2, 1]) {
    const counts = await scene(i)
    console.log('Playing', i, counts)
    await shot('course-' + i)
    assert.equal(await page.evaluate(() => document.pointerLockElement?.id), 'world')
  }
  await page.keyboard.press('Escape')
  await state('PAUSED')
  const timer = await page.textContent('#timer')
  await page.setViewportSize({ width: 640, height: 400 })
  const baseline = {}
  for (let cycle = 0; cycle < 4; cycle++) {
    for (const i of [2, 3, 1]) {
      const counts = await scene(i)
      console.log('GPU', cycle, i, counts)
      assert.equal(await page.textContent('#timer'), timer)
      if (cycle === 1) baseline[i] = counts
      if (cycle > 1) assert.deepEqual(counts, baseline[i], 'WebGL resources changed between cycles')
    }
  }
  const last = await scene(2)
  assert.deepEqual(await scene(2), last, 'Repeated selection must be a no-op')
  await page.reload()
  await page.waitForFunction(() => !!document.body.dataset.scene)
  await frames()
  assert.equal(await page.getAttribute('body', 'data-scene'), 'park')
  assert.deepEqual(errors, [])
  console.log('Scene previews, hotkeys, paused clock, persistence and WebGL ownership OK')
} finally {
  await browser.close()
  await server.close()
}
