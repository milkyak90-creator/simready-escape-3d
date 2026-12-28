// ════════════════════════════════════════════════════════════
//  audio.js — Web Audio 실시간 합성 (외부 오디오 파일 없음)
//  발소리·철문·무전기 잡음·키패드·경보·음악까지 전부 코드로 만든다
// ════════════════════════════════════════════════════════════
export class AudioKit {
  constructor() {
    this.ctx = null; this.vol = 1; this.mv = 1; this.muted = false;
    this.zone = null; this.loops = {}; this.steamOn = true; this.lightsOut = false;
    this.musicOn = false; this._mt = 0; this._mi = 0;
    this.log = [];
  }
  get ok() { return !!this.ctx; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    const master = this.master = c.createGain(); master.gain.value = this.muted ? 0 : this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .18;
    master.connect(comp); comp.connect(c.destination);
    // 잔향용 짧은 impulse
    const n = c.sampleRate * .9 | 0, ir = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * (.08 + .5 * Math.min(1, t * 4)); d[i] = lp * Math.exp(-t / .22); } }
    const rv = this.rv = c.createConvolver(); rv.buffer = ir; const rg = this.rg = c.createGain(); rg.gain.value = .55; rv.connect(rg); rg.connect(master);
    // noise buffer (2초)
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // 환경음 노드들
    this._buildLoops();
    this._buildMusic();
    this._applyZone();
  }

  setVol(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, .04); }
  setMusicVol(v) { this.mv = v; if (this.musicGain) this.musicGain.gain.setTargetAtTime(v * (this.musicOn ? .5 : 0), this.ctx.currentTime, .25); }
  mute(b) {
    this.muted = b;
    if (!this.ctx) return;
    clearTimeout(this._mtm);
    if (b) this._mtm = setTimeout(() => { if (this.muted && this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }, 120);
    else if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.setTargetAtTime(b ? 0 : this.vol, this.ctx.currentTime, .05);
  }

  // ── 기본 소리 만들기 ──────────────────────────────────────
  _env(g, t0, a, peak, d, tail = .0001) {
    g.gain.cancelScheduledValues(t0); g.gain.setValueAtTime(.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(tail, t0 + a + d);
  }
  _noise(t0, dur, { type = 'bandpass', f = 900, f2 = 0, q = 1.2, vol = .3, a = .004, out = null, rate = 1 } = {}) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = rate;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur); fl.Q.value = q;
    const g = c.createGain(); this._env(g, t0, a, vol, dur);
    s.connect(fl); fl.connect(g); g.connect(out || this.master);
    s.start(t0, Math.random()); s.stop(t0 + a + dur + .05);
    return g;
  }
  _tone(t0, dur, { f = 440, f2 = 0, type = 'sine', vol = .25, a = .006, out = null, detune = 0, vib = 0, vibHz = 6 } = {}) {
    const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0); o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vibHz; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + dur + .1); }
    const g = c.createGain(); this._env(g, t0, a, vol, dur);
    o.connect(g); g.connect(out || this.master); o.start(t0); o.stop(t0 + a + dur + .08);
    return g;
  }
  _metal(t0, { base = 180, vol = .35, dur = .9, out = null, parts = [1, 2.37, 3.41, 4.73, 6.3] } = {}) {
    const c = this.ctx; const g = c.createGain(); g.connect(out || this.master);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
    parts.forEach((p, i) => {
      const o = c.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = base * p * (1 + (Math.random() - .5) * .01);
      const og = c.createGain(); og.gain.value = 1 / (i + 1.4);
      o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + dur + .05);
    });
    this._noise(t0, .09, { type: 'bandpass', f: base * 9, q: .8, vol: vol * .9, out: out || this.master });
  }
  _echo(node, delay = .14, fb = .25) { /* tiny feedback echo */ }

  // ── 효과음 ────────────────────────────────────────────────
  play(name, o = {}) {
    const v = o.vol == null ? 1 : o.vol, r = o.rate || 1;
    this.log.push(name); if (this.log.length > 200) this.log.shift();
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + (o.delay || 0);
    switch (name) {
      case 'foot': this._noise(t, .09, { type: 'lowpass', f: 240 * r, q: .6, vol: .22 * v }); this._tone(t, .07, { f: 75 * r, f2: 45 * r, vol: .14 * v }); break;
      case 'foot2': this._noise(t, .11, { type: 'bandpass', f: 520 * r, q: .9, vol: .12 * v }); this._tone(t, .08, { f: 68 * r, f2: 40 * r, vol: .13 * v }); break;
      case 'guard': this._noise(t, .13, { type: 'lowpass', f: 180, vol: .14 * v }); this._tone(t, .09, { f: 58, f2: 38, vol: .10 * v }); break;
      case 'clang': this._metal(t, { base: 130, vol: .42 * v, dur: 1.1 }); this._noise(t, .2, { type: 'lowpass', f: 700, vol: .3 * v }); break;
      case 'clunk': this._tone(t, .22, { f: 120, f2: 42, vol: .34 * v, type: 'sine' }); this._noise(t, .12, { type: 'lowpass', f: 260, vol: .22 * v }); break;
      case 'creak': { // 철문 삐걱
        const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(90 * r, t); o1.frequency.linearRampToValueAtTime(150 * r, t + .35); o1.frequency.linearRampToValueAtTime(105 * r, t + .8);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
        const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.22 * v, t + .08); g.gain.exponentialRampToValueAtTime(.0005, t + .85);
        o1.connect(f); f.connect(g); g.connect(this.master); o1.start(t); o1.stop(t + .9); break;
      }
      case 'door': this._metal(t, { base: 95, vol: .4 * v, dur: 1.4 }); this._noise(t, .8, { type: 'lowpass', f: 300, f2: 120, vol: .32 * v }); this._noise(t + .05, .5, { type: 'bandpass', f: 1200, q: 2, vol: .08 * v }); break;
      case 'latch': this._noise(t, .05, { type: 'highpass', f: 2400, vol: .25 * v }); this._tone(t, .05, { f: 900, f2: 420, type: 'square', vol: .06 * v }); break;
      case 'unlock': this._tone(t, .09, { f: 660, vol: .18 * v, type: 'triangle' }); this._tone(t + .1, .16, { f: 990, vol: .2 * v, type: 'triangle' }); break;
      case 'chime': [523, 659, 784, 1046].forEach((f, i) => this._tone(t + i * .07, .45, { f, vol: .14 * v, type: 'triangle' })); break;
      case 'beep': this._tone(t, .07, { f: 880 * r, vol: .18 * v, type: 'square' }); break;
      case 'beep2': this._tone(t, .12, { f: 1320 * r, vol: .18 * v, type: 'square' }); break;
      case 'bad': this._tone(t, .16, { f: 150 * r, vol: .26 * v, type: 'sawtooth' }); this._tone(t + .17, .22, { f: 120 * r, vol: .26 * v, type: 'sawtooth' }); break;
      case 'ok': this._tone(t, .1, { f: 740, vol: .16 * v, type: 'triangle' }); this._tone(t + .1, .2, { f: 1110, vol: .18 * v, type: 'triangle' }); break;
      case 'buzzer': { for (let i = 0; i < 3; i++) this._tone(t + i * .28, .22, { f: 620, vol: .2 * v, type: 'square', vib: 14, vibHz: 22 }); break; }
      case 'alarm': this._tone(t, 1.6, { f: 700, f2: 980, vol: .16 * v, type: 'square', vib: 30, vibHz: 3 }); break;
      case 'radio': this._noise(t, .08, { type: 'bandpass', f: 2400, q: .7, vol: .16 * v }); this._noise(t + .1, .12, { type: 'bandpass', f: 1800, q: 1.4, vol: .12 * v }); this._tone(t + .24, .06, { f: 1180, vol: .08 * v, type: 'triangle' }); this._tone(t + .33, .06, { f: 1480, vol: .08 * v, type: 'triangle' }); break;
      case 'paper': this._noise(t, .12, { type: 'highpass', f: 2200, vol: .14 * v, q: .5 }); this._noise(t + .07, .1, { type: 'bandpass', f: 3200, q: .8, vol: .1 * v }); break;
      case 'flip': this._noise(t, .16, { type: 'bandpass', f: 1600, f2: 600, q: .7, vol: .16 * v }); break;
      case 'take': this._tone(t, .07, { f: 520, f2: 880, vol: .16 * v, type: 'triangle' }); this._noise(t, .05, { type: 'highpass', f: 3000, vol: .07 * v }); break;
      case 'click': this._tone(t, .03, { f: 1500 * r, vol: .08 * v, type: 'square' }); break;
      case 'nope': this._tone(t, .13, { f: 190, f2: 140, vol: .2 * v, type: 'sawtooth' }); break;
      case 'heat': this._noise(t, 1.1, { type: 'bandpass', f: 1400, f2: 2600, q: .5, vol: .13 * v, a: .15 }); this._tone(t + .9, .5, { f: 660, f2: 990, vol: .12 * v, type: 'triangle' }); break;
      case 'steam': this._noise(t, 1.4, { type: 'highpass', f: 2800, vol: .16 * v, a: .05 }); break;
      case 'valve': this._noise(t, .5, { type: 'bandpass', f: 700, f2: 200, q: 3, vol: .2 * v }); break;
      case 'fanfare': [392, 523, 659, 784, 1046, 1318].forEach((f, i) => { this._tone(t + i * .11, .5, { f, vol: .16 * v, type: 'triangle' }); this._tone(t + i * .11, .5, { f: f / 2, vol: .08 * v, type: 'sine' }); }); break;
      case 'caught': [220, 185, 147, 110].forEach((f, i) => this._tone(t + i * .22, .5, { f, vol: .22 * v, type: 'sawtooth' })); this._tone(t, 1.2, { f: 620, vol: .12 * v, type: 'square', vib: 20, vibHz: 5 }); break;
      case 'card': this._tone(t, .05, { f: 1600, vol: .12 * v, type: 'square' }); this._noise(t + .05, .25, { type: 'bandpass', f: 500, f2: 1200, q: 1.5, vol: .12 * v }); break;
      case 'thunder': this._noise(t, 2.4, { type: 'lowpass', f: 160, f2: 60, vol: .3 * v, a: .05 }); break;
      case 'pick': this._noise(t, .06, { type: 'bandpass', f: 1200, q: 2, vol: .12 * v }); break;
    }
  }

  // ── 환경음 루프 ───────────────────────────────────────────
  _buildLoops() {
    const c = this.ctx;
    const L = this.loops;
    const gainNode = (v = 0) => { const g = c.createGain(); g.gain.value = v; g.connect(this.master); return g; };
    // 1) 공기 소리 (아주 낮은 방 소음)
    { const g = L.air = { g: gainNode(0) }; const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; s.connect(f); f.connect(g.g); s.start(); }
    // 2) 형광등/전기 웅웅
    { const g = L.hum = { g: gainNode(0) }; [50, 100.4, 150.6].forEach((fr, i) => { const o = c.createOscillator(); o.type = i === 0 ? 'sine' : 'sawtooth'; o.frequency.value = fr; const og = c.createGain(); og.gain.value = i === 0 ? .5 : .11; o.connect(og); og.connect(g.g); o.start(); }); }
    // 3) 세탁기 드럼
    { const g = L.wash = { g: gainNode(0) }; const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 38; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140; const lfo = c.createOscillator(); lfo.frequency.value = 1.9; const lg = c.createGain(); lg.gain.value = .35; const amp = c.createGain(); amp.gain.value = .5; lfo.connect(lg); lg.connect(amp.gain); o.connect(f); f.connect(amp); amp.connect(g.g); o.start(); lfo.start();
      const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 260; nf.Q.value = .6; const ng = c.createGain(); ng.gain.value = .5; n.connect(nf); nf.connect(ng); ng.connect(g.g); n.start(); }
    // 4) 수증기
    { const g = L.steam = { g: gainNode(0) }; const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600; n.connect(f); f.connect(g.g); n.start(); }
    // 5) 비상등/보안실 윙
    { const g = L.buzz = { g: gainNode(0) }; const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 120; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const og = c.createGain(); og.gain.value = .12; o.connect(f); f.connect(og); og.connect(g.g); o.start(); }
    // 6) 발소리 가까운 곳 (황소 순검) — 따로 play 로
  }
  _applyZone() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, z = this.zone, lo = this.lightsOut;
    const set = (k, v) => this.loops[k].g.gain.setTargetAtTime(v, t, .6);
    set('air', z ? .10 : 0);
    set('hum', z === 'corridor' ? (lo ? .008 : .055) : z === 'cell' ? (lo ? .004 : .035) : z === 'laundry' ? (lo ? .01 : .045) : z === 'security' ? .03 : 0);
    set('wash', z === 'laundry' ? .20 : 0);
    set('steam', z === 'laundry' && this.steamOn ? .055 : 0);
    set('buzz', z === 'security' ? .05 : lo && z ? .018 : 0);
  }
  setZone(z, opts = {}) {
    this.zone = z; if (opts.lightsOut != null) this.lightsOut = opts.lightsOut; if (opts.steamOn != null) this.steamOn = opts.steamOn;
    this._applyZone();
  }
  setSteam(on) { this.steamOn = on; this._applyZone(); }

  // ── 배경 음악: 낮은 드론 + 드문드문 우는 단조 톤 ───────────
  _buildMusic() {
    const c = this.ctx;
    const mg = this.musicGain = c.createGain(); mg.gain.value = 0; mg.connect(this.master);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = .4; lp.connect(mg);
    // 드론 (D1, A1, D2)
    [[36.7, .22, 'sine'], [55, .14, 'sine'], [73.4, .08, 'triangle']].forEach(([f, v, ty]) => {
      const o = c.createOscillator(); o.type = ty; o.frequency.value = f; const g = c.createGain(); g.gain.value = v;
      const lfo = c.createOscillator(); lfo.frequency.value = .07 + Math.random() * .05; const lg = c.createGain(); lg.gain.value = v * .45; lfo.connect(lg); lg.connect(g.gain); lfo.start();
      o.connect(g); g.connect(lp); o.start();
    });
    // 공기 잡음
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 440; nf.Q.value = .5; const ng = c.createGain(); ng.gain.value = .05; n.connect(nf); nf.connect(ng); ng.connect(mg); n.start();
    const scale = [146.8, 174.6, 196, 220, 261.6, 293.7, 349.2]; // D 단조
    this._mt = setInterval(() => {
      if (!this.musicOn || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime + .02;
      this._mi++;
      if (this._mi % 2 === 1) {
        const f = scale[(this._mi * 3) % scale.length];
        const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = this.ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.075, t + .05); g.gain.exponentialRampToValueAtTime(.0003, t + 3.2);
        const fl = this.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900;
        o.connect(fl); fl.connect(g); g.connect(mg); o.start(t); o.stop(t + 3.4);
      }
      if (this._mi % 8 === 0) { // 멀리 종소리 같은 것
        this._tone(t, 1.8, { f: 587.3, vol: .028, type: 'sine', out: mg });
      }
    }, 1500);
  }
  musicOnOff(on) {
    this.musicOn = on;
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(on ? this.mv * .5 : 0, this.ctx.currentTime, .8);
  }
}
