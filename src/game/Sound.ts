import type { Happening, Material, Spill, Surface } from '../sim/Happening.ts'

const KEY = 'nudge:muted'
const LOUD = 1
const VOICES = 24
export function readMuted() { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function saveMuted(muted: boolean) { try { localStorage.setItem(KEY, muted ? '1' : '0') } catch { /* Storage may be disabled. */ } }

export interface Room { /** 0-1 */ purr: number; /** fastest rolling thing near the cat, 0-1 */ roll: number; /** 0 indoors upstairs … 1 right by a window */ outside: number }

const between = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))

/** Each thing's own ring: [frequency, level, seconds]. Paper and soft things don't ring. */
const RING: Record<Material, [number, number, number][]> = {
  glass: [[2150, 1, 0.4], [3480, 0.6, 0.28], [5400, 0.3, 0.16]],
  china: [[1320, 1, 0.18], [2870, 0.7, 0.12], [4250, 0.3, 0.07]],
  pot: [[330, 1, 0.12], [760, 0.6, 0.08], [1340, 0.3, 0.05]],
  metal: [[880, 1, 0.7], [2360, 0.6, 0.5], [3930, 0.3, 0.3]],
  wood: [[250, 1, 0.09], [640, 0.6, 0.06], [1150, 0.3, 0.04]],
  book: [[120, 1, 0.1], [210, 0.6, 0.07]],
  rubber: [[190, 1, 0.14], [390, 0.3, 0.08]],
  paper: [], soft: [], squeak: [],
}
/** Hard floors and tops answer back with their own click and knock. Rugs and cushions don't. */
const FLOOR: Record<Surface, { click: number; knock: number; ring: number; soft?: true }> = {
  wood: { click: 2200, knock: 190, ring: 0.07 },
  tile: { click: 4200, knock: 620, ring: 0.06 },
  stone: { click: 3400, knock: 420, ring: 0.04 },
  metal: { click: 3800, knock: 1240, ring: 0.35 },
  china: { click: 4000, knock: 1720, ring: 0.18 },
  rug: { click: 0, knock: 110, ring: 0.09, soft: true },
  cushion: { click: 0, knock: 75, ring: 0.14, soft: true },
}

/** A one-shot's way out. It unplugs itself when its last source finishes. */
interface Voice { in: GainNode; pan: StereoPannerNode; left: number }
interface Tone { to?: number; attack?: number; type?: OscillatorType }
interface Hiss { type?: BiquadFilterType; q?: number; to?: number; attack?: number }

/** Paws, crockery, the cat and the house, all synthesised. There are no recordings to download. */
export class Sound {
  readonly ctx: BaseAudioContext
  private master: GainNode
  private bed: GainNode
  private white: AudioBuffer
  private purr: GainNode
  private roll: { filter: BiquadFilterNode; gain: GainNode }
  private birds: GainNode
  private outside = 0
  private voices = 0
  private nextBird: number
  private nextClock: number

  /** Create this inside the first press: iOS only lets sound start from a touch. */
  constructor(muted = false, ctx: BaseAudioContext = new AudioContext()) {
    this.ctx = ctx
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : LOUD
    // Catches the moment when a whole shelf of glass lands at once.
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8; limit.attack.value = 0.002
    this.master.connect(limit).connect(ctx.destination)
    // Only the background fades in. The tap that created this must be heard at once.
    this.bed = ctx.createGain(); this.bed.gain.value = 0; this.bed.connect(this.master)
    this.bed.gain.setTargetAtTime(1, ctx.currentTime, 0.8)
    this.birds = ctx.createGain(); this.birds.gain.value = 0; this.birds.connect(this.bed)
    this.white = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const data = this.white.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const pink = this.pinkNoise()
    this.layer(pink, 'lowpass', 240, 0.5).gain.gain.value = 0.005
    this.roll = this.layer(pink, 'lowpass', 200, 1.2)
    this.purr = this.purrLoop(pink)
    this.nextBird = ctx.currentTime + 2
    this.nextClock = ctx.currentTime + between(3, 8)
  }

