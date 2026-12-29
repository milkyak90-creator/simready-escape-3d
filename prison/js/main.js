// ════════════════════════════════════════════════════════════
//  main.js — 「제13동: 소등 후 탈옥」 1인칭 3D 탈옥 미스터리
//  상태 · 이동 · 시선 · 상호작용 · 시간 · 저장 · 루프
// ════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTextures } from './textures.js';
import { AudioKit } from './audio.js';
import { World, ROOM } from './world.js';
import { UI } from './ui.js';
import { EV, EV_ORDER, ITEM, DIALOGUE, INTRO, hintFor, endingInfo, fmtClock, SPK } from './story.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SAVE_KEY = 'p13_save_v1';
const SEC_PER_MIN = 8;            // 게임 1분 = 실제 8초
const START_MIN = 21 * 60 + 45;   // 21:45
const EYE = 1.62;
const LIGHTS_MIN = 22 * 60, PATROL_MIN = 22 * 60 + 30, CHECK_MIN = 23 * 60;

// ── 상태 ─────────────────────────────────────────────────────
const S = {
  state: 'load', camCool: 0, camExpose: 0, zone: 'cell', sel: null, hints: 0,
  hint: { step: '', lv: 0 }, time: 0, records: [], ev: [], inv: [], won: false, patrolDone: false,
  flags: {
    footOpen: false, ventOpen: false, spoonTaken: false, fuseTaken: false,
    lightsOut: false, cellGateOpen: false, breakerOpen: false, fuseIn: false, camOff: false,
    lockerOpen: false, ledgerHot: false, valveOff: false, ventPanelOpen: false,
    gateOpen: false, exitOpen: false, monitorsSeen: false, wardenRead: false, intercomDone: false,
  },
};
// 시작 위치 — 감방 동남쪽 빈 바닥. 걸상(-4.0,1.55)·변기·침대·발치함 충돌 상자(pad 0.2)와 벽에서 사방 0.8m 여유
const SPAWN = { x: -2.65, z: 1.2, yaw: 0.33, pitch: -0.03 };
const p = { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw, pitch: SPAWN.pitch, bob: 0, vel: 0, dist: 0 };
const mv = [0, 0]; // [strafe, forward]
let renderer, scene, camera, T, world, ui, Snd;
let raycaster, ndc = new THREE.Vector2(), tmpV = new THREE.Vector3();
let lastClockUi = 0, saveT = 0, scanT = 0, tNow = 0;
let curAim = null; // spot under reticle
const keys = {};
let lowfx = false;

// ── 걷기 영역 · 장애물 ───────────────────────────────────────
function walkRects() {
  const f = S.flags, r = [
    [-6.0, -1.6, -1.82, 2.0],            // 감방
    [-1.42, -6.84, 1.42, 6.84],          // 복도
    [-1.06, -7.2, 0.16, -6.66],          // 세탁실 문
    [-4.62, -12.0, 1.42, -8.15],         // 세탁실 (세탁기 앞까지만 일단)
    [-3.85, -12.0, 1.42, -8.15],
    [-4.62, -12.0, 1.42, -11.0],
    [-2.42, 7.18, 2.42, 12.0],           // 보안실
  ];
  // 세탁실은 장애물 빼고 전체가 열려 있어야 함 → 단순화
  r[3] = [-4.62, -12.0, 1.42, -7.14]; r.splice(4, 2);
  if (f.cellGateOpen) r.push([-1.9, 0.16, -1.34, 1.0]);
  if (f.gateOpen) r.push([-0.64, 6.84, 0.64, 7.26]);
  if (f.exitOpen) r.push([-0.5, 11.9, 0.5, 12.75]);
  return r;
}
const OBS = [
  // 감방
  [-5.27, -1.7, -3.08, -0.58],   // 2층 침대
  [-3.0, -1.44, -2.16, -0.86],   // 발치함
  [-6.0, 1.56, -5.1, 2.16],      // 싱크
  [-4.78, 1.54, -4.26, 2.16],    // 변기
  [-4.24, 1.36, -3.76, 1.74],    // 걸상
  // 복도
  [0.56, 4.76, 1.46, 6.68],      // 교도관 책상
  [0.74, 6.48, 0.98, 6.68],      // 쓰레기통
  // 세탁실
  [-4.84, -11.25, -3.88, -8.05], // 세탁기
  [-4.04, -12.2, -2.2, -11.32],  // 사물함
  [0.48, -10.66, 1.62, -8.44],   // 작업대
  [-0.28, -12.2, 1.4, -11.54],   // 선반
  [-4.08, -8.12, -3.32, -7.38],  // 상자1
  [0.54, -8.52, 1.16, -7.98],    // 상자2
  // 보안실
  [1.22, 8.32, 2.62, 10.32],     // 책상+의자
  [-2.42, 6.98, -0.72, 7.58],    // 서류함 왼쪽
  [1.6, 6.98, 2.32, 7.58],       // 서류함 오른쪽
  [1.68, 10.48, 2.12, 10.92],    // 쓰레기통
  [-2.32, 11.16, -1.48, 11.84],  // 상자
];
function inRect(r, x, z, pad = 0) { return x >= r[0] - pad && x <= r[2] + pad && z >= r[1] - pad && z <= r[3] + pad; }
function canStand(x, z) {
  let ok = false; for (const r of walkRects()) if (inRect(r, x, z)) { ok = true; break; }
  if (!ok) return false;
  for (const o of OBS) if (inRect(o, x, z, 0.2)) return false;
  return true;
}
// 끼인 자리(예전 세이브의 -4.15,1.35)면 안전한 시작점으로 되돌린다
function ensureStanding() { if (!canStand(p.x, p.z)) { p.x = SPAWN.x; p.z = SPAWN.z; } }
function regionOf(x, z) {
  if (z < -7.02) return 'laundry';
  if (z > 7.02) return 'sec';
  if (x < -1.62) return 'cell';
  return 'corr';
}

// ── 부트스트랩 ───────────────────────────────────────────────
async function boot() {
  lowfx = new URLSearchParams(location.search).has('lowfx');
  ui = new UI(); ui.hooks = hooks0();
  const fit = ui.fit();
  const canvas = $('#c');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowfx, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.shadowMap.enabled = false;
  const pr = lowfx ? Math.min(.5, 560 / Math.max(fit.w, fit.h)) : Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(pr); renderer.setSize(fit.w, fit.h, false); prBase = pr;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); console.warn('CTXLOST', S.state, S.zone, Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10, Math.round(S.time)); window.__lostAt = performance.now(); clearTimeout(window.__lostT); window.__lostT = setTimeout(() => { if (window.__lostAt) ui.error('그래픽 컨텍스트가 잠시 끊겼어. 복구 중…'); }, 1800); });
  canvas.addEventListener('webglcontextrestored', () => { window.__lostAt = 0; clearTimeout(window.__lostT); const q = $('#err'); if (q) q.style.display = 'none'; if (world) { world.applyState(S.flags, true); world._scrT = 1; } });

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, fit.w / fit.h, .05, 40);
  camera.rotation.order = 'YXZ';
  raycaster = new THREE.Raycaster();
  try { await Promise.all([document.fonts.load('700 40px Myeongjo'), document.fonts.load('400 40px Myeongjo')]); } catch (e) { }
  T = buildTextures(renderer); ui.T = T; ui.init();
  const pm = new THREE.PMREMGenerator(renderer);
  try { const envRT = pm.fromScene(new RoomEnvironment(), .04); scene.environment = envRT.texture; scene.environmentIntensity = .16; pm.dispose(); } catch (e) { console.warn('env', e); }

  world = new World(scene, T);
  Snd = new AudioKit();

  ui.loading(true);
  try { await world.load(pr => ui.bar(pr * .9)); }
  catch (e) { console.error(e); ui.error('3D 에셋을 불러오지 못했어. 네트워크를 확인하고 새로고침해 줘. (' + e.message + ')'); ui.loading(false); return; }
  world.build(camera);
  ui.bar(1);
  bindInput();
  // 카메라 손전등은 camera에 붙어 있음
  scene.add(camera);

  // 시작 상태
  ui.loading(false);
  goTitle();
  requestAnimationFrame(loop);
  window.READY = 1;
}

