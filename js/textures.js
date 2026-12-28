import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────
//  Procedural PBR / UI canvases for 「야간 작업실: 봉인 해제」
//  Every clue is rendered at high resolution and is readable
//  both in the 3D room and in the inspect modal.
// ─────────────────────────────────────────────────────────────

export const KFONT =
  "'Pretendard','Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo','NanumGothic',sans-serif";

let MAX_ANISO = 8;

function cv(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  return c;
}

function toTex(canvas, { repeat = null, srgb = true, aniso = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  if (aniso) t.anisotropy = MAX_ANISO;
  t.needsUpdate = true;
  return t;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// deterministic pseudo random so every reload looks identical
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ── 1. Floor : dark walnut planks ───────────────────────────
function floorCanvas() {
  return cv(1024, 1024, (g, w, h) => {
    const r = rng(7);
    g.fillStyle = '#1b1410';
    g.fillRect(0, 0, w, h);
    const rows = 8;
    const ph = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = -r() * 400;
      while (x < w) {
        const len = 260 + r() * 420;
        const shade = 30 + Math.floor(r() * 16);
        g.fillStyle = `rgb(${shade + 14},${shade + 4},${shade - 4})`;
        g.fillRect(x + 2, row * ph + 2, len - 4, ph - 4);
        // grain
        for (let k = 0; k < 22; k++) {
          const gy = row * ph + 6 + r() * (ph - 12);
          g.strokeStyle = `rgba(${r() > 0.5 ? '90,64,44' : '12,8,5'},${0.05 + r() * 0.09})`;
          g.lineWidth = 0.6 + r() * 1.3;
          g.beginPath();
          g.moveTo(x + 4, gy);
          const seg = 40 + r() * 80;
          for (let sx = x + 4; sx < x + len - 4; sx += seg) {
            g.quadraticCurveTo(sx + seg / 2, gy + (r() - 0.5) * 5, Math.min(sx + seg, x + len - 4), gy);
          }
          g.stroke();
        }
        // plank edge knot
        if (r() > 0.72) {
          const kx = x + 30 + r() * (len - 60);
          const ky = row * ph + ph * (0.3 + r() * 0.4);
          const kr = 5 + r() * 8;
          const grd = g.createRadialGradient(kx, ky, 1, kx, ky, kr);
          grd.addColorStop(0, 'rgba(10,7,4,0.75)');
          grd.addColorStop(1, 'rgba(10,7,4,0)');
          g.fillStyle = grd;
          g.beginPath();
          g.ellipse(kx, ky, kr * 1.6, kr, 0, 0, Math.PI * 2);
          g.fill();
        }
        // end seam
        g.fillStyle = 'rgba(6,4,2,0.85)';
        g.fillRect(x + len - 2, row * ph, 3, ph);
        x += len;
      }
      // row seam
      g.fillStyle = 'rgba(5,3,2,0.9)';
      g.fillRect(0, row * ph - 1.5, w, 3.5);
    }
    // soft sheen blotches
    for (let i = 0; i < 14; i++) {
      const bx = r() * w, by = r() * h, br = 90 + r() * 180;
      const grd = g.createRadialGradient(bx, by, 0, bx, by, br);
      grd.addColorStop(0, 'rgba(255,214,170,0.045)');
      grd.addColorStop(1, 'rgba(255,214,170,0)');
      g.fillStyle = grd;
      g.fillRect(bx - br, by - br, br * 2, br * 2);
    }
  });
}

function floorRoughCanvas() {
  return cv(512, 512, (g, w, h) => {
    const r = rng(31);
    g.fillStyle = '#b8b8b8';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 120 + Math.floor(r() * 110);
      g.fillStyle = `rgba(${v},${v},${v},0.25)`;
      g.fillRect(r() * w, r() * h, 2 + r() * 12, 1 + r() * 3);
    }
    g.fillStyle = 'rgba(40,40,40,1)';
    const rows = 8;
    for (let i = 0; i <= rows; i++) g.fillRect(0, (i * h) / rows - 2, w, 4);
  });
}

// ── 2. Walls : cool night plaster ───────────────────────────
function wallCanvas() {
  return cv(512, 512, (g, w, h) => {
    const r = rng(19);
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#2c374a');
    grd.addColorStop(1, '#232c3c');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const a = 0.025 + r() * 0.05;
      g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      const s = 1 + r() * 4;
      g.fillRect(r() * w, r() * h, s, s);
    }
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * h, rad = 40 + r() * 90;
      const gg = g.createRadialGradient(x, y, 0, x, y, rad);
      gg.addColorStop(0, r() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)');
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gg;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // panel seams
    g.strokeStyle = 'rgba(10,14,22,0.35)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h - 2);
  });
}

function ceilingCanvas() {
  return cv(512, 512, (g, w, h) => {
    g.fillStyle = '#1a2029';
    g.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.03})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
    g.strokeStyle = 'rgba(8,11,16,0.9)';
    g.lineWidth = 4;
    for (let i = 0; i <= 2; i++) {
      g.beginPath();
      g.moveTo((i * w) / 2, 0);
      g.lineTo((i * w) / 2, h);
      g.stroke();
      g.beginPath();
      g.moveTo(0, (i * h) / 2);
      g.lineTo(w, (i * h) / 2);
      g.stroke();
    }
  });
}

