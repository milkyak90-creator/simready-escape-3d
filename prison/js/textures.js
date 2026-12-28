// ════════════════════════════════════════════════════════════
//  textures.js — 모든 그림을 Canvas 2D로 직접 그린다 (외부 이미지 없음)
//  벽·바닥·간판·달력·낙서·게시판·CCTV 화면·증거 사진·소지품 아이콘
// ════════════════════════════════════════════════════════════
import * as THREE from 'three';

const F = (w, s, fam = '"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif') => `${w} ${s}px ${fam}`;
const SERIF = '"Myeongjo","Noto Serif KR","Nanum Myeongjo","Batang","Apple SD Gothic Neo",serif';

function rnd(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function mk(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  return [c, x];
}

// 노이즈 얼룩 — 벽·바닥 공통 재질감
function grime(x, w, h, r, n, aMax = .18, dark = true) {
  for (let i = 0; i < n; i++) {
    const px = r() * w, py = r() * h, rad = 8 + r() * (w * .22);
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    const a = r() * aMax;
    const col = dark ? `rgba(20,18,14,${a})` : `rgba(230,225,210,${a})`;
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
}
function speckle(x, w, h, r, n, a = .07) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = r() < .5 ? `rgba(255,255,255,${r() * a})` : `rgba(0,0,0,${r() * a})`;
    x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}
function streaks(x, w, h, r, n, col = 'rgba(22,20,15,.22)') {
  for (let i = 0; i < n; i++) {
    const px = r() * w, py = r() * h * .5, len = h * (.15 + r() * .5), wd = 2 + r() * 9;
    const g = x.createLinearGradient(0, py, 0, py + len);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px, py, wd, len);
  }
}
function crack(x, r, x0, y0, len, col = 'rgba(12,12,10,.5)', lw = 1.2) {
  let px = x0, py = y0, a = r() * 6.28;
  x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(px, py);
  for (let i = 0; i < len; i++) {
    a += (r() - .5) * 1.3; px += Math.cos(a) * (4 + r() * 8); py += Math.sin(a) * (4 + r() * 8);
    x.lineTo(px, py);
  }
  x.stroke();
}

