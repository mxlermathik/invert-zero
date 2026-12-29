import { approach, filter, gain, type Mixer } from './Mixer'
import { STATIONS, type Station } from './RadioState'
import { Voices } from './Voices'

// Each row is a bass note followed by a four-note voicing (MIDI pitches).
const HARMONY: Record<Station, number[][]> = {
  drift: [
    [38, 53, 57, 60, 64], [34, 53, 57, 60, 62], [41, 52, 55, 57, 60], [36, 52, 55, 58, 62],
    [38, 53, 57, 64, 67], [43, 53, 58, 62, 65], [36, 52, 58, 62, 65], [33, 52, 55, 61, 65],
  ],
  tape: [
    [33, 52, 59, 61, 68], [40, 54, 59, 63, 68], [37, 52, 59, 63, 68], [35, 54, 57, 61, 66],
  ],
  pulse: [
    [37, 52, 59, 63, 68], [37, 52, 59, 63, 66], [33, 52, 56, 59, 64], [40, 51, 56, 59, 66],
    [37, 52, 56, 63, 71], [35, 51, 54, 61, 66], [33, 52, 56, 61, 68], [35, 54, 59, 61, 66],
  ],
}

export const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)

/** The JS timer only fills a short lookahead. AudioContext sets the actual rhythm. */
export class Transport {
  private cursor = 0
  private readonly step: number

  constructor(readonly station: Station, private origin: number) {
    this.step = 15 / STATIONS.find(s => s.id === station)!.bpm
  }

  fill(now: number, through: number, play: (at: number, bar: number, index: number) => void) {
    // Drop missed subdivisions after tab throttling instead of replaying them in a burst.
    this.cursor = Math.max(this.cursor, Math.floor((now - this.origin) / this.step))
    while (true) {
      const t = this.origin + (this.cursor + (this.station === 'drift' && this.cursor % 2 ? 0.13 : 0)) * this.step
      if (t >= through) break
      if (t >= now) play(t, Math.floor(this.cursor / 16), this.cursor % 16)
      this.cursor++
    }
  }
}

export class Sequencer {
  private readonly voices: Voices
  private readonly tape: AudioBufferSourceNode
  private readonly tapeBand: BiquadFilterNode
  private readonly tapeLevel: GainNode
  private readonly channel: GainNode
  private readonly color: BiquadFilterNode
  private readonly clock: Transport
  private timer?: number
  private stopped = false
  private detached = false

  constructor(private mixer: Mixer, readonly station: Station) {
    const { ctx } = mixer
    this.clock = new Transport(station, ctx.currentTime + 0.025)
    this.channel = gain(ctx, 0, mixer.duck)
    this.color = filter(ctx, 'lowpass', station === 'tape' ? 1700 : station === 'pulse' ? 3600 : 2950, 0.45)
    this.color.connect(this.channel)
    this.voices = new Voices(mixer, this.color)
    this.tape = ctx.createBufferSource()
    this.tape.buffer = mixer.noise
    this.tape.loop = true
    this.tapeBand = filter(ctx, 'bandpass', 2050, 0.66)
    this.tapeLevel = gain(ctx, station === 'pulse' ? 0.004 : 0.013, this.channel)
    this.tape.connect(this.tapeBand).connect(this.tapeLevel)
    this.tape.start()
    approach(this.channel.gain, 1, ctx.currentTime, 0.028)
  }

  start() {
    if (this.stopped || this.timer !== undefined) return
    this.schedule()
    this.timer = window.setInterval(this.schedule, 48)
  }

  stop(released: () => void) {
    if (this.stopped) return
    this.stopped = true
    window.clearInterval(this.timer)
    this.timer = undefined
    const t = this.mixer.ctx.currentTime
    approach(this.channel.gain, 0, t, 0.012)
    this.voices.stopAt(t + 0.118)
    this.tape.onended = () => {
      this.detach()
      released()
    }
    this.tape.stop(t + 0.12)
  }

  private detach() {
    this.detached = true
    this.tape.onended = null
    this.voices.dispose()
    this.tape.disconnect()
    this.tapeBand.disconnect()
    this.tapeLevel.disconnect()
    this.color.disconnect()
    this.channel.disconnect()
  }

  dispose() {
    if (this.detached) return
    this.stopped = true
    window.clearInterval(this.timer)
    this.tape.stop()
    this.detach()
  }

  schedule = (duration = 0.24) => {
    if (this.stopped) return
    const t = this.mixer.ctx.currentTime
    this.clock.fill(t, t + duration, this.subdivision)
  }