// ── 3. Night window ─────────────────────────────────────────
function windowCanvas() {
  return cv(512, 768, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040a18');
    sky.addColorStop(0.45, '#0a2144');
    sky.addColorStop(0.8, '#1b4a7a');
    sky.addColorStop(1, '#12365a');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const r = rng(77);
    // stars
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(220,235,255,${0.25 + r() * 0.7})`;
      const s = r() > 0.9 ? 2.4 : 1.2;
      g.fillRect(r() * w, r() * h * 0.6, s, s);
    }
    // moon + halo
    const mx = w * 0.66, my = h * 0.24, mr = 54;
    const halo = g.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 4.2);
    halo.addColorStop(0, 'rgba(190,220,255,0.55)');
    halo.addColorStop(0.35, 'rgba(120,170,255,0.18)');
    halo.addColorStop(1, 'rgba(80,130,255,0)');
    g.fillStyle = halo;
    g.fillRect(mx - 260, my - 260, 520, 520);
    g.fillStyle = '#eef4ff';
    g.beginPath();
    g.arc(mx, my, mr, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(170,195,235,0.55)';
    g.beginPath();
    g.arc(mx - 16, my - 10, 11, 0, Math.PI * 2);
    g.arc(mx + 20, my + 16, 8, 0, Math.PI * 2);
    g.arc(mx + 4, my - 24, 6, 0, Math.PI * 2);
    g.fill();
    // clouds
    for (let i = 0; i < 5; i++) {
      const cx = r() * w, cy = 80 + r() * 220, cw = 90 + r() * 150;
      const cg = g.createRadialGradient(cx, cy, 0, cx, cy, cw);
      cg.addColorStop(0, 'rgba(70,110,170,0.28)');
      cg.addColorStop(1, 'rgba(70,110,170,0)');
      g.fillStyle = cg;
      g.beginPath();
      g.ellipse(cx, cy, cw, cw * 0.32, 0, 0, Math.PI * 2);
      g.fill();
    }
    // skyline
    let bx = 0;
    while (bx < w) {
      const bw = 34 + r() * 58;
      const bh = 130 + r() * 200;
      g.fillStyle = `rgb(${8 + Math.floor(r() * 6)},${14 + Math.floor(r() * 8)},${26 + Math.floor(r() * 10)})`;
      g.fillRect(bx, h - bh, bw, bh);
      for (let wy = h - bh + 12; wy < h - 12; wy += 18) {
        for (let wx = bx + 6; wx < bx + bw - 8; wx += 14) {
          if (r() > 0.76) {
            g.fillStyle = r() > 0.8 ? 'rgba(255,214,140,0.95)' : 'rgba(150,200,255,0.65)';
            g.fillRect(wx, wy, 6, 8);
          }
        }
      }
      bx += bw + 4;
    }
    // tree silhouettes
    g.fillStyle = '#04070d';
    for (let i = 0; i < 7; i++) {
      const tx = r() * w, th = 190 + r() * 170;
      g.beginPath();
      g.moveTo(tx, h);
      g.lineTo(tx - 32, h - th * 0.55);
      g.lineTo(tx - 12, h - th * 0.6);
      g.lineTo(tx - 24, h - th);
      g.lineTo(tx + 4, h - th * 0.82);
      g.lineTo(tx + 26, h - th * 0.95);
      g.lineTo(tx + 14, h - th * 0.52);
      g.lineTo(tx + 36, h - th * 0.5);
      g.closePath();
      g.fill();
    }
    // window mullions
    g.strokeStyle = 'rgba(8,12,18,0.95)';
    g.lineWidth = 16;
    g.strokeRect(0, 0, w, h);
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(w / 2, 0);
    g.lineTo(w / 2, h);
    g.moveTo(0, h * 0.42);
    g.lineTo(w, h * 0.42);
    g.stroke();
  });
}

// ── 4. Whiteboard : security rules ──────────────────────────
function whiteboardCanvas(withUV = false) {
  return cv(1024, 768, (g, w, h) => {
    if (!withUV) {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#eef2f5');
      bg.addColorStop(0.55, '#e4e9ee');
      bg.addColorStop(1, '#d8dfe6');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      // faint grid
      g.strokeStyle = 'rgba(90,120,150,0.08)';
      g.lineWidth = 1;
      for (let x = 0; x < w; x += 64) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      for (let y = 0; y < h; y += 64) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      // eraser smudges
      const r = rng(3);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `rgba(120,140,160,${0.03 + r() * 0.04})`;
        g.beginPath();
        g.ellipse(r() * w, r() * h, 40 + r() * 90, 20 + r() * 40, r() * 3, 0, Math.PI * 2);
        g.fill();
      }

      g.textBaseline = 'alphabetic';
      // title
      g.fillStyle = '#17365f';
      g.font = `900 48px ${KFONT}`;
      g.fillText('야간 작업실 · 보안 수칙', 58, 92);
      g.strokeStyle = '#2f6fd0';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(56, 112);
      g.quadraticCurveTo(330, 124, 610, 108);
      g.stroke();

      const rules = [
        ['1', '서랍 번호(3자리) = 멈춘 시계의 시각', '그대로 읽기 · 예) 3시 40분 → 340'],
        ['2', '케이스 번호(3자리) = 멈춘 시계를 거꾸로', ''],
        ['3', '출입문 코드 앞 2자리 = 자외선(UV) 아래에서만', ''],
        ['4', '출입문 코드 뒷 2자리 = 봉인 케이스 안에', ''],
      ];
      let y = 200;
      rules.forEach(([n, line, sub], i) => {
        // circled number
        g.beginPath();
        g.arc(82, y - 12, 24, 0, Math.PI * 2);
        g.fillStyle = i % 2 ? '#c0392b' : '#1f4e8c';
        g.fill();
        g.fillStyle = '#fff';
        g.font = `900 30px ${KFONT}`;
        g.textAlign = 'center';
        g.fillText(n, 82, y - 2);
        g.textAlign = 'left';
        // text
        g.fillStyle = '#1c2733';
        g.font = `800 36px ${KFONT}`;
        g.fillText(line, 124, y);
        if (sub) {
          g.fillStyle = '#5a6b7d';
          g.font = `600 28px ${KFONT}`;
          g.fillText(sub, 128, y + 40);
          y += 44;
        }
        y += 98;
      });

      // yellow sticky note
      g.save();
      g.translate(760, 590);
      g.rotate(-0.06);
      g.fillStyle = '#e94560';
      g.shadowColor = 'rgba(0,0,0,0.25)';
      g.shadowBlur = 8;
      g.fillRect(-15, -15, 190, 190);
      g.shadowBlur = 0;
      g.fillStyle = '#ffe58a';
      g.fillRect(-20, -20, 190, 190);
      g.fillStyle = '#4a3b12';
      g.font = `800 30px ${KFONT}`;
      g.fillText('UV등은', -2, 32);
      g.fillText('배터리', -2, 74);
      g.fillText('장착 후!', -2, 116);
      g.restore();

      // red stamp
      g.save();
      g.translate(866, 104);
      g.rotate(-0.1);
      g.strokeStyle = 'rgba(200,40,40,0.85)';
      g.lineWidth = 6;
      g.strokeRect(-128, -50, 256, 100);
      g.fillStyle = 'rgba(200,40,40,0.88)';
      g.font = `900 44px ${KFONT}`;
      g.textAlign = 'center';
      g.fillText('봉인 중', 0, 2);
      g.font = `800 20px ${KFONT}`;
      g.fillText('SEALED · 무단 출입 금지', 0, 32);
      g.restore();
      g.textAlign = 'left';

      // magnets
      [
        [60, 72, '#d64545'],
        [720, 60, '#3d7dd8'],
        [985, 120, '#e2b23a'],
        [40, 700, '#3d7dd8'],
      ].forEach(([x, y, c]) => {
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.beginPath();
        g.arc(x + 3, y + 4, 15, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, y, 15, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.45)';
        g.beginPath();
        g.arc(x - 5, y - 5, 5, 0, Math.PI * 2);
        g.fill();
      });

      // frame inner shadow
      g.strokeStyle = 'rgba(20,30,45,0.35)';
      g.lineWidth = 10;
      g.strokeRect(5, 5, w - 10, h - 10);
    } else {
      // UV view: the board turns dark violet and only the fluorescent ink glows.
      // Drawn as an almost-opaque replacement layer that cross-fades over the normal board.
      g.fillStyle = 'rgba(8,10,26,0.94)';
      g.fillRect(0, 0, w, h);
      const bg2 = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 760);
      bg2.addColorStop(0, 'rgba(86,54,190,0.42)');
      bg2.addColorStop(1, 'rgba(10,8,30,0.1)');
      g.fillStyle = bg2;
      g.fillRect(0, 0, w, h);
      // faint ghost of the rules underneath
      const base = whiteboardCanvas(false);
      g.save();
      g.globalAlpha = 0.12;
      g.drawImage(base, 0, 0);
      g.restore();
      // subtle UV grid
      g.strokeStyle = 'rgba(140,120,255,0.07)';
      g.lineWidth = 1;
      for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

      // glowing fluorescent ink
      g.save();
      g.translate(512, 560);
      g.rotate(-0.03);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `900 108px ${KFONT}`;
      // outer soft glow
      g.shadowColor = 'rgba(170,100,255,0.98)';
      g.shadowBlur = 42;
      g.fillStyle = '#c9a8ff';
      g.fillText('앞 두 자리 → 7 · 3', 0, 0);
      // crisp core
      g.shadowColor = 'rgba(140,230,255,0.95)';
      g.shadowBlur = 16;
      g.fillStyle = '#f4eaff';
      g.fillText('앞 두 자리 → 7 · 3', 0, 0);
      // underline swoosh
      g.shadowColor = 'rgba(110,220,255,0.95)';
      g.shadowBlur = 14;
      g.strokeStyle = 'rgba(130,235,255,0.95)';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-360, 76);
      g.quadraticCurveTo(0, 104, 360, 72);
      g.stroke();
      g.restore();

      // arrow pointing up to rule 3 + small star constellation
      g.save();
      g.shadowColor = 'rgba(160,110,255,0.95)';
      g.shadowBlur = 22;
      g.fillStyle = 'rgba(200,170,255,0.95)';
      g.strokeStyle = 'rgba(190,150,255,0.95)';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(870, 470);
      g.lineTo(905, 405);
      g.lineTo(850, 398);
      g.closePath();
      g.fill();
      // constellation
      const pts = [[120, 610], [170, 570], [225, 616], [175, 660], [110, 668]];
      g.lineWidth = 3;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.stroke();
      pts.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); });
      g.font = `800 30px ${KFONT}`;
      g.textAlign = 'center';
      g.fillStyle = 'rgba(130,235,255,0.95)';
      g.fillText('UV ONLY', 170, 714);
      g.font = `800 36px ${KFONT}`;
      g.fillStyle = 'rgba(220,190,255,0.95)';
      g.fillText('③', 918, 300);
      g.restore();

      // corner tag
      g.fillStyle = 'rgba(200,170,255,0.85)';
      g.font = `800 28px ${KFONT}`;
      g.textAlign = 'left';
      g.fillText('UV 365nm', 40, 52);
    }
  });
}

// ── 5. Wall clock stopped at 02:15 ──────────────────────────
function clockCanvas() {
  return cv(1024, 1024, (g, w, h) => {
    const cx = w / 2, cy = h / 2, R = 468;
    g.fillStyle = '#141a22';
    g.fillRect(0, 0, w, h);
    // outer rim
    const rim = g.createRadialGradient(cx - 120, cy - 140, 80, cx, cy, R + 26);
    rim.addColorStop(0, '#5b6675');
    rim.addColorStop(0.6, '#2b333f');
    rim.addColorStop(1, '#0e1319');
    g.fillStyle = rim;
    g.beginPath();
    g.arc(cx, cy, R + 24, 0, Math.PI * 2);
    g.fill();
    // face
    const face = g.createRadialGradient(cx - 80, cy - 110, 40, cx, cy, R);
    face.addColorStop(0, '#f7f0df');
    face.addColorStop(0.72, '#e7dcc4');
    face.addColorStop(1, '#c9bda2');
    g.fillStyle = face;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();
    // inner minute ring
    g.strokeStyle = 'rgba(60,50,35,0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, R * 0.86, 0, Math.PI * 2);
    g.stroke();
    // ticks
    for (let i = 0; i < 60; i++) {
      const a = (i * Math.PI) / 30;
      const major = i % 5 === 0;
      const r1 = R * (major ? 0.80 : 0.855);
      const r2 = R * 0.92;
      g.strokeStyle = major ? '#22262c' : 'rgba(50,50,55,0.65)';
      g.lineWidth = major ? 12 : 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
      g.lineTo(cx + Math.sin(a) * r2, cy - Math.cos(a) * r2);
      g.stroke();
    }
    // numerals
    g.fillStyle = '#1d2228';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 86px ${KFONT}`;
    for (let n = 1; n <= 12; n++) {
      const a = (n * Math.PI) / 6;
      const rr2 = R * 0.69;
      g.fillText(String(n), cx + Math.sin(a) * rr2, cy - Math.cos(a) * rr2 + 4);
    }
    g.font = `700 26px ${KFONT}`;
    g.fillStyle = 'rgba(40,45,55,0.55)';
    g.fillText('NIGHT LAB · WALL CLOCK', cx, cy + R * 0.42);

    // hands helper: angle in degrees clockwise from 12
    function hand(deg, len, width, color, tail = 40) {
      const a = (deg * Math.PI) / 180;
      g.save();
      g.translate(cx, cy);
      g.rotate(a);
      g.fillStyle = color;
      g.shadowColor = 'rgba(0,0,0,0.35)';
      g.shadowBlur = 10;
      g.shadowOffsetX = 4;
      g.shadowOffsetY = 6;
      rr(g, -width / 2, -len, width, len + tail, width / 2);
      g.fill();
      g.restore();
      g.shadowColor = 'transparent';
    }
    // hour hand: 02:15 → (2 + 15/60)*30 = 67.5°
    hand(67.5, R * 0.46, 30, '#1b1f25', 46);
    // minute hand: 15 min → 90°
    hand(90, R * 0.70, 20, '#1b1f25', 58);
    // second hand (stopped at 7s)
    g.save();
    g.translate(cx, cy);
    g.rotate((7 * 6 * Math.PI) / 180);
    g.strokeStyle = '#b83232';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, 70);
    g.lineTo(0, -R * 0.8);
    g.stroke();
    g.restore();
    // centre cap
    g.fillStyle = '#23282f';
    g.beginPath();
    g.arc(cx, cy, 26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c9a15a';
    g.beginPath();
    g.arc(cx, cy, 12, 0, Math.PI * 2);
    g.fill();
    // glass crack + reflection
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx + 190, cy - 250);
    g.lineTo(cx + 250, cy - 190);
    g.lineTo(cx + 236, cy - 150);
    g.lineTo(cx + 290, cy - 110);
    g.stroke();
    const refl = g.createLinearGradient(cx - 300, cy - 380, cx + 140, cy + 60);
    refl.addColorStop(0, 'rgba(255,255,255,0.20)');
    refl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = refl;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();
    // rim lip shadow
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(cx, cy, R - 4, 0, Math.PI * 2);
    g.stroke();
  });
}