function updateClock(force) {
  const mins = START_MIN + Math.floor(S.time / SEC_PER_MIN);
  let cls = '';
  if (mins >= 22 * 60 + 30) cls = 'warn'; else if (mins >= 22 * 60) cls = 'dark';
  ui.clock(fmtClock(mins), cls);
}

// ── 타이틀 ───────────────────────────────────────────────────
const TITLE_VIEW = { x: -2.42, z: 1.76, yaw: 0.72, pitch: -0.02 };
function goTitle() {
  S.state = 'title';
  const sv = loadSave();
  ui.showTitle(sv ? fmtClock(START_MIN + Math.floor((sv.t || 0) / SEC_PER_MIN)) : null);
  ui.play(false); ui.sub(''); ui.aim(null); ui.act(null); ui.back(false);
  Snd.musicOnOff(true);
  updateClock();
}

// ── 저장 ─────────────────────────────────────────────────────
function pack() { return JSON.stringify({ v: 1, f: S.flags, i: S.inv, e: S.ev, h: S.hints, t: S.time, r: S.records, hs: S.hint, p: [p.x, p.z, p.yaw, p.pitch], pd: S.patrolDone }); }
function save() { if (S.state !== 'play') return; try { localStorage.setItem(SAVE_KEY, pack()); } catch (e) { } }
function loadSave() { try { const q = JSON.parse(localStorage.getItem(SAVE_KEY)); return q && q.v === 1 ? q : null; } catch (e) { return null; } }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
function freshState() {
  Object.assign(S.flags, { footOpen: false, ventOpen: false, spoonTaken: false, fuseTaken: false, lightsOut: false, cellGateOpen: false, breakerOpen: false, fuseIn: false, camOff: false, lockerOpen: false, ledgerHot: false, valveOff: false, ventPanelOpen: false, gateOpen: false, exitOpen: false, monitorsSeen: false, wardenRead: false, intercomDone: false });
  S.inv = []; S.ev = []; S.sel = null; S.hints = 0; S.hint = { step: '', lv: 0 }; S.time = 0; S.records = []; S.won = false; S.patrolDone = false; S.camCool = 0; S.camExpose = 0;
  p.x = SPAWN.x; p.z = SPAWN.z; p.yaw = SPAWN.yaw; p.pitch = SPAWN.pitch; p.bob = 0; p.vel = 0; p.dist = 0;
}
function applyLoaded(q) {
  Object.assign(S.flags, q.f || {});
  S.inv = (q.i || []).filter(i => ITEM[i]); S.ev = (q.e || []).filter(i => EV[i]); S.hints = q.h || 0; S.time = q.t || 0; S.records = Array.isArray(q.r) ? q.r : []; S.hint = q.hs || { step: '', lv: 0 }; S.patrolDone = !!q.pd;
  S.won = false; S.sel = null;
  if (q.p) { p.x = q.p[0]; p.z = q.p[1]; p.yaw = q.p[2]; p.pitch = q.p[3]; }
  ensureStanding();
}

// ── 시작 · 이어하기 ──────────────────────────────────────────
function hidePanels() { ui.pan(null); ui.closeRead(); ui.closePad(); if (ui.bookOpen) ui.closeBook(); if (ui.dlgState) ui.closeDialog(); }
function beginPlay(withIntro, cardSub) {
  Snd.start(); Snd.mute(false); Snd.musicOnOff(true);
  hidePanels();
  ensureStanding();
  world.applyState(S.flags, true);
  ui.inv(S.inv, S.sel, null); ui.noteClear();
  if (S.ev.length) ui.noteNew();
  ui.play(true); S.state = 'play';
  S.zone = regionOf(p.x, p.z); refreshZone(true);
  refresh();
  if (withIntro) {
    S.state = 'card';
    ui.card('제13동', cardSub || '21:45 — 소등 15분 전', 1300, () => {
      addRecord('21:45 — 13-B호에 갔다. 소등까지 15분.');
      talk(INTRO, () => { refresh(); });
    });
  }
}
function startFresh() {
  if (ui.dlgState) ui.closeDialog();
  clearSave(); freshState(); world.applyState(S.flags, true); S.sel = null;
  Snd.start();
  hidePanels(); ui.inv(S.inv, null, null); ui.noteClear();
  beginPlay(true);
}
function resumeSaved() {
  const q = loadSave(); if (!q) return startFresh();
  applyLoaded(q); world.applyState(S.flags, true);
  ui.pan(null); Snd.start();
  beginPlay(false);
  ui.sub('n|하던 데서 이어서 한다.');
}

// ── 기록 · 증거 · 아이템 ─────────────────────────────────────
function clockStr() { return fmtClock(START_MIN + Math.floor(S.time / SEC_PER_MIN)); }
function addRecord(text) { S.records.push({ t: clockStr(), text }); }
function addEv(id) {
  if (!EV[id] || S.ev.includes(id)) return false;
  S.ev.push(id); ui.noteNew(); Snd.play('take', { vol: .6 });
  addRecord(`증거 확보 — 「${EV[id].t}」`);
  return true;
}
function give(id) { if (!ITEM[id] || S.inv.includes(id)) return; S.inv.push(id); Snd.play('take', { vol: .8 }); ui.inv(S.inv, S.sel, id); }
function drop(id) { S.inv = S.inv.filter(i => i !== id); if (S.sel === id) S.sel = null; ui.inv(S.inv, S.sel, null); }
function has(id) { return S.inv.includes(id); }
function selectItem(id) {
  if (S.sel === id) { S.sel = null; ui.inv(S.inv, null, null); ui.back(false); Snd.play('click', { vol: .3 }); return; }
  S.sel = id; ui.inv(S.inv, S.sel, null); ui.back(true); Snd.play('click', { vol: .35, rate: 1.3 });
  ui.sub(`me|${ITEM[id].t} — ${ITEM[id].d}`, 3.4);
}

