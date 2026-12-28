// ════════════════════════════════════════════════════════════
//  ui.js — HUD · 자막 · 대화 · 수첩 · 키패드 · 문서 · 타이틀 · 엔딩
// ════════════════════════════════════════════════════════════
import { SPK, EV, EV_ORDER, NOTE_STORY, CREDITS } from './story.js';

const $ = s => document.querySelector(s);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

export class UI {
  constructor() {
    this.e = { stage: $('#stage') };
    this.w = 844; this.h = 390; this.turn = false; this.uh = 390;
    this.sens = 1; this.hooks = {};
    this.dlgState = null; this.dlgResolve = null;
    this.pad = null; this.readOpen = false; this.bookOpen = false; this.bookTab = 0;
    this.subT = 0; this.flashT = 0;
  }

  init() {
    this.e = {
      stage: $('#stage'), c: $('#c'), joy: $('#joy'), knob: $('#knob'), reticle: $('#reticle'),
      pause: $('#pause'), clock: $('#clock'), radio: $('#radio'), note: $('#note'), inv: $('#inv'),
      aim: $('#aim'), sub: $('#sub'), act: $('#act'), back: $('#back'),
      dlg: $('#dlg'), dn: $('#dn'), dl: $('#dl'), dnx: $('#dnx'), pic: $('#pic'),
      read: $('#read'), rdSheet: $('#rd-sheet'), rdTitle: $('#rd-title'), rdBody: $('#rd-body'), rdActs: $('#rd-acts'), rdClose: $('#rd-close'),
      pad: $('#pad'), padBox: $('#pad-box'), pdTitle: $('#pd-title'), pdSub: $('#pd-sub'), pdCode: $('#pd-code'), pdLed: $('#pd-led'), pdGrid: $('#pd-grid'), pdMsg: $('#pd-msg'), pdClose: $('#pd-close'),
      book: $('#book'), tabs: $('#tabs'), bk: $('#bk'),
      title: $('#title'), start: $('#start'), resume: $('#resume'), credBtn: $('#credBtn'),
      menu: $('#menu'), cred: $('#cred'), crl: $('#crl'), crx: $('#crx'),
      end: $('#end'), endGrade: $('#endGrade'), endTitle: $('#endTitle'), endName: $('#endName'), endLines: $('#endLines'), endPhoto: $('#endPhoto'),
      again: $('#again'), home: $('#home'),
      card: $('#card'), flash: $('#flash'), load: $('#load'), bar: $('#bar'), err: $('#err'),
      cont: $('#cont'), sens: $('#sens'), vol: $('#vol'), mvol: $('#mvol'), bri: $('#bri'), redo: $('#redo'), toTitle: $('#toTitle'), crb: $('#crb'),
    };
    // 아이콘
    this.e.radio.style.backgroundImage = `url(${this.T.radioURL})`;
    this.e.note.style.backgroundImage = `url(${this.T.noteURL})`;
    // 키패드
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
    for (const k of keys) {
      const b = el('button', 'kp' + (k === 'C' ? ' alt' : k === 'OK' ? ' ok alt' : ''), k === 'C' ? '지움' : k === 'OK' ? '확인' : k);
      b.dataset.k = k; b.onclick = () => this.padKey(k); this.e.pdGrid.appendChild(b);
    }
    // 이벤트
    for (const [sel, name] of [['#pause', 'onPause'], ['#cont', 'onContinue'], ['#redo', 'onRedo'], ['#toTitle', 'onTitle'], ['#crb', 'onCred'], ['#credBtn', 'onCred'], ['#crx', 'onCredClose'],
      ['#radio', 'onRadio'], ['#note', 'onNote'], ['#start', 'onStart'], ['#resume', 'onResume'], ['#again', 'onAgain'], ['#home', 'onHome'], ['#act', 'onAct'], ['#back', 'onBack']]) {
      const node = $(sel); if (node) node.addEventListener('click', (e) => { e.stopPropagation(); this.hooks[name] && this.hooks[name](); });
    }
    this.e.dlg.addEventListener('pointerdown', (e) => { e.preventDefault(); this.dlgAdvance(); });
    this.e.rdClose.onclick = () => this.closeRead();
    this.e.pdClose.onclick = () => { this.closePad(); this.hooks.onPadClose && this.hooks.onPadClose(); };
    [...this.e.tabs.querySelectorAll('button')].forEach((b, i) => b.onclick = () => { if (i < 3) { this.bookTab = i; this.renderBook(); this.snd('flip', .5); } else this.hooks.onBookClose && this.hooks.onBookClose(); });
    // 슬라이더
    for (const [id, name] of [['#sens', 'onSens'], ['#vol', 'onVol'], ['#mvol', 'onMvol'], ['#bri', 'onBri']]) {
      const node = $(id); node.value = (name === 'onSens' ? this.sens : 1);
      node.addEventListener('input', () => { this.hooks[name] && this.hooks[name](+node.value); });
    }
    // 수첩 드래그 스크롤(가로 회전 화면 대비)
    const bk = this.e.bk; let by = null;
    bk.addEventListener('pointerdown', e => { by = this.turn ? e.clientX : null; });
    bk.addEventListener('pointermove', e => { if (by != null) { bk.scrollTop += e.clientX - by; by = e.clientX; } });
    addEventListener('pointerup', () => { by = null; });
  }
  snd(n, v) { this.hooks.onSnd && this.hooks.onSnd(n, v); }
  pnp() { document.body.classList.toggle('pn', !!document.querySelector('.pan.on, #pad.on, #read.on, #book.on, .pan2.on')); }