// ── 6. Monitor terminal ─────────────────────────────────────
function monitorCanvas() {
  return cv(1024, 640, (g, w, h) => {
    g.fillStyle = '#050d18';
    g.fillRect(0, 0, w, h);
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, 'rgba(15,50,80,0.55)');
    bg.addColorStop(1, 'rgba(5,15,28,0.9)');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // scan lines
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 2);
    // top bar
    g.fillStyle = 'rgba(80,220,200,0.16)';
    g.fillRect(0, 0, w, 64);
    g.fillStyle = '#7ff3df';
    g.font = `800 30px ${KFONT}`;
    g.fillText('NIGHT-LAB // SECURITY TERMINAL', 34, 42);
    g.fillStyle = '#ffcf6b';
    g.beginPath();
    g.arc(970, 32, 9, 0, Math.PI * 2);
    g.fill();

    const rows = [
      ['상태', '봉인 모드 활성 — SEALED', '#ffb04d'],
      ['출입문', '4자리 해제 코드 필요', '#e8f4ff'],
      ['잠금장치', '서랍(3자리) · 봉인 케이스(3자리)', '#e8f4ff'],
      ['UV 램프', '전원 없음 — 배터리 장착 필요', '#ff7a7a'],
      ['안내', '자외선 조사 시 숨겨진 문양이 드러남', '#6ee7ff'],
    ];
    let y = 128;
    rows.forEach(([k, v, c]) => {
      g.fillStyle = '#4f8fa8';
      g.font = `700 27px ${KFONT}`;
      g.fillText('[' + k + ']', 36, y);
      g.fillStyle = c;
      g.font = `800 33px ${KFONT}`;
      g.fillText(v, 222, y + 1);
      y += 72;
    });
    // prompt
    g.fillStyle = '#7ff3df';
    g.font = `700 30px ${KFONT}`;
    g.fillText('> 잠금 해제 프로토콜 대기 중 _', 36, y + 24);
    // shield glyph
    g.save();
    g.translate(890, 470);
    g.globalAlpha = 0.35;
    g.strokeStyle = '#6ee7ff';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(0, -110);
    g.lineTo(96, -70);
    g.lineTo(96, 26);
    g.quadraticCurveTo(96, 96, 0, 132);
    g.quadraticCurveTo(-96, 96, -96, 26);
    g.lineTo(-96, -70);
    g.closePath();
    g.stroke();
    g.fillStyle = '#6ee7ff';
    g.font = `900 96px ${KFONT}`;
    g.textAlign = 'center';
    g.fillText('封', 0, 28);
    g.restore();
    // screen edge vignette
    const vg = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
  });
}