// ── 자막 · 대화 · 키패드 · 문서 ──────────────────────────────
function talk(lines, done) {
  S.state = 'dlg'; ui.aim(null); ui.act(null); ui.back(false); ui.sub('');
  ui.dialog(lines, () => { S.state = 'play'; refresh(); done && done(); refresh(); });
}
function openPad(opt) {
  S.state = 'pad'; ui.aim(null); ui.act(null); ui.back(false);
  ui.openPad({ ...opt, len: opt.len, submit: opt.submit, onSuccess: () => { S.state = 'play'; opt.onSuccess && opt.onSuccess(); } });
}
function openRead(opt) {
  S.state = 'read'; ui.aim(null); ui.act(null); ui.back(false);
  ui.read({ ...opt, onClose: () => { S.state = 'play'; refresh(); opt.onClose && opt.onClose(); } });
}
function closeReadForTalk() { ui.readOpen = false; ui.readClose = null; ui.e.read.classList.remove('on'); }

// ── 힌트 무전기 ──────────────────────────────────────────────
const QUIPS = [
  '서두르라고, 소등까지 얼마 안 남았어.',
  '그 방 환풍구, 내 손톱이 다 닳았지.',
  '빨간 원뿔 보이면 절대 들어가지 마. 나도 한 번 걸려서 잡혔었다.',
  '술 잘 마실 거면 안 걸렸을 텐데, 아쉽다.',
  '황소는 커피를 좋아해. 컵은 절대 안 씻지.',
  '소장 원장… 그놈은 뭐든 적어 두는 버릇이 있어.',
];
function useRadio() {
  if (S.state !== 'play') return;
  ui.radioBuzz(); Snd.play('radio', { vol: .7 });
  const h = hintFor(S.flags, S.inv);
  if (h.key !== S.hint.step) { S.hint.step = h.key; S.hint.lv = 0; }
  const lv = Math.min(S.hint.lv, h.lines.length - 1);
  const text = h.lines[lv];
  S.hint.lv = Math.min(lv + 1, h.lines.length);
  S.hints++; S.time += SEC_PER_MIN; // 힌트 1회 = 1분 소모
  ui.sub('qs|' + text, Math.max(4.2, 1.6 + text.length * .13));
}

// ── 상호작용 핸들러 ──────────────────────────────────────────
const LABELS = {
  footlocker: () => S.flags.footOpen ? '살펴보기' : '자물쇠 풀기',
  vent: () => S.flags.ventOpen ? '안쪽 살펴보기' : '열어보기',
  breaker: () => S.flags.fuseIn ? '살펴보기' : (has('fuse') ? '휴즈 끼우기' : '열어보기'),
  locker3: () => S.flags.lockerOpen ? '살펴보기' : '자물쇠 풀기',
  gate: () => S.flags.gateOpen ? '살펴보기' : '카드 대기',
  exitDoor: () => S.flags.exitOpen ? '살펴보기' : (has('card') ? '카드 대고 열기' : '열어보기'),
  ledger: () => S.flags.ledgerHot ? '다시 읽기' : '펼쳐보기',
};
function labelFor(spot) { const f = LABELS[spot.id]; return f ? f() : spot.act; }

// 아이템 사용 (use)
const USE = {
  vent: { spoon: () => doVent() },
  ventPanel: { spoon: () => doVentPanel() },
  breaker: { fuse: () => doBreaker() },
  ledger: { match: () => heatLedger() },
  gate: { card: () => doGate() },
  exitDoor: { card: () => doExit() },
};
function useAvailable(spot, item) { return !!(item && USE[spot.id] && USE[spot.id][item] && canUse(spot, item)); }
function canUse(spot, item) {
  const f = S.flags;
  if (spot.id === 'vent' && f.ventOpen) return false;
  if (spot.id === 'ventPanel' && f.ventPanelOpen) return false;
  if (spot.id === 'breaker' && f.fuseIn) return false;
  if (spot.id === 'ledger' && f.ledgerHot) return false;
  if (spot.id === 'gate' && f.gateOpen) return false;
  if (spot.id === 'exitDoor' && f.exitOpen) return false;
  return true;
}
function doAct(spot) {
  const id = spot.id, f = S.flags;
  switch (id) {
    case 'calendar': if (addEv('cal')) talk([['n', '3월 달력. 14일에 빨간 펜으로 동그라미가 쳐져 있다.'], ['me', '「내 생일 · 그날 밤」… 누가 적어 둔 거지.']]); else talk([['n', '3월 달력. 14일에 빨간 동그라미. 「내 생일 · 그날 밤」.']]); break;
    case 'scratch': if (addEv('scratch')) talk([['n', '벽에 뾰족한 걸로 긁어 새긴 글씨. 「생일날 도망쳐서 미안하다 — 칠성」']]); else talk([['n', '「생일날 도망쳐서 미안하다 — 칠성」']]); break;
    case 'poster': talk([['n', '「정직한 하루」. 제13동 교화 포스터다. 모서리가 살짝 들떠 있다.'], ['me', '뒤에 아무것도 없네.']]); break;
    case 'bunk': talk([['n', '2층 침대. 위층 담요는 개켜져 있고, 아래층 베개에는 눌린 자리가 남아 있다.'], ['me', '여기서 몇 년을 잤을까.']]); break;
    case 'sink': talk([['n', '싱크대와 변기. 수도꼭지를 틀면 파이프에서 녹슨 물이 한 모금 떨어진다.']]); break;
    case 'tray':
      if (!f.spoonTaken) { f.spoonTaken = true; give('spoon'); addRecord('식판에서 구부러진 숟가락을 챙겼다.'); talk(DIALOGUE.trayGet); }
      else talk(DIALOGUE.trayEmpty); break;
    case 'footlocker':
      if (f.footOpen) { talk(DIALOGUE.footEmpty); break; }
      openPad({ title: '발치함 자물쇠', sub: '3자리 숫자', len: 3, submit: c => c === '314' ? { ok: true, msg: '철컥 — 열렸다' } : { ok: false, msg: '자물쇠가 꿈쩍도 안 한다.' }, onSuccess: () => { f.footOpen = true; world.applyState(f); Snd.play('latch', { vol: .9 }); Snd.play('creak', { vol: .4 }); give('match'); addEv('letter'); addRecord('발치함을 열었다 (314) — 성냥갑, 칠성의 쪽지'); talk(DIALOGUE.footDone); } });
      break;
    case 'vent': doVent(); break;
    case 'intercom':
      if (!f.intercomDone) { f.intercomDone = true; talk(DIALOGUE.intercom1); }
      else talk([['qs', QUIPS[(S.hints + S.inv.length + Math.floor(S.time / 30)) % QUIPS.length]]]);
      break;
    case 'intercom2': talk(DIALOGUE.intercom2); break;
    case 'cellGate': if (f.cellGateOpen) talk([['n', '열린 철문. 복도로 나가자.']]); else talk([['n', '전자 잠금장치. 붉은 표시등이 켜져 있다.'], ['me', '소등 때까지는 안 열리겠네.']]); break;
    case 'breaker': doBreaker(); break;
    case 'board': openBoard(); break;
    case 'cctvCam': talk([['n', '천장에 매달린 CCTV. 렌즈 옆 붉은 표시등이 돌고 있다.'], ['me', '전원은 복도 서쪽 벽 배전함에서 온다고 적혀 있군.']]); break;
    case 'gate': doGate(); break;
    case 'guardDesk': openGuard(); break;
    case 'extinguisher': talk([['n', '소화기. 압력계 바늘이 초록색에 머물러 있다. 아쉽게도 도망치는 데는 쓸모없다.']]); break;
    case 'fakeCellA': talk([['n', '13-A호. 문 안쪽에서 코 고는 소리가 들린다. 깨우지 말자.']]); break;
    case 'fakeCellC': talk([['n', '13-C호. 오늘 밤은 조용하다. 자는 사람이 셋은 되는 것 같다.']]); break;
    case 'locker3': doLocker(); break;
    case 'ledger': openLedger(); break;
    case 'valve': doValve(); break;
    case 'ventPanel': doVentPanel(); break;
    case 'washer': talk([['n', '산업용 세탁기. 드럼이 천천히 돌고 있다. 안에 누가 입던 작업복이 함께 돌아가는 것 같다.'], ['me', '꺼내 볼 용기는 없다.']]); break;
    case 'shelf': talk([['n', '철제 선반. 접힌 세탁물이 가지런히 쌓여 있다.'], ['me', '…교도관 제복 한 벌이 빠진 것 같은데.']]); break;
    case 'monitors':
      if (!f.monitorsSeen) { f.monitorsSeen = true; addEv('cctv'); addRecord('CCTV 모니터 확인 — 비상구: 코드 4자리 + 보안 카드'); talk(DIALOGUE.monitors); }
      else talk([['n', '모니터 네 대가 계속 돌고 있다. …이 방 구석에 있는 내 뒤통수까지 찍힌다.']]);
      break;
    case 'wardenLedger': openWarden(); break;
    case 'deskMonitor': talk([['n', '보안실 자체 카메라 화면. 이 방 구석을 찍고 있다.'], ['me', '뒤통수가 찍히는 기분이군.']]); break;
    case 'fileCab': talk(DIALOGUE.fileCab); break;
    case 'alarmSwitch': talk(DIALOGUE.alarmSwitch); break;
    case 'firstAid': talk([['n', '구급함. 반창고, 붕대, 아스피린. 도망치다 다치면 쓰자.']]); break;
    case 'exitDoor': doExit(); break;
    default: talk([['n', '특별한 것은 없다.']]);
  }
}

