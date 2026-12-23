import { lerp, mulberry32 } from './sim/Noise.ts'
import type { Kind } from './sim/Pieces.ts'

const LOUD = 0.9
interface Layer { filter: BiquadFilterNode; gain: GainNode }

/** Every sound is synthesised, so there are no recordings to download. */
export class Sound {
  readonly ctx: BaseAudioContext
  private master: GainNode
  /** Single sounds go through here, to stand out over the yarn. */
  private shots: GainNode
  private pink: AudioBuffer
  private whizz: Layer

  /** Create this inside the first press: iOS only lets sound start from a touch. */
  constructor(muted = false, ctx: BaseAudioContext = new AudioContext()) {
    this.ctx = ctx
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : LOUD
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 7
    this.master.connect(limit).connect(ctx.destination)
    this.shots = ctx.createGain(); this.shots.gain.value = 2.3; this.shots.connect(this.master)
    this.pink = this.noise()
    this.whizz = this.layer('bandpass', 900, 3)
  }
  /** Paul Kellet's pink noise filter, with the end blended into the start so the loop has no click. */
  private noise() {
    const { ctx } = this, buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), data = buffer.getChannelData(0), random = mulberry32(5)
    let a = 0, b = 0, c = 0
    for (let i = 0; i < data.length; i++) { const w = random() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; data[i] = (a + b + c + w * 0.1848) * 0.16 }
    const fade = Math.floor(ctx.sampleRate / 5)
    for (let i = 0; i < fade; i++) data[data.length - fade + i] = lerp(data[data.length - fade + i]!, data[i]!, i / fade)
    return buffer
  }
  private layer(type: BiquadFilterType, frequency: number, q: number, rate = 1): Layer {
    const { ctx } = this, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.pink; source.loop = true; source.playbackRate.value = rate
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.master)
    source.start(0, Math.random() * 3)
    return { filter, gain }
  }
  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : LOUD, this.ctx.currentTime, 0.04) }
  setActive(active: boolean) { if (this.ctx instanceof AudioContext) void (active ? this.ctx.resume() : this.ctx.suspend()).catch(() => {}) }

  /** One note that slides. */
  private hit(from: number, length: number, loud: number, type: OscillatorType = 'sine', to = from, wait = 0) {
    const { ctx } = this, t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g).connect(this.shots); o.start(t); o.stop(t + length + 0.02)
  }
  /** A burst of filtered noise that slides. */
  private swish(from: number, to: number, length: number, loud: number, q = 1, wait = 0, type: BiquadFilterType = 'bandpass') {
    const { ctx } = this, t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = this.pink; f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + Math.min(0.02, length / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    s.connect(f).connect(g).connect(this.shots); s.start(t, Math.random() * 3); s.stop(t + length + 0.02)
  }
  private tick(pitch: number, loud: number, wait = 0) { this.hit(pitch, 0.03, loud, 'triangle', pitch * 0.7, wait) }

  /** A cork gun, with a tin barrel round it. */
  pop() { this.hit(420, 0.09, 0.7, 'sine', 90); this.swish(1500, 300, 0.1, 1.3, 0.8); this.hit(880, 0.22, 0.08, 'triangle', 760, 0.01); this.swish(500, 1500, 0.35, 0.28, 1.2, 0.05) }
  /** A click for each notch, as the cannon is drawn back. */
  notch(part: number) { this.tick(520 + part * 700, 0.13) }
  /** The yarn runs out. `fast` is from 0 to 1, for as long as it does. */
  whirr(fast: number) { const t = this.ctx.currentTime; this.whizz.gain.gain.setTargetAtTime(fast * 0.22, t, 0.05); this.whizz.filter.frequency.setTargetAtTime(700 + fast * 1500, t, 0.05) }
  /** The yarn snaps tight, and the handle rattles round. */
  zip() { this.swish(500, 4200, 0.3, 0.9, 2.2); this.hit(180, 0.3, 0.34, 'sawtooth', 620); for (let i = 0; i < 9; i++) this.tick(1300 + i * 60, 0.15, 0.05 + i * 0.045) }
  home() { this.tick(700, 0.24); this.hit(300, 0.08, 0.2, 'sine', 180) }
  /** Something lands, or is landed on. `hard` is from 0 to 1. */
  knock(kind: Kind, hard: number) {
    const v = 0.15 + hard * 0.55, off = 0.9 + Math.random() * 0.2
    if (kind === 'tin') { this.hit(310 * off, 0.4, v * 0.5, 'triangle', 300 * off); this.hit(743 * off, 0.3, v * 0.28, 'triangle', 735 * off); this.hit(1290 * off, 0.16, v * 0.14, 'square', 1270 * off); this.swish(2600, 1500, 0.1, v * 0.5) }
    else if (kind === 'cushion') { this.hit(120 * off, 0.12, v * 0.7, 'sine', 60); this.swish(600, 220, 0.14, v, 0.7) }
    else if (kind === 'box') { this.hit(240 * off, 0.06, v * 0.5, 'triangle', 150); for (let i = 0; i < 4; i++) this.tick(1500 + Math.random() * 900, v * 0.18, 0.01 + i * 0.022) }
    else { const f = (kind === 'ruler' ? 620 : 390) * off; this.hit(f, 0.07, v * 0.75, 'triangle', f * 0.75); this.hit(f * 2.4, 0.035, v * 0.3, 'square', f * 2); this.swish(1700, 900, 0.04, v * 0.6) }
  }
  crumple() { this.swish(2600, 700, 0.22, 1.2, 0.8); for (let i = 0; i < 10; i++) this.tick(900 + Math.random() * 1900, 0.14, 0.02 + i * 0.028) }
  /** Off it goes, grumbling. */
  moth(nth: number) { for (let i = 0; i < 10; i++) this.swish(900 - i * 25, 420, 0.05, 0.5 * (1 - i / 13), 1.4, 0.04 + i * 0.055); this.hit(520 + nth * 90, 0.12, 0.2, 'square', 660 + nth * 90); this.hit(480 + nth * 90, 0.2, 0.16, 'square', 330 + nth * 60, 0.13) }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => { this.hit(f, 0.34, 0.17, 'triangle', f, i * 0.09); this.hit(f / 2, 0.3, 0.1, 'sine', f / 2, i * 0.09) }) }
  star(nth: number) { const f = [784, 988, 1319][nth]!; this.hit(f, 0.4, 0.2, 'triangle'); this.hit(f * 2, 0.3, 0.07); this.tick(2400, 0.08) }
  lose() { [392, 349, 294].forEach((f, i) => this.hit(f, 0.3, 0.2, 'triangle', f * 0.94, i * 0.2)) }
}
