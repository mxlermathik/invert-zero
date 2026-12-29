import type { GameEvent } from '../core/EventBus'
import type { SceneId } from '../world/Scenes'
import { approach, gain, type Mixer } from './Mixer'
import { footMaterial } from './RadioState'
import { Voices } from './Voices'

export class Effects {
  private foot = 1
  private voices: Voices
  private swipe: Voices
  private flipBus: GainNode

  constructor(private mixer: Mixer) {
    this.voices = new Voices(mixer, mixer.fx)
    this.flipBus = gain(mixer.ctx, 1, mixer.fx)
    this.swipe = new Voices(mixer, this.flipBus)
  }

  reset() {
    this.voices.dispose()
    this.swipe.dispose()
    this.foot = 1
    this.mixer.ducker.reset(this.mixer.ctx.currentTime)
  }

  dispose() {
    this.reset()
    this.flipBus.disconnect()
  }

  private contact(event: GameEvent, scene: SceneId) {
    const v = this.voices
    const step = event.type === 'step'
    const material = footMaterial(scene, event.surface)
    const pan = step ? (this.foot *= -1) * 0.21 : 0
    const velocity = Math.max(0.13, Math.min(1.5, event.amount))
    const force = (step ? 0.69 + velocity * 0.58 : 0.82 + velocity * 0.64) * (0.91 + Math.random() * 0.16)
    const pitch = (0.87 + Math.random() * 0.16 + velocity * 0.065) * (step ? 1 : 0.81)
    const attack = step ? 0.0025 : 0.004
    const delay = 0.017 + Math.random() * 0.012
    if (!step) v.tone(116 * pitch, 41, 0.245, 0.18 * force, { attack: 0.007 })
    switch (material) {
      case 'grass':
        v.air(720 * pitch, 192, 0.137, 0.19 * force, { pan, attack: 0.014, lowpass: true })
        v.air(2350 * pitch, 940, 0.19, 0.057 * force, { pan, delay, attack: 0.029, q: 0.72 })
        v.tone(108 * pitch, 51, 0.139, 0.101 * force, { pan, attack: 0.012 })
        break
      case 'glass':
        v.air(4200 * pitch, 960, 0.085, 0.19 * force, { attack, pan })
        v.tone(158 * pitch, 69, 0.121, 0.154 * force, { pan })
        for (const [i, hz] of [1261, 1986, 2894].entries()) {
          v.tone(hz * pitch, hz * pitch * 0.985, 0.32 - i * 0.057, 0.088 * force / (i + 1),
            { attack, delay: delay * i, pan: i === 1 ? -pan : pan, wet: true })
        }
        break
      case 'metal':
        v.air(2790 * pitch, 440, 0.082, 0.23 * force, { pan, attack, q: 1.28 })
        v.tone(181 * pitch, 84 * pitch, 0.137, 0.202 * force, { wave: 'triangle', attack, pan })
        v.tone(364 * pitch, 359 * pitch, 0.28, 0.065 * force, { delay, pan, wet: true })
        v.tone(910 * pitch, 886 * pitch, 0.12, 0.041 * force, { pan: -pan })
        break
      case 'concrete':
        v.tone(148 * pitch, 55 * pitch, 0.135, 0.18 * force, { wave: 'triangle', pan, attack })
        v.air(1020 * pitch, 180, 0.117, 0.32 * force, { attack, pan, q: 0.64 })
        v.air(1880 * pitch, 440, 0.117, 0.112 * force, { delay, pan, attack: 0.012 })
        break
    }
  }

  private chime(notes: number[], interval: number, peak: number, duration: number) {
    for (const [i, hz] of notes.entries()) {
      const pan = (i % 2 ? 1 : -1) * (0.18 + i * 0.045)
      const delay = i * interval
      this.voices.tone(hz, hz * 1.002, duration, peak, { delay, pan, wet: true, attack: 0.009 })
      this.voices.tone(hz * 2.013, hz * 2, duration * 0.52, peak * 0.23,
        { wave: 'triangle', delay, pan: -pan, wet: true })
    }
  }