function doVent() {
  const f = S.flags;
  if (f.ventOpen) { talk(DIALOGUE.ventEmpty); return; }
  if (!has('spoon')) { talk(DIALOGUE.ventNeedTool); return; }
  f.ventOpen = true; f.fuseTaken = true; world.applyState(f);
  Snd.play('creak', { vol: .5 }); Snd.play('latch', { vol: .5, delay: .25 });
  give('fuse'); addEv('vent'); addRecord('환풍구 격자를 열었다 — 예비 휴즈, 배관도');
  talk(DIALOGUE.ventOpened);
}
function doVentPanel() {
  const f = S.flags;
  if (f.ventPanelOpen) { talk([['n', '열린 환풍구 패널. 안쪽에 칠성의 낙서가 남아 있다.'], ['q', '· 이 덕트는 세탁실 건조기로 통한다\n· 작업 일지 뒷면 — 불로 뜨겁게 하면 보인다']]); return; }
  if (!has('spoon')) { talk(DIALOGUE.ventPanelNeedTool); return; }
  f.ventPanelOpen = true; world.applyState(f);
  Snd.play('creak', { vol: .45 }); addRecord('세탁실 환풍구 패널을 열었다 — 칠성의 낙서');
  talk(DIALOGUE.ventPanelOpen);
}
function doBreaker() {
  const f = S.flags;
  if (f.fuseIn) { talk([['n', '배전함 D-13. CCTV 회로에 불이 들어오지 않는다.']]); return; }
  if (!has('fuse')) { f.breakerOpen = true; world.applyState(f); Snd.play('creak', { vol: .35 }); talk(DIALOGUE.breakerNoFuse); return; }
  drop('fuse'); f.fuseIn = true; f.breakerOpen = true; f.camOff = true; S.camCool = 0; world.applyState(f);
  Snd.play('latch', { vol: .8 }); Snd.play('click', { vol: .6, delay: .15 });
  addRecord('배전함에 예비 휴즈를 끼웠다 — CCTV 꺼짐');
  talk(DIALOGUE.breakerDone);
}
function doLocker() {
  const f = S.flags;
  if (f.lockerOpen) { talk(DIALOGUE.lockerNoNeed); return; }
  openPad({ title: '3번 사물함 자물쇠', sub: '4자리 숫자', len: 4, submit: c => c === '1314' ? { ok: true, msg: '딸깍 — 열렸다' } : { ok: false, msg: '자물쇠가 풀리지 않는다.' }, onSuccess: () => { f.lockerOpen = true; world.applyState(f); Snd.play('latch', { vol: .9 }); Snd.play('creak', { vol: .4, delay: .1 }); give('card'); addRecord('3번 사물함을 열었다 (1314) — 보안 카드 획득'); talk(DIALOGUE.lockerDone); } });
}
function doValve() {
  const f = S.flags;
  if (f.valveOff) { talk(DIALOGUE.valveAlready); return; }
  f.valveOff = true; world.applyState(f); Snd.setSteam(false); Snd.play('valve', { vol: .8 });
  addRecord('세탁실 증기 밸브를 잠갔다.');
  talk(DIALOGUE.valveTurned);
}
function doGate() {
  const f = S.flags;
  if (f.gateOpen) { talk([['n', '열린 13동 철문. 안쪽은 보안실이다.']]); return; }
  if (!has('card')) { talk(DIALOGUE.gateNoCard); return; }
  f.gateOpen = true; world.applyState(f);
  Snd.play('card', { vol: .9 }); Snd.play('beep2', { vol: .8, delay: .12 }); Snd.play('door', { vol: .8, delay: .35 });
  addRecord('13동 철문을 열었다 — 보안실 진입');
  talk(DIALOGUE.gateOk);
}
function doExit() {
  const f = S.flags;
  if (f.exitOpen) { talk(DIALOGUE.exitAlreadyOpen); return; }
  if (!has('card')) { talk(DIALOGUE.exitNeedCard); return; }
  Snd.play('card', { vol: .9 }); Snd.play('beep2', { vol: .8, delay: .12 });
  talk(DIALOGUE.exitSwipe, () => {
    openPad({ title: '비상구 잠금 단말기', sub: '4자리 코드', len: 4, submit: c => c === '2857' ? { ok: true, msg: '잠금 해제' } : { ok: false, msg: '코드가 맞지 않는다.' }, onSuccess: () => {
      f.exitOpen = true; world.applyState(f); Snd.play('unlock', { vol: .9 }); Snd.play('door', { vol: .95, delay: .3 });
      addRecord('비상구를 열었다 — 카드 + 코드 2857');
      talk(DIALOGUE.exitOpened);
    } });
  });
}