// ── 7. Open book spread ─────────────────────────────────────
function bookCanvas() {
  return cv(1100, 700, (g, w, h) => {
    // table under book
    g.fillStyle = '#16110d';
    g.fillRect(0, 0, w, h);
    const px = 70, py = 50, pw = w - 140, ph = h - 100;
    // shadows
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(px + 6, py + 12, pw, ph);
    // pages
    g.fillStyle = '#f3ead4';
    g.fillRect(px, py, pw, ph);
    // curvature shading
    const mid = px + pw / 2;
    let gr = g.createLinearGradient(mid - 70, 0, mid + 70, 0);
    gr.addColorStop(0, 'rgba(90,70,40,0)');
    gr.addColorStop(0.5, 'rgba(70,52,28,0.38)');
    gr.addColorStop(1, 'rgba(90,70,40,0)');
    g.fillStyle = gr;
    g.fillRect(mid - 70, py, 140, ph);
    // page edges
    g.fillStyle = 'rgba(120,100,70,0.35)';
    for (let i = 0; i < 5; i++) {
      g.fillRect(px - i * 2, py + 8 + i * 3, pw + i * 4, ph - 16 - i * 6);
    }
    // ruled lines
    g.strokeStyle = 'rgba(120,100,70,0.16)';
    g.lineWidth = 2;
    for (let y = py + 120; y < py + ph - 60; y += 42) {
      g.beginPath();
      g.moveTo(px + 46, y);
      g.lineTo(mid - 44, y);
      g.moveTo(mid + 44, y);
      g.lineTo(px + pw - 46, y);
      g.stroke();
    }
    // LEFT PAGE
    g.fillStyle = '#2e2417';
    g.textAlign = 'left';
    g.font = `900 46px ${KFONT}`;
    g.fillText('야간 근무자 수칙', px + 58, py + 108);
    g.strokeStyle = '#7a5c33';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(px + 56, py + 124);
    g.lineTo(px + 420, py + 122);
    g.stroke();
    g.font = `700 38px ${KFONT}`;
    g.fillStyle = '#3a2d1b';
    g.fillText('멈춘 시계는 두 얼굴을 가졌다.', px + 58, py + 206);
    g.fillText('그대로 볼 때와,', px + 58, py + 262);
    g.fillText('거꾸로 볼 때.', px + 58, py + 318);
    g.fillStyle = '#6b5a3f';
    g.font = `600 30px ${KFONT}`;
    g.fillText('— 7열람실 야간 당직자', px + 110, py + 470);
    // RIGHT PAGE
    g.fillStyle = '#3a2d1b';
    g.font = `800 36px ${KFONT}`;
    g.fillText('멈춘 시계 읽는 법', mid + 58, py + 104);
    // circular arrows diagram
    g.save();
    g.translate(mid + 170, py + 290);
    g.strokeStyle = '#3a2d1b';
    g.lineWidth = 9;
    g.lineCap = 'round';
    // right arrow (clockwise)
    g.beginPath();
    g.arc(0, 0, 82, -Math.PI * 0.85, Math.PI * 0.15);
    g.stroke();
    g.beginPath();
    g.moveTo(70, 70);
    g.lineTo(96, 30);
    g.lineTo(46, 22);
    g.closePath();
    g.fillStyle = '#3a2d1b';
    g.fill();
    // left arrow (counter clockwise)
    g.beginPath();
    g.arc(0, 0, 52, Math.PI * 0.15, Math.PI * 1.15, true);
    g.stroke();
    g.beginPath();
    g.moveTo(-56, -26);
    g.lineTo(-24, 4);
    g.lineTo(-66, 22);
    g.closePath();
    g.fill();
    g.restore();
    g.font = `700 30px ${KFONT}`;
    g.fillStyle = '#3a2d1b';
    g.fillText('그대로 →  시계 방향', mid + 60, py + 430);
    g.fillText('거꾸로 →  반대 방향', mid + 60, py + 476);
    // library stamp
    g.save();
    g.translate(px + pw - 130, py + ph - 110);
    g.rotate(-0.2);
    g.strokeStyle = 'rgba(170,40,40,0.75)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 58, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(170,40,40,0.8)';
    g.font = `900 26px ${KFONT}`;
    g.textAlign = 'center';
    g.fillText('열람실', 0, -4);
    g.fillText('인', 0, 26);
    g.restore();
    g.textAlign = 'left';
    g.fillStyle = '#6b5a3f';
    g.font = `600 26px ${KFONT}`;
    g.fillText('42', mid + 50, py + ph - 34);
    g.textAlign = 'right';
    g.fillText('야간 근무 수칙', px + pw - 50, py + ph - 34);
    g.textAlign = 'left';
  });
}

