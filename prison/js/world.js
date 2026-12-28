// ════════════════════════════════════════════════════════════
//  world.js — 제13동 3D 월드 (감방 13-B · 복도 · 세탁·작업실 · 보안실)
//  구조물·조명·소품·상호작용 지점(spot)을 전부 여기서 만든다
// ════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { JointController } from './joints.js';

export const ASSETS = [
  'desk_a01', 'chair_office_fabric_manager_a01', 'cabinet_file_c04', 'cabinet_file_d01',
  'storage_locker_double_bench_b01', 'storage_shelf_basic_b01',
  'computer_monitor_office_a01', 'computer_keyboard_a01', 'lamp_table_bedside_a01',
  'measurement_clock_alarm_a01', 'book_open_a01', 'paper_stack_a01',
  'misc_notebook_a01', 'dishware_mug_a01', 'fireExtinguisher_abc_a03', 'trashCan_office_gray_a03',
  'safety_firstAidKit_box_plastic_a01', 'box_cardboard_open_a01',
  'warehouse_fireAlarm_wallSwitch_a01',
];

export const ROOM = {
  cell: { x0: -6.2, x1: -1.6, z0: -1.8, z1: 2.2, h: 2.9 },
  corr: { x0: -1.6, x1: 1.6, z0: -7.0, z1: 7.0, h: 3.1 },
  laundry: { x0: -4.8, x1: 1.6, z0: -12.2, z1: -7.0, h: 3.0 },
  sec: { x0: -2.6, x1: 2.6, z0: 7.0, z1: 12.2, h: 2.9 },
};

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// 1024px GLB 텍스처를 512px로 줄여 GPU 메모리를 1/4로 (모바일·소프트웨어 GL 대비)
function downscaleTextures(root, max) {
  const seen = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (!m) continue;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) {
        const t = m[k];
        if (!t || seen.has(t)) continue; seen.add(t);
        const im = t.image; if (!im) continue;
        const iw = im.width || im.videoWidth || 0, ih = im.height || im.videoHeight || 0;
        if (!iw || (iw <= max && ih <= max)) continue;
        const sc = Math.min(max / iw, max / ih);
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(iw * sc)); c.height = Math.max(1, Math.round(ih * sc));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        t.image = c; t.needsUpdate = true;
      }
    }
  });
}

export class World {
  constructor(scene, T) {
    this.scene = scene; this.T = T;
    this.spots = {}; this.spotList = [];
    this.gltf = {};
    this.lights = {}; this.lightT = {};
    this.emis = {}; // emissive materials whose intensity we animate
    this.dynamic = {};
    this.group = new THREE.Group(); scene.add(this.group);
  }