  play(e: GameEvent, scene: SceneId) {
    const v = this.voices
    const now = this.mixer.ctx.currentTime
    v.at = now + 0.003
    this.mixer.ducker.trigger(e.type, now)
    switch (e.type) {
      case 'step': case 'land': this.contact(e, scene); break
      case 'jump':
        v.air(420, 2190, 0.253, 0.2, { attack: 0.026 })
        v.tone(114, 257, 0.162, 0.096)
        break
      case 'flip': {
        const rise = e.amount === 1
        const swipe = this.swipe
        swipe.at = v.at
        approach(this.flipBus.gain, 1, now, 0.01)
        for (const sign of [-1, 1]) {
          const delay = sign === 1 ? 0.021 : 0
          swipe.air(rise ? 180 : 3320, rise ? 3810 : 139, 0.48, 0.29,
            { attack: 0.13, pan: sign * 0.14, sweep: sign * 0.94, delay })
          swipe.tone(rise ? 104 : 561, rise ? 564 : 89, 0.395, 0.087,
            { wave: 'triangle', pan: sign * 0.63, sweep: -sign * 0.39, delay, attack: 0.017 })
        }
        swipe.tone(168, 38, 0.32, 0.31, { attack: 0.008 })
        swipe.air(620, 123, 0.57, 0.16, { delay: 0.092, attack: 0.065, wet: true })
        break
      }
      case 'cancel':
        approach(this.flipBus.gain, 0, now, 0.012)
        for (const sign of [-1, 1]) v.air(5620, 370, 0.123, 0.19,
          { pan: sign * 0.9, sweep: 0, attack: 0.003 })
        v.tone(1050, 126, 0.104, 0.163, { wave: 'triangle', wet: true })
        v.tone(63, 180, 0.149, 0.24, { delay: 0.026 })
        v.air(309, 1160, 0.19, 0.18, { attack: 0.018, delay: 0.049 })
        break
      case 'dash':
        v.air(4770, 1550, 0.059, 0.19, { attack: 0.002 })
        v.tone(182, 38, 0.314, 0.32)
        for (const sign of [-1, 1]) v.air(2100, 128, 0.46, 0.31,
          { attack: 0.036, pan: sign * 0.08, sweep: sign, delay: 0.014, wet: true })
        break
      case 'bounce':
        this.contact(e, scene)
        v.tone(88, 444, 0.336, 0.24, { attack: 0.016 })
        v.tone(190, 871, 0.424, 0.167, { wave: 'triangle', delay: 0.017, wet: true })
        v.air(250, 3020, 0.58, 0.32, { attack: 0.085, pan: -0.3, sweep: 0.55 })
        this.chime([659, 988], 0.12, 0.059, 0.55)
        break
      case 'warning':
        for (let i = 0; i < 4; i++) v.tone(711 + i * 87, 510, 0.118, 0.078, { wave: 'triangle', delay: i * 0.27 })
        break
      case 'break':
        v.air(3100, 92, 0.57, 0.33, { wet: true })
        v.tone(90, 39, 0.41, 0.21)
        for (let i = 0; i < 5; i++) v.tone(1800 + Math.random() * 1500, 711, 0.18, 0.041,
          { delay: Math.random() * 0.14, pan: Math.random() * 1.5 - 0.75 })
        break
      case 'ring':
        v.air(930, 4750, 0.17, 0.154, { attack: 0.023, pan: -0.4, sweep: 0.44 })
        v.tone(270, 498, 0.218, 0.102)
        this.chime([988, 1480, 1976], 0.043, 0.092, 0.45)
        break
      case 'milestone':
        v.air(820, 3900, 0.29, 0.082, { attack: 0.064, pan: -0.28, sweep: 0.28 })
        v.tone(660, 1320, 0.15, 0.102, { attack: 0.018, pan: -0.15 })
        v.tone(1320, 1322, 0.42, 0.115, { delay: 0.098, attack: 0.008, pan: 0.15, wet: true })
        break
      case 'checkpoint':
        v.air(3840, 690, 0.12, 0.14)
        v.tone(135, 82.4, 0.52, 0.2)
        this.chime([415.3, 622.25, 830.61, 1108.73], 0.088, 0.143, 0.9)
        v.air(750, 5880, 0.82, 0.102, { attack: 0.272, wet: true })
        break
      case 'reset':
        v.air(2420, 130, 0.42, 0.33, { attack: 0.012, pan: 0.45, sweep: -0.42 })
        v.tone(486, 55, 0.47, 0.188, { wave: 'triangle' })
        v.tone(97, 37, 0.46, 0.22, { delay: 0.042 })
        v.tone(220, 330, 0.48, 0.106, { delay: 0.269, wet: true, attack: 0.027 })
        break
      case 'finish':
        v.tone(181, 50, 0.61, 0.26)
        v.air(4760, 790, 0.29, 0.23, { wet: true })
        this.chime([220, 329.63, 554.37, 659.25, 830.61, 1108.73, 1318.51], 0.114, 0.139, 1.58)
        v.tone(110, 110, 2.76, 0.185, { wave: 'triangle', delay: 0.45, attack: 0.12, wet: true })
        v.air(211, 5112, 1.74, 0.18, { attack: 0.54, wet: true })
        break
    }
  }
}