// ── 8. Paper notes ──────────────────────────────────────────
function noteCanvas(kind) {
  return cv(820, 560, (g, w, h) => {
    // paper stack shadow
    g.fillStyle = '#0c0a08';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    rr(g, 44, 46, w - 80, h - 80, 8);
    g.fill();
    g.fillStyle = '#f3ecd9';
    g.fillRect(38, 34, w - 76, h - 76);
    // fibers / lines
    g.strokeStyle = 'rgba(120,140,170,0.25)';
    g.lineWidth = 2;
    for (let y = 120; y < h - 70; y += 54) {
      g.beginPath();
      g.moveTo(70, y);
      g.lineTo(w - 70, y);
      g.stroke();
    }
    g.fillStyle = '#b14444';
    g.fillRect(70, 92, w - 140, 3);
    const r = rng(kind.length * 13);
    g.strokeStyle = 'rgba(70,60,40,0.06)';
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.moveTo(r() * w, r() * h);
      g.lineTo(r() * w, r() * h);
      g.stroke();
    }
    g.fillStyle = '#22252b';
    g.textBaseline = 'alphabetic';
    if (kind === 'drawer') {
      g.save();
      g.translate(84, 188);
      g.rotate(-0.015);
      g.font = `800 52px ${KFONT}`;
      g.fillText('사물함 안에', 0, 0);
      g.fillText('배터리가 있다.', 0, 76);
      g.font = `700 36px ${KFONT}`;
      g.fillStyle = '#4a4f58';
      g.fillText('그걸로 UV등을 켜라.', 0, 168);
      g.fillText('— 야간 근무자', 220, 290);
      g.restore();
      // key doodle
      g.save();
      g.translate(600, 420);
      g.rotate(0.35);
      g.strokeStyle = '#8a6a2f';
      g.lineWidth = 14;
      g.beginPath();
      g.arc(0, 0, 40, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(40, 0);
      g.lineTo(170, 0);
      g.moveTo(130, 0);
      g.lineTo(130, 34);
      g.moveTo(160, 0);
      g.lineTo(160, 28);
      g.stroke();
      g.restore();
    } else if (kind === 'locker') {
      g.save();
      g.translate(84, 196);
      g.rotate(0.012);
      g.font = `800 54px ${KFONT}`;
      g.fillText('UV등에 배터리를 넣어라.', 0, 0);
      g.fillText('흰 판이 답을 알고 있다.', 0, 84);
      g.font = `700 36px ${KFONT}`;
      g.fillStyle = '#4a4f58';
      g.fillText('— 봉인 해제 조치 2단계', 0, 190);
      g.fillText('야간 근무자', 360, 300);
      g.restore();
    } else {
      // case card — brushed dark metal + engraved gold digits
      g.fillStyle = '#0c0a08';
      g.fillRect(0, 0, w, h);
      const bg = g.createLinearGradient(0, 30, w, h - 30);
      bg.addColorStop(0, '#1a1f27');
      bg.addColorStop(0.5, '#0f1319');
      bg.addColorStop(1, '#1b212a');
      g.fillStyle = bg;
      rr(g, 34, 30, w - 68, h - 60, 16);
      g.fill();
      g.strokeStyle = 'rgba(243,200,106,0.55)';
      g.lineWidth = 4;
      rr(g, 34, 30, w - 68, h - 60, 16);
      g.stroke();
      g.fillStyle = '#c8a25a';
      g.font = `800 40px ${KFONT}`;
      g.fillText('SEAL CASE · 내부 각인', 86, 110);
      g.strokeStyle = 'rgba(243,200,106,0.3)';
      g.beginPath();
      g.moveTo(86, 132);
      g.lineTo(w - 86, 132);
      g.stroke();
      g.fillStyle = '#f3c86a';
      g.shadowColor = 'rgba(255,200,90,0.55)';
      g.shadowBlur = 18;
      g.font = `900 64px ${KFONT}`;
      g.fillText('뒷 두 자리', 86, 236);
      g.font = `900 190px ${KFONT}`;
      g.fillText('9 · 1', 210, 430);
      g.shadowBlur = 0;
      g.fillStyle = '#9aa3b2';
      g.font = `600 26px ${KFONT}`;
      g.fillText('출입문 코드의 나머지 두 자리', 86, 500);
    }
  });
}