  private layer(buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number) {
    const { ctx } = this, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = buffer; source.loop = true
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.bed)
    source.start(0, Math.random() * 4)
    return { filter, gain }
  }
  /** Noise and a low hum, fluttering 25 times a second and breathing in and out every 1.6 s. */
  private purrLoop(pink: AudioBuffer) {
    const { ctx } = this, noise = ctx.createBufferSource(), low = ctx.createBiquadFilter(), hum = ctx.createOscillator(), humLevel = ctx.createGain()
    const flutter = ctx.createGain(), breath = ctx.createGain(), out = ctx.createGain()
    noise.buffer = pink; noise.loop = true; low.type = 'lowpass'; low.frequency.value = 520
    hum.type = 'triangle'; hum.frequency.value = 75; humLevel.gain.value = 0.3
    noise.connect(low).connect(flutter); hum.connect(humLevel).connect(flutter)
    flutter.gain.value = 0.5; breath.gain.value = 0.7; out.gain.value = 0
    flutter.connect(breath).connect(out).connect(this.bed)
    const lfo = (frequency: number, depth: number, ...to: AudioParam[]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain()
      osc.frequency.value = frequency; gain.gain.value = depth; osc.connect(gain)
      for (const param of to) gain.connect(param)
      osc.start()
      return gain
    }
    const beat = ctx.createOscillator(), depth = ctx.createGain()
    beat.frequency.value = 25; depth.gain.value = 0.5; beat.connect(depth).connect(flutter.gain)
    lfo(1 / 1.6, 0.3, breath.gain)
    lfo(1 / 1.6, 2.5, beat.frequency)
    noise.start(); hum.start(); beat.start()
    return out
  }
  /** Paul Kellet's pink noise filter. */
  private pinkNoise() {
    const { ctx } = this, buffer = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate), data = buffer.getChannelData(0)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < data.length; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
      b6 = w * 0.115926
    }
    // Blend the end into the start, so the loop has no click.
    const fade = Math.floor(ctx.sampleRate / 4)
    for (let i = 0; i < fade; i++) data[data.length - fade + i]! += (data[i]! - data[data.length - fade + i]!) * (i / fade)
    return buffer
  }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : LOUD, this.ctx.currentTime, 0.05) }
  /** Stops the clock too, so nothing piles up while the tab is hidden or the game is paused. */
  setActive(active: boolean) {
    if (!(this.ctx instanceof AudioContext)) return
    void (active ? this.ctx.resume() : this.ctx.suspend()).catch(() => {})
  }

  /** `near` is 0 (far) to 1 (at the cat); `pan` is -1 to 1. */
  hear(event: Happening, near: number, pan: number) {
    const loud = 0.12 + 0.88 * clamp(near) ** 1.5, t = this.ctx.currentTime + 0.005
    const voice = (level = 1) => this.voice(level * loud, pan)
    switch (event.type) {
      case 'tap': if (this.voices < VOICES) this.tap(voice(2.4), t, event.material); break
      case 'hit': {
        const force = clamp(event.speed / 3.5), level = (0.15 + 0.85 * force) / (1 + 0.25 * event.mass)
        // Shards arrive by the dozen: skip the faint ones, and any beyond what the ear can pick apart.
        if (event.speed < 0.15 || level * loud < 0.04 || this.voices >= VOICES) break
        this.hit(voice(1.8 * level / (1 + 0.08 * this.voices)), t + Math.random() * 0.012, event.material, event.surface, force, event.mass)
        break
      }
      case 'break': this.smash(voice(1.9), t, event.material, event.mass); break
      case 'spill': this.spill(voice(0.7 + 0.3 * clamp(event.size)), t, event.spill); break
      case 'meow': this.meow(voice(), t); break
      case 'wake': this.chirrup(voice(0.7), t); break
      case 'sleep': {
        const v = voice(0.45)
        this.hiss(v, t, 1.3, 1.1, 850, { to: 320, q: 0.9, attack: 0.4 })
        this.tone(v, t + 0.15, 230 * between(0.92, 1.08), 0.9, 0.09, { to: 170, attack: 0.3 })
        break
      }
      case 'jump': this.hiss(voice(), t, 0.24, 0.55, between(380, 480), { to: 1400, q: 1.1, attack: 0.09 }); break
      case 'land': this.land(voice(event.heavy ? 1.3 : 2), t, event.surface, event.heavy); break
      case 'fill': this.fill(voice(), t); break
      case 'bite': {
        const v = voice()
        for (let i = 0; i < 6; i++) this.hiss(v, t + i * 0.014 + between(0, 0.008), 0.022, between(0.3, 0.7), between(1500, 3800), { q: 1.8 })
        break
      }
      case 'tidy': {
        const v = voice(), note = 660 * [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][Math.floor(Math.random() * 5)]!
        for (const [delay, f, level] of [[0, note, 0.16], [0, note * 2.01, 0.05], [0.09, note * 1.5, 0.11]] as const) this.tone(v, t + delay, f, 0.7, level)
        break
      }
    }
  }

  /** A paw touching the floor. */
  step(surface: Surface, weight: number) {
    const v = this.voice(1 + clamp(weight), between(-0.15, 0.15)), t = this.ctx.currentTime + 0.005, floor = FLOOR[surface]
    this.hiss(v, t, 0.06, 0.5, floor.soft ? between(260, 360) : between(600, 850), { type: 'lowpass', attack: 0.006 })
    if (!floor.soft) this.hiss(v, t, 0.012, 0.06, floor.click * between(0.8, 1.2), { q: 2 })
  }

  update(room: Room) {
    const t = this.ctx.currentTime, roll = clamp(room.roll)
    this.outside = clamp(room.outside)
    this.purr.gain.setTargetAtTime(0.4 * clamp(room.purr), t, 0.4)
    // The wobble makes it sound like something going round, not wind.
    this.roll.gain.gain.setTargetAtTime(roll * between(0.22, 0.36), t, 0.07)
    this.roll.filter.frequency.setTargetAtTime(140 + 420 * roll, t, 0.1)
    this.birds.gain.setTargetAtTime(this.outside, t, 0.6)
    if (t > this.nextBird) {
      if (this.outside > 0.05) this.bird(t + 0.05)
      this.nextBird = t + between(2, 8)
    }
    if (t > this.nextClock) {
      const v = this.voice(1, -0.5, this.bed), ticks = Math.floor(between(5, 11))
      for (let i = 0; i < ticks; i++) this.hiss(v, t + 0.05 + i, 0.025, i % 2 ? 0.1 : 0.14, i % 2 ? 1900 : 2500, { q: 9 })
      this.nextClock = t + ticks + between(12, 30)
    }
  }

  private voice(level: number, pan: number, to: AudioNode = this.master): Voice {
    const gain = this.ctx.createGain(), panner = this.ctx.createStereoPanner()
    gain.gain.value = level; panner.pan.value = clamp(pan, -1, 1)
    gain.connect(panner).connect(to)
    this.voices++
    return { in: gain, pan: panner, left: 0 }
  }
  private play(v: Voice, source: AudioScheduledSourceNode, nodes: AudioNode[], t: number, length: number, offset?: number) {
    v.left++
    source.onended = () => {
      source.disconnect()
      for (const node of nodes) node.disconnect()
      if (--v.left) return
      v.in.disconnect(); v.pan.disconnect(); this.voices--
    }
    if (source instanceof AudioBufferSourceNode) source.start(t, offset); else source.start(t)
    source.stop(t + length + 0.01)
  }
  /** A quick rise, then a natural dying away. */
  private envelope(t: number, length: number, level: number, attack: number) {
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + attack); gain.gain.exponentialRampToValueAtTime(level * 0.002, t + length)
    return gain
  }
  private tone(v: Voice, t: number, frequency: number, length: number, level: number, { to, attack = 0.003, type = 'sine' }: Tone = {}) {
    const osc = this.ctx.createOscillator(), gain = this.envelope(t, length, level, attack)
    osc.type = type; osc.frequency.setValueAtTime(frequency, t)
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length)
    osc.connect(gain).connect(v.in)
    this.play(v, osc, [gain], t, length)
  }
  private hiss(v: Voice, t: number, length: number, level: number, frequency: number, { type = 'bandpass', q = 0.7, to, attack = 0.002 }: Hiss = {}) {
    const source = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.envelope(t, length, level, attack)
    source.buffer = this.white; filter.type = type; filter.Q.value = q; filter.frequency.setValueAtTime(frequency, t)
    if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length)
    source.connect(filter).connect(gain).connect(v.in)
    this.play(v, source, [filter, gain], t, length, Math.random() * (this.white.duration - length - 0.1))
  }

  /** `bright` 0-1 brings out the upper partials. */
  private ring(v: Voice, t: number, material: Material, level: number, bright: number, pitch: number) {
    if (material === 'squeak') return this.squeak(v, t, level * 1.6, pitch)
    RING[material].forEach(([f, amp, length], i) => this.tone(v, t, f * pitch * between(0.985, 1.015), length * between(0.8, 1.2), level * amp * (i ? 0.3 + 0.7 * bright : 1)))
  }
  private squeak(v: Voice, t: number, level: number, pitch: number) {
    const f = 950 * pitch * between(0.9, 1.1)
    this.tone(v, t, f, 0.09, level * 0.6, { to: f * 1.9, attack: 0.025, type: 'triangle' })
    this.tone(v, t + 0.09, f * 1.8, 0.14, level * 0.45, { to: f * 1.2, attack: 0.02, type: 'triangle' })
  }
  private tap(v: Voice, t: number, material: Material) {
    this.hiss(v, t, 0.07, 0.7, between(450, 650), { type: 'lowpass', attack: 0.006 })
    this.ring(v, t + 0.012, material, 0.14, 0.3, 1)
    if (material === 'book') this.tone(v, t + 0.012, 120, 0.12, 0.35, { to: 80 })
    if (material === 'paper') this.hiss(v, t + 0.012, 0.09, 0.2, 3200)
    if (material === 'soft') this.hiss(v, t + 0.012, 0.11, 0.4, 300, { type: 'lowpass', attack: 0.015 })
  }
  private hit(v: Voice, t: number, material: Material, surface: Surface, force: number, mass: number) {
    const floor = FLOOR[surface], pitch = clamp(1.18 - 0.18 * Math.sqrt(mass), 0.65, 1.2) * between(0.93, 1.07)
    // The body of the blow: deeper the heavier the thing.
    this.tone(v, t, floor.knock * pitch * between(0.9, 1.1), floor.ring, floor.soft ? 0.5 : 0.28, { to: floor.soft || floor.knock < 300 ? floor.knock * 0.6 : undefined })
    this.hiss(v, t, floor.soft ? 0.12 : 0.05, floor.soft ? 0.8 : 0.3, floor.soft ? 220 + 250 * force : 700 + 2500 * force, { type: 'lowpass', attack: floor.soft ? 0.008 : 0.002 })
    if (floor.soft) return
    this.hiss(v, t, 0.018, 0.15 + 0.3 * force, floor.click * between(0.85, 1.15), { q: 1.4 })
    if (material === 'paper' || material === 'soft') this.hiss(v, t, 0.1, 0.25, material === 'paper' ? 2600 : 400)
    else this.ring(v, t, material, 0.24, force, pitch)
  }

  /** The star of the game: a bright crash, then the pieces settling. */
  private smash(v: Voice, t: number, material: Material, mass: number) {
    const pitch = clamp(1.12 - 0.12 * mass, 0.75, 1.15)
    if (material === 'glass') {
      this.hiss(v, t, 0.14, 0.6, 4200 * pitch, { q: 0.6 })
      this.hiss(v, t, 0.07, 0.4, 1500, { q: 0.8 })
      for (let i = 0; i < 24; i++) {
        const late = i < 6 ? 0 : Math.random() ** 1.6 * 0.52
        this.tone(v, t + late + between(0, 0.02), between(2100, 6800) * pitch, between(0.05, 0.2), between(0.04, 0.13) * (1 - late))
      }
    } else if (material === 'china') {
      this.hiss(v, t, 0.1, 0.8, 2100 * pitch, { q: 0.8 })
      this.tone(v, t, 320 * pitch, 0.09, 0.3, { to: 180 })
      for (let i = 0; i < 16; i++) {
        const late = i < 4 ? 0 : Math.random() ** 1.5 * 0.42, f = between(900, 3100) * pitch
        this.tone(v, t + late, f, between(0.03, 0.1), between(0.07, 0.17) * (1 - late))
        if (i % 3 === 0) this.hiss(v, t + late, 0.022, 0.4 * (1 - late), f, { q: 2.5 })
      }
    } else {
      // A terracotta pot, and anything else: a dull crack and a crumble.
      this.tone(v, t, 150 * pitch, 0.2, 0.55, { to: 60 })
      this.hiss(v, t, 0.09, 1.2, 850 * pitch, { q: 1.1 })
      for (let i = 0; i < 22; i++) {
        const late = Math.random() ** 1.4 * 0.45
        this.hiss(v, t + 0.02 + late, between(0.02, 0.06), between(0.3, 0.8) * (1 - late), between(350, 1600) * pitch, { q: 2 })
      }
    }
  }

  private spill(v: Voice, t: number, spill: Spill) {
    if (spill === 'soil') {
      for (let i = 0; i < 30; i++) this.hiss(v, t + Math.random() ** 1.3 * 0.45, between(0.025, 0.06), between(0.25, 0.7), between(350, 1100), { type: 'lowpass', attack: 0.004 })
    } else if (spill === 'cereal') {
      for (let i = 0; i < 60; i++) this.hiss(v, t + Math.random() ** 1.4 * 0.7, between(0.008, 0.02), between(0.3, 0.9), between(2000, 5200), { q: 3 })
    } else {
      this.hiss(v, t, 0.3, 0.7, between(1700, 2200), { to: 550, attack: 0.012 })
      this.hiss(v, t, 0.12, 0.4, 500, { type: 'lowpass' })
      const drips = Math.floor(between(4, 8))
      for (let i = 0; i < drips; i++) {
        const f = between(500, 1100)
        this.tone(v, t + 0.18 + i * between(0.08, 0.14), f, 0.05, between(0.08, 0.2), { to: f * 1.9 })
      }
    }
  }
  private fill(v: Voice, t: number) {
    for (let i = 0; i < 55; i++) {
      const at = t + (i + Math.random()) * 0.021
      this.hiss(v, at, between(0.012, 0.028), between(0.35, 0.9), between(1400, 3800), { q: 2.5 })
      if (i % 4 === 0) this.tone(v, at, between(1500, 2400), between(0.06, 0.12), between(0.03, 0.09))
    }
  }
  private land(v: Voice, t: number, surface: Surface, heavy: boolean) {
    const floor = FLOOR[surface]
    if (heavy) {
      this.tone(v, t, between(105, 125), 0.26, 0.6, { to: 50, attack: 0.008 })
      this.hiss(v, t, 0.18, 0.8, floor.soft ? 300 : 650, { type: 'lowpass', attack: 0.006 })
    } else {
      for (const [i, at] of [t, t + between(0.04, 0.065)].entries()) this.hiss(v, at, 0.08, i ? 0.55 : 0.7, floor.soft ? 330 : between(550, 750), { type: 'lowpass', attack: 0.006 })
    }
    if (!floor.soft) this.tone(v, t, floor.knock, floor.ring, heavy ? 0.15 : 0.07)
  }

  /** A buzzy voice box heard through a moving mouth: parallel formant filters, each a list of [time 0-1, Hz]. */
  private vocal(v: Voice, t: number, length: number, pitch: [number, number][], formants: { level: number; q: number; path: [number, number][] }[], shape: [number, number][], trill = 0) {
    const { ctx } = this, osc = ctx.createOscillator(), breath = ctx.createBufferSource(), breathLevel = ctx.createGain(), mouth = ctx.createGain()
    const wobble = ctx.createOscillator(), depth = ctx.createGain()
    const follow = (param: AudioParam, path: [number, number][]) => path.forEach(([at, value], i) => i ? param.linearRampToValueAtTime(value, t + at * length) : param.setValueAtTime(value, t))
    osc.type = 'sawtooth'; follow(osc.frequency, pitch)
    // Vibrato for a meow; a fast, deep flutter for the rolled "rr" of a chirrup.
    wobble.frequency.value = trill || between(5, 7.5)
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(pitch[0]![1] * (trill ? 0.09 : 0.03), t + length * (trill ? 0.1 : 0.6))
    wobble.connect(depth).connect(osc.frequency)
    breath.buffer = this.white; breathLevel.gain.value = 0.09; breath.connect(breathLevel)
    mouth.gain.setValueAtTime(0, t); follow(mouth.gain, shape); mouth.connect(v.in)
    const filters = formants.map(({ level, q, path }) => {
      const filter = ctx.createBiquadFilter(), gain = ctx.createGain()
      filter.type = 'bandpass'; filter.Q.value = q; follow(filter.frequency, path); gain.gain.value = level
      osc.connect(filter); breathLevel.connect(filter); filter.connect(gain).connect(mouth)
      return [filter, gain]
    })
    this.play(v, osc, [...filters.flat(), mouth, depth], t, length)
    this.play(v, wobble, [], t, length)
    this.play(v, breath, [breathLevel], t, length, Math.random())
  }
  /** "m-ee-ow": lips closed, then wide and bright, then round and falling. No two alike. */
  private meow(v: Voice, t: number) {
    const length = between(0.55, 0.88), p = between(0.9, 1.12), peak = between(0.34, 0.48), ee = between(0.9, 1.12), ow = between(0.9, 1.1)
    this.vocal(v, t, length, [[0, 450 * p], [peak, 700 * p * between(0.94, 1.07)], [0.7, 590 * p], [1, 380 * p * between(0.9, 1.08)]], [
      { level: 1.1, q: 2, path: [[0, 350], [0.12, 380], [0.3, 560 * ee], [0.68, 1150 * ow], [1, 650 * ow]] },
      { level: 1.1, q: 6, path: [[0, 1100], [0.12, 1300], [0.3, 2600 * ee], [0.48, 2350 * ee], [0.72, 1550 * ow], [1, 1000 * ow]] },
      { level: 0.5, q: 7, path: [[0, 2600], [0.3, 3700 * ee], [1, 2800] ] },
    ], [[0, 0], [0.05, 0.14], [0.13, 0.18], [peak, 0.65], [0.7, 0.95], [0.86, 0.55], [1, 0]])
  }
  /** "mrrp?" */
  private chirrup(v: Voice, t: number) {
    const p = between(0.9, 1.12)
    this.vocal(v, t, between(0.24, 0.32), [[0, 380 * p], [0.45, 500 * p], [1, 820 * p]], [
      { level: 1.2, q: 3.5, path: [[0, 380], [1, 700]] },
      { level: 0.8, q: 6, path: [[0, 1100], [1, 2100]] },
    ], [[0, 0], [0.15, 0.4], [0.75, 0.55], [1, 0]], between(24, 30))
  }

  /** A few soft notes from the garden, through the glass. */
  private bird(t: number) {
    const v = this.voice(0.6, between(-0.8, 0.8), this.birds), count = Math.floor(between(2, 6)), f = between(2600, 4200)
    let at = t
    for (let i = 0; i < count; i++) {
      const length = between(0.05, 0.16), from = f * between(0.85, 1.2)
      this.tone(v, at, from, length, between(0.04, 0.09), { to: from * between(0.75, 1.3), attack: 0.015 })
      at += length + between(0.02, 0.1)
    }
  }
  dispose() { if (this.ctx instanceof AudioContext) void this.ctx.close() }
}