  // ── 화면 맞춤(세로 폰은 90° 회전) ─────────────────────────
  fit() {
    const W = innerWidth, H = innerHeight;
    const t = H > W * 1.05 && (matchMedia('(pointer:coarse)').matches || W < 620);
    this.turn = t; this.w = t ? H : W; this.h = t ? W : H; this.uh = Math.min(this.h, this.w / 2.16);
    const st = this.e.stage, r = document.documentElement.style;
    st.classList.toggle('turn', t);
    st.style.width = this.w + 'px'; st.style.height = this.h + 'px';
    st.style.transform = t ? `translateX(${W}px) rotate(90deg)` : '';
    r.setProperty('--vw', this.w / 100 + 'px'); r.setProperty('--vh', this.h / 100 + 'px');
    return { w: this.w, h: this.h, turn: t };
  }
  // 화면 좌표(무대 기준) → 0..1
  sx(e) { return this.turn ? e.clientY : e.clientX; }
  sy(e) { return this.turn ? innerWidth - e.clientX : e.clientY; }
  loading(b) { this.e.load.classList.toggle('on', b); if (b) this.e.bar.style.transform = 'scaleX(0)'; }
  bar(p) { this.e.bar.style.transform = `scaleX(${p})`; }
  error(msg) { const q = this.e.err; q.textContent = msg; q.style.display = 'block'; }

  // ── HUD ──────────────────────────────────────────────────
  clock(txt, cls) { const c = this.e.clock; c.textContent = txt; c.className = cls || ''; }
  sub(text, dur) {
    const s = this.e.sub;
    if (!text) { s.classList.remove('on'); this.subT = 0; return; }
    const i = text.indexOf('|');
    if (i > 0 && i < 4 && SPK[text.slice(0, i)] !== undefined && text.slice(0, i) !== 'n') {
      const b = el('b', 'n_' + text.slice(0, i), SPK[text.slice(0, i)]); s.textContent = ''; s.append(b, text.slice(i + 1));
    } else s.textContent = text;
    s.classList.add('on'); this.subT = dur || Math.max(2.2, Math.min(8, 1.1 + text.length * .11));
  }
  aim(name, act, useMode) {
    const a = this.e.aim, rt = this.e.reticle;
    if (!name) { a.classList.remove('on'); rt.classList.remove('on', 'use'); return; }
    a.classList.add('on'); a.classList.toggle('use', !!useMode); rt.classList.add('on'); rt.classList.toggle('use', !!useMode);
    a.children[0].textContent = name; a.children[1].textContent = act;
  }
  act(label, fn) {
    const b = this.e.act; b.classList.toggle('on', !!label);
    if (label) { b.firstChild.textContent = label; b.onclick = (e) => { e.stopPropagation(); fn && fn(); }; }
  }
  back(on) { const b = this.e.back; b.classList.toggle('on', !!on); }
  radioBuzz() { const b = this.e.radio; b.classList.remove('buzz'); void b.offsetWidth; b.classList.add('buzz'); }
  noteNew() { const b = this.e.note; b.classList.add('new'); b.classList.remove('buzz'); void b.offsetWidth; b.classList.add('buzz'); }
  noteClear() { this.e.note.classList.remove('new'); }
  inv(inv, sel, newId) {
    const w = this.e.inv; w.textContent = '';
    for (const id of inv) {
      const b = el('button', 'it' + (sel === id ? ' sel' : '') + (newId === id ? ' nw' : '')); b.dataset.id = id;
      const i = el('img'); i.src = this.T.itemURL(id); i.alt = id; b.appendChild(i);
      b.addEventListener('pointerdown', e => e.stopPropagation());
      b.onclick = (e) => { e.stopPropagation(); this.hooks.onInv && this.hooks.onInv(id); };
      w.appendChild(b);
    }
  }
  play(on) { document.body.classList.toggle('play', on); }

