export type SoundName =
  | 'ping'
  | 'cannon'
  | 'splash'
  | 'explosion'
  | 'sink'
  | 'click'
  | 'rotate'
  | 'ready'
  | 'victory'
  | 'defeat'
  | 'emote'

interface ToneOptions {
  type?: OscillatorType
  freq: number
  freqEnd?: number
  start: number
  duration: number
  gain: number
  attack?: number
}

interface NoiseOptions {
  start: number
  duration: number
  gain: number
  filter?: BiquadFilterType
  freq: number
  freqEnd?: number
  q?: number
  attack?: number
}

class SoundEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private muted = false
  private lastPlayed: { name: SoundName | null; at: number } = { name: null, at: 0 }

  setMuted(muted: boolean): void {
    this.muted = muted
  }

  isMuted(): boolean {
    return this.muted
  }

  play(name: SoundName): void {
    if (this.muted) return
    const ctx = this.getContext()
    if (!ctx || !this.master) return

    // Guards against the same cue being fired twice in one frame (React effects, retries).
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (this.lastPlayed.name === name && now - this.lastPlayed.at < 90) return
    this.lastPlayed = { name, at: now }

    const t = ctx.currentTime + 0.01

    switch (name) {
      case 'ping':
        this.tone(ctx, { freq: 1320, freqEnd: 1120, start: t, duration: 0.5, gain: 0.1 })
        this.tone(ctx, { freq: 1320, freqEnd: 1120, start: t + 0.24, duration: 0.45, gain: 0.035 })
        break
      case 'cannon':
        this.noise(ctx, { start: t, duration: 0.3, gain: 0.32, freq: 1100, freqEnd: 180 })
        this.tone(ctx, { type: 'sine', freq: 150, freqEnd: 42, start: t, duration: 0.34, gain: 0.3 })
        break
      case 'splash':
        this.noise(ctx, {
          start: t,
          duration: 0.38,
          gain: 0.16,
          filter: 'bandpass',
          freq: 1500,
          freqEnd: 380,
          q: 1.4,
        })
        this.tone(ctx, { type: 'sine', freq: 540, freqEnd: 280, start: t + 0.02, duration: 0.09, gain: 0.05 })
        break
      case 'explosion':
        this.noise(ctx, { start: t, duration: 0.55, gain: 0.4, freq: 1800, freqEnd: 110 })
        this.tone(ctx, { type: 'sine', freq: 130, freqEnd: 30, start: t, duration: 0.5, gain: 0.42 })
        this.noise(ctx, { start: t + 0.05, duration: 0.18, gain: 0.12, filter: 'highpass', freq: 2200 })
        break
      case 'sink':
        // Descending klaxon, three pulses
        for (let i = 0; i < 3; i += 1) {
          const start = t + i * 0.24
          this.tone(ctx, { type: 'triangle', freq: 390, freqEnd: 210, start, duration: 0.22, gain: 0.11 })
          this.tone(ctx, { type: 'sine', freq: 195, freqEnd: 105, start, duration: 0.22, gain: 0.07 })
        }
        this.noise(ctx, { start: t, duration: 0.75, gain: 0.18, freq: 520, freqEnd: 70 })
        break
      case 'click':
        this.tone(ctx, { type: 'square', freq: 720, freqEnd: 600, start: t, duration: 0.045, gain: 0.035 })
        break
      case 'rotate':
        this.tone(ctx, { type: 'square', freq: 520, freqEnd: 700, start: t, duration: 0.06, gain: 0.04 })
        break
      case 'ready':
        this.tone(ctx, { type: 'triangle', freq: 660, start: t, duration: 0.12, gain: 0.08 })
        this.tone(ctx, { type: 'triangle', freq: 880, start: t + 0.1, duration: 0.2, gain: 0.08 })
        break
      case 'victory':
        ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
          this.tone(ctx, {
            type: 'triangle',
            freq,
            start: t + index * 0.12,
            duration: index === 3 ? 0.7 : 0.24,
            gain: 0.11,
          })
        })
        break
      case 'defeat':
        ;[392, 329.63, 261.63, 196].forEach((freq, index) => {
          const start = t + index * 0.17
          this.tone(ctx, { type: 'sawtooth', freq, freqEnd: freq * 0.94, start, duration: 0.3, gain: 0.045 })
          this.tone(ctx, { type: 'sine', freq: freq / 2, start, duration: 0.34, gain: 0.09 })
        })
        break
      case 'emote':
        this.tone(ctx, { type: 'triangle', freq: 880, start: t, duration: 0.07, gain: 0.06 })
        this.tone(ctx, { type: 'triangle', freq: 1174.66, start: t + 0.08, duration: 0.12, gain: 0.06 })
        break
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      try {
        this.ctx = new Ctor()
      } catch {
        return null
      }
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.85
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined)
    }
    return this.ctx
  }

  private getNoise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 1.2)
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
      this.noiseBuffer = buffer
    }
    return this.noiseBuffer
  }

  private tone(ctx: AudioContext, options: ToneOptions): void {
    if (!this.master) return
    const { type = 'sine', freq, freqEnd, start, duration, gain, attack = 0.006 } = options
    const osc = ctx.createOscillator()
    const envelope = ctx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    if (freqEnd && freqEnd > 0) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, start + duration)
    }

    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)

    osc.connect(envelope)
    envelope.connect(this.master)
    osc.start(start)
    osc.stop(start + duration + 0.03)
  }

  private noise(ctx: AudioContext, options: NoiseOptions): void {
    if (!this.master) return
    const {
      start,
      duration,
      gain,
      filter = 'lowpass',
      freq,
      freqEnd,
      q = 0.8,
      attack = 0.008,
    } = options

    const source = ctx.createBufferSource()
    source.buffer = this.getNoise(ctx)

    const biquad = ctx.createBiquadFilter()
    biquad.type = filter
    biquad.Q.value = q
    biquad.frequency.setValueAtTime(freq, start)
    if (freqEnd && freqEnd > 0) {
      biquad.frequency.exponentialRampToValueAtTime(freqEnd, start + duration)
    }

    const envelope = ctx.createGain()
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)

    source.connect(biquad)
    biquad.connect(envelope)
    envelope.connect(this.master)

    source.start(start)
    source.stop(start + duration + 0.03)
  }
}

export const soundEngine = new SoundEngine()