// ── 9. Door seal sigil ──────────────────────────────────────
function sealCanvas() {
  return cv(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cx = 256, cy = 256;
    g.save();
    g.translate(cx, cy);
    // hazard outer ring
    g.lineWidth = 22;
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = i % 2 ? '#f2c230' : '#15161a';
      g.beginPath();
      g.arc(0, 0, 226, (i * Math.PI * 2) / 40, ((i + 1) * Math.PI * 2) / 40);
      g.stroke();
    }
    // glowing red sigil
    g.shadowColor = 'rgba(255,60,60,0.95)';
    g.shadowBlur = 26;
    g.strokeStyle = 'rgba(255,82,72,0.95)';
    g.fillStyle = 'rgba(255,82,72,0.92)';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(0, 0, 176, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 148, 0, Math.PI * 2);
    g.stroke();
    // hexagram
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 + (k * Math.PI) / 3 - Math.PI / 2;
        const x = Math.cos(a) * 148, y = Math.sin(a) * 148;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      g.stroke();
    }
    g.font = `900 84px ${KFONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('봉 인', 0, -4);
    g.font = `800 26px ${KFONT}`;
    g.fillText('SEALED', 0, 62);
    g.restore();
  });
}

// ── 10. Keypad panel (dynamic redraw) ───────────────────────
function drawKeypad(g, w, h, unlocked) {
  g.fillStyle = '#0d1219';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = unlocked ? 'rgba(90,255,170,0.8)' : 'rgba(255,90,80,0.75)';
  g.lineWidth = 6;
  rr(g, 6, 6, w - 12, h - 12, 16);
  g.stroke();
  g.fillStyle = unlocked ? '#6dffb0' : '#ff6a5f';
  g.beginPath();
  g.arc(w / 2, 34, 10, 0, Math.PI * 2);
  g.fill();
  g.font = `800 22px ${KFONT}`;
  g.textAlign = 'center';
  g.fillStyle = '#a9bdd0';
  g.fillText(unlocked ? '해제됨' : 'SEAL LOCK', w / 2, 72);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  const kw = 56, kh = 44, gap = 10;
  const totalW = 3 * kw + 2 * gap;
  const sx = (w - totalW) / 2, sy = 92;
  keys.forEach((k, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = sx + col * (kw + gap), y = sy + row * (kh + gap);
    g.fillStyle = unlocked ? 'rgba(70,200,140,0.18)' : 'rgba(110,150,190,0.16)';
    rr(g, x, y, kw, kh, 8);
    g.fill();
    g.strokeStyle = 'rgba(160,190,220,0.25)';
    g.lineWidth = 2;
    rr(g, x, y, kw, kh, 8);
    g.stroke();
    g.fillStyle = '#cfe3f5';
    g.font = `800 26px ${KFONT}`;
    g.textBaseline = 'middle';
    g.fillText(k, x + kw / 2, y + kh / 2 + 1);
  });
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
}

// ── 11. EXIT sign & corridor ────────────────────────────────
function exitSignCanvas() {
  return cv(512, 176, (g, w, h) => {
    g.fillStyle = '#04130b';
    g.fillRect(0, 0, w, h);
    g.shadowColor = 'rgba(70,255,140,0.95)';
    g.shadowBlur = 20;
    g.fillStyle = '#63ff9e';
    g.font = `900 78px ${KFONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('비상구  EXIT', w / 2, h / 2 - 6);
    g.font = `800 26px ${KFONT}`;
    g.fillStyle = '#b9ffd3';
    g.fillText('▶  출입문', w / 2, h / 2 + 50);
    g.shadowBlur = 0;
  });
}