  // ── 대화(typewriter) ─────────────────────────────────────
  dialog(lines, done) {
    this.dlgState = { lines, i: -1, full: '', ty: 0, typing: false, on: true, done };
    this.e.dlg.className = 'pan2 on';
    document.body.classList.add('talk'); this.pnp();
    this.step();
  }
  step() {
    const s = this.dlgState; if (!s) return;
    s.i++;
    if (s.i >= s.lines.length) { this.closeDialog(); return; }
    const [spk, text] = s.lines[s.i];
    const d = this.e.dlg;
    const cls = spk === 'x' ? 'x' : spk === 'q' ? 'q' : (spk === 'n' ? 'n' : 'sp ' + spk);
    d.className = 'pan2 on ' + cls;
    this.e.dn.textContent = SPK[spk] || '';
    this.e.dl.textContent = '';
    s.full = text; s.ty = 0; s.typing = spk !== 'x' && spk !== 'q';
    if (!s.typing) { this.e.dl.textContent = text; d.classList.add('full'); }
    if (spk === 'q') this.snd('paper', .7);
    if (spk === 'x') this.snd('clunk', .8);
    if (spk === 'qs') this.snd('radio', .5);
  }
  tick(dt) {
    const s = this.dlgState; if (!s) return;
    if (s.typing) {
      s.ty += dt * 34;
      const n = s.ty | 0;
      if (n >= s.full.length) { s.typing = false; this.e.dl.textContent = s.full; this.e.dlg.classList.add('full'); }
      else this.e.dl.textContent = s.full.slice(0, n);
    }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) this.e.sub.classList.remove('on'); }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.e.flash.classList.remove('on'); }
  }
  dlgAdvance() {
    const s = this.dlgState; if (!s) return;
    if (s.typing) { s.typing = false; this.e.dl.textContent = s.full; this.e.dlg.classList.add('full'); return; }
    this.snd('click', .2);
    this.step();
  }
  closeDialog() {
    const s = this.dlgState; if (!s) return;
    this.dlgState = null; this.e.dlg.className = 'pan2'; document.body.classList.remove('talk'); this.pnp();
    s.on = false; if (s.done) s.done();
  }

  // ── 문서 읽기 ────────────────────────────────────────────
  read({ title, body, actions = [], onClose = null }) {
    this.readOpen = true; this.readClose = onClose;
    this.e.rdTitle.textContent = title; this.e.rdBody.innerHTML = body;
    const a = this.e.rdActs; a.textContent = '';
    for (const ac of actions) {
      const b = el('button', 'b sm', ac.label); b.onclick = (e) => { e.stopPropagation(); ac.fn(); }; a.appendChild(b);
    }
    if (actions.length) a.style.display = 'flex';
    this.e.read.classList.add('on'); this.e.rdSheet && (this.e.rdSheet.scrollTop = 0); this.pnp();
    this.snd('paper', .7);
  }
  closeRead() { if (!this.readOpen) return; this.readOpen = false; this.e.read.classList.remove('on'); this.pnp(); this.snd('paper', .5); const f = this.readClose; this.readClose = null; f && f(); }

  // ── 키패드 ───────────────────────────────────────────────
  openPad({ title, sub, len, submit, onSuccess }) {
    this.pad = { len, code: '', submit, onSuccess, busy: false };
    this.e.pdTitle.textContent = title; this.e.pdSub.textContent = sub || '';
    this.e.pdMsg.textContent = ''; this.e.pdMsg.className = '';
    this.e.pdCode.className = ''; this.e.pdLed.className = ''; this.e.pdLed.classList.remove('g');
    this.e.padBox.classList.remove('shake');
    this.drawPad(); this.e.pad.classList.add('on'); this.pnp();
  }
  drawPad() {
    const p = this.pad; if (!p) return;
    let s = '';
    for (let i = 0; i < p.len; i++) s += i < p.code.length ? p.code[i] : '＿';
    this.e.pdCode.textContent = s.split('').join(' ');
  }
  padKey(k) {
    const p = this.pad; if (!p || p.busy) return;
    if (k === 'C') { p.code = ''; this.snd('beep', .4); this.e.pdMsg.textContent = ''; this.e.pdMsg.className = ''; this.drawPad(); return; }
    if (k === 'OK') {
      if (p.code.length < p.len) { this.snd('bad', .4); this.e.pdMsg.textContent = '아직 자리가 남았다.'; return; }
      const res = p.submit(p.code) || {};
      if (res.ok) {
        p.busy = true; this.e.pdLed.classList.add('g'); this.e.pdCode.className = 'ok';
        this.e.pdMsg.textContent = res.msg || '열림'; this.e.pdMsg.className = 'ok';
        this.snd('ok', .8);
        setTimeout(() => { if (this.pad === p) { this.closePad(); p.onSuccess && p.onSuccess(); } }, 650);
      } else {
        this.e.pdCode.classList.add('bad'); this.e.pdMsg.textContent = res.msg || '맞지 않는다.'; this.e.pdMsg.className = '';
        this.e.padBox.classList.remove('shake'); void this.e.padBox.offsetWidth; this.e.padBox.classList.add('shake');
        this.snd('bad', .7);
        setTimeout(() => { if (this.pad === p) { p.code = ''; this.e.pdCode.classList.remove('bad'); this.drawPad(); } }, 650);
      }
      return;
    }
    if (p.code.length >= p.len) { this.snd('bad', .3); return; }
    p.code += k; this.snd('beep', .5 * (.9 + Math.random() * .2)); this.e.pdMsg.textContent = ''; this.drawPad();
  }
  closePad() { this.pad = null; this.e.pad.classList.remove('on'); this.pnp(); }

  // ── 수첩 ─────────────────────────────────────────────────
  openBook(data, tab) {
    this.bookOpen = true; this.bookData = data; if (tab != null) this.bookTab = tab;
    this.e.book.classList.add('on'); this.renderBook(); this.pnp(); this.snd('flip', .6);
  }
  closeBook() { this.bookOpen = false; this.e.book.classList.remove('on'); this.pnp(); this.snd('paper', .5); }
  renderBook() {
    const B = this.e.bk, d = this.bookData; B.textContent = ''; B.scrollTop = 0;
    [...this.e.tabs.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('on', i === this.bookTab));
    const add = (t, c, x) => { const e = el(t, c, x); B.appendChild(e); return e; };
    if (this.bookTab === 0) {
      add('h2', '', NOTE_STORY.title);
      add('p', '', NOTE_STORY.p1); add('p', '', NOTE_STORY.p2); add('p', '', NOTE_STORY.p3);
      add('h3', '', '해야 할 일');
      for (const o of d.objectives) { const r = add('div', 'obj' + (o.done ? ' d' : '')); const i = el('i', '', o.done ? '✓' : ''); r.append(i, el('span', '', o.text)); }
      if (!d.objectives.some(o => !o.done)) add('p', 'ok', '모든 준비가 끝났다. 문 쪽으로.');
    } else if (this.bookTab === 1) {
      const got = d.evidence;
      if (!got.length) add('p', 'em', '아직 모은 증거가 없다. 방 안에서 수상한 물건을 눌러 봐.');
      const g = add('div', 'cg');
      for (const e of got) {
        const c = el('div', 'ph3');
        c.innerHTML = `<i style="background-image:url(${this.T.evURL(e.id)})"></i><span></span><small></small>`;
        c.children[1].textContent = e.t; c.children[2].textContent = e.d; g.appendChild(c);
      }
      add('p', 'em', `증거 ${got.length} / ${EV_ORDER.length}`);
    } else {
      if (!d.records.length) add('p', 'em', '아직 기록이 없다.');
      for (const r of d.records) { const c = add('div', 'rc'); c.append(el('b', '', r.t)); c.append(el('p', '', r.text)); }
    }
  }

  // ── 카드 전환 ─────────────────────────────────────────────
  card(big, small, hold = 1200, done) {
    const c = this.e.card; c.children[0].textContent = big; c.children[2].textContent = small;
    c.classList.add('on');
    setTimeout(() => { c.style.transition = 'opacity .6s'; c.classList.remove('on'); setTimeout(() => { c.style.transition = ''; done && done(); }, 620); }, hold);
  }
  flash() { const f = this.e.flash; f.classList.add('on'); this.flashT = .35; }

  // ── 타이틀 · 메뉴 · 크레딧 ────────────────────────────────
  pan(id) { for (const p of document.querySelectorAll('.pan')) p.classList.toggle('on', p.id === id); this.pnp(); }
  showTitle(save) {
    this.pan('title'); document.body.classList.remove('play');
    if (save) { this.e.resume.style.display = ''; this.e.resume.textContent = `이어서 하기 — ${save}`; this.e.start.classList.add('q'); this.e.start.textContent = '처음부터'; }
    else { this.e.resume.style.display = 'none'; this.e.start.classList.remove('q'); this.e.start.textContent = '들어가기'; }
  }
  showMenu(vals) {
    this.pan('menu'); this.e.sens.value = vals.sens; this.e.vol.value = vals.vol; this.e.mvol.value = vals.mv; this.e.bri.value = vals.bri;
  }
  showCred() {
    this.pan('cred'); const l = this.e.crl; l.textContent = '';
    for (const [a, b] of CREDITS) { const p = el('p'); p.append(el('b', '', a), document.createTextNode(b)); l.appendChild(p); }
  }
  showEnd(opt) {
    const e = this.e; document.body.classList.remove('play'); this.pan('end');
    e.end.classList.toggle('bad', !opt.win);
    e.endGrade.innerHTML = ''; e.endTitle.textContent = ''; e.endName.textContent = ''; e.endLines.textContent = '';
    e.endPhoto.style.display = 'none';
    if (opt.win) {
      e.endGrade.append(document.createTextNode(opt.grade)); e.endGrade.append(el('small', '', 'GRADE'));
      e.endTitle.textContent = '탈출 성공';
      e.endName.textContent = opt.name;
      if (opt.photo) { e.endPhoto.src = opt.photo; e.endPhoto.style.display = 'block'; }
      const lines = [['기록', opt.tStr], ['증거', `${opt.ev} / ${EV_ORDER.length}`], ['힌트', opt.hints ? `${opt.hints}번` : '없음'], ['평가', opt.gdesc]];
      for (const [a, b] of lines) { const p = el('p'); p.append(el('b', '', a), document.createTextNode(b)); e.endLines.appendChild(p); }
      const p = el('p', '', opt.epi); p.style.marginTop = '6px'; p.style.opacity = '.85'; e.endLines.appendChild(p);
      e.again.textContent = '한 번 더'; e.again.classList.remove('q'); e.home.textContent = '타이틀로'; e.home.classList.add('q');
    } else {
      e.endTitle.textContent = '잡혔다';
      e.endName.textContent = '23:00 — 야간 점호';
      const lines = [['시각', opt.tStr], ['등급', 'F'], ['이유', opt.reason || '점호 때 0419의 침대가 비어 있었다.']];
      for (const [a, b] of lines) { const p = el('p'); p.append(el('b', '', a), document.createTextNode(b)); e.endLines.appendChild(p); }
      e.again.textContent = '다시 하기'; e.again.classList.remove('q'); e.home.textContent = '타이틀로'; e.home.classList.add('q');
    }
  }
  hideEnd() { this.pan(null); }
}