// 문서들
function openBoard() {
  const f = S.flags;
  addEv('board');
  ui.snd && null;
  openRead({
    title: '제13동 생활 수칙 — 게시판',
    body: `<p><b>제13동 생활 수칙</b></p>
<p>1. 22:00 소등 — 모든 전등을 끈다.</p>
<p>2. 22:30 야간 순검 — 호응할 것.</p>
<p>3. 23:00 점호 — 자리에 없으면 형기 +3년.</p>
<p>4. 세탁·작업실 사용은 21시까지.</p>
<p style="color:#a3271b"><b>5. 복도 배전함은 CCTV 회로다. 절대 손대지 말 것.</b></p>
<p class="hand">덧붙임: 비상구 잠금 = 카드 + 4자리 코드. 카드 여분은 세탁실 3번 사물함에 둔다.</p>
<p class="stamp">교도관 황만석</p>`,
    onClose: () => { ui.sub('n|22:00 소등 · 22:30 순검 · 23:00 점호. 그리고 배전함은 CCTV 회로.', 4.5); },
  });
}
function openGuard() {
  openRead({
    title: '교도관 황만석 — 근무 수첩',
    body: `<p>21:30 13동 복도 이상 없음.</p><p>22:00 소등.</p><p>22:30 야간 순검 — 13동 복도, 서쪽부터.</p><p>23:00 점호 — 자리에 없으면 형기 +3년.</p>
<p>비상구: 코드 4자리 + 보안 카드.</p><p>카드 여분은 세탁실 3번 사물함에 둔다는 소문.</p><p>코드는 소장 원장에 적혀 있다. 난 외우는 걸 못 해서.</p>
<p class="hand">— 커피 사 올 사람, 나 말고 또 있나.</p>`,
  });
}
function ledgerBody() {
  const hot = S.flags.ledgerHot;
  return `<p><b>세탁 · 작업실 일지</b></p>
<p>화 — 세탁망 12개, 작업복 8벌</p><p>수 — 건조기 4대 가동</p><p>목 — 배수구 막힘, 수리 요청</p>
<p>금 — 사물함 3번 잠금 이상. 수리 필요.</p>
${hot ? `<p style="margin-top:10px">…종이 뒷면, 열에 눌린 자리로 글씨가 떠올랐다.</p><p class="hot">앞 두 자리 — 28</p>` : `<p class="hand" style="margin-top:10px">(뒷면이 텅 비어 있다. 뭔가 지워진 것 같기도 하다.)</p>`}`;
}
function openLedger() {
  const f = S.flags;
  openRead({
    title: '세탁 · 작업실 일지',
    body: ledgerBody(),
    actions: (!f.ledgerHot && has('match')) ? [{ label: '🔥 성냥으로 가열한다', fn: () => heatLedger() }] : [],
    onClose: () => { if (!f.ledgerHot && !has('match')) ui.sub('n|뒷면이 텅 비어 있다. 열을 가하면 뭔가 보일 것 같은데.', 4); },
  });
}
function heatLedger() {
  const f = S.flags;
  if (f.ledgerHot) return;
  if (!has('match')) { ui.sub('n|성냥이 있어야 종이를 가열할 수 있다.', 3.2); return; }
  f.ledgerHot = true; world.applyState(f);
  Snd.play('heat', { vol: .9 });
  closeReadForTalk();
  addEv('ledger');
  addRecord('작업 일지를 가열했다 — 「앞 두 자리 28」');
  talk([['x', '종이가 우그러지고, 열에 눌린 자리로 글씨가 천천히 떠올랐다.\n「앞 두 자리 — 28」'], ['me', '…28. 비상구 코드의 앞 두 자리인가.']]);
}
function openWarden() {
  const f = S.flags;
  f.wardenRead = true;
  addEv('warden');
  addRecord('소장의 원장을 읽었다 — 5월 7일, 그리고 뒷자리 57');
  openRead({
    title: '소장의 원장 — 5월',
    body: `<p><b>5월 7일</b> — 0419 입소.</p>
<p>현장에 있었다는 증인은 하나도 없다. 그런데 현장에서 0419의 지문이 나왔다.</p>
<p>어디서 가져다 놓은 것인지는 비밀이다.</p>
<p style="margin-top:10px">…잠깐. 이건. 내가 그날 현장에 없었다는 뜻이다.</p>
<p style="margin-top:10px">원장 아래, 다른 색 잉크로 적힌 메모.</p>
<p class="hot">「비상구 코드 뒤 두 자리 — 0419를 가둔 날(월·일).」</p>
<p class="stamp">소장</p>`,
    onClose: () => { ui.sub('me|5월 7일… 뒷 두 자리는 57이네.', 4.2); },
  });
}

// ── 이동 · 시선 ──────────────────────────────────────────────
function tryMove(dt) {
  const k = Math.min(1, Math.hypot(mv[0], mv[1]));
  const sp = 1.78 * (k > .05 ? Math.max(.38, k) : 0);
  const l = Math.hypot(mv[0], mv[1]) || 1, mx = mv[0] / l, my = mv[1] / l;
  const a = p.yaw;
  const vx = (-Math.sin(a) * my + Math.cos(a) * mx) * sp * dt;
  const vz = (-Math.cos(a) * my - Math.sin(a) * mx) * sp * dt;
  const ox = p.x, oz = p.z;
  let nx = ox, nz = oz;
  if (canStand(nx + vx, nz + vz)) { nx += vx; nz += vz; }
  else if (canStand(nx + vx, nz)) nx += vx;
  else if (canStand(nx, nz + vz)) nz += vz;
  p.x = nx; p.z = nz;
  const d = Math.hypot(nx - ox, nz - oz);
  const v = dt ? d / dt : 0;
  p.vel += ((v > .15 ? Math.min(1.1, v / 1.78) : 0) - p.vel) * Math.min(1, dt * 8);
  p.dist += d; p.bob += d / .64 * Math.PI;
  if (p.dist > .64) {
    p.dist = 0;
    Snd.play(Math.random() < .5 ? 'foot' : 'foot2', { vol: .55 * (0.8 + Math.random() * .3), rate: .92 + Math.random() * .16 });
  }
}

// ── 중심 조준 → 지점 찾기 ────────────────────────────────────
function currentRegionSpots() {
  const z = S.zone, out = [];
  for (const s of world.spotList) if (s.region === z) out.push(s);
  // 문 앞(연결 통로)에서는 양쪽 방도 허용
  if (z === 'corr') {
    if (Math.abs(p.z - 0.58) < 0.6 && p.x < -1.2) for (const s of world.spotList) if (s.region === 'cell') out.push(s);
  }
  return out;
}
function pickSpot(ndcx, ndcy) {
  raycaster.setFromCamera(ndc.set(ndcx, ndcy), camera);
  const dir = raycaster.ray.direction;
  const o = camera.position;
  let best = null, bestScore = 1e9;
  const list = currentRegionSpots();
  for (const s of list) {
    tmpV.set(s.pos.x - o.x, s.pos.y - o.y, s.pos.z - o.z);
    const dist = tmpV.length(); if (dist > s.range) continue;
    const dot = tmpV.dot(dir) / dist;
    if (dot <= 0.2) continue;
    const ang = Math.acos(Math.min(1, dot));
    const allow = Math.atan2(s.r * .95, dist) + 0.035;
    if (ang > allow) continue;
    const score = ang / allow + dist * .03;
    if (score < bestScore) { bestScore = score; best = s; }
  }
  return best;
}
function refresh() {
  // 현재 조준 지점 계산하여 HUD 표시
  curAim = (S.state === 'play') ? pickSpot(0, 0) : null;
  if (!curAim) {
    ui.aim(null); ui.act(null); ui.back(!!S.sel);
    return;
  }
  let label = labelFor(curAim), useIt = false;
  if (S.sel && useAvailable(curAim, S.sel)) { label = `＋ ${ITEM[S.sel].t} 사용`; useIt = true; }
  ui.aim(curAim.name, useIt ? `${ITEM[S.sel].t} 사용` : label, useIt);
  ui.act(useIt ? `${ITEM[S.sel].t} 사용` : label, () => invokeSpot(curAim));
  ui.back(!!S.sel);
}
function invokeSpot(spot) {
  if (!spot || S.state !== 'play') return;
  if (S.sel && useAvailable(spot, S.sel)) {
    const fn = USE[spot.id][S.sel]; Snd.play('click', { vol: .4 }); fn(); return;
  }
  Snd.play('click', { vol: .35 }); doAct(spot);
}
function tapAt(sx, sy) {
  const nx = (sx / ui.w) * 2 - 1, ny = -((sy / ui.h) * 2 - 1);
  const s = pickSpot(nx, ny);
  if (s) { invokeSpot(s); return; }
  if (S.sel) { /* 허공을 눌러도 유지 */ }
}

