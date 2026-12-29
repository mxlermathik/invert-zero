import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { openBrowser, output } from './browser.mjs'

// Render the same Web Audio nodes used by the game, including the feedback bus and limiter.
// The production game does not need test hooks or an exported global controller.
const { browser, server } = await openBrowser()
const dev = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, open: false } })
try {
  await dev.listen()
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('http://127.0.0.1:' + dev.httpServer.address().port + '/spotify.html')
  const result = await page.evaluate(async preview => {
    const { createMixer, approach } = await import('/src/audio/Mixer.ts')
    const { Effects } = await import('/src/audio/Effects.ts')
    const { BreachAudio } = await import('/src/audio/BreachAudio.ts')
    const { Atmosphere } = await import('/src/audio/Atmosphere.ts')
    const { Sequencer } = await import('/src/audio/Sequencer.ts')
    const { randomSource } = await import('/src/world/Textures.ts')
    Math.random = randomSource(82314)
    const sampleRate = 48000
    const render = (seconds, prepare) => {
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate)
      const mixer = createMixer(ctx)
      mixer.master.gain.value = 1
      mixer.music.gain.value = 1
      prepare(mixer)
      return ctx.startRendering()
    }
    function analyse(buffer, start = 0, end = buffer.duration) {
      const l = buffer.getChannelData(0), r = buffer.getChannelData(1)
      const a = Math.round(start * sampleRate), b = Math.round(end * sampleRate)
      let power = 0, diff = 0, peak = 0, crossings = 0, step = 0
      for (let i = a; i < b; i++) {
        const x = l[i], y = r[i]
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Non-finite audio at ' + i)
        peak = Math.max(peak, Math.abs(x), Math.abs(y))
        power += (x * x + y * y) / 2
        diff += (x - y) ** 2
        if (i > a) {
          if (x * l[i - 1] < 0 && Math.abs(x - l[i - 1]) > 0.00005) crossings++
          step = Math.max(step, Math.abs(x - l[i - 1]), Math.abs(y - r[i - 1]))
        }
      }
      const rms = Math.sqrt(power / (b - a))
      return { peak, rms, step, stereo: Math.sqrt(diff / (b - a)), crossings }
    }
    const clips = []
    function capture(buffer, seconds, scale = 1) {
      if (!preview) return
      const length = Math.round(sampleRate * seconds)
      const data = new Int16Array(length * 2)
      const l = buffer.getChannelData(0), r = buffer.getChannelData(1)
      for (let i = 0; i < length; i++) {
        const amp = 32767 * scale * Math.min(1, (length - i) / 9600)
        data[i * 2] = Math.round(l[i] * amp)
        data[i * 2 + 1] = Math.round(r[i] * amp)
      }
      const bytes = new Uint8Array(data.buffer)
      let raw = ''
      for (let k = 0; k < bytes.length; k += 16384) raw += String.fromCharCode(...bytes.subarray(k, k + 16384))
      clips.push(btoa(raw))
    }
    const voices = {}
    const events = [
      ['step', 'neon', 'stone'], ['step', 'park', 'stone'], ['step', 'neon', 'crumble'], ['step', 'solar', 'boost'],
      ['jump'], ['land'], ['flip'], ['cancel'], ['dash'], ['bounce'], ['ring'], ['warning'], ['break'],
      ['checkpoint'], ['milestone'], ['reset'], ['finish'],
    ]
    for (const [type, scene = 'neon', surface] of events) {
      const buffer = await render(type === 'finish' ? 5 : 2.4, mixer => {
        new Effects(mixer).play({ type, amount: 1, surface }, scene)
      })
      const key = scene === 'park' && surface === 'stone' ? 'grass' : surface ?? type
      voices[key] = { ...analyse(buffer), onset: analyse(buffer, 0, 0.002).peak,
        tail: analyse(buffer, buffer.duration - 0.08).peak }
      capture(buffer, type === 'finish' ? 3.5 : type === 'step' ? 0.54 : 1.15)
    }
    const stations = {}
    for (const station of ['drift', 'tape', 'pulse']) {
      const buffer = await render(12, mixer => { new Sequencer(mixer, station).schedule(12) })
      stations[station] = analyse(buffer)
      capture(buffer, 10)
    }
    const stress = await render(4, mixer => {
      const effects = new Effects(mixer)
      const air = new Atmosphere(mixer)
      mixer.ambient.gain.value = 1
      air.scene('park')
      air.update(54, 10000, true, 'park', 'APEX_SPIRAL')
      new Sequencer(mixer, 'pulse').schedule(4)
      // A deliberately denser stack than the simulation can emit on one tick.
      for (const [type, scene = 'neon', surface] of events)
        effects.play({ type, amount: type === 'land' ? 1.5 : 1, surface }, scene)
    })
    const duck = await render(3, mixer => {
      const signal = mixer.ctx.createOscillator()
      const trim = mixer.ctx.createGain()
      trim.gain.value = 0.1
      signal.connect(trim).connect(mixer.duck)
      signal.start()
      mixer.ducker.trigger('checkpoint', 0.4)
      mixer.ducker.trigger('ring', 0.49)
      mixer.ducker.trigger('milestone', 0.55)
    })
    const wind = await render(5, mixer => {
      mixer.ambient.gain.value = 1
      const air = new Atmosphere(mixer)
      air.scene('park')
      air.update(0, 0, false, 'park')
      mixer.ctx.suspend(1.1).then(() => {
        air.update(50, 600, true, 'park', 'APEX_SPIRAL')
        const t = mixer.ctx.currentTime
        approach(mixer.ambient.gain, 0, t + 2.5, 0.056)
        return mixer.ctx.resume()
      })
    })
    // Both measurement windows use the same section of the 5 s noise loop.
    // Hold player speed and gravity fixed so only the wind colour changes.
    const compareWind = (first, next) => render(9, mixer => {
      const air = new Atmosphere(mixer)
      mixer.ambient.gain.value = 1
      air.scene('neon')
      air.update(0, 131.5, false, 'neon', first)
      mixer.ctx.suspend(3).then(() => {
        air.update(0, 600, false, 'neon', next)
        approach(mixer.ambient.gain, 0, 8, 0.056)
        return mixer.ctx.resume()
      })
    })
    const climb = await compareWind('FRACTURE_STAIRS', 'APEX_SPIRAL')
    const extra = await compareWind('MOVING_FRACTURE', 'BOOST_CHICANE')
    capture(climb, 8)
    const combat = {}
    for (const cue of ['shot', 'hit', 'kill', 'damage', 'focus', 'slash', 'slice']) {
      const sample = await render(0.7, mixer => new BreachAudio(mixer).play(cue))
      combat[cue] = analyse(sample).peak
    }
    // Measure the radio path alone, with the transition whoosh muted.
    const focus = await render(2.9, mixer => {
      mixer.fx.gain.value = 0
      const audio = new BreachAudio(mixer)
      const signal = mixer.ctx.createOscillator(), trim = mixer.ctx.createGain()
      signal.frequency.value = 6000
      trim.gain.value = 0.08
      signal.connect(trim).connect(mixer.duck)
      signal.start()
      // Allow the compressor to settle before the reference measurement.
      for (const [time, cue] of [[1.35, 'focus'], [1.95, 'release'], [2.45, 'dispose']]) {
        mixer.ctx.suspend(time).then(() => {
          if (cue === 'dispose') audio.dispose()
          else audio.play(cue)
          return mixer.ctx.resume()
        })
      }
    })
    return {
      voices, stations, stress: analyse(stress), clips, combat,
      focus: [1.1, 1.63, 2.18, 2.61].map(start => analyse(focus, start, start + 0.18).rms),
      sectors: [analyse(climb, 1.7, 2.7), analyse(climb, 6.7, 7.7)],
      transition: analyse(climb, 2.95, 4), paused: analyse(climb, 8.9, 9).peak,
      extra: [analyse(extra, 1.7, 2.7), analyse(extra, 6.7, 7.7)],
      extraTransition: analyse(extra, 2.95, 4), extraPaused: analyse(extra, 8.9, 9).peak,
      duck: [[0.15, 0.34], [0.56, 0.73], [2.4, 2.85]].map(([a, b]) => analyse(duck, a, b).rms),
      wind: [[0.55, 1], [2.64, 3.4], [4.71, 5]].map(([a, b]) => analyse(wind, a, b).rms),
    }
  }, process.argv.includes('--preview'))
  const { voices, stations, stress, wind, duck, clips, sectors, transition, paused } = result
  console.table(Object.fromEntries(Object.entries({ ...voices, ...stations, stress }).map(([id, measures]) =>
    [id, Object.fromEntries(Object.entries(measures).map(([k, v]) => [k, +v.toFixed(5)]))])))
  console.log('Radio RMS before / during / after duck:', duck)
  console.log('Wind RMS idle / fast and high / paused:', wind)
  console.log('Endless wind, FRACTURE_STAIRS / APEX_SPIRAL:', sectors, 'Transition:', transition, 'Paused peak:', paused)
  console.log('MOVING_FRACTURE / BOOST_CHICANE:', result.extra, 'Paused peak:', result.extraPaused)
  assert.deepEqual(errors, [])
  console.log('Breach SFX peaks:', result.combat, 'Radio 6 kHz before / focus / release / exit:', result.focus)
  for (const peak of Object.values(result.combat)) assert.ok(peak > 0.01 && peak < 0.94)
  const [dry, slowed, open, restored] = result.focus
  assert.ok(dry > 0.02 && slowed < dry * 0.08)
  assert.ok(Math.abs(open - dry) < 0.001 && Math.abs(restored - dry) < 0.001)
  for (const [name, signal] of Object.entries(voices)) {
    assert.ok(signal.onset < 1e-6 && signal.tail < 0.0005, 'Unfinished envelope for ' + name)
    assert.ok(signal.peak > 0.02 && signal.peak < 0.94, 'Bad peak for ' + name)
  }
  assert.ok(voices.flip.stereo > 0.005 && voices.cancel.stereo > 0.002)
  assert.ok(voices.milestone.peak > 0.05 && voices.milestone.peak < voices.checkpoint.peak)
  assert.ok(voices.crumble.crossings > voices.stone.crossings && voices.grass.peak < voices.crumble.peak)
  for (const channel of Object.values(stations)) {
    assert.ok(channel.rms > 0.01 && channel.stereo > 0.002 && channel.peak < 0.9)
  }
  assert.ok(stress.peak < 0.94 && stress.rms > 0.02)
  assert.ok(duck[1] < duck[0] * 0.4 && duck[2] > duck[0] * 0.97)
  assert.ok(wind[1] > wind[0] * 1.6 && wind[1] < 0.08 && wind[2] < 1e-6)
  assert.ok(sectors[1].crossings > sectors[0].crossings * 1.1, 'Upper wind band did not brighten')
  assert.ok(sectors.every(s => s.rms > 0.01 && s.rms < 0.08) && sectors[1].rms < sectors[0].rms * 1.35)
  assert.ok(transition.step < 0.05 && transition.peak < 0.3 && paused < 1e-6)
  assert.ok(result.extra.every(s => s.rms > 0.01 && s.rms < 0.08 && s.peak < 0.3))
  assert.ok(result.extra[1].crossings > result.extra[0].crossings * 1.1)
  assert.ok(result.extraTransition.step < 0.05 && result.extraTransition.peak < 0.3 && result.extraPaused < 1e-6)
  if (clips.length) {
    const data = Buffer.concat(clips.map(clip => Buffer.from(clip, 'base64')))
    const header = Buffer.alloc(44)
    header.write('RIFF', 0)
    header.write('WAVEfmt ', 8)
    header.write('data', 36)
    for (const [offset, value] of [[4, 36 + data.length], [16, 16], [24, 48000], [28, 192000], [40, data.length]])
      header.writeUInt32LE(value, offset)
    for (const [offset, value] of [[20, 1], [22, 2], [32, 4], [34, 16]]) header.writeUInt16LE(value, offset)
    writeFileSync(resolve(output, 'soundcheck.wav'), Buffer.concat([header, data]))
  }
  console.log('Offline Web Audio render OK')
} finally {
  await dev.close()
  await browser.close()
  await server.close()
}
