import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

export const output = resolve('.cache/qa')

export async function openBrowser({ hardware = false } = {}) {
  mkdirSync(output, { recursive: true })
  process.env.TMP = process.env.TEMP = process.env.TMPDIR = output
  const executablePath = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    chromium.executablePath(),
  ].find(path => path && existsSync(path))
  if (!executablePath) throw new Error('Set CHROME_PATH to an installed Chrome, Chromium or Edge executable.')
  assert(existsSync('dist/index.html'), 'Run npm run build first.')
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  try {
    const browser = await chromium.launch({
      executablePath, headless: true,
      args: ['--disable-background-networking', '--disable-crash-reporter', '--no-first-run',
        ...hardware ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], '--disable-dev-shm-usage'],
    })
    return { browser, server, url: 'http://127.0.0.1:' + server.httpServer.address().port }
  } catch (error) {
    await server.close()
    throw error
  }
}