// ── 입력 ─────────────────────────────────────────────────────
let jm = null, lk = null;
function bindInput() {
  const cv = $('#c'), J = $('#joy'), K = $('#knob');
  const act = () => S.state === 'play';
  cv.addEventListener('pointerdown', e => {
    if (!act()) return;
    Snd.start();
    const x = ui.sx(e), y = ui.sy(e);
    const pt = { id: e.pointerId, x, y, x0: x, y0: y, t: e.timeStamp, mv: 0, joy: false, on: false };
    if (e.pointerType !== 'mouse' && x < ui.w * .42 && !jm) { pt.joy = true; jm = pt; return; }
    if (lk) return;
    lk = pt;
  });
  addEventListener('pointermove', e => {
    if (!act()) return;
    if (jm && e.pointerId === jm.id) {
      const x = ui.sx(e), y = ui.sy(e);
      let dx = x - jm.x0, dy = y - jm.y0; const l = Math.hypot(dx, dy);
      if (!jm.on && l > 10) { jm.on = true; J.style.left = jm.x0 + 'px'; J.style.top = jm.y0 + 'px'; J.classList.add('on'); }
      jm.mv = Math.max(jm.mv, l);
      if (!jm.on) return;
      if (l > 46) { dx *= 46 / l; dy *= 46 / l; }
      K.style.transform = `translate(${dx}px,${dy}px)`;
      const k = Math.hypot(dx, dy) / 46;
      mv[0] = k < .14 ? 0 : dx / 46; mv[1] = k < .14 ? 0 : -dy / 46;
    } else if (lk && e.pointerId === lk.id) {
      const x = ui.sx(e), y = ui.sy(e);
      const dx = x - lk.x, dy = y - lk.y;
      lk.x = x; lk.y = y; lk.mv += Math.hypot(dx, dy);
      if (lk.mv < 10) return;
      const f = .0046 * ui.sens;
      p.yaw -= dx * f;
      p.pitch = clamp(p.pitch - dy * f * .85, -1.15, 1.12);
    }
  });
  const up = e => {
    const cancel = e.type === 'pointercancel';
    if (jm && e.pointerId === jm.id) {
      const q = jm; jm = null; mv[0] = 0; mv[1] = 0; J.classList.remove('on'); K.style.transform = '';
      if (!cancel && act() && !q.on && q.mv < 14 && e.timeStamp - q.t < 700) tapAt(ui.sx(e), ui.sy(e));
    } else if (lk && e.pointerId === lk.id) {
      const q = lk; lk = null;
      if (!cancel && act() && q.mv < 14 && e.timeStamp - q.t < 700) tapAt(ui.sx(e), ui.sy(e));
    }
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (e.target === cv) e.preventDefault(); }, { passive: false });

  addEventListener('keydown', e => {
    if (e.code === 'Escape') {
      if (S.state === 'play') pauseGame();
      else if (S.state === 'read') ui.closeRead();
      else if (S.state === 'pad') { ui.closePad(); S.state = 'play'; refresh(); }
      else if (S.state === 'book') hooks0().onBookClose();
      else if (S.state === 'dlg') ui.dlgAdvance();
      return;
    }
    if (S.state === 'dlg' && (e.code === 'Space' || e.code === 'Enter')) { ui.dlgAdvance(); e.preventDefault(); return; }
    if (S.state !== 'play') return;
    if (/^(Key[WASD]|Arrow)/.test(e.code)) {
      keys[e.code] = 1; syncKeys(); e.preventDefault(); Snd.start();
    } else if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') {
      if (curAim) { invokeSpot(curAim); e.preventDefault(); }
    }
  });
  addEventListener('keyup', e => { if (keys[e.code]) { keys[e.code] = 0; syncKeys(); } });
  addEventListener('resize', () => {
    const f = ui.fit();
    camera.aspect = f.w / f.h; camera.updateProjectionMatrix();
    renderer.setPixelRatio(lowfx ? Math.min(.5, 560 / Math.max(f.w, f.h)) : Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(f.w, f.h, false);
    jm = null; lk = null; mv[0] = 0; mv[1] = 0; ui.e.joy.classList.remove('on');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.state === 'play') pauseGame(); } else { if (S.state === 'pause') Snd.mute(true); } });
}
function syncKeys() {
  mv[0] = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  mv[1] = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
}

