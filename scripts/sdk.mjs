import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { openBrowser } from './browser.mjs'

// This check never signs in or creates a playback session. --live loads
// the vendor's script. --login checks the public authorization entry point.
const { browser, server } = await openBrowser()
const dev = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, open: false },
  optimizeDeps: { noDiscovery: true }, // The standalone player only imports local modules.
})
try {
  await dev.listen()
  const page = await browser.newPage()
  const sdkUrl = 'https://sdk.scdn.co/spotify-player.js'
  let requests = 0
  page.on('request', request => { if (request.url() === sdkUrl) requests++ })
  page.on('requestfailed', request => {
    const error = request.failure()?.errorText
    if (!error?.includes('ERR_BLOCKED_BY_CLIENT') && error !== 'net::ERR_ABORTED')
      console.log('Request failed', new URL(request.url()).hostname, error)
  })
  await page.goto('http://127.0.0.1:' + dev.httpServer.address().port + '/spotify.html')
  assert.equal(requests, 0)
  await page.route(sdkUrl, route => route.abort('blockedbyclient'))
  const fallback = await page.evaluate(async () => {
    const { loadSdk } = await import('/src/audio/spotify/Sdk.ts')
    const results = await Promise.allSettled([loadSdk(), loadSdk()])
    return { statuses: results.map(r => r.status), cleanup: !window.onSpotifyWebPlaybackSDKReady &&
      !document.querySelector('script[src*="sdk.scdn.co"]') }
  })
  assert.equal(requests, 1)
  assert.deepEqual(fallback, { statuses: ['rejected', 'rejected'], cleanup: true })
  const reason = await page.evaluate(async () => {
    const { SpotifyDevice } = await import('/src/audio/spotify/Sdk.ts')
    const { SpotifyAuth } = await import('/src/audio/spotify/Auth.ts')
    const log = []
    const device = new SpotifyDevice(new SpotifyAuth(), {
      ready: () => log.push('unexpected registration'),
      message: () => log.push('unexpected message'),
      state: () => log.push('unexpected playback'),
      fallback: detail => log.push(detail),
    })
    await device.connect(0)
    device.dispose()
    return log
  })
  assert.equal(requests, 2)
  assert.equal(reason.length, 1)
  assert.match(reason[0], /SDK unavailable/)
  console.log('Blocked SDK: lazy, single-flight, device fallback, cleanup and retry path OK')
  if (process.argv.includes('--live')) {
    await page.unroute(sdkUrl)
    const result = await page.evaluate(async () => {
      const { loadSdk } = await import('/src/audio/spotify/Sdk.ts')
      const first = await loadSdk()
      const second = await loadSdk()
      return { player: typeof first.Player, reused: first === second }
    })
    assert.deepEqual(result, { player: 'function', reused: true })
    assert.equal(requests, 3)
    console.log('Live Spotify SDK loaded, readiness callback and Player constructor OK')
  }
  const checkLogin = process.argv.includes('--login')
  if (checkLogin && !dev.config.env.VITE_SPOTIFY_CLIENT_ID?.trim()) {
    assert.equal(await page.inputValue('#sp-client'), '')
    assert.equal(await page.locator('#sp-connect').isDisabled(), true)
    console.log('No VITE_SPOTIFY_CLIENT_ID configured. Sign-in is disabled. No live login request sent.')
  } else if (checkLogin) {
    assert.equal(dev.httpServer.address().port, 5173, 'Free port 5173 before checking the registered URI.')
    await page.goto('http://127.0.0.1:5173/spotify.html')
    await page.click('#sp-connect')
    await page.waitForURL('https://accounts.spotify.com/**', { waitUntil: 'domcontentloaded' })
    const screen = await page.locator('body').innerText()
    const invalid = /invalid_client|invalid redirect|invalid client|invalid scope|invalid_request/i.test(screen)
    if (invalid) {
      console.log('Spotify refused the configured Client ID, scopes or redirect. Check the Developer Dashboard.')
      console.log(screen.match(/invalid[_ a-z]+/i)?.[0].slice(0, 60))
    }
    assert.equal(invalid, false)
    await page.waitForURL(/https:\/\/accounts\.spotify\.com\/(?:[a-z-]+\/)?login\b/, { timeout: 8000, waitUntil: 'domcontentloaded' })
    console.log('Spotify reached the sign-in page for the configured public ID and callback. No login attempted.')
  }
} finally {
  await dev.close()
  await browser.close()
  await server.close()
}
