// Tiny Web Audio synth — every sound is generated on the fly, no audio files.
export class AudioKit {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.55;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  tone(freq, dur = 0.12, { type = 'sine', gain = 0.2, when = 0, slideTo = null, attack = 0.008, release = 0.08 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + release);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + release + 0.05);
  }

  noise(dur = 0.25, { gain = 0.2, freq = 1200, q = 0.8, when = 0, type = 'bandpass', slideTo = null } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * (dur + 0.05)));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // ── game sounds ─────────────────────────────────────
  uiClick() {
    this.tone(880, 0.035, { type: 'triangle', gain: 0.12 });
  }
  keyPress() {
    this.tone(660, 0.04, { type: 'square', gain: 0.07 });
    this.tone(1320, 0.025, { type: 'sine', gain: 0.06 });
  }
  hoverTick() {
    this.tone(1200, 0.02, { type: 'sine', gain: 0.035 });
  }
  deny() {
    this.tone(160, 0.14, { type: 'sawtooth', gain: 0.16, slideTo: 110 });
    this.tone(130, 0.18, { type: 'square', gain: 0.08, when: 0.1 });
  }
  wrongCode() {
    this.deny();
    this.noise(0.18, { gain: 0.1, freq: 500, q: 0.6 });
  }
  unlock() {
    const seq = [523.25, 659.25, 783.99, 1046.5];
    seq.forEach((f, i) => {
      this.tone(f, 0.14, { type: 'triangle', gain: 0.2, when: i * 0.085 });
      this.tone(f * 2, 0.1, { type: 'sine', gain: 0.07, when: i * 0.085 });
    });
    this.noise(0.25, { gain: 0.12, freq: 3200, q: 1.2, when: 0.02 });
  }
  latch() {
    this.noise(0.06, { gain: 0.22, freq: 2200, q: 2 });
    this.tone(240, 0.05, { type: 'square', gain: 0.12 });
  }
  drawerSlide() {
    this.noise(0.5, { gain: 0.23, freq: 420, q: 0.7, type: 'lowpass', slideTo: 900 });
    this.tone(95, 0.16, { type: 'sine', gain: 0.22, when: 0.42 });
  }
  doorCreak() {
    if (!this.ctx) return;
    // creaky sweep
    this.tone(82, 0.7, { type: 'sawtooth', gain: 0.1, slideTo: 128 });
    this.tone(164, 0.7, { type: 'triangle', gain: 0.05, slideTo: 250 });
    this.noise(0.75, { gain: 0.07, freq: 700, q: 3, slideTo: 1300 });
    this.tone(70, 0.2, { type: 'sine', gain: 0.26, when: 0.62 });
  }
  pick() {
    this.tone(740, 0.07, { type: 'triangle', gain: 0.16, slideTo: 1180 });
    this.tone(1480, 0.08, { type: 'sine', gain: 0.08, when: 0.05 });
  }
  uvOn() {
    // electrical hum + shimmering rise
    this.tone(110, 0.7, { type: 'sawtooth', gain: 0.06 });
    this.tone(220, 0.7, { type: 'sine', gain: 0.04 });
    for (let i = 0; i < 6; i++) {
      this.tone(880 + i * 220, 0.35, { type: 'sine', gain: 0.06, when: 0.12 + i * 0.07 });
    }
    this.noise(0.5, { gain: 0.06, freq: 5000, q: 1.5 });
  }
  sealBreak() {
    this.noise(0.6, { gain: 0.22, freq: 1600, q: 0.8, slideTo: 200 });
    this.tone(440, 0.5, { type: 'sine', gain: 0.14, slideTo: 1100 });
    this.tone(660, 0.45, { type: 'triangle', gain: 0.1, when: 0.08, slideTo: 1320 });
  }
  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0, 2093.0];
    notes.forEach((f, i) => {
      this.tone(f, 0.24, { type: 'triangle', gain: 0.2, when: i * 0.13 });
      this.tone(f / 2, 0.24, { type: 'sine', gain: 0.12, when: i * 0.13 });
    });
    // final chord
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => {
      this.tone(f, 1.2, { type: 'sine', gain: 0.11, when: 1.0, release: 0.4 });
    });
    this.tone(2093, 0.6, { type: 'sine', gain: 0.09, when: 1.15 });
  }
}