// ── UI 훅 ────────────────────────────────────────────────────
let credFrom = 'title';
function hooks0() {
  return {
    onSnd: (n, v) => { if (Snd) Snd.play(n, { vol: v == null ? .5 : v }); },
    onStart: () => { if (S.state === 'title') { startFresh(); } },
    onResume: () => { if (S.state === 'title') resumeSaved(); },
    onPause: () => { if (S.state === 'play') pauseGame(); },
    onContinue: () => { if (S.state === 'pause') { S.state = 'play'; Snd.mute(false); ui.pan(null); refresh(); } },
    onRedo: () => { clearSave(); freshState(); world.applyState(S.flags, true); S.sel = null; Snd.mute(false); beginPlay(true, '21:45 — 다시, 소등 15분 전'); },
    onTitle: () => { clearSave(); if (ui.dlgState) ui.closeDialog(); goTitle(); },
    onCred: () => { credFrom = S.state === 'pause' ? 'menu' : 'title'; ui.showCred(); },
    onCredClose: () => { if (credFrom === 'menu') ui.showMenu(uiVals()); else ui.showTitle(loadSave() ? '저장됨' : null); },
    onRadio: () => { Snd.start(); useRadio(); },
    onNote: () => {
      if (S.state === 'play') {
        S.state = 'book'; ui.noteClear(); ui.aim(null); ui.act(null); ui.back(false); mv[0] = 0; mv[1] = 0;
        ui.openBook({ objectives: objectives(), evidence: EV_ORDER.filter(id => S.ev.includes(id)).map(id => ({ id, ...EV[id] })), records: S.records }, ui.bookTab);
      }
    },
    onBookClose: () => { if (S.state === 'book') { ui.closeBook(); S.state = 'play'; refresh(); } },
    onInv: (id) => { if (S.state === 'play') selectItem(id); },
    onAct: () => { },
    onBack: () => { if (S.state === 'play' && S.sel) selectItem(S.sel); },
    onSens: v => { ui.sens = v; localStorage.setItem('p13_sens', v); },
    onVol: v => { Snd.setVol(v); localStorage.setItem('p13_vol', v); },
    onMvol: v => { Snd.setMusicVol(v); localStorage.setItem('p13_mvol', v); },
    onBri: v => { document.documentElement.style.setProperty('--bri', v); localStorage.setItem('p13_bri', v); },
    onPadClose: () => { S.state = 'play'; refresh(); },
    onAgain: () => { clearSave(); freshState(); world.applyState(S.flags, true); S.sel = null; Snd.mute(false); Snd.start(); beginPlay(true, '21:45 — 다시, 소등 15분 전'); },
    onHome: () => { clearSave(); goTitle(); },
  };
}
function uiVals() {
  const g = (k, d) => { const v = parseFloat(localStorage.getItem(k)); return isNaN(v) ? d : v; };
  return { sens: g('p13_sens', 1), vol: g('p13_vol', 1), mv: g('p13_mvol', 1), bri: g('p13_bri', 1) };
}
function pauseGame() {
  if (S.state !== 'play') return;
  save(); S.state = 'pause'; Snd.mute(true); mv[0] = 0; mv[1] = 0; jm = null; lk = null; ui.e.joy.classList.remove('on');
  ui.showMenu(uiVals());
}
function objectives() {
  const f = S.flags;
  return [
    { done: f.footOpen, text: '13-B호 발치함을 연다 (3자리 자물쇠)' },
    { done: f.ventOpen, text: '환풍구 격자를 뜯는다 (숟가락)' },
    { done: f.lightsOut, text: '22:00 소등 — 철문이 열리기를 기다린다' },
    { done: f.fuseIn, text: '복도 배전함에 예비 휴즈를 넣는다' },
    { done: f.lockerOpen, text: '세탁실 3번 사물함을 연다 (보안 카드)' },
    { done: f.ledgerHot, text: '작업 일지의 숨은 글씨를 드러낸다' },
    { done: f.wardenRead, text: '보안실 — 소장의 원장을 읽는다' },
    { done: f.exitOpen, text: '비상구 문을 연다 (카드 + 4자리 코드)' },
  ];
}

// ── 시간 · 이벤트 ────────────────────────────────────────────
function gameMinute() { return START_MIN + Math.floor(S.time / SEC_PER_MIN); }
function onLightsOut() {
  const f = S.flags;
  f.lightsOut = true; f.cellGateOpen = true;
  world.applyState(f);
  Snd.play('clunk', { vol: .8 }); Snd.play('latch', { vol: .8, delay: .25 }); Snd.play('creak', { vol: .6, delay: .5 });
  addRecord('22:00 소등 — 13-B 철문이 스르륵 열렸다.');
  ui.radioBuzz();
  ui.sub('n|22:00 — 소등. 복도 불이 꺼지고, 어둠 속에서 13-B 철문이 스르륵 열린다.', 5.2);
  refreshZone();
  save();
}
function onPatrol() {
  S.patrolDone = true;
  addRecord('22:30 야간 순검 — 황소가 복도를 지나갔다.');
  Snd.play('guard', { vol: .5 }); Snd.play('guard', { vol: .5, delay: .55, rate: .95 }); Snd.play('guard', { vol: .45, delay: 1.1, rate: .9 });
  ui.radioBuzz();
  ui.sub('qs|조용히 해. 황소가 순검 돈다. …지나갔다.', 4.6);
  save();
}
function caught() {
  if (S.state === 'end') return;
  S.state = 'end'; S.won = false; clearSave(); Snd.play('caught', { vol: .9 }); Snd.mute(false);
  ui.aim(null); ui.act(null); ui.back(false); ui.sub('');
  document.body.classList.remove('play');
  ui.showEnd({ win: false, tStr: '23:00', reason: '야간 점호 때 0419의 침대가 비어 있었다. 황소: 「거봐, CCTV는 안 틀린다고 했잖아.」' });
}
function winGame() {
  if (S.state === 'end') return;
  S.state = 'end'; S.won = true; clearSave();
  Snd.play('fanfare', { vol: .9 });
  // 화면 캡처 (폴라로이드)
  renderer.render(scene, camera);
  let photo = null;
  try { photo = renderer.domElement.toDataURL('image/jpeg', .82); } catch (e) { }
  ui.aim(null); ui.act(null); ui.back(false); ui.sub('');
  const info = endingInfo({ time: S.time, ev: S.ev, hints: S.hints });
  ui.showEnd({ win: true, ...info, photo });
}
function updatePlay(dt) {
  S.time += dt;
  tryMove(dt);
  // 구역
  const z = regionOf(p.x, p.z);
  if (z !== S.zone) { S.zone = z; refreshZone(); }
  // 카메라 감시
  const f = S.flags;
  if (S.camCool > 0) S.camCool -= dt;
  if (S.zone === 'corr' && !f.camOff && !(S.camCool > 0) && world.camTarget) {
    const d = Math.hypot(p.x - world.camTarget.x, p.z - world.camTarget.z);
    if (d < 1.28) S.camExpose += dt; else S.camExpose = Math.max(0, S.camExpose - dt * 1.5);
    if (S.camExpose > .55) camAlert();
  } else S.camExpose = 0;
  // 이벤트
  const gm = gameMinute();
  if (!f.lightsOut && gm >= LIGHTS_MIN) onLightsOut();
  if (f.lightsOut && !S.patrolDone && gm >= PATROL_MIN) onPatrol();
  if (gm >= CHECK_MIN) { caught(); return; }
  // 엔딩 (비상구 밖으로)
  if (f.exitOpen && p.z > 12.32) { winGame(); return; }
  // 조준 갱신
  scanT += dt; if (scanT > .08) { scanT = 0; refresh(); }
  // 저장
  saveT += dt; if (saveT > 2) { saveT = 0; save(); }
}
function camAlert() {
  S.camExpose = 0; S.camCool = 6; S.time += 6 * SEC_PER_MIN;
  ui.flash(); Snd.play('buzzer', { vol: .8 }); Snd.play('alarm', { vol: .5 });
  // 안전한 곳(복도 북쪽)으로 밀려남
  p.x = 0; p.z = Math.min(p.z, 1.25); if (p.z > 1.25) p.z = 1.25; p.z = Math.max(p.z, 0.9);
  addRecord('CCTV에 찍혔다 — 황소가 본다 (+6분)');
  ui.sub('gd|어이! 거기 누구야!', 2.6);
  setTimeout(() => { if (S.state === 'play') ui.sub('n|CCTV가 잠깐 꺼졌다. 지금 지나가자.', 4); }, 2700);
}
function refreshZone(force) {
  const z = S.zone;
  const zone = z === 'cell' ? 'cell' : z === 'corr' ? 'corridor' : z === 'laundry' ? 'laundry' : 'security';
  Snd.setZone(zone, { lightsOut: S.flags.lightsOut, steamOn: !S.flags.valveOff });
}

