import type { Archetype } from '../world/EndlessGenerator'
import type { SceneId } from '../world/Scenes'
import { approach, filter, gain, type Mixer } from './Mixer'
import { Voices } from './Voices'

const APEX_HEIGHT = 131.5
// Shift the existing wind band (Hz) smoothly at the gate, without stacking more voices.
const windShift: Record<Archetype, number> = {
  FLIP_SLALOM: 68, RING_CHAIN: 112, MOVING_BRIDGE: -62,
  BOUNCE_CHIMNEY: 32, FRACTURE_STAIRS: -96, APEX_SPIRAL: 138,
  MOVING_FRACTURE: -78, BOOST_CHICANE: 54,
}

export class Atmosphere {
  private readonly sources: AudioScheduledSourceNode[] = []
  private readonly nodes: AudioNode[] = []
  private breeze: ReturnType<Atmosphere['layer']>
  private rush: ReturnType<Atmosphere['layer']>
  private leaves: ReturnType<Atmosphere['layer']>
  private drone: BiquadFilterNode
  private droneGain: GainNode
  private nature: GainNode
  private birds: Voices
  private nextBird = 0

  constructor(private mixer: Mixer) {
    const { ctx, ambient } = mixer
    this.breeze = this.layer(210, 0.63, ambient, 0)
    this.rush = this.layer(640, 0.48, ambient, 1.33)
    this.nature = gain(ctx, 0, ambient)
    this.leaves = this.layer(2800, 0.9, this.nature, 2.4)
    this.birds = new Voices(mixer, this.nature)
    this.drone = filter(ctx, 'lowpass', 190, 0.8)
    this.droneGain = gain(ctx, 0, ambient)
    this.nodes.push(this.nature, this.drone, this.droneGain)
    this.drone.connect(this.droneGain)
    for (const [i, hz] of [55, 82.41, 109.83, 110.29, 164.81, 246.94].entries()) {
      const oscillator = ctx.createOscillator()
      oscillator.type = i < 2 ? 'sine' : 'triangle'
      oscillator.frequency.value = hz
      const pan = ctx.createStereoPanner()
      pan.pan.value = (i % 2 ? -1 : 1) * (i / 9)
      const amp = gain(ctx, [0.048, 0.028, 0.022, 0.022, 0.017, 0.01][i])
      oscillator.connect(amp).connect(pan).connect(this.drone)
      this.nodes.push(amp, pan)
      this.sources.push(oscillator)
      oscillator.start()
    }
  }

  private layer(hz: number, q: number, destination: GainNode, offset: number) {
    const { ctx, noise } = this.mixer
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    const band = filter(ctx, 'bandpass', hz, q)
    const amp = gain(ctx, 0, destination)
    source.connect(band).connect(amp)
    this.sources.push(source)
    this.nodes.push(band, amp)
    source.start(0, offset)
    return { level: amp.gain, hz: band.frequency }
  }

  scene(id: SceneId) {
    const t = this.mixer.ctx.currentTime
    if (id !== 'park') this.birds.stopAt(t + 0.12)
    approach(this.nature.gain, id === 'park' ? 1 : 0, t, 0.11)
    approach(this.droneGain.gain, id === 'neon' ? 0.55 : id === 'solar' ? 0.36 : 0, t, 0.19)
    this.nextBird = t + 0.44
  }

  dispose() {
    this.birds.dispose()
    for (const source of this.sources) {
      source.stop()
      source.disconnect()
    }
    for (const node of this.nodes) node.disconnect()
    this.nodes.length = this.sources.length = 0
  }

  update(speed: number, height: number, inverted: boolean, scene: SceneId, archetype?: Archetype) {
    const t = this.mixer.ctx.currentTime
    const velocity = Math.min(1, Math.max(0, speed / 43))
    const altitude = Math.min(1, Math.max(0, height / APEX_HEIGHT))
    const shift = archetype ? windShift[archetype] + 90 * Math.min(1, Math.max(0, (height - APEX_HEIGHT) / 400)) : 0
    const gust = Math.sin(t * 0.77) * 0.58 + Math.sin(t * 1.37) * 0.42
    approach(this.breeze.level, 0.036 + 0.073 * altitude + 0.009 * gust, t, 0.27)
    approach(this.breeze.hz, 205 + 480 * altitude + 47 * gust + shift, t, 0.26)
    approach(this.rush.level, velocity ** 1.51 * 0.105, t, 0.068)
    approach(this.rush.hz, 370 + velocity * 2200 + (inverted ? 180 : 0), t, 0.09)
    approach(this.drone.frequency, 160 + altitude * 150 + velocity * 251 + (inverted ? 310 : 0), t, 0.31)
    if (scene !== 'park') return
    approach(this.leaves.level, 0.026 + gust * 0.014, t, 0.18)
    approach(this.leaves.hz, 2360 + 682 * gust, t, 0.29)
    if (t < this.nextBird) return
    this.nextBird = t + 3.9 + Math.random() * 5.2
    const pan = Math.random() * 1.42 - 0.71
    const pitch = 1670 + Math.random() * 840
    this.birds.at = t + 0.01
    const calls = 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < calls; i++) {
      const delay = 0.183 * i
      const root = pitch * (1 + 0.07 * i)
      this.birds.tone(root, root * 1.31, 0.111, 0.018, { pan, attack: 0.029, delay })
      this.birds.tone(root * 1.28, root * 1.04, 0.087, 0.013, { pan, attack: 0.018, delay: delay + 0.047 })
    }
  }
}