function corridorCanvas() {
  return cv(512, 900, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fff3d6');
    bg.addColorStop(0.45, '#c9a66b');
    bg.addColorStop(1, '#5a4326');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // corridor perspective
    const gx = w / 2, gy = h * 0.52;
    g.fillStyle = 'rgba(255,248,230,0.95)';
    g.beginPath();
    g.moveTo(gx - 40, gy - 250);
    g.lineTo(gx + 40, gy - 250);
    g.lineTo(gx + 60, gy + 210);
    g.lineTo(gx - 60, gy + 210);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(70,50,25,0.5)';
    g.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const y1 = 190 + t * 560;
      g.beginPath();
      g.moveTo(gx - 40 - t * 210, y1);
      g.lineTo(gx + 40 + t * 210, y1);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(gx, 210);
    g.lineTo(gx, 760);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(gx - 30, 150, 60, 16);
  });
}

// ── 12. Small helper sprites ────────────────────────────────
function contactShadowCanvas() {
  return cv(256, 256, (g, w, h) => {
    const grd = g.createRadialGradient(128, 128, 10, 128, 128, 124);
    grd.addColorStop(0, 'rgba(0,0,0,0.62)');
    grd.addColorStop(0.55, 'rgba(0,0,0,0.34)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

function markerCanvas() {
  return cv(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grd = g.createRadialGradient(64, 64, 2, 64, 64, 60);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.22, 'rgba(140,235,255,0.95)');
    grd.addColorStop(0.5, 'rgba(80,190,255,0.35)');
    grd.addColorStop(1, 'rgba(80,190,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(64, 64, 20, 0, Math.PI * 2);
    g.stroke();
  });
}

function glowCanvas(color = '160,110,255') {
  return cv(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(64, 64, 1, 64, 64, 62);
    grd.addColorStop(0, `rgba(255,255,255,0.95)`);
    grd.addColorStop(0.3, `rgba(${color},0.7)`);
    grd.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

// ─────────────────────────────────────────────────────────────
export function buildTextures() {
  const floorC = floorCanvas();
  const floorRoughC = floorRoughCanvas();
  const wallC = wallCanvas();
  const ceilC = ceilingCanvas();
  const winC = windowCanvas();
  const wbC = whiteboardCanvas(false);
  const wbUVC = whiteboardCanvas(true);
  const clockC = clockCanvas();
  const monitorC = monitorCanvas();
  const bookC = bookCanvas();
  const noteDrawerC = noteCanvas('drawer');
  const noteLockerC = noteCanvas('locker');
  const caseCardC = noteCanvas('case');
  const sealC = sealCanvas();
  const exitC = exitSignCanvas();
  const corridorC = corridorCanvas();
  const shadowC = contactShadowCanvas();
  const markerC = markerCanvas();
  const glowPurpleC = glowCanvas('160,110,255');
  const glowWarmC = glowCanvas('255,200,120');
  const keypadC = cv(256, 384, (g, w, h) => drawKeypad(g, w, h, false));
  // composite of the whiteboard under UV for the inspect modal
  const wbUVCompositeC = cv(1024, 768, (g, w, h) => {
    g.fillStyle = '#080b16';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(70,60,160,0.16)';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,110,255,0.08)';
    g.lineWidth = 1;
    for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.globalCompositeOperation = 'lighter';
    g.drawImage(wbUVC, 0, 0);
    g.globalCompositeOperation = 'source-over';
  });

  return {
    canvases: {
      floorC, floorRoughC, wallC, ceilC, winC, wbC, wbUVC, clockC, monitorC, bookC,
      noteDrawerC, noteLockerC, caseCardC, sealC, exitC, corridorC, shadowC, markerC,
      glowPurpleC, glowWarmC, keypadC, wbUVCompositeC,
    },
    dataURL: {
      rules: wbC.toDataURL('image/png'),
      uv: wbUVC.toDataURL('image/png'),
      clock: clockC.toDataURL('image/png'),
      monitor: monitorC.toDataURL('image/png'),
      book: bookC.toDataURL('image/png'),
      noteDrawer: noteDrawerC.toDataURL('image/png'),
      noteLocker: noteLockerC.toDataURL('image/png'),
      caseCard: caseCardC.toDataURL('image/png'),
    },
    tex: {
      floor: toTex(floorC, { repeat: [3, 2.7] }),
      floorRough: toTex(floorRoughC, { repeat: [3, 2.7], srgb: false }),
      wall: toTex(wallC, { repeat: [3, 1.5] }),
      ceiling: toTex(ceilC, { repeat: [3, 2.7] }),
      window: toTex(winC),
      whiteboard: toTex(wbC),
      whiteboardUV: toTex(wbUVC),
      clock: toTex(clockC),
      monitor: (() => {
        const t = toTex(monitorC);
        // SimReady monitor screen UV is mapped rotated 180° → rotate + mirror back so text reads L→R upright.
        t.center.set(0.5, 0.5);
        t.rotation = Math.PI;
        t.repeat.set(-1, 1);
        t.offset.set(1, 0);
        return t;
      })(),
      book: toTex(bookC),
      noteDrawer: toTex(noteDrawerC),
      noteLocker: toTex(noteLockerC),
      caseCard: toTex(caseCardC),
      seal: toTex(sealC),
      exit: toTex(exitC),
      corridor: toTex(corridorC),
      shadow: toTex(shadowC),
      marker: toTex(markerC),
      glowPurple: toTex(glowPurpleC),
      glowWarm: toTex(glowWarmC),
      keypad: toTex(keypadC),
    },
    redrawKeypad(unlocked) {
      const c = keypadC;
      const g = c.getContext('2d');
      drawKeypad(g, c.width, c.height, unlocked);
      // texture object updated below by caller (keypadTex.needsUpdate = true)
    },
    keypadCanvas: keypadC,
  };
}

export function setTextureAnisotropy(v) {
  MAX_ANISO = Math.min(16, v || 8);
}