// ── 재질 텍스처 ─────────────────────────────────────────────
function texConcWall() {
  const [c, x] = mk(512, 512), r = rnd(11);
  x.fillStyle = '#6f746d'; x.fillRect(0, 0, 512, 512);
  grime(x, 512, 512, r, 90, .22);
  grime(x, 512, 512, r, 22, .05, false);
  streaks(x, 512, 512, r, 22);
  speckle(x, 512, 512, r, 1400, .10);
  // 거푸집 이음매 · 구멍
  x.strokeStyle = 'rgba(28,28,24,.32)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, 256); x.lineTo(512, 256); x.moveTo(256, 0); x.lineTo(256, 512); x.stroke();
  for (const [px, py] of [[40, 40], [216, 40], [296, 40], [472, 40], [40, 296], [216, 296], [296, 296], [472, 296]]) {
    const g = x.createRadialGradient(px, py, 0, px, py, 8);
    g.addColorStop(0, 'rgba(10,10,8,.55)'); g.addColorStop(1, 'rgba(10,10,8,0)');
    x.fillStyle = g; x.fillRect(px - 8, py - 8, 16, 16);
  }
  for (let i = 0; i < 5; i++) crack(x, r, r() * 512, r() * 512, 14 + r() * 16);
  return c;
}
function texWallBand() { // 아래쪽 페인트 띠 (높이 약 1.15m, 가로 2m)
  const [c, x] = mk(512, 288), r = rnd(23);
  x.fillStyle = '#33443f'; x.fillRect(0, 0, 512, 288);
  // 칠이 벗겨진 자리 (바닥 가까이, 크고 드문드문)
  for (let i = 0; i < 8; i++) {
    const px = r() * 512, py = 214 + r() * 56, w = 18 + r() * 46, h = 5 + r() * 10;
    x.fillStyle = 'rgba(92,96,88,.55)';
    x.beginPath(); x.ellipse(px, py, w / 2, h / 2, r() * 3, 0, 7); x.fill();
  }
  grime(x, 512, 288, r, 60, .3);
  speckle(x, 512, 288, r, 800, .09);
  // 위·아래 경계선
  x.fillStyle = 'rgba(20,24,22,.5)'; x.fillRect(0, 0, 512, 5);
  x.fillStyle = 'rgba(14,14,12,.55)'; x.fillRect(0, 270, 512, 18);
  stripesDirt(x, 512, 288, r);
  return c;
}
function stripesDirt(x, w, h, r) { // 물때 세로 줄
  for (let i = 0; i < 14; i++) {
    const px = r() * w, wd = 3 + r() * 10, len = 40 + r() * (h - 60);
    const g = x.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(18,20,17,.28)'); g.addColorStop(1, 'rgba(18,20,17,0)');
    x.fillStyle = g; x.fillRect(px, 0, wd, len);
  }
}
function texConcFloor() {
  const [c, x] = mk(512, 512), r = rnd(37);
  x.fillStyle = '#585b55'; x.fillRect(0, 0, 512, 512);
  grime(x, 512, 512, r, 110, .3);
  grime(x, 512, 512, r, 40, .08, false);
  speckle(x, 512, 512, r, 2200, .12);
  for (let i = 0; i < 3; i++) crack(x, r, r() * 512, r() * 512, 18 + r() * 18);
  x.strokeStyle = 'rgba(18,18,15,.45)'; x.lineWidth = 2.5;
  x.strokeRect(1, 1, 510, 510);
  return c;
}
function texTileFloor() {
  const [c, x] = mk(512, 512), r = rnd(53), n = 6, s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 66 + r() * 16, tint = r() < .25 ? [v - 6, v - 2, v - 10] : [v - 6, v + 2, v - 4];
    x.fillStyle = `rgb(${tint[0] | 0},${tint[1] | 0},${tint[2] | 0})`;
    x.fillRect(i * s, j * s, s, s);
    // 타일마다 미묘한 명암
    const g = x.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
    g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(0,0,0,.12)');
    x.fillStyle = g; x.fillRect(i * s, j * s, s, s);
  }
  x.strokeStyle = 'rgba(16,17,15,.75)'; x.lineWidth = 3;
  for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke(); }
  grime(x, 512, 512, r, 90, .34);
  grime(x, 512, 512, r, 25, .06, false);
  speckle(x, 512, 512, r, 1200, .1);
  return c;
}
function texTileWall() {
  const [c, x] = mk(512, 512), r = rnd(67), n = 6, s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 168 + r() * 18;
    x.fillStyle = `rgb(${v | 0},${(v - 4) | 0},${(v - 18) | 0})`;
    x.fillRect(i * s, j * s, s, s);
    const g = x.createLinearGradient(i * s, j * s, i * s, j * s + s);
    g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(.35, 'rgba(255,255,255,.02)'); g.addColorStop(1, 'rgba(0,0,0,.16)');
    x.fillStyle = g; x.fillRect(i * s, j * s, s, s);
  }
  x.strokeStyle = 'rgba(52,50,42,.75)'; x.lineWidth = 4;
  for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke(); }
  grime(x, 512, 512, r, 50, .16);
  streaks(x, 512, 512, r, 10, 'rgba(70,60,35,.18)');
  return c;
}
function texCeil() {
  const [c, x] = mk(512, 512), r = rnd(83);
  x.fillStyle = '#3e423e'; x.fillRect(0, 0, 512, 512);
  grime(x, 512, 512, r, 70, .32);
  speckle(x, 512, 512, r, 900, .08);
  x.strokeStyle = 'rgba(14,14,12,.5)'; x.lineWidth = 2; x.strokeRect(1, 1, 510, 510);
  return c;
}
function texShadow() {
  const [c, x] = mk(128, 128);
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.55, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return c;
}
function texDust() {
  const [c, x] = mk(32, 32);
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return c;
}
function texGlow() {
  const [c, x] = mk(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.25, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return c;
}
function texBeam() { // 창문 빛줄기 (위가 밝고 아래로 퍼짐)
  const [c, x] = mk(128, 256);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(190,220,255,.72)'); g.addColorStop(.5, 'rgba(170,205,255,.28)'); g.addColorStop(1, 'rgba(150,190,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 256);
  // 옆으로 부드럽게
  x.globalCompositeOperation = 'destination-in';
  const h = x.createLinearGradient(0, 0, 128, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(.25, 'rgba(0,0,0,1)'); h.addColorStop(.75, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = h; x.fillRect(0, 0, 128, 256);
  return c;
}
function texSteam() {
  const [c, x] = mk(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(235,240,245,.85)'); g.addColorStop(.5, 'rgba(225,232,238,.35)'); g.addColorStop(1, 'rgba(220,230,240,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
}

// ── 글자 그림 헬퍼 ───────────────────────────────────────────
function stencil(x, text, cx, cy, size, color = '#dcd6c2', font = 900, fam = '"Noto Sans KR","Apple SD Gothic Neo",sans-serif', spacing = 0) {
  x.save(); x.font = `${font} ${size}px ${fam}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
  if (spacing) { try { x.letterSpacing = spacing + 'px'; } catch (e) { } }
  x.fillText(text, cx, cy); x.restore();
}
function worn(x, seed, n = 260, a = .55) { // 글자를 긁어먹은 듯
  const r = rnd(seed); x.save(); x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) { x.fillStyle = `rgba(0,0,0,${a * r()})`; x.fillRect(r() * x.canvas.width, r() * x.canvas.height, 1 + r() * 5, 1 + r() * 2); }
  x.restore();
}

function texSign13() { // 복도 북쪽 벽 「제13동」 스텐실
  const [c, x] = mk(768, 256);
  stencil(x, '제13동', 384, 132, 176, 'rgba(214,208,190,.86)', 900, '"Noto Sans KR","Apple SD Gothic Neo",sans-serif', 6);
  const r = rnd(5); x.save(); x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(0,0,0,${.1 + r() * .5})`; x.fillRect(r() * 768, r() * 256, 2 + r() * 8, 1 + r() * 3); }
  x.restore();
  return c;
}
function texPlate(text, sub = '', w = 256, h = 128) {
  const [c, x] = mk(w, h);
  x.fillStyle = '#1d2a3a'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#c8c2ae'; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10);
  const r = rnd(text.length * 7 + text.charCodeAt(0));
  stencil(x, text, w / 2, sub ? h * .42 : h / 2, sub ? h * .46 : h * .56, '#e6e0cc', 900, '"Noto Sans KR",sans-serif', 2);
  if (sub) stencil(x, sub, w / 2, h * .8, h * .17, '#b9b3a0', 700);
  streaks(x, w, h, r, 4, 'rgba(30,20,10,.35)');
  speckle(x, w, h, r, 90, .25);
  return c;
}
function texSign(text, sub, color = '#e2bd72', bg = 'rgba(14,16,18,.85)') {
  const [c, x] = mk(512, 144);
  x.fillStyle = bg; x.fillRect(0, 0, 512, 144);
  x.strokeStyle = color; x.lineWidth = 4; x.strokeRect(6, 6, 500, 132);
  stencil(x, text, 256, sub ? 56 : 72, 62, color, 800, '"Noto Sans KR",sans-serif', 3);
  if (sub) stencil(x, sub, 256, 108, 22, color, 600, '"Noto Sans KR",sans-serif', 5);
  worn(x, text.length * 13, 60, .4);
  return c;
}
function texExitSign() {
  const [c, x] = mk(512, 160);
  x.fillStyle = '#0e6127'; x.fillRect(0, 0, 512, 160);
  x.fillStyle = '#bff5c9'; x.fillRect(8, 8, 496, 144);
  x.fillStyle = '#0e6127'; x.fillRect(14, 14, 484, 132);
  // 비상구 픽토그램 (달리는 사람) — 오른쪽
  x.save(); x.translate(392, 82); x.fillStyle = '#8dffab'; x.strokeStyle = '#8dffab'; x.lineWidth = 9; x.lineCap = 'round';
  x.beginPath(); x.arc(18, -38, 11, 0, 7); x.fill();               // 머리
  x.beginPath(); x.moveTo(8, -22); x.lineTo(-8, 8); x.lineTo(10, 24); x.lineTo(2, 50); x.stroke(); // 몸·앞다리
  x.beginPath(); x.moveTo(-6, 6); x.lineTo(-34, 24); x.lineTo(-30, 50); x.stroke(); // 뒷다리
  x.beginPath(); x.moveTo(6, -14); x.lineTo(34, -8); x.stroke(); // 팔
  x.restore();
  x.fillStyle = '#9cffb6'; x.fillRect(40, 40, 18, 80); x.fillRect(66, 40, 18, 80); // 문
  stencil(x, '비상구', 208, 66, 70, '#9cffb6', 900, '"Noto Sans KR",sans-serif', 4);
  stencil(x, 'EXIT', 210, 122, 30, '#9cffb6', 800, '"Noto Sans KR",sans-serif', 10);
  return c;
}
function texHazard() {
  const [c, x] = mk(256, 64);
  x.fillStyle = '#d8a622'; x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#16171a';
  for (let i = -64; i < 256; i += 44) { x.beginPath(); x.moveTo(i, 64); x.lineTo(i + 22, 64); x.lineTo(i + 22 + 40, 0); x.lineTo(i + 40, 0); x.closePath(); x.fill(); }
  grime(x, 256, 64, rnd(9), 14, .4);
  return c;
}

// 달력 (3월 · 14일 동그라미)
function texCalendar() {
  const [c, x] = mk(384, 512);
  x.fillStyle = '#ece4cf'; x.fillRect(0, 0, 384, 512);
  x.fillStyle = '#8c2418'; x.fillRect(0, 0, 384, 104);
  stencil(x, '3월', 96, 54, 62, '#f4ecd6', 900, SERIF, 4);
  stencil(x, 'MARCH', 266, 54, 30, '#e7c9a0', 700, 'Georgia,serif', 6);
  // 요일
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  x.textAlign = 'center'; x.textBaseline = 'middle';
  days.forEach((d, i) => { x.font = F(700, 22); x.fillStyle = i === 0 ? '#b03024' : '#3a3227'; x.fillText(d, 34 + i * 52.5, 132); });
  x.strokeStyle = 'rgba(60,48,30,.35)'; x.lineWidth = 1.5;
  x.beginPath(); x.moveTo(14, 148); x.lineTo(370, 148); x.stroke();
  // 3월 1일 = 토요일
  const first = 6, total = 31;
  for (let d = 1; d <= total; d++) {
    const idx = first + d - 1, col = idx % 7, row = Math.floor(idx / 7);
    const cx = 34 + col * 52.5, cy = 178 + row * 66;
    if (d === 14) {
      x.beginPath(); x.ellipse(cx, cy, 25, 23, -.1, 0, 7); x.strokeStyle = '#c22a1c'; x.lineWidth = 4; x.stroke();
      x.beginPath(); x.ellipse(cx, cy + 1, 27, 24, .12, 0, 7); x.strokeStyle = 'rgba(194,42,28,.55)'; x.lineWidth = 2; x.stroke();
    }
    x.font = F(d === 14 ? 900 : 600, d === 14 ? 32 : 26); x.fillStyle = col === 0 ? '#b03024' : '#2c261e';
    x.fillText(String(d), cx, cy + 1);
  }
  // 손글씨 메모
  x.save(); x.translate(248, 468); x.rotate(-.06);
  x.font = F(800, 26, SERIF); x.fillStyle = '#a3271b'; x.textAlign = 'center';
  x.fillText('내 생일 · 그날 밤', 0, 0); x.restore();
  grime(x, 384, 512, rnd(91), 16, .14);
  x.strokeStyle = 'rgba(40,30,15,.5)'; x.lineWidth = 2; x.strokeRect(2, 2, 380, 508);
  return c;
}
// 벽에 긁어 새긴 낙서 (투명 배경)
function texScratch() {
  const [c, x] = mk(900, 300);
  x.clearRect(0, 0, 900, 300);
  const lines = ['생일날 도망쳐서 미안하다', '— 칠성'];
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const draw = (t, cx, cy, size, seed) => {
    const r = rnd(seed);
    x.font = `700 ${size}px ${SERIF}`;
    const wsum = x.measureText(t).width;
    let px = cx - wsum / 2;
    for (const ch of t) {
      const cw = x.measureText(ch).width;
      const jx = (r() - .5) * 7, jy = (r() - .5) * 10, rot = (r() - .5) * .22;
      x.save(); x.translate(px + cw / 2 + jx, cy + jy); x.rotate(rot);
      x.lineWidth = 3.4; x.strokeStyle = 'rgba(235,232,220,.82)'; x.lineJoin = 'round';
      x.strokeText(ch, 0, 0);
      x.lineWidth = 1; x.strokeStyle = 'rgba(40,40,36,.9)'; x.strokeText(ch, 1.4, 1.6);
      x.restore();
      px += cw;
    }
  };
  draw(lines[0], 450, 120, 92, 77);
  draw(lines[1], 660, 236, 62, 78);
  // 긁은 자국
  const r = rnd(3); x.strokeStyle = 'rgba(240,238,228,.35)'; x.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) { x.beginPath(); const sx = 60 + r() * 780, sy = 60 + r() * 200; x.moveTo(sx, sy); x.lineTo(sx + 30 + r() * 50, sy + (r() - .5) * 12); x.stroke(); }
  return c;
}
// 13동 생활 수칙 게시판
function texBoard() {
  const [c, x] = mk(1024, 704);
  const r = rnd(41);
  // 코르크
  x.fillStyle = '#5a4326'; x.fillRect(0, 0, 1024, 704);
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${r() < .5 ? '30,20,10' : '120,90,50'},${r() * .16})`; x.fillRect(r() * 1024, r() * 704, 2, 2); }
  x.strokeStyle = '#2a1e10'; x.lineWidth = 26; x.strokeRect(0, 0, 1024, 704);
  x.strokeStyle = '#6d5636'; x.lineWidth = 6; x.strokeRect(16, 16, 992, 672);
  // 종이 1 — 생활 수칙
  x.save(); x.translate(60, 52); x.rotate(-.012);
  x.fillStyle = '#ece6d4'; x.fillRect(0, 0, 540, 600); x.strokeStyle = 'rgba(60,40,15,.35)'; x.lineWidth = 2; x.strokeRect(0, 0, 540, 600);
  x.fillStyle = '#8c2418'; x.fillRect(22, 22, 496, 54);
  stencil(x, '제13동 생활 수칙', 270, 49, 40, '#f6efdc', 900, '"Noto Sans KR",sans-serif', 2);
  const rules = [
    '1. 22:00 소등 — 모든 전등 소등.',
    '2. 22:30 야간 순검 — 호응할 것.',
    '3. 23:00 점호 — 자리에 없으면 형기 +3년.',
    '4. 세탁·작업실 사용은 21시까지.',
    '5. 복도 배전함은 CCTV 회로다.',
    '   절대 손대지 말 것.',
  ];
  x.textAlign = 'left'; x.textBaseline = 'middle';
  rules.forEach((t, i) => {
    x.font = F(i === 5 ? 800 : 700, i === 5 ? 31 : 30);
    x.fillStyle = i === 5 ? '#a3271b' : '#2a241c';
    x.fillText(t, 40, 124 + i * 62);
  });
  x.font = F(600, 22); x.fillStyle = '#5d5140'; x.fillText('— 제13동 교도관 황만석', 330, 560);
  x.restore();
  // 종이 2 — 비상구 점검표
  x.save(); x.translate(640, 60); x.rotate(.03);
  x.fillStyle = '#e7e0cd'; x.fillRect(0, 0, 330, 420); x.strokeStyle = 'rgba(60,40,15,.35)'; x.strokeRect(0, 0, 330, 420);
  stencil(x, '비상구 점검표', 165, 40, 30, '#2a241c', 900, '"Noto Sans KR",sans-serif');
  x.strokeStyle = 'rgba(50,40,25,.4)'; x.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(18, 84 + i * 46); x.lineTo(312, 84 + i * 46); x.stroke(); }
  x.font = F(600, 21); x.fillStyle = '#33291c'; x.textAlign = 'left';
  ['월		이상 없음', '화		이상 없음', '수		이상 없음', '목		코드 변경', '금		이상 없음', '토		이상 없음'].forEach((t, i) => x.fillText(t, 24, 100 + i * 46));
  stencil(x, '잠금: 카드 + 4자리', 165, 378, 26, '#8c2418', 800, '"Noto Sans KR",sans-serif');
  x.restore();
  // 쪽지
  x.save(); x.translate(650, 520); x.rotate(-.05);
  x.fillStyle = '#e9d68a'; x.fillRect(0, 0, 300, 120);
  x.fillStyle = '#2f2a1e'; x.font = F(700, 25, SERIF); x.textAlign = 'left';
  x.fillText('카드 여분은 세탁실', 18, 46); x.fillText('3번 사물함에 둔다.', 18, 82);
  x.restore();
  // 압정
  for (const [px, py] of [[80, 70], [580, 66], [660, 80], [950, 76], [670, 540], [940, 600]]) {
    x.beginPath(); x.arc(px, py, 8, 0, 7); x.fillStyle = '#c0392b'; x.fill();
    x.beginPath(); x.arc(px - 2, py - 2, 3, 0, 7); x.fillStyle = 'rgba(255,255,255,.5)'; x.fill();
  }
  return c;
}
// 배전함 라벨
function texBreaker() {
  const [c, x] = mk(384, 512);
  x.fillStyle = '#4b5250'; x.fillRect(0, 0, 384, 512);
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(0,0,0,.25)');
  x.fillStyle = g; x.fillRect(0, 0, 384, 512);
  x.strokeStyle = '#23282a'; x.lineWidth = 14; x.strokeRect(7, 7, 370, 498);
  // 라벨
  x.fillStyle = '#e2ddcb'; x.fillRect(40, 96, 304, 170);
  x.strokeStyle = '#2a241c'; x.lineWidth = 4; x.strokeRect(40, 96, 304, 170);
  stencil(x, '배전함 D-13', 192, 140, 38, '#22201c', 900, '"Noto Sans KR",sans-serif');
  x.strokeStyle = '#b3311f'; x.lineWidth = 3; x.beginPath(); x.moveTo(50, 166); x.lineTo(334, 166); x.stroke();
  stencil(x, 'CCTV 회로', 192, 196, 34, '#b3311f', 900, '"Noto Sans KR",sans-serif');
  stencil(x, '손대지 말 것', 192, 238, 26, '#3a3328', 700, '"Noto Sans KR",sans-serif');
  // 번개 표시
  x.save(); x.translate(192, 352); x.fillStyle = '#e8b52a'; x.strokeStyle = '#1a1a18'; x.lineWidth = 6; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(14, -62); x.lineTo(-34, 6); x.lineTo(-2, 6); x.lineTo(-18, 62); x.lineTo(36, -10); x.lineTo(4, -10); x.closePath(); x.fill(); x.stroke(); x.restore();
  // 손잡이 홈
  x.fillStyle = '#181c1d'; x.fillRect(300, 318, 26, 70); x.fillStyle = '#9aa2a0'; x.fillRect(304, 330, 18, 12);
  // 휴즈 창 3칸 (가운데 하나 비어 있음)
  for (let i = 0; i < 3; i++) { x.fillStyle = '#14181a'; x.fillRect(44, 304 + i * 0, 0, 0); }
  grime(x, 384, 512, rnd(19), 26, .2);
  return c;
}
// 환풍구 안쪽의 긁힌 안내
function texVentHint() {
  const [c, x] = mk(640, 320);
  x.fillStyle = '#181a19'; x.fillRect(0, 0, 640, 320);
  x.font = F(700, 44, SERIF); x.textAlign = 'center'; x.fillStyle = 'rgba(225,220,205,.85)';
  x.fillText('다음엔 이리로 나가라 — 칠성', 320, 96);
  x.font = F(600, 32, SERIF); x.fillStyle = 'rgba(200,205,215,.75)';
  x.fillText('· 이 덕트는 세탁실 건조기로 통한다', 320, 170);
  x.fillText('· 작업 일지 뒷면 — 불로 뜨겁게 하면 보인다', 320, 228);
  return c;
}
// 교도관 책상 위 수첩 표지 (작은)
function texGuardMemo() {
  const [c, x] = mk(256, 180);
  x.fillStyle = '#2c3440'; x.fillRect(0, 0, 256, 180);
  stencil(x, '근무 수첩', 128, 52, 34, '#e5dfcc', 800, SERIF);
  stencil(x, '황만석', 128, 100, 26, '#b9b3a0', 600, SERIF);
  stencil(x, '13동', 128, 144, 24, '#e2bd72', 700);
  return c;
}
function texPoster() {
  const [c, x] = mk(384, 512);
  x.fillStyle = '#d9cba6'; x.fillRect(0, 0, 384, 512);
  x.fillStyle = '#9d2c1d'; x.fillRect(0, 0, 384, 120);
  stencil(x, '정직한 하루', 192, 62, 56, '#f4ecd6', 900, SERIF, 2);
  // 해 그림
  x.save(); x.translate(192, 268);
  x.fillStyle = '#c58a2a'; x.beginPath(); x.arc(0, 0, 74, 0, 7); x.fill();
  x.strokeStyle = '#c58a2a'; x.lineWidth = 8;
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.beginPath(); x.moveTo(Math.cos(a) * 92, Math.sin(a) * 92); x.lineTo(Math.cos(a) * 116, Math.sin(a) * 116); x.stroke(); }
  x.restore();
  stencil(x, '제13동 교화 포스터', 192, 420, 30, '#4a3a26', 800, SERIF);
  stencil(x, '“오늘의 참회가 내일의 자유다”', 192, 468, 20, '#6b5638', 600, SERIF);
  grime(x, 384, 512, rnd(3), 30, .22);
  x.fillStyle = 'rgba(60,40,15,.5)'; x.fillRect(0, 0, 384, 8); x.fillRect(0, 504, 384, 8);
  return c;
}
function texLockPlate(vals = ['0', '0', '0']) {
  const [c, x] = mk(384, 160);
  x.fillStyle = '#262d2b'; x.fillRect(0, 0, 384, 160);
  x.strokeStyle = '#59615c'; x.lineWidth = 6; x.strokeRect(4, 4, 376, 152);
  vals.forEach((v, i) => {
    const px = 36 + i * 116;
    x.fillStyle = '#0d100f'; x.fillRect(px, 28, 88, 104);
    x.strokeStyle = '#727a74'; x.lineWidth = 5; x.strokeRect(px, 28, 88, 104);
    stencil(x, v, px + 44, 82, 68, '#e9e2cc', 800, 'Courier New,monospace');
  });
  return c;
}

// 세탁실 작업 일지 (펼친 종이) — hot=true 면 열에 드러난 28
function texLedgerPage(hot) {
  const [c, x] = mk(448, 340), r = rnd(hot ? 77 : 31);
  x.fillStyle = hot ? '#e0d3b2' : '#e7dfc8'; x.fillRect(0, 0, 448, 340);
  x.fillStyle = '#2c2419'; x.font = F(800, 30, SERIF); x.textAlign = 'left'; x.fillText('세탁 · 작업실 일지', 26, 46);
  x.strokeStyle = 'rgba(60,45,25,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(24, 60); x.lineTo(424, 60); x.stroke();
  x.font = F(600, 22, SERIF); x.fillStyle = '#33291c';
  ['화 — 세탁망 12개, 작업복 8벌', '수 — 건조기 4대 가동', '목 — 배수구 막힘, 수리 요청', '금 — 사물함 3번 잠금 이상. 수리 필요.'].forEach((s, i) => x.fillText(s, 28, 100 + i * 40));
  if (hot) {
    x.fillStyle = 'rgba(160,84,24,.25)'; x.beginPath(); x.ellipse(300, 288, 110, 34, -.04, 0, 7); x.fill();
    x.font = F(900, 56, SERIF); x.fillStyle = '#8a3a12'; x.textAlign = 'center'; x.fillText('앞 두 자리 — 28', 224, 300);
  } else {
    x.font = F(600, 20, SERIF); x.fillStyle = 'rgba(60,50,35,.55)'; x.textAlign = 'center'; x.fillText('(뒷면이 텅 비어 있다)', 224, 300);
  }
  grime(x, 448, 340, r, 14, .22);
  return c;
}

// 비상구 잠금 단말기
function texTerminal() {
  const [c, x] = mk(256, 384);
  x.fillStyle = '#232a2c'; x.fillRect(0, 0, 256, 384);
  x.strokeStyle = '#4c5658'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 376);
  x.fillStyle = '#0d1113'; x.fillRect(20, 22, 216, 66);
  x.fillStyle = '#ff5a47'; x.font = F(900, 22); x.textAlign = 'center'; x.fillText('비상구 잠금', 128, 52);
  x.fillStyle = '#ffd24a'; x.font = F(700, 17); x.fillText('카드 + 4자리 코드', 128, 76);
  // 키패드 3x4
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  keys.forEach((k, i) => {
    const px = 26 + (i % 3) * 70, py = 108 + Math.floor(i / 3) * 46;
    x.fillStyle = '#394143'; x.fillRect(px, py, 56, 36); x.strokeStyle = '#59646a'; x.lineWidth = 2; x.strokeRect(px, py, 56, 36);
    x.fillStyle = '#e8e2cf'; x.font = F(800, 22); x.textAlign = 'center'; x.fillText(k, px + 28, py + 25);
  });
  // 카드 슬롯
  x.fillStyle = '#0b0e10'; x.fillRect(206, 112, 30, 178);
  x.fillStyle = '#e2bd72'; x.fillRect(212, 188, 18, 6);
  x.fillStyle = '#9fd8ff'; x.font = F(700, 15); x.fillText('CARD', 221, 306);
  x.fillStyle = '#7c8790'; x.fillRect(26, 306, 210, 54);
  x.fillStyle = '#14191b'; x.font = F(700, 15); x.textAlign = 'center'; x.fillText('제13동 보안관리실', 131, 330); x.fillText('0419 — AUTHORIZED ONLY', 131, 350);
  return c;
}

// ── 증거 일러스트 (증거 탭의 폴라로이드 사진) ───────────────
function evArt(id) {
  const [c, x] = mk(420, 328);
  const paper = (bg = '#d9d2bd') => { x.fillStyle = bg; x.fillRect(0, 0, 420, 328); };
  const grain = () => { grime(x, 420, 328, rnd(id.length * 31 + id.charCodeAt(0)), 26, .22); speckle(x, 420, 328, rnd(id.charCodeAt(1) || 7), 500, .12); };
  const cap = (t) => { x.fillStyle = 'rgba(8,8,10,.72)'; x.fillRect(0, 288, 420, 40); x.font = F(700, 20); x.fillStyle = '#efe9d6'; x.textAlign = 'left'; x.fillText(t, 14, 314); };
  if (id === 'cal') {
    paper('#2a2c28');
    x.save(); x.translate(92, 14); x.fillStyle = '#ece4cf'; x.fillRect(0, 0, 236, 280);
    x.fillStyle = '#8c2418'; x.fillRect(0, 0, 236, 56); stencil(x, '3월', 118, 30, 34, '#f4ecd6', 900, SERIF);
    for (let d = 1; d <= 31; d++) { const idx = 6 + d - 1, col = idx % 7, row = Math.floor(idx / 7); const cx = 24 + col * 32, cy = 88 + row * 36; if (d === 14) { x.strokeStyle = '#c22a1c'; x.lineWidth = 3.5; x.beginPath(); x.ellipse(cx, cy, 15, 14, 0, 0, 7); x.stroke(); } x.font = F(d === 14 ? 900 : 600, 16); x.fillStyle = col === 0 ? '#b03024' : '#2c261e'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d, cx, cy); }
    x.font = F(800, 17, SERIF); x.fillStyle = '#a3271b'; x.textAlign = 'center'; x.fillText('내 생일 · 그날 밤', 118, 268); x.restore();
    cap('증거 A · 13-B 벽 달력 — 3월 14일');
  } else if (id === 'scratch') {
    paper('#3c403a');
    grime(x, 420, 328, rnd(5), 40, .35);
    x.font = `700 44px ${SERIF}`; x.fillStyle = 'rgba(238,235,225,.9)'; x.textAlign = 'center'; x.fillText('생일날 도망쳐서', 210, 120); x.fillText('미안하다', 170, 180);
    x.font = `700 30px ${SERIF}`; x.fillStyle = 'rgba(238,235,225,.85)'; x.fillText('— 칠성', 290, 238);
    cap('증거 B · 벽에 새긴 낙서');
  } else if (id === 'letter') {
    paper('#2b2721');
    x.save(); x.translate(52, 30); x.rotate(-.04); x.fillStyle = '#e9dfc2'; x.fillRect(0, 0, 316, 250);
    x.font = F(700, 23, SERIF); x.fillStyle = '#2c2419'; x.textAlign = 'left';
    ['동생아,', '세탁실 3번 사물함에 내 물건을', '숨겨 뒀다. 비번은 13-B와,', '내가 나간 날을 이어 붙인 것.', '— 칠성'].forEach((t, i) => x.fillText(t, 22, 46 + i * 42));
    x.restore(); cap('증거 C · 발치함 속 쪽지');
  } else if (id === 'vent') {
    paper('#1b3550'); // 청사진
    x.strokeStyle = 'rgba(180,220,255,.65)'; x.lineWidth = 3;
    x.strokeRect(36, 40, 120, 70); x.strokeRect(190, 40, 190, 70); x.strokeRect(36, 150, 344, 100);
    x.beginPath(); x.moveTo(156, 75); x.lineTo(190, 75); x.moveTo(96, 110); x.lineTo(96, 150); x.moveTo(280, 110); x.lineTo(280, 150); x.stroke();
    x.font = F(700, 20); x.fillStyle = 'rgba(190,225,255,.9)'; x.textAlign = 'left';
    x.fillText('13-B', 72, 82); x.fillText('복도', 268, 82); x.fillText('세탁·작업실', 150, 204);
    x.fillStyle = '#ffd24a'; x.beginPath(); x.arc(330, 180, 10, 0, 7); x.fill(); x.font = F(800, 18); x.fillStyle = '#ffe08a'; x.fillText('배전함 → CCTV', 210, 274);
    cap('증거 D · 환풍구 속 배관도');
  } else if (id === 'board') {
    paper('#4a361d');
    x.save(); x.translate(40, 22); x.fillStyle = '#ece6d4'; x.fillRect(0, 0, 340, 270); x.fillStyle = '#8c2418'; x.fillRect(10, 10, 320, 40);
    stencil(x, '제13동 생활 수칙', 170, 31, 26, '#f6efdc', 900, '"Noto Sans KR",sans-serif');
    ['1. 22:00 소등', '2. 22:30 야간 순검', '3. 23:00 점호 — 자리 없으면 +3년', '4. 세탁실은 21시까지', '5. 복도 배전함 = CCTV 회로'].forEach((t, i) => { x.font = F(700, 22); x.fillStyle = i === 4 ? '#a3271b' : '#2a241c'; x.textAlign = 'left'; x.fillText(t, 22, 84 + i * 38); });
    x.restore(); cap('증거 E · 복도 게시판');
  } else if (id === 'ledger') {
    paper('#2c2822');
    x.save(); x.translate(58, 28); x.rotate(.02); x.fillStyle = '#e7dfc8'; x.fillRect(0, 0, 304, 256);
    x.font = F(700, 22, SERIF); x.fillStyle = '#2c2419'; x.textAlign = 'left';
    ['세탁·작업실 일지', '화 — 세탁망 12', '수 — 작업복 8', '목 — 건조기 4'].forEach((t, i) => x.fillText(t, 20, 40 + i * 34));
    x.save(); x.fillStyle = 'rgba(196,110,34,.20)'; x.beginPath(); x.ellipse(170, 200, 92, 34, 0, 0, 7); x.fill();
    x.font = F(900, 40, SERIF); x.fillStyle = '#8a3a12'; x.textAlign = 'center'; x.fillText('28', 170, 214); x.restore();
    x.restore(); cap('증거 F · 작업 일지 — 열로 드러난 28');
  } else if (id === 'cctv') {
    paper('#0b0e10');
    const q = [['복도 13동', '#27405a'], ['세탁·작업실', '#3b2c4f'], ['13-B호', '#1f3e35'], ['보안실', '#4a2a1e']];
    q.forEach(([t, col], i) => {
      const px = 14 + (i % 2) * 200, py = 14 + Math.floor(i / 2) * 144;
      x.fillStyle = col; x.fillRect(px, py, 192, 136);
      x.strokeStyle = 'rgba(200,220,240,.35)'; x.lineWidth = 2; x.strokeRect(px, py, 192, 136);
      x.fillStyle = 'rgba(210,230,245,.9)'; x.font = F(700, 16); x.textAlign = 'left'; x.fillText(t, px + 8, py + 22);
      x.fillStyle = '#ff5a47'; x.beginPath(); x.arc(px + 174, py + 17, 5, 0, 7); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.18)'; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(px, py + 36 + k * 24); x.lineTo(px + 192, py + 36 + k * 24); x.stroke(); }
      x.strokeStyle = 'rgba(120,255,170,.5)'; x.beginPath(); x.moveTo(px + 96, py + 60); x.lineTo(px + 40, py + 128); x.lineTo(px + 152, py + 128); x.closePath(); x.stroke();
    });
    cap('증거 G · 보안실 CCTV 모니터');
  } else if (id === 'warden') {
    paper('#2a2620');
    x.save(); x.translate(46, 24); x.rotate(-.025); x.fillStyle = '#e8dfc7'; x.fillRect(0, 0, 328, 268);
    x.fillStyle = 'rgba(90,70,40,.25)'; x.fillRect(162, 0, 4, 268);
    x.font = F(700, 21, SERIF); x.fillStyle = '#2c2419'; x.textAlign = 'left';
    ['5월 7일 — 0419 입소.', '현장에 없었다는 증인은 침묵.', '서류는 내가 쓴다.', '', '비상구 코드 뒷자리 = 이 날(월·일).'].forEach((t, i) => x.fillText(t, 20, 46 + i * 40));
    x.save(); x.translate(250, 220); x.rotate(-.12); x.strokeStyle = '#a3271b'; x.lineWidth = 4; x.strokeRect(-56, -30, 112, 56); x.font = F(900, 26); x.fillStyle = '#a3271b'; x.textAlign = 'center'; x.fillText('소장', 0, 10); x.restore();
    x.restore(); cap('증거 H · 소장의 원장 — 5월 7일');
  }
  grain(); grime(x, 420, 328, rnd(id.charCodeAt(0) + 5), 12, .28);
  // 사진 테두리 비네팅
  const vg = x.createRadialGradient(210, 164, 100, 210, 164, 260); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
  x.fillStyle = vg; x.fillRect(0, 0, 420, 328);
  return c;
}

// ── 소지품 아이콘 ───────────────────────────────────────────
function itemIcon(id) {
  const [c, x] = mk(128, 128);
  x.clearRect(0, 0, 128, 128);
  x.save(); x.translate(64, 64);
  if (id === 'match') {
    x.rotate(-.18);
    x.fillStyle = '#b88a3e'; x.fillRect(-42, -18, 84, 44); x.fillStyle = '#8a6526'; x.fillRect(-42, 16, 84, 10);
    x.fillStyle = '#e9dcc0'; x.fillRect(-26, -8, 52, 16); x.font = F(900, 13); x.fillStyle = '#8c2418'; x.textAlign = 'center'; x.fillText('성냥', 0, 4);
    x.fillStyle = '#9c2a1c'; x.fillRect(-42, -18, 14, 44);
    // 성냥개비 한 개
    x.rotate(.7); x.fillStyle = '#d9c08c'; x.fillRect(26, -44, 6, 44); x.fillStyle = '#b1321f'; x.beginPath(); x.arc(29, -46, 7, 0, 7); x.fill();
  } else if (id === 'spoon') {
    x.rotate(.6);
    x.fillStyle = '#b9bcbe'; x.strokeStyle = '#6d7174'; x.lineWidth = 2;
    x.beginPath(); x.ellipse(0, -30, 17, 25, 0, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#c9ccce'; x.fillRect(-4, -8, 8, 62); x.strokeRect(-4, -8, 8, 62);
    x.fillStyle = 'rgba(110,90,50,.45)'; x.beginPath(); x.ellipse(0, -24, 9, 13, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(-8, -42); x.lineTo(-4, -18); x.stroke();
  } else if (id === 'fuse') {
    x.fillStyle = '#d9d2c0'; x.fillRect(-36, -20, 72, 40); x.fillStyle = '#a7a39a'; x.fillRect(-46, -16, 12, 32); x.fillRect(34, -16, 12, 32);
    x.fillStyle = '#8f96a0'; x.fillRect(-30, 2, 60, 8); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(-36, -20, 72, 8);
    x.fillStyle = '#e0b23a'; x.beginPath(); x.moveTo(4, -14); x.lineTo(-10, 4); x.lineTo(0, 4); x.lineTo(-6, 16); x.lineTo(12, -4); x.lineTo(2, -4); x.closePath(); x.fill();
  } else if (id === 'card') {
    x.rotate(-.2);
    x.fillStyle = '#2b4a6e'; x.fillRect(-46, -30, 92, 60); x.strokeStyle = '#cfd8e0'; x.lineWidth = 3; x.strokeRect(-46, -30, 92, 60);
    x.fillStyle = '#e2bd72'; x.fillRect(-38, -20, 26, 20);
    x.fillStyle = '#dbe4ec'; x.font = F(800, 13); x.textAlign = 'left'; x.fillText('보안 카드', -6, 2); x.font = F(600, 10); x.fillText('제13동 0421', -6, 18);
    x.fillStyle = '#8fb6dd'; x.fillRect(-38, 12, 70, 6); x.fillRect(-38, 22, 46, 4);
  } else if (id === 'spoon2') { /* noop */ }
  x.restore();
  return c;
}

// ── HUD 아이콘 (무전기 · 수첩) ──────────────────────────────
function texRadioIcon() {
  const [c, x] = mk(160, 160);
  x.save(); x.translate(80, 84); x.rotate(-.12);
  // 안테나
  x.strokeStyle = '#c9c3b2'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(26, -28); x.lineTo(42, -70); x.stroke();
  x.fillStyle = '#23262a'; x.fillRect(36, -76, 10, 12);
  // 몸체
  const g = x.createLinearGradient(-40, 0, 40, 0); g.addColorStop(0, '#3d4247'); g.addColorStop(.5, '#565c62'); g.addColorStop(1, '#2b2f33');
  x.fillStyle = g; x.beginPath(); x.roundRect(-42, -34, 84, 112, 12); x.fill();
  x.strokeStyle = '#15171a'; x.lineWidth = 3; x.stroke();
  // 스피커 그릴
  x.fillStyle = '#101214'; x.beginPath(); x.roundRect(-30, -22, 46, 50, 5); x.fill();
  x.strokeStyle = '#4a5056'; x.lineWidth = 2.5; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-27, -15 + i * 9); x.lineTo(13, -15 + i * 9); x.stroke(); }
  // 다이얼 · LED
  x.fillStyle = '#1a1c1f'; x.beginPath(); x.arc(28, -8, 8, 0, 7); x.fill(); x.fillStyle = '#d9a64a'; x.beginPath(); x.arc(28, -8, 3, 0, 7); x.fill();
  x.fillStyle = '#e2bd72'; x.beginPath(); x.arc(28, 16, 4, 0, 7); x.fill();
  // PTT 버튼
  x.fillStyle = '#c4482c'; x.beginPath(); x.roundRect(-34, 38, 26, 22, 4); x.fill();
  // 하단 사선
  x.fillStyle = '#22262a'; x.fillRect(-42, 62, 84, 16);
  x.restore();
  return c;
}
function texNoteIcon() {
  const [c, x] = mk(160, 160);
  x.save(); x.translate(80, 84); x.rotate(-.1);
  x.fillStyle = '#3a2a1c'; x.beginPath(); x.roundRect(-46, -46, 96, 112, 8); x.fill();
  x.fillStyle = '#e7dcc0'; x.beginPath(); x.roundRect(-38, -42, 80, 102, 5); x.fill();
  x.fillStyle = '#c9bfa6'; x.fillRect(-46, -46, 14, 112); // 책등
  x.fillStyle = '#7c2219'; x.fillRect(-30, -30, 62, 14);
  x.strokeStyle = '#5c5245'; x.lineWidth = 3; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-26, -4 + i * 13); x.lineTo(i === 4 ? 10 : 30, -4 + i * 13); x.stroke(); }
  // 빨간 끈
  x.strokeStyle = '#b3311f'; x.lineWidth = 4; x.beginPath(); x.moveTo(28, -42); x.lineTo(34, 70); x.stroke();
  x.restore();
  return c;
}

// ── 동적 화면: 보안실 모니터 월 (4분할) ──────────────────────
function drawCctvWall(x, w, h, t, live = true) {
  x.fillStyle = '#05080b'; x.fillRect(0, 0, w, h);
  const feeds = [
    { t: 'CAM-01 복도 13동', a: '#20303f' }, { t: 'CAM-02 세탁·작업실', a: '#2d2438' },
    { t: 'CAM-03 13-B호', a: '#162a26' }, { t: 'CAM-04 보안실', a: '#33211a' },
  ];
  const pw = w / 2, ph = h / 2;
  feeds.forEach((f, i) => {
    const ox = (i % 2) * pw, oy = Math.floor(i / 2) * ph;
    const g = x.createLinearGradient(ox, oy, ox, oy + ph); g.addColorStop(0, f.a); g.addColorStop(1, '#070b0e');
    x.fillStyle = g; x.fillRect(ox, oy, pw, ph);
    // 가짜 복도/방 원근 그림
    x.save(); x.beginPath(); x.rect(ox, oy, pw, ph); x.clip();
    x.strokeStyle = 'rgba(170,200,220,.28)'; x.lineWidth = 2;
    if (i === 0 || i === 1) { // 복도: 소실점
      const vx = ox + pw / 2 + Math.sin(t * .3 + i) * 8, vy = oy + ph * .56;
      for (const k of [-1, -.55, .55, 1]) { x.beginPath(); x.moveTo(vx + k * pw * .7, oy + ph); x.lineTo(vx, vy); x.stroke(); x.beginPath(); x.moveTo(vx + k * pw * .7, oy); x.lineTo(vx, vy); x.stroke(); }
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(vx - 16, vy - 22, 32, 44);
    } else if (i === 2) { // 감방: 침대·창
      x.strokeRect(ox + pw * .12, oy + ph * .5, pw * .5, ph * .2); x.strokeRect(ox + pw * .68, oy + ph * .12, pw * .2, ph * .22);
    } else { // 보안실: 책상
      x.strokeRect(ox + pw * .3, oy + ph * .52, pw * .45, ph * .14); x.beginPath(); x.moveTo(ox + pw * .08, oy + ph * .2); x.lineTo(ox + pw * .42, oy + ph * .2); x.lineTo(ox + pw * .42, oy + ph * .42); x.lineTo(ox + pw * .08, oy + ph * .42); x.stroke();
    }
    // 주사선
    const sy = oy + ((t * 60 + i * 41) % ph);
    x.fillStyle = 'rgba(200,235,255,.10)'; x.fillRect(ox, sy, pw, 3);
    x.restore();
    x.strokeStyle = 'rgba(150,190,220,.55)'; x.lineWidth = 3; x.strokeRect(ox + 2, oy + 2, pw - 4, ph - 4);
    x.fillStyle = 'rgba(225,240,250,.95)'; x.font = F(800, Math.max(13, w * .017)); x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(f.t, ox + 12, oy + 10);
    if (live) { x.fillStyle = Math.sin(t * 4 + i) > 0 ? '#ff5a47' : '#7a2a22'; x.beginPath(); x.arc(ox + pw - 22, oy + 20, 6, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(225,240,250,.8)'; x.font = F(700, Math.max(12, w * .014)); x.textAlign = 'right'; x.fillText('REC', ox + pw - 34, oy + 10);
  });
  if (!live) { x.fillStyle = 'rgba(4,6,8,.8)'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff6d5a'; x.font = F(900, w * .07); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NO SIGNAL', w / 2, h / 2); }
  // 잠금 상태 줄
  x.fillStyle = 'rgba(6,10,12,.82)'; x.fillRect(0, h - 34, w, 34);
  x.fillStyle = '#ffd24a'; x.font = F(800, Math.max(13, w * .019)); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('비상구 잠금 상태 — 코드(4자리) + 보안 카드', w / 2, h - 17);
}
function drawDeskMonitor(x, w, h, t) {
  x.fillStyle = '#071018'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(110,200,255,.12)'; x.fillRect(0, 0, w, 30);
  x.fillStyle = '#9fd8ff'; x.font = F(800, 19); x.textAlign = 'left'; x.fillText('CCTV-04 · 13동 보안실', 12, 22);
  x.fillStyle = Math.sin(t * 4) > 0 ? '#ff5a47' : '#6b2a24'; x.beginPath(); x.arc(w - 22, 15, 6, 0, 7); x.fill();
  x.strokeStyle = 'rgba(140,210,255,.28)'; x.lineWidth = 1.5;
  for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(0, 44 + k * 32); x.lineTo(w, 44 + k * 32); x.stroke(); }
  x.fillStyle = 'rgba(190,230,255,.85)'; x.font = F(700, 17); x.textAlign = 'left';
  x.fillText('녹화 중…  ' + (Math.floor(t) % 60 < 10 ? '0' : '') + (Math.floor(t) % 60), 12, 62);
  x.fillStyle = '#ffd24a'; x.font = F(800, 16); x.fillText('비상구: 카드 + 4자리', 12, h - 16);
  x.fillStyle = 'rgba(160,220,255,.1)'; x.fillRect(0, (t * 90) % h, w, 4);
}

export function buildTextures(renderer) {
  const maxAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
  const mkTex = (canvas, { repeat = false, srgb = true } = {}) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = Math.min(8, maxAniso);
    t.needsUpdate = true;
    return t;
  };
  const T = {
    concWall: mkTex(texConcWall(), { repeat: true }),
    wallBand: mkTex(texWallBand(), { repeat: true }),
    concFloor: mkTex(texConcFloor(), { repeat: true }),
    tileFloor: mkTex(texTileFloor(), { repeat: true }),
    tileWall: mkTex(texTileWall(), { repeat: true }),
    ceil: mkTex(texCeil(), { repeat: true }),
    shadow: mkTex(texShadow()),
    dust: mkTex(texDust()),
    glow: mkTex(texGlow()),
    beam: mkTex(texBeam()),
    steam: mkTex(texSteam()),
    sign13: mkTex(texSign13()),
    plate13A: mkTex(texPlate('13-A', '제13동')),
    plate13B: mkTex(texPlate('13-B', '제13동')),
    plate13C: mkTex(texPlate('13-C', '제13동')),
    signLaundry: mkTex(texSign('세탁 · 작업실', 'LAUNDRY & WORKSHOP')),
    signSecurity: mkTex(texSign('보안실', 'SECURITY · AUTHORIZED ONLY', '#9fd8ff')),
    signGate: mkTex(texSign('제13동 출입문', 'BLOCK 13 — CARD ONLY', '#ffd24a')),
    exitSign: mkTex(texExitSign()),
    hazard: mkTex(texHazard(), { repeat: true }),
    calendar: mkTex(texCalendar()),
    scratch: mkTex(texScratch()),
    board: mkTex(texBoard()),
    breaker: mkTex(texBreaker()),
    ventHint: mkTex(texVentHint()),
    guardMemo: mkTex(texGuardMemo()),
    poster: mkTex(texPoster()),
    lockPlate: mkTex(texLockPlate(['0', '0', '0'])),
    terminal: mkTex(texTerminal()),
    ledgerPage: mkTex(texLedgerPage(false)), ledgerHot: mkTex(texLedgerPage(true)),
    radioIcon: mkTex(texRadioIcon()),
    noteIcon: mkTex(texNoteIcon()),
    item: {}, ev: {},
  };
  for (const id of ['match', 'spoon', 'fuse', 'card']) T.item[id] = mkTex(itemIcon(id));
  for (const id of ['cal', 'scratch', 'letter', 'vent', 'board', 'ledger', 'cctv', 'warden']) T.ev[id] = mkTex(evArt(id));
  // 동적 캔버스
  const [cctvC, cctvX] = mk(1024, 512); drawCctvWall(cctvX, 1024, 512, 0);
  T.cctv = mkTex(cctvC); T.cctvCanvas = cctvC; T.cctvDraw = (t, live) => { drawCctvWall(cctvX, 1024, 512, t, live); T.cctv.needsUpdate = true; };
  const [monC, monX] = mk(512, 288); drawDeskMonitor(monX, 512, 288, 0);
  T.deskMon = mkTex(monC); T.deskMonDraw = (t) => { drawDeskMonitor(monX, 512, 288, t); T.deskMon.needsUpdate = true; };
  T.evURL = (id) => { const t = T.ev[id]; return t && t.image ? t.image.toDataURL('image/jpeg', .86) : ''; };
  T.itemURL = (id) => { const t = T.item[id]; return t && t.image ? t.image.toDataURL('image/png') : ''; };
  T.radioURL = T.radioIcon.image.toDataURL('image/png');
  T.noteURL = T.noteIcon.image.toDataURL('image/png');
  return T;
}