  private key(note: number, pan: number, level: number, hold: number, delay = 0) {
    const v = this.voices, f = hz(note)
    v.tone(f, f * 0.9991, hold, level, { pan, attack: 0.012, delay })
    v.tone(f * 2.006, f * 2.002, hold * 0.46, level * 0.26, { pan, delay, attack: 0.007 })
    v.tone(f * 3.97, f * 3.99, 0.18, level * 0.13, { pan: -pan, delay })
  }

  private pad(notes: number[], length: number, level: number) {
    notes.forEach((note, i) => {
      const f = hz(note)
      for (const sign of [-1, 1]) {
        this.voices.tone(f * (1 + sign * 0.0017), f * (1 - 0.0007 * sign), length, level,
          { pan: sign * (0.25 + 0.13 * i), wave: i % 2 ? 'triangle' : 'sine',
            attack: length * 0.24, sustain: length * 0.29, delay: i * 0.032 })
      }
    })
  }

  private bass(note: number, duration: number, level: number, attack = 0.02) {
    const f = hz(note)
    this.voices.tone(f, f, duration, level, { attack, sustain: duration * 0.39 })
    this.voices.tone(f * 2, f * 2, duration * 0.94, level * 0.22, { attack, wave: 'triangle' })
  }

  private beat(index: number, kick: boolean, snare: boolean) {
    const v = this.voices
    if (kick) {
      v.tone(138, 49, 0.119, 0.18, { attack: 0.004 })
      v.tone(57, 46, 0.307, 0.125, { attack: 0.045 })
      v.air(3000, 440, 0.032, 0.065, { attack: 0.002 })
    }
    if (snare) {
      v.tone(197, 149, 0.127, 0.072, { delay: 0.016 })
      v.air(2130, 1114, 0.185, 0.16, { pan: 0.17, delay: 0.018 })
    }
    if (index % 2 === 0 || index === 11) {
      v.air(6560, 4980, index === 14 ? 0.14 : 0.059, index % 4 === 2 ? 0.117 : 0.059,
        { q: 1.12, attack: 0.002, pan: index % 4 ? -0.25 : 0.28 })
    }
  }

  private subdivision = (at: number, bar: number, i: number) => {
    const v = this.voices
    v.at = at
    const progression = HARMONY[this.station]
    const [root, ...notes] = progression[(this.station === 'tape' ? Math.floor(bar / 2) : bar) % progression.length]
    switch (this.station) {
      case 'drift':
        this.beat(i, i === 0 || i === 9 || (bar % 2 === 1 && i === 6), i === 4 || i === 12)
        if (i === 0 || i === 7) {
          this.bass(root, i === 0 ? 1.39 : 1.6, 0.145)
          notes.forEach((note, k) => this.key(note, -0.33 + k * 0.22, i === 0 ? 0.084 : 0.048, 1.92, k * 0.013))
        }
        if ([3, 10, 14].includes(i) && (i !== 14 || bar % 2)) {
          this.key(notes[(i + bar * 3) % 4] + 12, Math.sin(bar + i) * 0.48, 0.051, 0.81)
        }
        break
      case 'tape':
        if (i === 0 && bar % 2 === 0) {
          this.pad(notes, 12.5, 0.046)
          this.bass(root, 9.2, 0.108, 1.52)
        }
        if (i === 3 || (i === 12 && bar % 2)) this.key(notes[bar % 4] + (i === 3 ? 0 : 12), i === 3 ? -0.5 : 0.55, 0.05, 3.6)
        break
      case 'pulse': {
        this.beat(i, i % 4 === 0, i === 12)
        if (i % 4 === 2) this.bass(root + (i === 14 && bar % 2 ? 12 : 0), 0.31, 0.158)
        if (i === 0 && !(bar % 2)) this.pad(notes, 4.1, 0.027)
        const arpeggio = [0, 2, 3, 1, 2, 3, 1, 2]
        if (i % 2 === 0 && i !== 8) {
          const note = notes[arpeggio[(i / 2 + bar) % 8]]
          v.tone(hz(note), hz(note), 0.32, 0.113, { wave: 'triangle', pan: i % 4 ? 0.32 : -0.25 })
          v.tone(hz(note + 12), hz(note + 12), 0.22, 0.043, { delay: 0.194, pan: i % 4 ? -0.56 : 0.61 })
        }
        break
      }
    }
  }
}
