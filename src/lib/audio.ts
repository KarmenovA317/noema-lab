/**
 * Generative UI sound engine on pure Web Audio API — no audio files.
 * Off by default; AudioContext is only created after an explicit user gesture.
 */
type Ctx = AudioContext

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16]

class Synth {
  ctx: Ctx | null = null
  master: GainNode | null = null
  fxBus: GainNode | null = null
  analyser: AnalyserNode | null = null
  private ambient: { stop: () => void } | null = null
  private bellTimer: number | null = null
  enabled = false
  private lastTick = 0

  private ensure() {
    if (this.ctx) return this.ctx
    const AC: typeof AudioContext =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC()
    const master = ctx.createGain()
    master.gain.value = 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 3
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 64
    analyser.smoothingTimeConstant = 0.82
    const fx = ctx.createGain()
    fx.gain.value = 0.9
    fx.connect(master)
    master.connect(comp)
    comp.connect(analyser)
    analyser.connect(ctx.destination)
    this.ctx = ctx
    this.master = master
    this.fxBus = fx
    this.analyser = analyser
    return ctx
  }

  async enable() {
    const ctx = this.ensure()
    if (ctx.state === 'suspended') await ctx.resume()
    this.enabled = true
    const now = ctx.currentTime
    this.master!.gain.cancelScheduledValues(now)
    this.master!.gain.setTargetAtTime(0.9, now, 0.25)
    this.startAmbient()
    this.toggle(true)
  }

  disable() {
    if (!this.ctx || !this.master) {
      this.enabled = false
      return
    }
    this.toggle(false)
    const now = this.ctx.currentTime
    this.master.gain.setTargetAtTime(0, now + 0.08, 0.18)
    this.enabled = false
    window.setTimeout(() => {
      if (!this.enabled) {
        this.ambient?.stop()
        this.ambient = null
        if (this.bellTimer) window.clearTimeout(this.bellTimer)
        this.bellTimer = null
        this.ctx?.suspend()
      }
    }, 900)
  }

  /** soft generative drone: detuned oscillators + filtered noise, LFO on cutoff */
  private startAmbient() {
    if (this.ambient || !this.ctx || !this.master) return
    const ctx = this.ctx
    const out = ctx.createGain()
    out.gain.value = 0
    out.gain.setTargetAtTime(0.055, ctx.currentTime, 2.5)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 520
    filter.Q.value = 0.6
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.045
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 260
    lfo.connect(lfoGain).connect(filter.frequency)
    const freqs = [55, 82.41, 110.4, 164.8]
    const oscs = freqs.map((f, i) => {
      const o = ctx.createOscillator()
      o.type = i % 2 ? 'sine' : 'triangle'
      o.frequency.value = f
      o.detune.value = (i - 1.5) * 6
      const g = ctx.createGain()
      g.gain.value = i === 0 ? 0.5 : 0.22
      o.connect(g).connect(filter)
      o.start()
      return o
    })
    // pink-ish noise bed
    const len = ctx.sampleRate * 2
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    let b0 = 0
    for (let i = 0; i < len; i++) {
      b0 = 0.985 * b0 + 0.015 * (Math.random() * 2 - 1)
      d[i] = b0 * 3
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    noise.loop = true
    const ng = ctx.createGain()
    ng.gain.value = 0.25
    noise.connect(ng).connect(filter)
    noise.start()
    filter.connect(out).connect(this.master)
    lfo.start()
    this.ambient = {
      stop: () => {
        try {
          oscs.forEach((o) => o.stop())
          noise.stop()
          lfo.stop()
        } catch {
          /* already stopped */
        }
        out.disconnect()
      },
    }
    const bell = () => {
      if (!this.enabled) return
      const note = 220 * Math.pow(2, PENTA[Math.floor(Math.random() * PENTA.length)] / 12) * (Math.random() > 0.5 ? 2 : 1)
      this.tone(note, 2.8, 0.035, 'sine', 0.01)
      this.bellTimer = window.setTimeout(bell, 2600 + Math.random() * 4200)
    }
    this.bellTimer = window.setTimeout(bell, 1800)
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', attack = 0.004, endFreq?: number) {
    if (!this.enabled || !this.ctx || !this.fxBus) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur * 0.8)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.fxBus)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  click() {
    this.tone(1320, 0.09, 0.06, 'sine', 0.002, 660)
  }
  tick() {
    const now = performance.now()
    if (now - this.lastTick < 45) return
    this.lastTick = now
    this.tone(2400 + Math.random() * 400, 0.035, 0.018, 'square', 0.001)
  }
  toggle(on: boolean) {
    if (!this.ctx) return
    const was = this.enabled
    this.enabled = true
    this.tone(on ? 520 : 780, 0.12, 0.05, 'triangle')
    window.setTimeout(() => this.tone(on ? 780 : 520, 0.16, 0.05, 'triangle'), 70)
    this.enabled = was || on
  }
  success() {
    ;[0, 4, 7, 12].forEach((s, i) => window.setTimeout(() => this.tone(440 * Math.pow(2, s / 12), 0.5, 0.045, 'sine'), i * 70))
  }
  error() {
    this.tone(180, 0.22, 0.06, 'sawtooth', 0.004, 110)
  }
  whoosh() {
    this.tone(200, 0.4, 0.04, 'sine', 0.05, 900)
  }
  /** public note for data sonification */
  note(freq: number, dur = 0.16, vol = 0.05) {
    this.tone(freq, dur, vol, 'triangle', 0.005)
  }
  blip(i = 0) {
    this.tone(660 * Math.pow(2, PENTA[i % PENTA.length] / 12), 0.12, 0.03, 'sine')
  }
}

export const sfx = new Synth()
