import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { loadEnv } from 'vite'
import { openBrowser, output } from './browser.mjs'

const configuredClient = loadEnv('production', process.cwd(), 'VITE_SPOTIFY_CLIENT_ID').VITE_SPOTIFY_CLIENT_ID?.trim() ?? ''
const testClient = randomBytes(16).toString('hex')
const SPOTIFY = 'aB2cdE3fgH4ijK5lmN6opQ'
const YOUTUBE = 'PL_12xY-34abCDEfghIJk78'

// A short, smooth test tone made in memory. No copyrighted audio or account is required.
function testTone() {
  const hz = 22050
  const samples = hz * 4
  const buffer = Buffer.alloc(44 + samples * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(buffer.length - 8, 4)
  buffer.write('WAVEfmt ', 8)
  for (const [offset, value] of [[16, 16], [24, hz], [28, hz * 2], [40, samples * 2]]) buffer.writeUInt32LE(value, offset)
  for (const [offset, value] of [[20, 1], [22, 1], [32, 2], [34, 16]]) buffer.writeUInt16LE(value, offset)
  buffer.write('data', 36)
  for (let i = 0; i < samples; i++) {
    const fade = Math.min(1, i / 220, (samples - i) / 220)
    buffer.writeInt16LE(Math.round(9400 * fade * Math.sin(2 * Math.PI * 330 * i / hz)), 44 + 2 * i)
  }
  return buffer
}

const { browser, server, url } = await openBrowser()
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const errors = []
  const external = []
  // Exercise the real integration up to the network boundary, without granting
  // account access, loading any tracks, or returning fake API/SDK responses.
  await context.route('https://**', route => {
    external.push(new URL(route.request().url()))
    return route.abort('blockedbyclient')
  })
  context.on('page', tab => {
    tab.on('pageerror', e => { console.error(e); errors.push(String(e)) })
    tab.on('console', e => {
      if (e.type() === 'error' && !/ERR_BLOCKED_BY_CLIENT/.test(e.text())) {
        console.error(e.text())
        errors.push(e.text())
      }
    })
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    const stats = window.mix = { masters: 0, revoked: 0, compressors: 0, sources: 0 }
    // Count actual Web Audio starts/ends, including voices scheduled slightly ahead.
    for (const prototype of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) {
      const start = prototype.start
      prototype.start = function(...args) {
        start.apply(this, args)
        stats.sources++
        this.addEventListener('ended', () => stats.sources--, { once: true })
      }
    }
    const clocks = new Set()
    const interval = window.setInterval, clear = window.clearInterval
    window.setInterval = (...args) => {
      const id = interval(...args)
      clocks.add(id)
      return id
    }
    window.clearInterval = id => { clocks.delete(id); clear(id) }
    stats.schedulers = () => clocks.size
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function(target, ...args) {
      if (target instanceof AudioDestinationNode) {
        stats.masters++
        stats.monitor = this.context.createAnalyser()
        stats.monitor.fftSize = 4096
        connect.call(this, stats.monitor)
      }
      if (this instanceof DynamicsCompressorNode) stats.compressors++
      return connect.call(this, target, ...args)
    }
    const media = AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource = function(element) {
      stats.local = element
      return media.call(this, element)
    }
    const revoke = URL.revokeObjectURL
    URL.revokeObjectURL = function(url) { stats.revoked++; return revoke.call(this, url) }
    stats.peak = () => {
      const buffer = new Float32Array(stats.monitor.fftSize)
      stats.monitor.getFloatTimeDomainData(buffer)
      return buffer.reduce((high, n) => Math.max(high, Math.abs(n)), 0)
    }
  })
  const shot = (name, tab = page) => tab.screenshot({path: resolve(output, name + '.png'), timeout: 45000})
  const press = key => page.keyboard.press(key)
  const click = selector => page.locator(selector).click()
  const source = async name => {
    await click('button[data-source="' + name + '"]')
    assert.equal(await page.getAttribute('body', 'data-source'), name)
    assert.equal(await page.locator('#source-' + name).isVisible(), true)
  }
  const state = expected => page.waitForFunction(value => document.body.dataset.state === value, expected)
  const audio = async active => {
    await page.waitForFunction(enabled => enabled ? window.mix.peak() > 0.0004 : window.mix.peak() < 0.00001,
      active, { timeout: 6000 })
    const peak = await page.evaluate(() => window.mix.peak())
    assert.ok(peak < 1)
    console.log(active ? 'Audible' : 'Muted', peak.toFixed(7))
  }
  const fits = async () => {
    const overflows = await page.evaluate(() => {
      const panels = [...document.querySelectorAll('#paused, .pause-panel, #radio, .scene-choices, .pause-columns, .radio-source:not([hidden])')]
      return panels.filter(el => el.scrollWidth > el.clientWidth + 2).map(el => [el.id || el.className, el.scrollWidth, el.clientWidth])
    })
    assert.deepEqual(overflows, [])
  }

  await page.goto(url)
  await click('#play')
  await state('PLAYING')
  await press('m')
  assert.equal(await page.getAttribute('body', 'data-radio'), 'off')
  await press('Escape')
  await state('PAUSED')
  const timer = await page.textContent('#timer')
  await audio(false)
  await page.waitForFunction(() => window.mix.sources === 9 && window.mix.schedulers() === 0, null, { timeout: 5000 })
  await click('#radio-toggle')
  await audio(true)
  for (const id of ['park', 'solar', 'neon']) {
    await click('#paused button[data-environment="' + id + '"]')
    assert.equal(await page.getAttribute('body', 'data-scene'), id)
    assert.equal(await page.textContent('#timer'), timer)
  }
  for (const id of ['tape', 'pulse', 'drift']) {
    await click('button[data-station="' + id + '"]')
    assert.equal(await page.getAttribute('body', 'data-station'), id)
    await page.waitForTimeout(380)
    await audio(true)
    await press('m')
    await audio(false)
    await press('m')
  }
  assert.equal(await page.getAttribute('#radio-toggle', 'aria-pressed'), 'true')
  await page.evaluate(() => {
    const stations = Array.from(document.querySelectorAll('button[data-station]'))
    for (let i = 0; i < 30; i++) stations[i % stations.length].click()
    document.getElementById('radio-toggle').click()
  })
  await audio(false)
  await page.waitForFunction(() => window.mix.sources === 9 && !window.mix.schedulers(), null, { timeout: 5000 })
  await press('m')
  await audio(true)
  assert.equal(await page.evaluate(() => window.mix.schedulers()), 1)
  console.log('30 station changes, no stale sources or extra schedulers')
  await page.focus('#radio-volume')
  await press('Home')
  await audio(false)
  await press('End')
  await audio(true)
  await source('local')
  await audio(false)
  const wav = testTone()
  await page.setInputFiles('#local-file', { name: 'empty.ogg', mimeType: 'audio/ogg', buffer: Buffer.alloc(0) })
  assert.match(await page.textContent('#local-message'), /non-empty/)
  await page.setInputFiles('#local-file', { name: 'tone.wav', mimeType: 'audio/wav', buffer: wav })
  await audio(true)
  await page.waitForFunction(() => window.mix.local.currentTime > 0 && !window.mix.local.paused)
  await page.focus('#local-seek')
  await press('Home')
  assert.equal(await page.textContent('#local-title'), 'tone.wav')
  await press('m')
  await audio(false)
  await page.waitForFunction(() => window.mix.local.paused)
  await press('m')
  await audio(true)
  await page.evaluate(base64 => {
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], 'second.WAV', { type: 'audio/wav' }))
    document.getElementById('local-drop').dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
  }, wav.toString('base64'))
  await page.waitForFunction(() => window.mix.revoked === 1 && window.mix.local.currentTime > 0)
  assert.equal(await page.textContent('#local-title'), 'second.WAV')
  await audio(true)
  await shot('radio-local')
  // Cross a real media-element loop after seeking to the end and check the new attack.
  await page.evaluate(() => {
    const seek = document.getElementById('local-seek')
    seek.max = '4'
    seek.value = '3.55'
    seek.dispatchEvent(new Event('change'))
  })
  await page.waitForFunction(() => window.mix.local.currentTime > 3.44)
  await page.waitForFunction(() => window.mix.local.currentTime > 0.1 && window.mix.local.currentTime < 1)
  await audio(true)
  await page.setInputFiles('#local-file', { name: 'broken.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not audio') })
  await page.waitForFunction(() => document.getElementById('local-message').textContent.includes('Cannot decode'))
  await audio(false)
  await page.setInputFiles('#local-file', { name: 'recovered.wav', mimeType: 'audio/wav', buffer: wav })
  await audio(true)
  if (process.env.FFMPEG_PATH) {
    for (const [format, codec, mimeType] of [['mp3', 'libmp3lame', 'audio/mpeg'], ['ogg', 'libvorbis', 'audio/ogg']]) {
      const buffer = execFileSync(process.env.FFMPEG_PATH, ['-loglevel', 'error', '-i', 'pipe:0', '-c:a', codec, '-f', format, 'pipe:1'],
        { input: wav, windowsHide: true })
      await page.setInputFiles('#local-file', { name: 'encoded.' + format, mimeType, buffer })
      await page.waitForFunction(() => window.mix.local.currentTime > 0.25 && !window.mix.local.paused)
      await audio(true)
      console.log(format, 'decode and Web Audio routing OK')
    }
  }
  console.log('Game and pause toggles, all instrumental stations, mixer, seek, file and drop OK')

  await source('spotify')
  await audio(false)
  assert.equal(await page.textContent('#spotify-redirect'), url + '/callback')
  await page.waitForFunction(() => window.mix.local.paused)
  assert.equal(await page.inputValue('#spotify-client'), configuredClient)
  assert.equal(await page.getAttribute('#spotify-client', 'aria-invalid'), 'false')
  await page.fill('#spotify-client', '')
  await page.keyboard.type('mrF123')
  assert.equal(await page.getAttribute('body', 'data-state'), 'PAUSED')
  assert.equal(await page.getAttribute('body', 'data-scene'), 'neon')
  assert.equal(await page.getAttribute('#spotify-client', 'aria-invalid'), 'true')
  await page.fill('#spotify-client', testClient)
  assert.equal(await page.evaluate(() => localStorage.getItem('invert-zero.spotify.client')), testClient)
  await click('#reset-client')
  assert.equal(await page.inputValue('#spotify-client'), configuredClient)
  assert.equal(await page.evaluate(() => localStorage.getItem('invert-zero.spotify.client')), null)
  if (!configuredClient) assert.equal(new URL(await page.getAttribute('#open-spotify', 'href'), url).hash, '')
  await page.fill('#spotify-list', 'spotify:playlist:' + SPOTIFY)
  await shot('radio-spotify')
  await fits()
  assert.equal(external.length, 0)
  const [player] = await Promise.all([context.waitForEvent('page'), click('#open-spotify')])
  await player.waitForLoadState('load')
  assert.equal(await player.inputValue('#sp-client'), configuredClient)
  assert.equal(await player.inputValue('#sp-playlist'), SPOTIFY)
  assert.equal(await player.textContent('#sp-redirect'), url + '/callback')
  assert.equal(await player.locator('#sp-connect').isEnabled(), !!configuredClient)
  assert.equal(await player.locator('#sp-toggle').isDisabled(), true)
  assert.equal(external.length, 0)
  await player.setViewportSize({ width: 484, height: 848 })
  await shot('spotify-player', player)
  await player.fill('#sp-client', testClient)
  assert.equal(await player.locator('#sp-connect').isEnabled(), true)
  await player.fill('#sp-client', 'short')
  assert.equal(await player.locator('#sp-connect').isDisabled(), true)
  await player.click('#sp-default')
  assert.equal(await player.inputValue('#sp-client'), configuredClient)
  assert.equal(await player.locator('#sp-connect').isEnabled(), !!configuredClient)
  assert.equal(await player.evaluate(() => localStorage.getItem('invert-zero.spotify.client')), null)
  if (await player.locator('#sp-mini').isVisible()) {
    const mini = async () => {
      const [pip] = await Promise.all([context.waitForEvent('page'), player.click('#sp-mini')])
      await pip.waitForSelector('#sp-transport')
      assert.equal(await player.locator('#sp-transport').count(), 0)
      assert.equal(await pip.locator('#sp-toggle').isDisabled(), true)
      return pip
    }
    const pip = await mini()
    await pip.setViewportSize({ width: 376, height: 236 })
    await pip.waitForFunction(() => document.querySelector('.brand-link img').naturalWidth > 0)
    await shot('spotify-mini', pip)
    assert.ok(await pip.evaluate(() => document.body.scrollWidth <= innerWidth && document.body.scrollHeight <= innerHeight))
    await pip.fill('#sp-volume', '24')
    await pip.close()
    await player.waitForSelector('#sp-transport')
    assert.equal(await player.inputValue('#sp-volume'), '24')
    const reopened = await mini()
    await player.click('#sp-start')
    await player.waitForSelector('#sp-embed iframe')
    assert.equal(reopened.isClosed(), true)
    assert.equal(await player.locator('#sp-transport').count(), 1)
    assert.equal(await player.locator('#sp-mini').isVisible(), false)
    console.log('Document picture-in-picture, controls restored and embed handover OK')
  } else await player.click('#sp-start')
  const spFrame = player.locator('#sp-embed iframe')
  assert.equal(await spFrame.getAttribute('src'), 'https://open.spotify.com/embed/playlist/' + SPOTIFY)
  const callbackScripts = []
  player.on('request', request => { if (request.resourceType() === 'script') callbackScripts.push(request.url()) })
  for (const path of ['/callback', '/callback?code=unused&state=wrong', '/?code=unused',
    '/?error=access_denied&state=wrong', '/spotify.html?error=access_denied&state=wrong']) {
    await player.goto(url + path)
    await player.waitForURL(url + '/spotify.html')
    await player.waitForFunction(() => document.getElementById('sp-status')?.dataset.error === 'true')
    assert.match(await player.textContent('#sp-status'), /state/)
    assert.equal(await player.textContent('#sp-redirect'), url + '/callback')
    assert.equal(external.some(u => u.pathname === '/api/token'), false)
    assert.equal(await player.evaluate(() => location.search || location.hash), '')
  }
  assert.equal(callbackScripts.some(url => /\/(?:main|three)-/.test(url)), false)
  await player.fill('#sp-client', testClient)
  const authorize = player.waitForRequest(request => request.url().startsWith('https://accounts.spotify.com/authorize?'))
  await player.locator('#sp-connect').click({ noWaitAfter: true })
  const query = new URL((await authorize).url()).searchParams
  assert.equal(query.get('client_id'), testClient)
  assert.equal(query.get('redirect_uri'), url + '/callback')
  assert.equal(query.get('code_challenge_method'), 'S256')
  assert.equal(query.get('scope').split(' ').length, 7)
  assert.equal(query.has('code_verifier'), false)
  assert.equal(query.has('client_secret'), false)
  await player.close()
  await page.bringToFront()
  console.log('Spotify ID, override/reset, independent player, embed URL, invalid callback and outbound PKCE request OK')

  await source('youtube')
  await page.fill('#youtube-list', 'https://youtube.com.example.org/?list=' + YOUTUBE)
  assert.equal(await page.locator('#load-youtube').isDisabled(), true)
  await page.fill('#youtube-list', 'https://music.youtube.com/playlist?list=' + YOUTUBE + '&si=abc')
  assert.equal(await page.getAttribute('#open-youtube', 'href'), 'https://music.youtube.com/playlist?list=' + YOUTUBE)
  assert.equal(await page.evaluate(() => localStorage.getItem('invert-zero.youtube.playlist')), YOUTUBE)
  await shot('radio-youtube')
  await click('#load-youtube')
  const iframe = page.locator('#youtube-dock iframe')
  assert.equal(await iframe.getAttribute('src'), 'https://www.youtube-nocookie.com/embed/videoseries?list=' + YOUTUBE)
  assert.ok((await iframe.boundingBox()).height >= 200)
  await audio(false)
  await click('#resume')
  await state('PLAYING')
  assert.equal(await iframe.isVisible(), true)
  assert.ok((await iframe.boundingBox()).height >= 200)
  await press('Escape')
  await state('PAUSED')
  await press('m')
  assert.equal(await iframe.count(), 0)
  await press('m')
  assert.equal(await iframe.count(), 1)
  await source('synth')
  assert.equal(await iframe.count(), 0)
  await audio(true)
  await fits()
  for (const width of [820, 730, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await fits()
    if (width === 390) await shot('pause-narrow')
    await source('spotify')
    await fits()
    await source('synth')
  }
  const checks = await page.evaluate(() => ({
    masters: window.mix.masters, compressors: window.mix.compressors, uploaded: Object.values(localStorage).some(v => v.includes('second.WAV')),
  }))
  assert.deepEqual(checks, { masters: 1, compressors: 1, uploaded: false })
  await page.reload()
  await page.waitForFunction(() => document.body.dataset.source === 'synth')
  assert.equal(await page.inputValue('#youtube-list'), YOUTUBE)
  assert.equal(await page.inputValue('#spotify-client'), testClient)
  await page.addInitScript(() => {
    const blocked = () => { throw new DOMException('Storage denied', 'SecurityError') }
    Object.defineProperty(window, 'localStorage', { get: blocked })
    Object.defineProperty(window, 'sessionStorage', { get: blocked })
  })
  await page.goto(url + '/spotify.html')
  assert.equal(await page.inputValue('#sp-client'), configuredClient)
  await page.fill('#sp-client', testClient)
  await page.click('#sp-connect')
  assert.match(await page.textContent('#sp-status'), /storage/)
  await page.goto(url)
  await click('#play')
  await state('PLAYING')
  await press('2')
  await press('Escape')
  await state('PAUSED')
  assert.equal(await page.getAttribute('body', 'data-scene'), 'park')
  await source('spotify')
  assert.equal(await page.inputValue('#spotify-client'), configuredClient)
  await source('synth')
  await audio(true)
  assert.deepEqual(errors, [])
  assert.equal(external.some(u => /\/api\/token|spotify-player\.js/.test(u.pathname)), false)
  console.log('YouTube validation, manual iframe, persistence, blocked storage, no double mixing, 320–1280 px layout OK')
} finally {
  await browser.close()
  await server.close()
}
