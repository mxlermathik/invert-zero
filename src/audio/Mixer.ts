import { Ducker } from './RadioState'

export function gain(ctx: BaseAudioContext, level: number, destination?: AudioNode) {
  const node = ctx.createGain()
  node.gain.value = level
  if (destination) node.connect(destination)
  return node
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q: number) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = hz
  node.Q.value = q
  return node
}

export function approach(param: AudioParam, value: number, time: number, tau = 0.035) {
  param.setTargetAtTime(value, time, tau)
}

export function noiseBuffer(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(2, ctx.sampleRate * 5, ctx.sampleRate)
  // White noise has no phase at the wrap point. Downstream filters run
  // continuously across the boundary, including the low-frequency wind.
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return buffer
}

// The compressor's attack can let short peaks through. Keep the final 0.7 range
// linear and bend only exceptional peaks into a bounded, symmetric ceiling.
export function safetyCurve() {
  const curve = new Float32Array(4097)
  for (let i = 0; i < curve.length; i++) {
    const x = i / 2048 - 1
    curve[i] = Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.23 * Math.tanh((Math.abs(x) - 0.7) / 0.23))
  }
  return curve
}

/** All game audio, including decoded local music, shares one output and one volume control. */
export function createMixer(ctx: BaseAudioContext) {
  const master = gain(ctx, 0, ctx.destination)
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 6
  limiter.ratio.value = 18
  limiter.attack.value = 0.003
  limiter.release.value = 0.185
  const guard = ctx.createWaveShaper()
  guard.curve = safetyCurve()
  limiter.connect(guard).connect(master)

  const fx = gain(ctx, 0.76, limiter)
  const ambient = gain(ctx, 0, limiter)
  const music = gain(ctx, 0, limiter)
  const duck = gain(ctx, 1, music)
  const room = gain(ctx, 0.32)
  const nodes: AudioNode[] = [master, guard, limiter, fx, ambient, music, duck, room]
  for (const [seconds, pan] of [[0.119, -0.61], [0.187, 0.61]]) {
    const tap = ctx.createDelay(0.25)
    tap.delayTime.value = seconds
    const air = filter(ctx, 'lowpass', 2400, 0.32)
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan
    room.connect(tap).connect(air)
    const feedback = gain(ctx, 0.24, tap), send = gain(ctx, 0.42, fx)
    air.connect(feedback)
    air.connect(panner).connect(send)
    nodes.push(tap, air, panner, feedback, send)
  }
  function dispose() {
    for (const node of nodes) node.disconnect()
    nodes.length = 0
  }
  return { ctx, master, limiter, fx, ambient, music, duck, ducker: new Ducker(duck.gain), room, noise: noiseBuffer(ctx), dispose }
}

export type Mixer = ReturnType<typeof createMixer>