// ── 루프 ─────────────────────────────────────────────────────
let last = 0;
let perfAcc = 0, perfN = 0, perfStep = 0, prBase = 0;
function tunePerf(raw) {
  if (lowfx || perfStep >= 3) return;
  if (raw < .25) { perfAcc += raw; perfN++; }
  if (perfN >= 50) { const m = perfAcc / perfN; perfAcc = 0; perfN = 0; if (m > .026) { perfStep++; renderer.setPixelRatio(Math.max(.55, prBase * (1 - .22 * perfStep))); } }
}
function loop(t) {
  requestAnimationFrame(loop);
  const raw = (t - last) / 1000 || 0;
  const dt = Math.min(.05, raw); last = t; tNow = t / 1000;
  if (S.state === 'play') tunePerf(raw);
  if (S.state === 'title') {
    // 타이틀 배경: 감방을 천천히 비춘다
    const sw = Math.sin(tNow * .22) * .06;
    camera.position.set(TITLE_VIEW.x, EYE + Math.sin(tNow * .5) * .015, TITLE_VIEW.z);
    camera.rotation.set(TITLE_VIEW.pitch, TITLE_VIEW.yaw + sw, 0);
    world.update(dt, tNow, S, p);
  } else if (S.state === 'play' || S.state === 'dlg' || S.state === 'pad' || S.state === 'read' || S.state === 'book') {
    if (S.state === 'play') updatePlay(dt);
    const bx = Math.sin(p.bob) * .0025 * p.vel;
    camera.position.set(p.x, EYE + Math.sin(p.bob * 2) * .012 * p.vel, p.z);
    camera.rotation.set(p.pitch, p.yaw, bx);
    world.update(dt, tNow, S, p);
  } else if (S.state === 'pause' || S.state === 'end' || S.state === 'card') {
    world.update(0, tNow, S, p);
  }
  ui.tick(dt);
  renderer.render(scene, camera);
  if (t - lastClockUi > 200) { lastClockUi = t; updateClock(); }
}

// ── 디버그/테스트 API ────────────────────────────────────────
window.__P = {
  S, p, canStand, SPAWN, get world() { return world; }, get ui() { return ui; }, get renderer() { return renderer; }, get camera() { return camera; }, get snd() { return Snd; },
  teleport(x, z, yaw, pitch) { p.x = x; p.z = z; if (yaw != null) p.yaw = yaw; if (pitch != null) p.pitch = pitch; mv[0] = 0; mv[1] = 0; S.zone = regionOf(x, z); refreshZone(); camera.position.set(p.x, EYE, p.z); camera.rotation.set(p.pitch, p.yaw, 0); camera.updateMatrixWorld(true); refresh(); },
  face(x, z, yaw, pitch) { p.x = x; p.z = z; p.yaw = yaw; p.pitch = pitch || 0; },
  view(id, off = 1.35, y ) {
    const s = world.spots[id]; if (!s) return false;
    // 방 중심 쪽에서 지점을 바라본다
    const cx = (ROOM[s.region === 'corr' ? 'corr' : s.region] || ROOM.cell).x0, cxm = (ROOM[s.region === 'corr' ? 'corr' : s.region] || ROOM.cell);
    const ctr = s.region === 'cell' ? { x: -3.9, z: 0.2 } : s.region === 'corr' ? { x: 0, z: s.pos.z + (s.pos.z > 1 ? -1.6 : 1.6) } : s.region === 'laundry' ? { x: -1.4, z: -9.4 } : { x: 0.2, z: 9.6 };
    let dx = ctr.x - s.pos.x, dz = ctr.z - s.pos.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    p.x = s.pos.x + dx * off; p.z = s.pos.z + dz * off;
    // 안전한 자리로 보정
    let tries = 0; while (!canStand(p.x, p.z) && tries++ < 40) { p.x += dx * .15; p.z += dz * .15; }
    const vx = s.pos.x - p.x, vy = s.pos.y - EYE, vz = s.pos.z - p.z; const hl = Math.hypot(vx, vz);
    p.yaw = Math.atan2(-vx, -vz); p.pitch = clamp(Math.atan2(vy, hl), -1.1, 1.1);
    S.zone = regionOf(p.x, p.z); refreshZone();
    camera.position.set(p.x, EYE, p.z); camera.rotation.set(p.pitch, p.yaw, 0); camera.updateMatrixWorld(true);
    refresh();
    return { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch };
  },
  act(id) { const s = world.spots[id]; if (!s) return 'no-spot'; if (S.state !== 'play') return 'state:' + S.state; doAct(s); return S.state; },
  use(item, id) { if (!S.inv.includes(item)) return 'no-item'; S.sel = item; ui.inv(S.inv, S.sel, null); const s = world.spots[id]; if (!s) return 'no-spot'; invokeSpot(s); return S.state; },
  aim() { return curAim && curAim.id; },
  rayAt(nx, ny) {
    raycaster.setFromCamera(ndc.set(nx, ny), camera);
    const hits = raycaster.intersectObjects(scene.children, true).slice(0, 4);
    return hits.map(h => { let nrm = null; if (h.face) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); nrm = n.toArray().map(v => +v.toFixed(2)); } return { d: +h.distance.toFixed(2), mat: h.object.material && h.object.material.type, col: h.object.material && h.object.material.color ? h.object.material.color.getHexString() : '', map: !!(h.object.material && h.object.material.map), pos: h.object.getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(1)), nrm, geoSz: h.object.geometry.parameters ? [h.object.geometry.parameters.width, h.object.geometry.parameters.height] : null, uv: h.uv ? [h.uv.x, h.uv.y].map(v => +v.toFixed(2)) : null }; });
  },
  probe() {
    raycaster.setFromCamera(ndc.set(0, 0), camera);
    const dir = raycaster.ray.direction, o = camera.position;
    const out = { zone: S.zone, o: [o.x, o.y, o.z], dir: [dir.x, dir.y, dir.z], list: currentRegionSpots().length, cand: [] };
    for (const s of currentRegionSpots()) {
      tmpV.set(s.pos.x - o.x, s.pos.y - o.y, s.pos.z - o.z);
      const dist = tmpV.length(); const dot = tmpV.dot(dir) / dist;
      const ang = Math.acos(Math.min(1, dot)); const allow = Math.atan2(s.r * .95, dist) + 0.035;
      if (dist < (s.range + .6)) out.cand.push([s.id, +dist.toFixed(2), +ang.toFixed(3), +allow.toFixed(3)]);
    }
    return out;
  },
  refresh() { refresh(); },
  skipTime(mins) { S.time += mins * SEC_PER_MIN; },
  padKey(k) { ui.padKey(k); },
  start() { localStorage.removeItem(SAVE_KEY); startFresh(); },
  resume() { resumeSaved(); },
  book() { hooks0().onNote(); },
};

// ── 시작 ─────────────────────────────────────────────────────
boot().catch(e => {
  console.error(e);
  const q = $('#err'); if (q) { q.textContent = '화면을 못 켰어: ' + (e && e.message ? e.message : e); q.style.display = 'block'; }
  const l = $('#load'); if (l) l.classList.remove('on');
});