  // ── GLB 불러오기 ───────────────────────────────────────────
  async load(progress) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const sizes = { desk_a01: 1.68, chair_office_fabric_manager_a01: 1.72, cabinet_file_c04: .44, cabinet_file_d01: .45, storage_locker_double_bench_b01: .44, storage_shelf_basic_b01: 1.89, computer_monitor_office_a01: .22, computer_keyboard_a01: .22, lamp_table_bedside_a01: .36, measurement_clock_alarm_a01: .69, book_open_a01: .82, paper_stack_a01: .19, misc_notebook_a01: .24, dishware_mug_a01: .13, fireExtinguisher_abc_a03: .85, trashCan_office_gray_a03: .11, safety_firstAidKit_box_plastic_a01: .26, box_cardboard_open_a01: .53, warehouse_fireAlarm_wallSwitch_a01: .49 };
    const total = Object.values(sizes).reduce((a, b) => a + b, 0);
    let done = 0; const queue = [...ASSETS];
    const worker = async () => {
      while (queue.length) {
        const n = queue.shift();
        const res = await fetch(`assets/glb/${n}.glb`);
        if (!res.ok) throw new Error(`에셋 로드 실패: ${n} (${res.status})`);
        const buf = await res.arrayBuffer();
        const gltf = await loader.parseAsync(buf, '');
        downscaleTextures(gltf.scene, 384);
        this.gltf[n] = gltf;
        done += sizes[n] || .4; progress && progress(Math.min(1, done / total));
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  prop(name, { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1, sy = null, parent = null } = {}) {
    const src = this.gltf[name].scene;
    const g = src.clone(true);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3());
    g.position.x -= c.x; g.position.z -= c.z; g.position.y -= box.min.y;
    const wrap = new THREE.Group(); wrap.add(g);
    wrap.position.set(x, y, z); wrap.rotation.set(rx, ry, rz);
    if (sy != null) wrap.scale.set(s, sy, s); else wrap.scale.setScalar(s);
    (parent || this.group).add(wrap);
    wrap.updateMatrixWorld(true);
    const size = box.getSize(new THREE.Vector3()).multiplyScalar(s);
    g.traverse(o => { if (o.isMesh) { o.frustumCulled = true; if (o.material) { o.material.side = THREE.FrontSide; } } });
    return { wrap, inner: g, size };
  }

  // ── 기본 조형 헬퍼 ─────────────────────────────────────────
  _uv(geo, ru, rv) {
    if (!ru) return geo;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
    uv.needsUpdate = true; return geo;
  }
  plane(w, h, mat, x, y, z, { rx = 0, ry = 0, rz = 0, ru = 0, rv = 0, parent = null, ro = 0 } = {}) {
    const geo = this._uv(new THREE.PlaneGeometry(w, h), ru ? w / ru : 0, rv ? h / rv : 0);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (ro) m.renderOrder = ro;
    (parent || this.group).add(m); return m;
  }
  box(w, h, d, mat, x, y, z, { rx = 0, ry = 0, rz = 0, parent = null } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    (parent || this.group).add(m); return m;
  }
  cyl(rt, rb, h, mat, x, y, z, { rx = 0, ry = 0, rz = 0, seg = 12, parent = null } = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    (parent || this.group).add(m); return m;
  }
  quad(p, mat, parent = null) { // p = [topL, topR, botR, botL] Vector3
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[3].toArray()], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); (parent || this.group).add(m); return m;
  }
  blob(x, z, w, d, op = .7, ry = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: this.T.shadow, transparent: true, opacity: op, depthWrite: false, color: 0x000000 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = ry; m.position.set(x, .012, z); m.renderOrder = 1; this.group.add(m); return m;
  }
  spot(id, { name, region, pos, r = .35, range = 2.5, act = '조사' }) {
    const s = { id, name, region, pos: V3(...pos), r, range, act };
    this.spots[id] = s; this.spotList.push(s); return s;
  }

  // 벽 한 면 (아래 페인트 띠 + 위 콘크리트)
  wall(axis, at, from, to, facing, matUp, matBand, h, y0 = 0, band = 1.15) {
    const len = to - from, mid = (from + to) / 2;
    const put = (a, b, mat, ru, rv) => {
      const hh = b - a, mm = (a + b) / 2;
      if (h <= 0) return;
      if (axis === 'x') this.plane(len, hh, mat, at, mm, mid, { ry: facing > 0 ? Math.PI / 2 : -Math.PI / 2, ru, rv });
      else this.plane(len, hh, mat, mid, mm, at, { ry: facing > 0 ? 0 : Math.PI, ru, rv });
    };
    if (y0 < band && matBand) {
      const top = Math.min(band, h);
      if (top > y0) put(y0, top, matBand, 2.0, 1.15);
      if (h > top) put(top, h, matUp, 2.4, 2.4);
    } else put(y0, h, matUp, 2.4, 2.4);
  }

  // ══════════════════════════════════════════════════════════
  build(camera) {
    const T = this.T, G = this.group, S = this.scene;
    S.fog = new THREE.FogExp2(0x05070a, 0.036);
    S.background = new THREE.Color(0x040506);

    // 매질
    const M = this.mats = {
      wallUp: new THREE.MeshStandardMaterial({ map: T.concWall, roughness: .96, metalness: .02, color: 0xb4b8ad }),
      wallBand: new THREE.MeshStandardMaterial({ map: T.wallBand, roughness: .9, metalness: .02 }),
      concFloor: new THREE.MeshStandardMaterial({ map: T.concFloor, roughness: .93, metalness: .04, color: 0xc4c6be }),
      tileFloor: new THREE.MeshStandardMaterial({ map: T.tileFloor, roughness: .62, metalness: .06, color: 0xb9bdb6 }),
      tileWall: new THREE.MeshStandardMaterial({ map: T.tileWall, roughness: .5, metalness: .02, color: 0xc7c3b4 }),
      ceil: new THREE.MeshStandardMaterial({ map: T.ceil, roughness: 1, metalness: 0, color: 0xe2e4de }),
      ceilSec: new THREE.MeshStandardMaterial({ map: T.ceil, roughness: 1, metalness: 0, color: 0xc9c2b4 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x39423e, roughness: .55, metalness: .72 }),
      metalDk: new THREE.MeshStandardMaterial({ color: 0x1c2220, roughness: .5, metalness: .8 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x8d9598, roughness: .38, metalness: .85 }),
      steelDk: new THREE.MeshStandardMaterial({ color: 0x4a5256, roughness: .45, metalness: .8 }),
      rust: new THREE.MeshStandardMaterial({ color: 0x5b3a25, roughness: .9, metalness: .35 }),
      white: new THREE.MeshStandardMaterial({ color: 0xbfbcae, roughness: .75, metalness: .03 }),
      fabricGrey: new THREE.MeshStandardMaterial({ color: 0x565b55, roughness: 1 }),
      fabricBlue: new THREE.MeshStandardMaterial({ color: 0x475466, roughness: 1 }),
      fabricRed: new THREE.MeshStandardMaterial({ color: 0x5e3931, roughness: 1 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x6b4d30, roughness: .8 }),
      black: new THREE.MeshStandardMaterial({ color: 0x0b0d0e, roughness: 1 }),
      pipe: new THREE.MeshStandardMaterial({ color: 0x5a5f58, roughness: .6, metalness: .6 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: .1, metalness: .3 }),
    };
    const decal = (map, w, h, x, y, z, ry, { op = 1, ro = 2, emis = 0 } = {}) => {
      const mat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .9, metalness: .02, opacity: op });
      if (emis) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = map; mat.emissiveIntensity = emis; }
      return this.plane(w, h, mat, x, y, z, { ry, ro });
    };

    // ══════════ 1. 감방 13-B ══════════
    const C = ROOM.cell;
    this.plane(C.x1 - C.x0, C.z1 - C.z0, M.concFloor, (C.x0 + C.x1) / 2, 0, (C.z0 + C.z1) / 2, { rx: -Math.PI / 2, ru: 2.0, rv: 2.0 });
    this.plane(C.x1 - C.x0, C.z1 - C.z0, M.ceil, (C.x0 + C.x1) / 2, C.h, (C.z0 + C.z1) / 2, { rx: Math.PI / 2, ru: 2.2, rv: 2.2 });
    this.wall('x', C.x0, C.z0, C.z1, +1, M.wallUp, M.wallBand, C.h);      // 서
    this.wall('z', C.z0, C.x0, C.x1, +1, M.wallUp, M.wallBand, C.h);      // 북
    this.wall('z', C.z1, C.x0, C.x1, -1, M.wallUp, M.wallBand, C.h);      // 남
    this.wall('x', C.x1, C.z0, 0.10, -1, M.wallUp, M.wallBand, C.h);      // 동(문 앞)
    this.wall('x', C.x1, 1.06, C.z1, -1, M.wallUp, M.wallBand, C.h);      // 동(문 뒤)
    this.wall('x', C.x1, 0.10, 1.06, -1, M.wallUp, null, C.h, 2.15);      // 문 상인방

    // 높은 창 (서쪽 벽) + 창살 + 달빛
    const winMat = new THREE.MeshStandardMaterial({ color: 0x0a1220, emissive: 0x9cc0ff, emissiveIntensity: .75, roughness: .3 });
    this.box(0.06, 0.64, 0.94, M.metalDk, C.x0 + 0.06, 2.25, 0.95);
    this.plane(0.86, 0.56, winMat, C.x0 + 0.095, 2.25, 0.95, { ry: Math.PI / 2 });
    for (let i = 0; i < 4; i++) this.cyl(0.014, 0.014, 0.56, M.metalDk, C.x0 + 0.105, 2.25, 0.60 + i * 0.233, {});
    this.cyl(0.012, 0.012, 0.86, M.metalDk, C.x0 + 0.105, 2.25, 0.95, { rx: Math.PI / 2 });
    // 빛줄기
    const beamMat = new THREE.MeshBasicMaterial({ map: T.beam, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.quad([V3(-6.08, 2.55, 0.54), V3(-6.08, 2.55, 1.36), V3(-3.9, 0.03, 1.62), V3(-3.9, 0.03, 0.3)], beamMat);
    // 바닥 달빛 얼룩
    const floorPatch = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.7), new THREE.MeshBasicMaterial({ map: T.glow, color: 0x7da6ff, transparent: true, opacity: .17, blending: THREE.AdditiveBlending, depthWrite: false }));
    floorPatch.rotation.x = -Math.PI / 2; floorPatch.position.set(-4.75, 0.02, 0.95); G.add(floorPatch);

    // 2층 침대 (금속 파이프)
    {
      const bx0 = -5.2, bx1 = -3.15, bz0 = -1.66, bz1 = -0.64;
      const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
      for (const [px, pz] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]]) this.cyl(.03, .03, 1.95, M.metal, px, .975, pz, { seg: 8 });
      for (const yy of [.36, 1.38]) {
        this.box(bx1 - bx0, .05, bz1 - bz0, M.metal, cx, yy, cz);
        this.box(bx1 - bx0 - .12, .11, bz1 - bz0 - .12, yy < 1 ? M.fabricGrey : M.fabricBlue, cx, yy + .08, cz);
        this.box(.5, .09, .56, M.white, bx0 + .42, yy + .17, cz); // 베개
        this.box(.62, .07, bz1 - bz0 - .1, yy < 1 ? M.fabricRed : M.fabricGrey, bx1 - .5, yy + .165, cz); // 담요
      }
      this.cyl(.025, .025, 1.9, M.metal, bx1 + .02, .95, bz0 - .02, {}); // 사다리 기둥
      for (let i = 0; i < 4; i++) this.cyl(.017, .017, .34, M.metal, bx1 + .02, .3 + i * .42, bz0 + .16, { rx: Math.PI / 2, seg: 8 });
      this.blob(cx, cz + .08, 2.3, 1.35, .78);
    }
    // 발치함 (3자리 자물쇠)
    {
      const fx = -2.58, fz = -1.14, W = .74, H = .4, D = .48;
      this.box(W, H, D, M.metal, fx, H / 2, fz);
      this.box(W + .02, .04, D + .02, M.rust, fx, .02, fz);
      const lid = new THREE.Group(); lid.position.set(fx, H, fz - D / 2); G.add(lid);
      const lidMesh = this.box(W + .03, .07, D + .03, M.metal, 0, .035, D / 2, { parent: lid });
      this.dynamic.footLid = lid;
      // 자물쇠 판 (앞면 = +z 쪽? 방 안에서 보려면 +z를 향하게)
      const lockMat = new THREE.MeshStandardMaterial({ map: T.lockPlate, roughness: .5, metalness: .5 });
      this.plane(.42, .175, lockMat, fx, .25, fz + D / 2 + .006, {});
      this.box(.12, .13, .03, M.metalDk, fx, .3, fz + D / 2 + .01);
      this.blob(fx, fz + .05, 1.1, .8, .7);
      this.spot('footlocker', { name: '발치함', region: 'cell', pos: [fx, .26, fz + D / 2 + .07], r: .36, range: 2.5, act: '자물쇠 풀기' });
    }
    // 싱크대 · 변기 (남쪽 벽)
    {
      // 싱크
      const sx = -5.55, sz = 1.88;
      this.box(.82, .82, .5, M.steelDk, sx, .41, sz);
      this.box(.86, .05, .54, M.steel, sx, .845, sz);
      this.box(.6, .02, .34, M.glass, sx, .872, sz);
      this.cyl(.015, .015, .22, M.steel, sx, .98, sz - .2, {});
      this.cyl(.015, .015, .16, M.steel, sx, 1.08, sz - .13, { rx: Math.PI / 2 });
      this.blob(sx, sz, 1.2, .8, .65);
      // 변기
      const tx = -4.52, tz = 1.84;
      this.box(.42, .78, .38, M.white, tx, .39, tz + .04); // 탱크
      this.box(.38, .14, .26, M.white, tx, .88, tz + .04);
      this.cyl(.21, .17, .38, M.white, tx, .19, tz - .24, { seg: 16 });
      this.cyl(.24, .24, .06, M.white, tx, .4, tz - .24, { seg: 16 });
      this.blob(tx, tz - .1, .8, .9, .6);
    }
    // 작은 걸상 + 식판 + 숟가락
    {
      const tx = -4.0, tz = 1.55;
      this.box(.4, .42, .32, M.metal, tx, .21, tz);
      this.box(.38, .02, .28, M.steel, tx, .435, tz - .02);
      this.plane(.36, .01, M.steel, tx, .446, tz - .02, { rx: -Math.PI / 2 });
      this.dynamic.spoon = this.cyl(.012, .008, .16, M.steel, tx + .08, .45, tz - .04, { rx: Math.PI / 2, rz: .5 }); // 숟가락
      this.blob(tx, tz, .7, .6, .55);
      this.spot('tray', { name: '식판', region: 'cell', pos: [tx, .46, tz - .02], r: .28, range: 2.4, act: '살펴보기' });
    }
    // 벽 달력 (서쪽 벽)
    this.plane(.48, .64, new THREE.MeshStandardMaterial({ map: T.calendar, roughness: .85 }), C.x0 + .012, 1.62, -0.35, { ry: Math.PI / 2 });
    this.spot('calendar', { name: '벽 달력', region: 'cell', pos: [C.x0 + .07, 1.62, -0.35], r: .3, range: 2.5, act: '살펴보기' });
    // 긁힌 낙서 (남쪽 벽 위)
    decal(T.scratch, 1.5, .5, -4.95, 1.98, C.z1 - .012, Math.PI);
    this.spot('scratch', { name: '벽에 새긴 낙서', region: 'cell', pos: [-4.95, 1.98, C.z1 - .07], r: .55, range: 2.7, act: '읽어보기' });
    // 교화 포스터 (서쪽 벽)
    this.plane(.42, .56, new THREE.MeshStandardMaterial({ map: T.poster, roughness: .9 }), C.x0 + .012, 1.55, 1.5, { ry: Math.PI / 2, rz: .04 });
    this.spot('poster', { name: '교화 포스터', region: 'cell', pos: [C.x0 + .07, 1.55, 1.5], r: .28, range: 2.5, act: '살펴보기' });
    // 환풍구 (남쪽 벽 아래, 포스터에 살짝 가림)
    {
      const vx = -2.35, vy = .46, vz = C.z1 - .02;
      this.box(.7, .5, .04, M.metalDk, vx, vy, vz + .01);
      this.plane(.6, .4, M.black, vx, vy, vz - .015, { ry: Math.PI });
      const grate = new THREE.Group(); G.add(grate);
      for (let i = 0; i < 6; i++) this.box(.6, .028, .03, M.rust, vx, vy - .17 + i * .068, vz - .03, { parent: grate });
      this.box(.62, .03, .035, M.rust, vx, vy + .19, vz - .03, { parent: grate });
      this.box(.62, .03, .035, M.rust, vx, vy - .19, vz - .03, { parent: grate });
      this.dynamic.grate = grate;
      // 안쪽에 숨겨진 휴즈와 도면 (열리면 보이게)
      const fuseMesh = this.box(.1, .04, .04, new THREE.MeshStandardMaterial({ color: 0xd9d2c0, emissive: 0x443a20, emissiveIntensity: .5, roughness: .5 }), vx - .1, vy - .12, vz - .015);
      const paperM = this.plane(.26, .2, new THREE.MeshStandardMaterial({ map: T.ev.vent, roughness: .8 }), vx + .12, vy + .08, vz - .016, { ry: Math.PI });
      this.dynamic.ventItems = [fuseMesh, paperM]; this.dynamic.ventItems.forEach(m => m.visible = false);
      this.spot('vent', { name: '환풍구 격자', region: 'cell', pos: [vx, vy, C.z1 - .06], r: .34, range: 2.5, act: '살펴보기' });
    }
    // 인터콜 (동쪽 벽, 문 옆)
    {
      const ix = C.x1 - .03, iz = 1.6;
      this.box(.05, .22, .16, M.metalDk, ix, 1.5, iz);
      const led = new THREE.Mesh(new THREE.SphereGeometry(.014, 8, 8), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3b2a, emissiveIntensity: 1.5 }));
      led.position.set(ix - .035, 1.55, iz - .04); G.add(led); this.dynamic.intercomLed = led;
      for (let i = 0; i < 4; i++) this.box(.008, .012, .11, M.steel, ix - .03, 1.44 + i * .03, iz);
      this.spot('intercom', { name: '인터콜', region: 'cell', pos: [ix - .06, 1.5, iz], r: .26, range: 2.4, act: '무전 걸기' });
    }
    // 13-B 명판 (동쪽 벽, 문 위)
    this.plane(.42, .21, new THREE.MeshStandardMaterial({ map: T.plate13B, roughness: .55, metalness: .4 }), C.x1 - .012, 2.42, 0.58, { ry: -Math.PI / 2 });

    // 천장 조명 (감방)
    this.box(.36, .06, .36, M.metalDk, -3.9, C.h - .04, 0.15);
    this.emis.cellLampMat = new THREE.MeshStandardMaterial({ color: 0x33302a, emissive: 0xffe3b8, emissiveIntensity: 1.6 });
    this.plane(.28, .28, this.emis.cellLampMat, -3.9, C.h - .075, 0.15, { rx: Math.PI / 2 });

    // ══════════ 2. 복도 ══════════
    const K = ROOM.corr;
    this.plane(K.x1 - K.x0, K.z1 - K.z0, M.tileFloor, 0, 0, 0, { rx: -Math.PI / 2, ru: 1.8, rv: 1.8 });
    this.plane(K.x1 - K.x0, K.z1 - K.z0, M.ceil, 0, K.h, 0, { rx: Math.PI / 2, ru: 2.2, rv: 2.2 });
    this.wall('x', K.x0, K.z0, 0.10, +1, M.wallUp, M.wallBand, K.h);
    this.wall('x', K.x0, 1.06, K.z1, +1, M.wallUp, M.wallBand, K.h);
    this.wall('x', K.x0, 0.10, 1.06, +1, M.wallUp, null, K.h, 2.15);
    this.wall('x', K.x1, K.z0, K.z1, -1, M.wallUp, M.wallBand, K.h);
    this.wall('z', K.z0, -1.6, -1.08, +1, M.wallUp, M.wallBand, K.h);
    this.wall('z', K.z0, 0.18, 1.6, +1, M.wallUp, M.wallBand, K.h);
    this.wall('z', K.z0, -1.08, 0.18, +1, M.wallUp, null, K.h, 2.2);
    this.wall('z', K.z1, -1.6, -0.66, -1, M.wallUp, M.wallBand, K.h);
    this.wall('z', K.z1, 0.66, 1.6, -1, M.wallUp, M.wallBand, K.h);
    this.wall('z', K.z1, -0.66, 0.66, -1, M.wallUp, null, K.h, 2.25);

    // 복도 북쪽 벽 스텐실 「제13동」
    decal(T.sign13, 2.9, .96, 0.0, 2.42, K.z0 + .012, 0, { op: .9 });
    // 세탁실 문 위 간판
    this.plane(1.1, .31, new THREE.MeshStandardMaterial({ map: T.signLaundry, roughness: .6, emissive: 0xffffff, emissiveMap: T.signLaundry, emissiveIntensity: .25 }), -0.45, 2.42, K.z0 + .03, {});

    // 가짜 감방 문 13-A / 13-C (서쪽 벽)
    for (const [zc, plate] of [[-3.75, T.plate13A], [3.85, T.plate13C]]) {
      this.plane(.95, 2.06, M.black, K.x0 + .012, 1.05, zc, { ry: Math.PI / 2 });
      for (let i = 0; i < 6; i++) this.cyl(.02, .02, 2.06, M.metalDk, K.x0 + .07, 1.05, zc - .4 + i * .16, { seg: 8 });
      for (const yy of [.34, 1.05, 1.76]) this.box(.04, .045, .98, M.metalDk, K.x0 + .07, yy, zc);
      this.box(.09, .1, 1.06, M.metal, K.x0 + .05, 2.14, zc);
      this.plane(.4, .2, new THREE.MeshStandardMaterial({ map: plate, roughness: .55, metalness: .35 }), K.x0 + .06, 2.3, zc, { ry: Math.PI / 2 });
    }
    this.spot('fakeCellA', { name: '13-A호 철문', region: 'corr', pos: [K.x0 + .1, 1.2, -3.75], r: .45, range: 2.6, act: '살펴보기' });
    this.spot('fakeCellC', { name: '13-C호 철문', region: 'corr', pos: [K.x0 + .1, 1.2, 3.85], r: .45, range: 2.6, act: '살펴보기' });

    // 감방 13-B 철문 (경첩 회전)
    {
      const pivot = new THREE.Group(); pivot.position.set(K.x0, 0, 0.10); G.add(pivot);
      const g = new THREE.Group(); pivot.add(g);
      const W = .96;
      for (let i = 0; i < 6; i++) this.cyl(.02, .02, 2.1, M.metal, 0, 1.06, .09 + i * .155, { seg: 8, parent: g });
      for (const yy of [.12, 1.05, 2.08]) this.box(.05, .05, W, M.metal, 0, yy, W / 2, { parent: g });
      this.box(.05, .2, .12, M.metalDk, 0, 1.05, W - .08, { parent: g }); // 손잡이/잠금
      const led = new THREE.Mesh(new THREE.SphereGeometry(.02, 8, 8), new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff3524, emissiveIntensity: 1.8 }));
      led.position.set(-.04, 1.22, W - .06); g.add(led); this.dynamic.cellGateLed = led;
      this.dynamic.cellGate = pivot;
      this.box(.08, 2.2, .08, M.metalDk, K.x0, 1.1, 0.06); // 문틀
      this.box(.08, 2.2, .08, M.metalDk, K.x0, 1.1, 1.10);
      this.box(.08, .1, 1.12, M.metalDk, K.x0, 2.17, 0.58);
      this.plane(.42, .21, new THREE.MeshStandardMaterial({ map: T.plate13B, roughness: .55, metalness: .4 }), K.x0 + .012, 1.7, 1.36, { ry: Math.PI / 2 });
    }
    this.spot('cellGate', { name: '13-B호 철문', region: 'corr', pos: [K.x0 + .08, 1.1, 0.58], r: .5, range: 2.6, act: '살펴보기' });

    // 천장 형광등 (2개) · 파이프
    this.dynamic.corrTubes = [];
    for (const z of [-4.2, 3.0]) {
      this.box(.22, .07, 1.15, M.metalDk, 0, K.h - .05, z);
      const m = new THREE.MeshStandardMaterial({ color: 0x2a2d2c, emissive: 0xd8ecd2, emissiveIntensity: 1.5 });
      this.emis['corrTube' + z] = m; this.dynamic.corrTubes.push(m);
      this.plane(.16, 1.08, m, 0, K.h - .09, z, { rx: Math.PI / 2 });
      this.cyl(.03, .03, .03, M.metalDk, 0, K.h - .1, z - .5, {});
    }
    // 복도 천장 파이프
    for (const [px, py, pr] of [[1.22, 2.94, .055], [1.05, 2.84, .035], [-1.2, 2.96, .04]]) this.cyl(pr, pr, 13.6, M.pipe, px, py, 0, { rx: Math.PI / 2, seg: 10 });
    // 파이프 행거
    for (const z of [-5, -1.5, 2, 5.5]) this.box(.45, .04, .04, M.metalDk, 1.12, 2.9, z);

    // 서쪽 벽의 인터콜 (13-B 옆)
    {
      this.box(.05, .2, .15, M.metalDk, K.x0 + .03, 1.5, -0.3);
      this.spot('intercom2', { name: '복도 인터콜', region: 'corr', pos: [K.x0 + .07, 1.5, -0.3], r: .24, range: 2.4, act: '무전 걸기' });
    }
    // 배전함 D-13 (서쪽 벽)
    {
      const bz = -1.15, by = 1.38;
      this.box(.1, .7, .56, M.steelDk, K.x0 + .05, by, bz);
      const door = new THREE.Group(); door.position.set(K.x0 + .105, by, bz - .28); G.add(door);
      const dm = new THREE.MeshStandardMaterial({ map: T.breaker, roughness: .55, metalness: .5 });
      dm.side = THREE.DoubleSide;
      const leaf = this.plane(.56, .7, dm, .008, 0, .28, { ry: Math.PI / 2, parent: door });
      this.dynamic.breakerDoor = door;
      // 휴즈 창 (열기 전엔 보이지 않음)
      const slot = this.box(.03, .13, .09, M.black, K.x0 + .1, by - .02, bz + .08); slot.visible = false; this.dynamic.breakerSlot = slot;
      const fuseIn = this.box(.03, .11, .07, new THREE.MeshStandardMaterial({ color: 0xd9d2c0, emissive: 0x5a4a20, emissiveIntensity: .6, roughness: .5 }), K.x0 + .108, by - .02, bz + .08); fuseIn.visible = false; this.dynamic.breakerFuse = fuseIn;
      // 위의 작은 표시등
      const led = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 8), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3b2a, emissiveIntensity: 2 }));
      led.position.set(K.x0 + .06, by + .42, bz); G.add(led); this.dynamic.breakerLed = led;
      this.spot('breaker', { name: '배전함 D-13', region: 'corr', pos: [K.x0 + .12, by, bz], r: .34, range: 2.5, act: '열어보기' });
    }
    // 게시판 (동쪽 벽)
    {
      const bz = -1.55, by = 1.6;
      this.box(.05, 1.02, 1.46, M.wood, K.x1 - .025, by, bz);
      this.plane(1.36, .936, new THREE.MeshStandardMaterial({ map: T.board, roughness: .85 }), K.x1 - .055, by, bz, { ry: -Math.PI / 2 });
      this.spot('board', { name: '게시판 — 제13동 생활 수칙', region: 'corr', pos: [K.x1 - .09, by, bz], r: .55, range: 2.8, act: '읽어보기' });
    }
    // 소화기 · 쓰레기통
    this.prop('fireExtinguisher_abc_a03', { x: K.x1 - .14, z: 0.55, ry: Math.PI / 2 });
    this.spot('extinguisher', { name: '소화기', region: 'corr', pos: [K.x1 - .2, .55, 0.55], r: .3, range: 2.4, act: '살펴보기' });

    // CCTV 카메라 + 붉은 원뿔
    {
      const camG = new THREE.Group(); camG.position.set(0.92, K.h - .26, 2.15); G.add(camG);
      this.box(.06, .22, .06, M.metalDk, 0, .12, 0, { parent: camG });
      const body = new THREE.Group(); body.position.set(0, -.02, 0); camG.add(body);
      this.box(.14, .11, .3, M.white, 0, 0, -.02, { parent: body });
      this.cyl(.045, .055, .1, M.black, 0, -.02, -.19, { rx: Math.PI / 2, parent: body });
      const led = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 8), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1c, emissiveIntensity: 2.2 }));
      led.position.set(0, .05, -.17); body.add(led);
      this.dynamic.camBody = body; this.dynamic.camG = camG; this.dynamic.camLedMat = led.material;
      const coneMat = new THREE.MeshBasicMaterial({ color: 0xff3a26, transparent: true, opacity: .055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.32, 1, 20, 1, true), coneMat);
      cone.renderOrder = 3; G.add(cone);
      this.dynamic.camCone = cone; this.dynamic.camConeMat = coneMat;
      this.dynamic.camFloor = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0xff3a26, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.dynamic.camFloor.rotation.x = -Math.PI / 2; this.dynamic.camFloor.position.y = .025; G.add(this.dynamic.camFloor);
      this.spot('cctvCam', { name: 'CCTV 카메라', region: 'corr', pos: [0.92, 2.78, 2.15], r: .28, range: 3.6, act: '살펴보기' });
    }
    // 교도관 책상 (13동 철문 앞)
    {
      const d = this.prop('desk_a01', { x: 1.02, z: 5.72 });
      this.prop('dishware_mug_a01', { x: 0.96, y: .76, z: 5.22, s: 1.05 });
      this.prop('misc_notebook_a01', { x: 0.98, y: .765, z: 5.68, ry: .3 });
      this.prop('paper_stack_a01', { x: 1.0, y: .76, z: 6.05, ry: -.2 });
      this.prop('measurement_clock_alarm_a01', { x: 1.2, y: .76, z: 6.45, ry: -Math.PI / 2 });
      // 수첩 위 라벨
      this.plane(.2, .14, new THREE.MeshStandardMaterial({ map: T.guardMemo, roughness: .8 }), 0.98, .78, 5.68, { rx: -Math.PI / 2, rz: .3 });
      this.blob(0.98, 5.72, 1.1, 2.1, .75);
      this.spot('guardDesk', { name: '교도관 책상', region: 'corr', pos: [1.0, .95, 5.7], r: .78, range: 2.9, act: '뒤져보기' });
    }

    // 13동 철문 (남쪽 벽, 카드 리더) — 옆으로 밀리는 강철문
    {
      const gate = new THREE.Group(); gate.position.set(0, 0, K.z1 - .02); G.add(gate);
      const gm = new THREE.MeshStandardMaterial({ map: T.hazard, roughness: .5, metalness: .6 });
      const main = this.box(1.32, 2.25, .09, M.steelDk, 0, 1.125, 0, { parent: gate });
      this.plane(1.3, .28, gm, 0, .2, -.052, { ry: Math.PI, parent: gate });
      this.plane(1.2, .34, new THREE.MeshStandardMaterial({ map: T.signGate, roughness: .55, metalness: .3 }), 0, 1.5, -.052, { ry: Math.PI, parent: gate });
      this.box(.5, .06, .06, M.steel, 0, 1.02, -.055, { parent: gate }); // 손잡이
      this.dynamic.gate = gate;
      this.box(1.5, .12, .16, M.metalDk, 0, 2.3, K.z1 - .03);
      // 카드 리더기
      this.box(.16, .24, .05, M.metalDk, 0.92, 1.32, K.z1 - .1);
      const rled = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 8), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3b2a, emissiveIntensity: 2 }));
      rled.position.set(0.92, 1.4, K.z1 - .13); G.add(rled); this.dynamic.readerLed = rled;
      this.box(.09, .012, .012, M.black, 0.92, 1.3, K.z1 - .13);
      this.spot('gate', { name: '13동 철문 · 카드 리더기', region: 'corr', pos: [0, 1.2, K.z1 - .1], r: .72, range: 3.1, act: '카드 대기' });
    }

    // ══════════ 3. 세탁·작업실 ══════════
    const L = ROOM.laundry;
    this.plane(L.x1 - L.x0, L.z1 - L.z0, M.tileFloor, (L.x0 + L.x1) / 2, 0, (L.z0 + L.z1) / 2, { rx: -Math.PI / 2, ru: 1.7, rv: 1.7 });
    this.plane(L.x1 - L.x0, L.z1 - L.z0, M.ceil, (L.x0 + L.x1) / 2, L.h, (L.z0 + L.z1) / 2, { rx: Math.PI / 2, ru: 2.2, rv: 2.2 });
    this.wall('x', L.x0, L.z0, L.z1, +1, M.wallUp, M.tileWall, L.h);
    this.wall('x', L.x1, L.z0, L.z1, -1, M.wallUp, M.tileWall, L.h);
    this.wall('z', L.z0, L.x0, L.x1, +1, M.wallUp, M.tileWall, L.h);
    this.wall('z', L.z1, L.x0, -1.08, +1, M.wallUp, M.tileWall, L.h);
    this.wall('z', L.z1, 0.18, L.x1, +1, M.wallUp, M.tileWall, L.h);
    this.wall('z', L.z1, -1.08, 0.18, +1, M.wallUp, null, L.h, 2.2);

    // 산업용 세탁기 3대 (서쪽 벽)
    this.dynamic.washers = [];
    for (let i = 0; i < 3; i++) {
      const wz = -8.65 - i * 1.12, wx = L.x0 + .42;
      this.box(.82, 1.38, 1.02, M.steelDk, wx, .69, wz);
      this.box(.84, .06, 1.04, M.steel, wx, 1.39, wz);
      this.box(.7, .2, .86, M.metalDk, wx, 1.48, wz);
      // 드럼 창
      const drumM = new THREE.MeshStandardMaterial({ color: 0x1a2a33, emissive: 0x2a4a5a, emissiveIntensity: .45, roughness: .2, metalness: .5 });
      this.cyl(.3, .3, .04, drumM, wx + .415, .72, wz, { rz: Math.PI / 2, seg: 20 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.31, .04, 8, 24), M.steel); ring.position.set(wx + .43, .72, wz); ring.rotation.y = Math.PI / 2; G.add(ring);
      // 조작부
      this.box(.05, .22, .8, M.metalDk, wx + .42, 1.18, wz);
      this.cyl(.045, .045, .05, M.steel, wx + .45, 1.2, wz - .26, { rz: Math.PI / 2 });
      this.cyl(.045, .045, .05, M.steel, wx + .45, 1.2, wz - .06, { rz: Math.PI / 2 });
      const lcd = new THREE.MeshStandardMaterial({ color: 0x101810, emissive: 0xff4a2a, emissiveIntensity: 1.2 });
      this.plane(.22, .09, lcd, wx + .446, 1.2, wz + .24, { ry: Math.PI / 2 });
      this.blob(wx + .2, wz, .9, 1.15, .7);
    }
    this.spot('washer', { name: '산업용 세탁기', region: 'laundry', pos: [L.x0 + .9, .95, -9.75], r: .75, range: 3.0, act: '살펴보기' });

    // 사물함 2대 (북쪽 벽) — SimReady locker, 하나가 「3번」
    {
      const a = this.prop('storage_locker_double_bench_b01', { x: -3.55, z: L.z0 + .44, ry: 0 });
      const b = this.prop('storage_locker_double_bench_b01', { x: -2.65, z: L.z0 + .44, ry: 0 });
      this.dynamic.lockerA = a.wrap;
      try { this.dynamic.lockerJ = new JointController(a.inner); } catch (e) { console.warn('locker joints', e); }
      // 간단한 번호 판 (3)
      const numC = document.createElement('canvas'); numC.width = 128; numC.height = 128; const nx = numC.getContext('2d');
      nx.fillStyle = '#d9cda6'; nx.fillRect(0, 0, 128, 128); nx.strokeStyle = '#3a2c18'; nx.lineWidth = 8; nx.strokeRect(4, 4, 120, 120);
      nx.fillStyle = '#2a1e10'; nx.font = '900 88px "Noto Sans KR",sans-serif'; nx.textAlign = 'center'; nx.textBaseline = 'middle'; nx.fillText('3', 64, 70);
      const numT = new THREE.CanvasTexture(numC); numT.colorSpace = THREE.SRGBColorSpace;
      this.plane(.2, .2, new THREE.MeshStandardMaterial({ map: numT, roughness: .7 }), -3.55, 1.72, L.z0 + .86, {});
      // 2번
      const nC = document.createElement('canvas'); nC.width = 128; nC.height = 128; const n2 = nC.getContext('2d');
      n2.fillStyle = '#d9cda6'; n2.fillRect(0, 0, 128, 128); n2.strokeStyle = '#3a2c18'; n2.lineWidth = 8; n2.strokeRect(4, 4, 120, 120);
      n2.fillStyle = '#2a1e10'; n2.font = '900 88px "Noto Sans KR",sans-serif'; n2.textAlign = 'center'; n2.textBaseline = 'middle'; n2.fillText('2', 64, 70);
      const n2T = new THREE.CanvasTexture(nC); n2T.colorSpace = THREE.SRGBColorSpace;
      this.plane(.2, .2, new THREE.MeshStandardMaterial({ map: n2T, roughness: .7 }), -2.65, 1.72, L.z0 + .86, {});
      this.blob(-3.1, L.z0 + .5, 2.2, 1.1, .75);
      // 3번 사물함 표시 (문 위에 작은 자물쇠 LED)
      const lled = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 8), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3b2a, emissiveIntensity: 2 }));
      lled.position.set(-3.55, 1.36, L.z0 + .86); G.add(lled); this.dynamic.lockerLed = lled;
      this.spot('locker3', { name: '3번 사물함', region: 'laundry', pos: [-3.55, 1.2, L.z0 + .52], r: .62, range: 2.9, act: '열어보기' });
    }
    // 작업대 (동쪽 벽) + 작업 일지
    {
      const wb = this.prop('desk_a01', { x: L.x1 - .42, z: -9.55, ry: 0 });
      this.dynamic.workbench = wb.wrap;
      const TOP = .76;
      const ledgerM = new THREE.MeshStandardMaterial({ map: T.ledgerPage, roughness: .85 });
      const ledger = this.plane(.46, .35, ledgerM, 1.2, TOP + .014, -9.95, { rx: -Math.PI / 2, rz: -.25 });
      this.dynamic.ledgerMesh = ledger; this.dynamic.ledgerMat = ledgerM;
      // 일지 위에 덮인 책 (open book prop)
      this.prop('book_open_a01', { x: 1.14, y: TOP + .01, z: -9.05, ry: .4 });
      this.prop('paper_stack_a01', { x: 1.0, y: TOP + .01, z: -10.3, ry: .4 });
      this.prop('dishware_mug_a01', { x: 1.05, y: TOP + .01, z: -9.55, s: 1.1 });
      this.blob(1.0, -9.55, 1.0, 2.1, .7);
      this.spot('ledger', { name: '작업 일지', region: 'laundry', pos: [1.2, TOP + .06, -9.95], r: .34, range: 2.7, act: '펼쳐보기' });
    }
    // 철제 선반 + 접힌 세탁물 · 상자
    {
      this.prop('storage_shelf_basic_b01', { x: 0.55, z: L.z0 + .34 });
      // 선반 위 세탁물 더미
      for (let i = 0; i < 3; i++) {
        const yy = [.5, 1.02, 1.5][i];
        this.box(.34, .16, .42, [M.fabricBlue, M.fabricGrey, M.fabricRed][i], 0.55, yy, L.z0 + .36);
        this.box(.3, .14, .36, [M.fabricGrey, M.fabricRed, M.white][i], 0.55, yy + .15, L.z0 + .38);
      }
      this.prop('box_cardboard_open_a01', { x: -3.7, z: -7.75, ry: .4 });
      this.prop('box_cardboard_open_a01', { x: 0.85, z: -8.25, ry: -.6, s: .9 });
      this.spot('shelf', { name: '철제 선반', region: 'laundry', pos: [0.55, 1.2, L.z0 + .42], r: .6, range: 2.9, act: '살펴보기' });
    }
    // 수증기 배관 + 밸브 (북쪽 벽)
    {
      this.cyl(.06, .06, 5.6, M.pipe, -1.6, 2.6, L.z0 + .14, { rz: Math.PI / 2, seg: 10 });
      this.cyl(.045, .045, 1.05, M.pipe, -1.65, 2.05, L.z0 + .12, { seg: 10 });
      this.cyl(.02, .02, .22, new THREE.MeshStandardMaterial({ color: 0xa3271b, roughness: .5, metalness: .5 }), -1.65, 1.5, L.z0 + .14, { seg: 10 });
      const wheel = new THREE.Group(); wheel.position.set(-1.65, 1.5, L.z0 + .24); G.add(wheel);
      const wm = new THREE.MeshStandardMaterial({ color: 0xa3271b, roughness: .5, metalness: .5 });
      const tor = new THREE.Mesh(new THREE.TorusGeometry(.14, .025, 8, 20), wm); wheel.add(tor);
      for (let i = 0; i < 3; i++) this.box(.26, .022, .022, wm, 0, 0, 0, { rz: i * Math.PI / 3, parent: wheel });
      this.dynamic.valveWheel = wheel;
      this.spot('valve', { name: '증기 밸브', region: 'laundry', pos: [-1.65, 1.5, L.z0 + .3], r: .3, range: 2.6, act: '돌려보기' });
    }
    // 느슨한 환풍구 패널 (동쪽 벽 위)
    {
      const px = L.x1 - .03, py = 2.05, pz = -10.6;
      this.box(.05, .52, .68, M.metalDk, px + .01, py, pz);
      this.plane(.6, .44, M.black, px - .025, py, pz, { ry: -Math.PI / 2 });
      const panel = new THREE.Group(); panel.position.set(px - .035, py, pz); G.add(panel);
      this.box(.03, .48, .64, M.rust, 0, 0, 0, { parent: panel });
      this.dynamic.ventPanel = panel;
      // 안쪽 긁힌 안내 (열리면 보임)
      const hint = this.plane(.56, .36, new THREE.MeshStandardMaterial({ map: T.ventHint, roughness: .9, emissive: 0xffffff, emissiveMap: T.ventHint, emissiveIntensity: .12 }), px - .028, py, pz, { ry: -Math.PI / 2 });
      hint.visible = false; this.dynamic.ventHint = hint;
      this.spot('ventPanel', { name: '느슨한 환풍구 패널', region: 'laundry', pos: [px - .08, py, pz], r: .35, range: 2.7, act: '살펴보기' });
    }
    // 세탁실 천장등 + 증기 입자
    {
      this.box(.22, .07, 1.15, M.metalDk, -1.4, L.h - .05, -9.4);
      const m = new THREE.MeshStandardMaterial({ color: 0x2a2d2c, emissive: 0xd4e6ea, emissiveIntensity: 1.4 });
      this.emis.laundryTube = m;
      this.plane(.16, 1.08, m, -1.4, L.h - .09, -9.4, { rx: Math.PI / 2 });
      const sm = new THREE.SpriteMaterial({ map: T.steam, transparent: true, opacity: .2, depthWrite: false, color: 0xcfd8e0 });
      this.dynamic.steam = [];
      for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(sm.clone()); s.position.set(-1.65, 1.45, L.z0 + .28); s.scale.setScalar(.3); G.add(s); this.dynamic.steam.push({ s, ph: Math.random(), sp: .3 + Math.random() * .3 }); }
      this.plane(.44, .44, new THREE.MeshStandardMaterial({ color: 0x111614, roughness: .4, metalness: .3 }), -2.2, .012, -9.5, { rx: -Math.PI / 2 });
    }

    // ══════════ 4. 보안실 & 비상구 ══════════
    const Q = ROOM.sec;
    this.plane(Q.x1 - Q.x0, Q.z1 - Q.z0, M.concFloor, 0, 0, (Q.z0 + Q.z1) / 2, { rx: -Math.PI / 2, ru: 1.9, rv: 1.9 });
    this.plane(Q.x1 - Q.x0, Q.z1 - Q.z0, M.ceilSec, 0, Q.h, (Q.z0 + Q.z1) / 2, { rx: Math.PI / 2, ru: 2.2, rv: 2.2 });
    this.wall('x', Q.x0, Q.z0, Q.z1, +1, M.wallUp, M.wallBand, Q.h);
    this.wall('x', Q.x1, Q.z0, Q.z1, -1, M.wallUp, M.wallBand, Q.h);
    this.wall('z', Q.z0, Q.x0, -0.66, +1, M.wallUp, M.wallBand, Q.h);
    this.wall('z', Q.z0, 0.66, Q.x1, +1, M.wallUp, M.wallBand, Q.h);
    this.wall('z', Q.z0, -0.66, 0.66, +1, M.wallUp, null, Q.h, 2.25);
    this.wall('z', Q.z1, Q.x0, -0.58, -1, M.wallUp, M.wallBand, Q.h);
    this.wall('z', Q.z1, 0.58, Q.x1, -1, M.wallUp, M.wallBand, Q.h);
    this.wall('z', Q.z1, -0.58, 0.58, -1, M.wallUp, null, Q.h, 2.15);
    // 보안실 간판 (북쪽 벽, 복도에서 보이는 뒷면은 안 보임)
    this.plane(1.0, .28, new THREE.MeshStandardMaterial({ map: T.signSecurity, roughness: .6, emissive: 0xffffff, emissiveMap: T.signSecurity, emissiveIntensity: .2 }), 0, 2.42, Q.z0 + .03, {});

    // CCTV 모니터 월 (서쪽 벽)
    {
      const mx = Q.x0 + .08, my = 1.82, mz = 9.3, MW = 2.3, MH = 1.15;
      this.box(.1, MH + .14, MW + .14, M.metalDk, Q.x0 + .04, my, mz);
      const scr = this.plane(MW, MH, new THREE.MeshStandardMaterial({ map: T.cctv, roughness: .62, metalness: .05, emissive: 0xffffff, emissiveMap: T.cctv, emissiveIntensity: .9 }), mx + .02, my, mz, { ry: Math.PI / 2 });
      this.dynamic.cctvScreen = scr;
      // 모니터 아래 조작대
      this.box(.35, .06, MW, M.metalDk, Q.x0 + .2, 1.1, mz);
      this.spot('monitors', { name: 'CCTV 모니터 월', region: 'sec', pos: [Q.x0 + .12, my, mz], r: .95, range: 3.4, act: '살펴보기' });
    }
    // 서류함 (북쪽 벽)
    this.prop('cabinet_file_c04', { x: -1.95, z: Q.z0 + .27, ry: Math.PI / 2 });
    this.prop('cabinet_file_c04', { x: -1.05, z: Q.z0 + .27, ry: Math.PI / 2 });
    this.prop('cabinet_file_d01', { x: 1.95, z: Q.z0 + .27, ry: Math.PI / 2 });
    this.blob(-1.5, Q.z0 + .3, 1.9, .6, .7);
    this.spot('fileCab', { name: '서류함', region: 'sec', pos: [-1.5, .55, Q.z0 + .38], r: .65, range: 2.7, act: '뒤져보기' });
    // 책상 + 의자 + 소품 (동쪽 벽)
    {
      this.prop('desk_a01', { x: Q.x1 - .44, z: 9.3 });
      this.prop('chair_office_fabric_manager_a01', { x: Q.x1 - 1.02, z: 9.3, ry: -Math.PI / 2 });
      this.prop('lamp_table_bedside_a01', { x: Q.x1 - .3, y: .76, z: 8.6 });
      this.prop('computer_monitor_office_a01', { x: Q.x1 - .26, y: .76, z: 9.25, ry: -Math.PI / 2 });
      this.dynamic.deskMon = this.plane(.48, .27, new THREE.MeshStandardMaterial({ map: T.deskMon, roughness: .3, emissive: 0xffffff, emissiveMap: T.deskMon, emissiveIntensity: 1.0 }), Q.x1 - .305, .955, 9.25, { ry: -Math.PI / 2 });
      this.prop('computer_keyboard_a01', { x: Q.x1 - .62, y: .76, z: 9.25, ry: Math.PI / 2 });
      this.prop('book_open_a01', { x: Q.x1 - .62, y: .765, z: 9.85, ry: .35 });
      this.prop('paper_stack_a01', { x: Q.x1 - .5, y: .76, z: 8.72, ry: .2 });
      this.prop('dishware_mug_a01', { x: Q.x1 - .42, y: .76, z: 9.05, s: 1.05 });
      this.blob(Q.x1 - .5, 9.3, 1.1, 2.0, .78);
      this.spot('wardenLedger', { name: '소장의 원장', region: 'sec', pos: [Q.x1 - .62, .8, 9.85], r: .3, range: 2.6, act: '읽어보기' });
      this.spot('deskMonitor', { name: '보안실 모니터', region: 'sec', pos: [Q.x1 - .36, .95, 9.25], r: .34, range: 2.7, act: '살펴보기' });
    }
    // 비상 경보기 · 구급함 · 쓰레기통 · 상자
    this.prop('warehouse_fireAlarm_wallSwitch_a01', { x: 1.18, y: 1.55, z: Q.z1 - .06, ry: Math.PI });
    this.prop('safety_firstAidKit_box_plastic_a01', { x: Q.x1 - .02, y: 1.55, z: 8.2, ry: -Math.PI / 2 });
    this.prop('trashCan_office_gray_a03', { x: 1.9, z: 10.7 });
    this.prop('box_cardboard_open_a01', { x: -1.9, z: 11.5, ry: .5, s: .9 });
    this.spot('alarmSwitch', { name: '비상 경보기', region: 'sec', pos: [1.18, 1.55, Q.z1 - .14], r: .26, range: 2.5, act: '만져보기' });
    this.spot('firstAid', { name: '구급함', region: 'sec', pos: [Q.x1 - .1, 1.55, 8.2], r: .28, range: 2.5, act: '살펴보기' });

    // 비상구 문 (남쪽 벽, 바깥으로 열림) + 카드·키패드 단말기 + EXIT 표시
    {
      const pivot = new THREE.Group(); pivot.position.set(-0.55, 0, Q.z1 + .06); G.add(pivot);
      const leaf = new THREE.Group(); pivot.add(leaf);
      const dm = new THREE.MeshStandardMaterial({ color: 0x2a3338, roughness: .5, metalness: .65 });
      this.box(1.1, 2.13, .08, dm, .55, 1.065, 0, { parent: leaf });
      this.plane(1.06, .24, new THREE.MeshStandardMaterial({ map: T.hazard, roughness: .5, metalness: .4 }), .55, .22, -.048, { ry: Math.PI, parent: leaf });
      this.box(.8, .07, .06, M.steel, .55, 1.0, -.06, { parent: leaf }); // 밀치개
      this.box(.2, .3, .03, M.metalDk, .55, 1.55, -.05, { parent: leaf });
      this.dynamic.exitLeaf = pivot;
      // 문틀
      this.box(.1, 2.2, .14, M.metalDk, -0.58, 1.1, Q.z1 - .02);
      this.box(.1, 2.2, .14, M.metalDk, 0.58, 1.1, Q.z1 - .02);
      this.box(1.26, .1, .14, M.metalDk, 0, 2.19, Q.z1 - .02);
      // 단말기 (오른쪽 벽)
      this.box(.24, .36, .07, M.metalDk, 0.88, 1.25, Q.z1 - .08);
      this.plane(.2, .3, new THREE.MeshStandardMaterial({ map: T.terminal, roughness: .45, metalness: .45, emissive: 0xffffff, emissiveMap: T.terminal, emissiveIntensity: .35 }), 0.88, 1.25, Q.z1 - .118, { ry: Math.PI });
      const eled = new THREE.Mesh(new THREE.SphereGeometry(.02, 8, 8), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3b2a, emissiveIntensity: 2 }));
      eled.position.set(0.88, 1.45, Q.z1 - .12); G.add(eled); this.dynamic.exitLed = eled;
      // EXIT 간판 (발광)
      const exitMat = new THREE.MeshStandardMaterial({ map: T.exitSign, emissive: 0xffffff, emissiveMap: T.exitSign, emissiveIntensity: 1.35, roughness: .4 });
      this.plane(1.05, .33, exitMat, 0, 2.52, Q.z1 - .04, { ry: Math.PI });
      this.emis.exitSign = exitMat;
      this.spot('exitDoor', { name: '비상구 · 잠금 단말기', region: 'sec', pos: [0.15, 1.2, Q.z1 - .12], r: .78, range: 3.2, act: '열어보기' });
      // 바깥 세상 (문 너머 밝은 빛)
      const outside = new THREE.Group(); outside.position.set(0, 0, Q.z1 + .2); G.add(outside);
      this.plane(3.2, 2.8, new THREE.MeshBasicMaterial({ color: 0xdfeaff, fog: false }), 0, 1.35, 2.6, { ry: Math.PI, parent: outside });
      this.plane(1.2, 2.2, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: .8 }), 0, 1.1, 1.2, { ry: Math.PI, parent: outside });
      this.dynamic.outside = outside;
      const outLight = new THREE.PointLight(0xcfe2ff, 0, 7, 1.6); outLight.position.set(0, 1.6, Q.z1 + 1.0); G.add(outLight); this.lights.outLight = outLight;
    }

    // ── 조명 ───────────────────────────────────────────────
    const hemi = new THREE.HemisphereLight(0x9aa8c4, 0x2a231c, 0.72); S.add(hemi);
    const mkL = (key, color, x, y, z, inten, dist, decay = 1.7) => {
      const l = new THREE.PointLight(color, inten, dist, decay); l.position.set(x, y, z); S.add(l);
      this.lights[key] = l; this.lightT[key] = inten; return l;
    };
    mkL('cellLamp', 0xffe9c8, -3.9, 2.5, 0.15, 30, 10.5, 1.45);
    mkL('corr1', 0xd6e6d0, 0, 2.65, -4.2, 16, 8.8, 1.5);
    mkL('corr2', 0xd6e6d0, 0, 2.65, 3.0, 18, 9.2, 1.5);
    mkL('corrEm', 0xff6a52, 0, 2.4, 0.2, 0.0, 9, 1.45);
    mkL('laundryLamp', 0xcfe2e8, -1.3, 2.62, -9.4, 30, 11.5, 1.4);
    mkL('secLamp', 0xffb26b, Q.x1 - .42, 1.28, 8.6, 22, 7.5, 1.6);
    mkL('secFill', 0xffd9a6, -0.2, 2.4, 9.8, 30, 12, 1.5);
    mkL('monGlow', 0x74b8ff, -1.55, 1.95, 9.3, 4.5, 6.5, 1.55);
    mkL('exitGreen', 0x6dff9a, 0, 2.25, 11.5, 5.0, 5.5, 1.55);
    // 달빛 스포트 (감방 창)
    const moon = new THREE.SpotLight(0x86b6ff, 46, 9, .55, .65, 1.4);
    moon.position.set(-6.6, 2.6, 0.95); moon.target.position.set(-4.3, 0.1, 0.95); S.add(moon, moon.target);
    this.lights.moon = moon; this.lightT.moon = 46;
    // 손전등 대용 (어두워지면 따라다님)
    const hand = new THREE.PointLight(0xffd7a4, 0, 7.5, 1.5); camera.add(hand); hand.position.set(0, -0.1, -0.15); S.add(camera);
    this.lights.hand = hand; this.lightT.hand = 0;
    this.camera = camera;

    // ── 먼지 입자 ────────────────────────────────────────────
    {
      const N = 120, pos = new Float32Array(N * 3), seed = [];
      for (let i = 0; i < N; i++) {
        const inCell = i < 70;
        pos[i * 3] = inCell ? -5.6 + Math.random() * 2.2 : -1.2 + Math.random() * 2.4;
        pos[i * 3 + 1] = .4 + Math.random() * 2.2;
        pos[i * 3 + 2] = inCell ? -0.2 + Math.random() * 1.8 : -4.5 + Math.random() * 6;
        seed.push([Math.random() * 6.28, .03 + Math.random() * .05]);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.PointsMaterial({ map: T.dust, size: .024, transparent: true, opacity: .17, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xbdd4ff, sizeAttenuation: true });
      this.dynamic.dust = { pts: new THREE.Points(g, m), base: pos.slice(), seed }; G.add(this.dynamic.dust.pts);
    }

    // ── 상호작용 지점 (남은 것들) ─────────────────────────────
    this.spot('bunk', { name: '2층 침대', region: 'cell', pos: [-4.18, 1.0, -1.15], r: .8, range: 2.8, act: '살펴보기' });
    this.spot('sink', { name: '싱크대 · 변기', region: 'cell', pos: [-5.5, .9, 1.85], r: .6, range: 2.7, act: '살펴보기' });

    this.applyState({}, true);
  }

  // ══════════════════════════════════════════════════════════
  //  상태 → 장면 반영 (처음 시작·복원·리셋 모두 이걸로)
  // ══════════════════════════════════════════════════════════
  applyState(flags, instant = false) {
    const f = flags, d = this.dynamic;
    // 감방 철문
    if (d.cellGate) d.cellGate.rotation.y = f.cellGateOpen ? -1.72 : 0;
    if (d.cellGateLed) { d.cellGateLed.material.color.set(f.cellGateOpen ? 0x002200 : 0x110000); d.cellGateLed.material.emissive.set(f.cellGateOpen ? 0x35ff6a : 0xff3524); }
    // 발치함 뚜껑
    if (d.footLid) { d.footLid.rotation.x = f.footOpen ? -1.9 : 0; }
    // 환풍구
    if (d.grate) d.grate.visible = !f.ventOpen;
    if (d.ventItems) d.ventItems.forEach(m => m.visible = !!f.ventOpen && !f.fuseTaken || (m === d.ventItems[1] && f.ventOpen));
    if (d.ventItems && d.ventItems[0]) d.ventItems[0].visible = f.ventOpen && !f.fuseTaken;
    // 배전함
    if (d.breakerDoor) d.breakerDoor.rotation.y = (f.fuseIn || f.breakerOpen) ? -1.5 : 0;
    if (d.breakerSlot) d.breakerSlot.visible = f.breakerOpen && !f.fuseIn;
    if (d.breakerFuse) d.breakerFuse.visible = !!f.fuseIn;
    if (d.breakerLed) { d.breakerLed.material.emissive.set(f.camOff ? 0x1a5a2a : 0xff3b2a); d.breakerLed.material.emissiveIntensity = f.camOff ? 1.2 : 2; }
    // 카메라
    if (d.camCone) d.camCone.visible = !f.camOff; if (d.camFloor) d.camFloor.visible = !f.camOff;
    if (d.camLedMat) { d.camLedMat.emissive.set(f.camOff ? 0x111111 : 0xff2a1c); d.camLedMat.emissiveIntensity = f.camOff ? 0 : 2.2; }
    // 사물함
    if (d.lockerLed) { d.lockerLed.material.emissive.set(f.lockerOpen ? 0x35ff6a : 0xff3b2a); }
    if (d.lockerA) d.lockerA.visible = true;
    if (d.lockerJ) {
      if (f.lockerOpen) { d.lockerJ.set('joint_sm_lock1_b01_joint_00', Math.PI / 2, { speed: 5 }); d.lockerJ.set('joint_sm_door1_b01_joint_00', 1.45, { speed: 3.2 }); }
      else d.lockerJ.resetAll();
      if (instant) d.lockerJ.update(1);
    }
    // 작업 일지 모습
    if (d.ledgerMat) { d.ledgerMat.map = f.ledgerHot ? this.T.ledgerHot : this.T.ledgerPage; d.ledgerMat.needsUpdate = true; }
    // 밸브
    if (d.valveWheel) d.valveWheel.rotation.z = f.valveOff ? Math.PI / 2 : 0;
    // 환풍구 패널
    if (d.ventPanel) { d.ventPanel.rotation.y = f.ventPanelOpen ? -1.2 : 0; d.ventPanel.position.x = (ROOM.laundry.x1 - .04) + (f.ventPanelOpen ? .12 : 0); }
    if (d.ventHint) d.ventHint.visible = !!f.ventPanelOpen;
    // 13동 철문
    if (d.gate) d.gate.position.x = f.gateOpen ? -1.28 : 0;
    if (d.readerLed) { d.readerLed.material.emissive.set(f.gateOpen ? 0x35ff6a : 0xff3b2a); }
    // 비상구
    if (d.exitLeaf) d.exitLeaf.rotation.y = f.exitOpen ? -1.62 : 0;
    if (d.exitLed) { d.exitLed.material.emissive.set(f.exitOpen ? 0x35ff6a : 0xff3b2a); d.exitLed.material.emissiveIntensity = 2; }
    if (d.outside) d.outside.visible = !!f.exitOpen;
    // 조명 목표치
    const lo = !!f.lightsOut;
    this.lightT.cellLamp = lo ? 0 : 32;
    this.lightT.corr1 = lo ? 0 : 16; this.lightT.corr2 = lo ? 0 : 18;
    this.lightT.corrEm = lo ? 4.4 : 0;
    this.lightT.laundryLamp = lo ? 0 : 30;
    this.lightT.hand = lo ? 11 : 0;
    this.lightT.outLight = f.exitOpen ? 32 : 0;
    this.emis.cellLampMat.emissiveIntensity = lo ? 0.02 : 1.6;
    for (const m of this.dynamic.corrTubes) m.emissiveIntensity = lo ? 0.02 : 1.5;
    this.emis.laundryTube.emissiveIntensity = lo ? 0.02 : 1.4;
    this.emis.exitSign.emissiveIntensity = f.exitOpen ? 2.2 : 1.35;
    if (instant) this.snapLights();
  }
  snapLights() {
    for (const k in this.lights) this.lights[k].intensity = this.lightT[k] == null ? this.lights[k].intensity : this.lightT[k];
  }

  // ══════════════════════════════════════════════════════════
  //  매 프레임
  // ══════════════════════════════════════════════════════════
  update(dt, t, st, phi) {
    const f = st.flags, d = this.dynamic;
    if (d.lockerJ) d.lockerJ.update(dt);
    // 조명 부드럽게
    for (const k in this.lights) {
      const L = this.lights[k], tg = this.lightT[k];
      if (tg == null) continue;
      let target = tg;
      if (k === 'laundryLamp' && tg > 0) target = tg * (Math.sin(t * 31) > .93 ? .35 : 1) * (.96 + .04 * Math.sin(t * 7.3));
      if ((k === 'corr1' || k === 'corr2') && tg > 0) target = tg * (.94 + .06 * Math.sin(t * 11 + (k === 'corr2' ? 2 : 0)) + (Math.sin(t * 53 + k.length) > .96 ? -.25 : 0));
      if (k === 'cellLamp' && tg > 0) target = tg * (.97 + .03 * Math.sin(t * 3.1));
      L.intensity += (target - L.intensity) * Math.min(1, dt * 6);
    }
    // CCTV 원뿔 스윕
    const camOn = !f.camOff && !st.camCool;
    const zt = 3.05 + Math.sin(t * .72) * 1.5;
    const tip = V3(-0.15, 0, zt), camP = V3(0.92, ROOM.corr.h - .34, 2.15);
    this.camTarget = tip;
    if (d.camCone) {
      d.camCone.visible = camOn; d.camFloor.visible = camOn;
      if (camOn) {
        const dir = tip.clone().sub(camP), len = dir.length();
        d.camCone.position.copy(camP).addScaledVector(dir, .5);
        d.camCone.quaternion.setFromUnitVectors(V3(0, -1, 0), dir.clone().normalize());
        d.camCone.scale.set(1, len, 1);
        d.camConeMat.opacity = .05 + .018 * Math.sin(t * 5);
        d.camFloor.position.set(tip.x, .026, tip.z);
      }
      if (d.camBody) d.camBody.lookAt(tip);
    }
    // 먼지
    if (d.dust) {
      const p = d.dust.pts.geometry.attributes.position, b = d.dust.base, s = d.dust.seed;
      for (let i = 0; i < s.length; i++) {
        p.setX(i, b[i * 3] + Math.sin(t * s[i][1] * 8 + s[i][0]) * .06);
        p.setY(i, b[i * 3 + 1] + Math.sin(t * s[i][1] * 5 + s[i][0] * 2) * .07);
        p.setZ(i, b[i * 3 + 2] + Math.cos(t * s[i][1] * 6 + s[i][0]) * .06);
      }
      p.needsUpdate = true;
    }
    // 증기
    if (d.steam) {
      const on = !f.valveOff;
      for (const q of d.steam) {
        q.ph = (q.ph + dt * q.sp * (on ? 1 : 0)) % 1;
        q.s.visible = on;
        q.s.position.set(-1.65 + Math.sin(q.ph * 7 + q.s.id) * .08, 1.45 + q.ph * .95, ROOM.laundry.z0 + .3 + q.ph * .25);
        const sc = .22 + q.ph * .5; q.s.scale.setScalar(sc);
        q.s.material.opacity = Math.sin(q.ph * Math.PI) * .24;
      }
    }
    // 동적 화면 (4Hz)
    // 모니터 화면은 보안실에 있을 때만 (또는 아직 한 번도 안 그렸을 때만) 다시 그린다 — 텍스처 업로드 절약
    if (st.zone === 'sec' || !this._drawnOnce) {
      this._scrT = (this._scrT || 0) + dt;
      if (this._scrT > .33) {
        this._scrT = 0; this._drawnOnce = 1;
        this.T.cctvDraw(t, !f.monOff);
        this.T.deskMonDraw(t);
      }
    }
  }
}
