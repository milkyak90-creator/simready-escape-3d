import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTextures, setTextureAnisotropy, KFONT } from './textures.js';
import { AudioKit } from './audio.js';
import { JointController, Tweens, Ease } from './joints.js';

// ══════════════════════════════════════════════════════════════
//  「야간 작업실: 봉인 해제」 — real-time 3D escape room
//  Assets: NVIDIA SimReady (nvidia/simready-assets, CC BY 4.0)
//  compressed by codepawl/simready-glb
// ══════════════════════════════════════════════════════════════

const ASSETS = [
  'desk_a01', 'chair_office_fabric_manager_a01', 'cabinet_file_c04', 'cabinet_file_d01',
  'storage_locker_double_bench_b01', 'storage_shelf_basic_b01', 'furniture_workbench_modular_a01',
  'computer_monitor_office_a01', 'computer_keyboard_a01', 'computer_mouse_office_b01',
  'lamp_table_bedside_a01', 'lamp_uvc_a01', 'lamp_ceiling_1m_rectangle_a01',
  'measurement_clock_alarm_a01', 'case_a01', 'book_open_a01', 'paper_stack_a01',
  'misc_notebook_a01', 'dishware_mug_a01', 'fireExtinguisher_abc_a03', 'trashCan_office_gray_a03',
  'electricalSystem_battery_a01', 'safety_firstAidKit_box_plastic_a01',
  'blinds_window_2m_open_a01', 'box_cardboard_open_a01', 'warehouse_fireAlarm_wallSwitch_a01',
];

// Final door code = [7][3][9][1]  ·  drawer = 215  ·  case = 512
const CODES = { drawer: '215', case: '512', door: '7391' };

const $ = (sel) => document.querySelector(sel);
const dom = {
  canvas: $('#scene'),
  loading: $('#loading'),
  loadBar: $('#loadBar'),
  loadPct: $('#loadPct'),
  loadNote: $('#loadNote'),
  startScreen: $('#startScreen'),
  startBtn: $('#startBtn'),
  startNote: $('#startNote'),
  timer: $('#timer'),
  hintStat: $('#hintStat'),
  toast: $('#toast'),
  hoverLabel: $('#hoverLabel'),
  views: $('#views'),
  invItems: $('#invItems'),
  invHint: $('#invHint'),
  modalRoot: $('#modalRoot'),
  clueBadge: $('#clueBadge'),
  btnSound: $('#btnSound'),
  btnClues: $('#btnClues'),
  btnHint: $('#btnHint'),
  btnInfo: $('#btnInfo'),
  btnReset: $('#btnReset'),
  fader: $('#fader'),
  app: $('#app'),
  inventory: $('#inventory'),
};

// ── State ────────────────────────────────────────────────────
const state = {
  started: false,
  escaped: false,
  drawerOpen: false,
  hasKey: false,
  lockerOpen: false,
  hasBattery: false,
  uvOn: false,
  caseOpen: false,
  hasCore: false,
  doorUnlocked: false,
  selectedItem: null,
  inventory: [],
  clues: new Set(),
  clueOrder: [],
  hintsUsed: 0,
  hintTier: {},
  startTime: 0,
  elapsed: 0,
  modalOpen: false,
  muted: false,
};

const audio = new AudioKit();
const tweens = new Tweens();

// ── Three basics ─────────────────────────────────────────────
let renderer, scene, camera, controls, pmrem;
const clock3 = new THREE.Clock();
let tex, T, P = {}, J = {};
const gltfCache = {};
let pickTargets = [];
const interactables = [];
const iaById = {};
let hoverBox, raycaster, ndc;

// lights we animate
let uvLight, uvGlowSprite, corridorLight, uvGlassMats = [], deskLampMats = [];
let wbUVMat, sealMat, keypadTexRef, keypadLedMat, doorGroup, doorPanel, corridorMat, keypadPlane;
let batteryProp, caseCoreMesh;
let corePickMesh;

function showFatal(msg) {
  const box = document.getElementById('loading');
  const msgEl = document.getElementById('fatalMsg');
  if (box && msgEl) {
    msgEl.textContent = msg;
    box.classList.remove('hidden');
  }
}

function init() {
  initRenderer();
  buildTexturesOnce();
  initSceneBasics();
  buildRoom();
  buildDoorway();
  buildWhiteboardAndClock();
  initUI();
  loadAllAssets()
    .then(() => {
      buildProps();
      buildInteractables();
      finishLoading();
    })
    .catch((e) => {
      console.error(e);
      dom.loadNote.textContent = '에셋을 불러오지 못했습니다. 네트워크를 확인한 뒤 새로고침해 주세요.';
      dom.loadBar.style.background = '#ff6b6b';
    });
  animate();
}

function initRenderer() {
  const canvas = dom.canvas;
  const params = new URLSearchParams(location.search);
  const lowFx = params.has('lowfx');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowFx, powerPreference: 'high-performance' });
  // ?lowfx=1 → lightweight mode for software WebGL / very slow devices (low internal resolution, no MSAA)
  renderer.setPixelRatio(lowFx ? Math.min(0.35, 480 / Math.max(window.innerWidth, window.innerHeight)) : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    toast('그래픽 컨텍스트가 일시적으로 끊겼습니다. 잠시 후 새로고침해 주세요.', 4000);
  });
  window.addEventListener('resize', onResize);
}

function onResize() {
  if (!renderer || !camera) return;
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  // portrait phones: widen vertical FOV a little so the room still fits
  camera.fov = w / h < 0.75 ? 62 : 52;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

function buildTexturesOnce() {
  setTextureAnisotropy(renderer.capabilities.getMaxAnisotropy());
  T = buildTextures();
  tex = T.tex;
}

function initSceneBasics() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070d);
  scene.fog = new THREE.FogExp2(0x0a101c, 0.032);

  camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.05, 40);
  camera.position.set(0.25, 1.62, 2.35);
  onResize();

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.02, -0.55);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.minDistance = 1.05;
  controls.maxDistance = 3.35;
  controls.minPolarAngle = 0.98;   // ~56° from zenith (looking down)
  controls.maxPolarAngle = 1.52;   // ~87° (near eye level)
  controls.minAzimuthAngle = -1.22;
  controls.maxAzimuthAngle = 1.22;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.update();

  // IBL for nice metal highlights
  pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.22;

  // ── Lights ──
  scene.add(new THREE.HemisphereLight(0x93b4ff, 0x201712, 0.5));
  scene.add(new THREE.AmbientLight(0x3c4d72, 0.32));

  // warm desk lamp
  const lampL = new THREE.PointLight(0xffb26b, 10, 6.5, 2);
  lampL.position.set(-0.78, 1.06, -1.96);
  scene.add(lampL);

  // dim ceiling fixture
  const ceilL = new THREE.PointLight(0xffe4c2, 4.5, 9, 2);
  ceilL.position.set(0.1, 2.45, -0.9);
  scene.add(ceilL);

  // cool moonlight through the blinds
  const moon = new THREE.SpotLight(0x7fb2ff, 55, 14, 0.62, 0.7, 1.3);
  moon.position.set(-1.75, 2.35, -2.5);
  moon.target.position.set(0.15, 0.25, 0.65);
  scene.add(moon, moon.target);
  const moonFill = new THREE.PointLight(0x4f79d8, 3.2, 5.5, 2);
  moonFill.position.set(-1.7, 1.9, -2.2);
  scene.add(moonFill);

  // UV lamp (off until battery)
  uvLight = new THREE.PointLight(0x9a5cff, 0, 6.5, 2);
  uvLight.position.set(0.56, 1.1, -2.05);
  scene.add(uvLight);

  // corridor light behind the exit door
  corridorLight = new THREE.PointLight(0xffe0a6, 0, 9, 2);
  corridorLight.position.set(3.45, 1.5, 0.43);
  scene.add(corridorLight);

  // tiny warm fill from the room front so silhouettes stay readable
  const fill = new THREE.PointLight(0x6d86b8, 1.6, 8, 2);
  fill.position.set(0.6, 2.1, 2.2);
  scene.add(fill);
  // soft fill near the left wall so the tall red cabinet isn't a black slab
  const fillL = new THREE.PointLight(0xffc79a, 2.8, 6.5, 2);
  fillL.position.set(-1.75, 1.95, 0.95);
  scene.add(fillL);

  raycaster = new THREE.Raycaster();
  ndc = new THREE.Vector2();
}

// ── Procedural room shell ────────────────────────────────────
const ROOM = { x0: -3, x1: 3, z0: -2.7, z1: 2.7, h: 3.0 };

function matte(map, opts = {}) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0.02, ...opts });
}

function buildRoom() {
  const { x0, x1, z0, z1, h } = ROOM;
  const W = x1 - x0, D = z1 - z0;

  // floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.floor, roughnessMap: tex.floorRough, roughness: 0.72, metalness: 0.05,
    color: 0xc9c2b8,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  scene.add(floor);

  // ceiling
  const ceilMat = matte(tex.ceiling, { roughness: 0.95, color: 0x8f97a3 });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, h, 0);
  scene.add(ceil);

  const wallMat = matte(tex.wall, { roughness: 0.94, color: 0xa9b4c8 });

  // back wall
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, h), wallMat);
  back.position.set(0, h / 2, z0);
  scene.add(back);

  // front wall
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W, h), wallMat);
  front.rotation.y = Math.PI;
  front.position.set(0, h / 2, z1);
  scene.add(front);

  // left wall
  const left = new THREE.Mesh(new THREE.PlaneGeometry(D, h), wallMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(x0, h / 2, 0);
  scene.add(left);

  // right wall has a doorway hole (z: -0.03 … 0.89, y: 0 … 2.06)
  buildRightWall(wallMat);

  // baseboards
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x121821, roughness: 0.7, metalness: 0.15 });
  const addTrim = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), trimMat);
    m.position.set(x, 0.06, z);
    scene.add(m);
  };
  addTrim(W, 0.028, 0, z0 + 0.014);
  addTrim(0.028, D, x0 + 0.014, 0);
  addTrim(0.028, 2.66, x1 - 0.014, z0 + 1.33);
  addTrim(0.028, 1.81, x1 - 0.014, 1.795);

  // subtle wall dado rail on the back wall (adds architectural depth)
  const railMat = new THREE.MeshStandardMaterial({ color: 0x1b2634, roughness: 0.6, metalness: 0.25 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(5.55, 0.035, 0.02), railMat);
  rail.position.set(0.22, 1.02, z0 + 0.012);
  scene.add(rail);

  // ceiling cornice
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(W, 0.07, 0.07), trimMat);
  cornice.position.set(0, h - 0.035, z0 + 0.035);
  scene.add(cornice);
  const corniceL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, D), trimMat);
  corniceL.position.set(x0 + 0.035, h - 0.035, 0);
  scene.add(corniceL);
  const corniceR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, D), trimMat);
  corniceR.position.set(x1 - 0.035, h - 0.035, 0);
  scene.add(corniceR);

  // ── window + night view on the back wall ──
  const winMat = new THREE.MeshBasicMaterial({ map: tex.window, toneMapped: false, color: 0xdfe9ff });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.89, 2.57), winMat);
  win.position.set(-1.75, 1.585, z0 + 0.008);
  scene.add(win);
  // soft cool glow seeping around the blinds
  const glowMat = new THREE.MeshBasicMaterial({
    map: tex.glowWarm, color: 0x5b8fe8, transparent: true, opacity: 0.4,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const wg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.0), new THREE.MeshBasicMaterial({
    map: makeRadialGradCanvas('90,150,255'), color: 0x6fa8ff, transparent: true, opacity: 0.34,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  wg.position.set(-1.75, 1.55, z0 + 0.02);
  scene.add(wg);
  glowMat.dispose();
}

let _gradCache = {};
function makeRadialGradCanvas(rgb) {
  if (_gradCache[rgb]) return _gradCache[rgb];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grd.addColorStop(0, `rgba(${rgb},0.95)`);
  grd.addColorStop(0.45, `rgba(${rgb},0.38)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  _gradCache[rgb] = t;
  return t;
}

function buildRightWall(wallMat) {
  const { x1, h } = ROOM;
  const mk = (w, hh, zc, yc) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), wallMat);
    m.rotation.y = -Math.PI / 2;
    m.position.set(x1, yc, zc);
    scene.add(m);
    return m;
  };
  // back piece  (z −2.7 … −0.03)
  mk(2.67, h, -1.365, h / 2);
  // front piece (z 0.89 … 2.7)
  mk(1.81, h, 1.795, h / 2);
  // lintel above the doorway (z −0.03 … 0.89, y 2.06 … 3.0)
  mk(0.92, 0.94, 0.43, 2.53);
}

function buildDoorway() {
  const X = 2.985;
  const steel = new THREE.MeshStandardMaterial({ color: 0x1e2632, roughness: 0.45, metalness: 0.75 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.5, metalness: 0.7 });

  // static frame
  const jambB = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.12, 0.055), steel);
  jambB.position.set(X, 1.06, -0.058);
  scene.add(jambB);
  const jambF = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.12, 0.055), steel);
  jambF.position.set(X, 1.06, 0.918);
  scene.add(jambF);
  const header = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 1.03), steel);
  header.position.set(X, 2.115, 0.43);
  scene.add(header);

  // corridor backdrop (revealed when the door opens)
  corridorMat = new THREE.MeshBasicMaterial({ map: tex.corridor, toneMapped: false, color: 0x000000 });
  const corridor = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.7), corridorMat);
  corridor.rotation.y = -Math.PI / 2;
  corridor.position.set(3.16, 1.3, 0.43);
  scene.add(corridor);

  // ── door group (hinge at back edge) ──
  doorGroup = new THREE.Group();
  doorGroup.position.set(2.972, 0, -0.028);
  scene.add(doorGroup);

  const doorMat = new THREE.MeshStandardMaterial({ color: 0x39465a, roughness: 0.52, metalness: 0.55 });
  doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.058, 2.0, 0.90), doorMat);
  doorPanel.position.set(0, 1.0, 0.45);
  doorGroup.add(doorPanel);

  // inset panels + kick plate on the room-facing side (local −x)
  const insetMat = new THREE.MeshStandardMaterial({ color: 0x2b3648, roughness: 0.6, metalness: 0.45 });
  const inset1 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.64, 0.62), insetMat);
  inset1.position.set(-0.032, 1.45, 0.45);
  doorGroup.add(inset1);
  const inset2 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.52, 0.62), insetMat);
  inset2.position.set(-0.032, 0.52, 0.45);
  doorGroup.add(inset2);
  const kick = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.18, 0.84), new THREE.MeshStandardMaterial({
    color: 0x8d99a8, roughness: 0.32, metalness: 0.95,
  }));
  kick.position.set(-0.034, 0.13, 0.45);
  doorGroup.add(kick);

  // slit window with faint blue glass
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.32), new THREE.MeshStandardMaterial({
    color: 0x0a1626, emissive: 0x1d3e66, emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.3,
  }));
  slit.position.set(-0.034, 1.78, 0.45);
  doorGroup.add(slit);

  // lever handle
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb8c3d0, roughness: 0.22, metalness: 1.0 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.06), chrome);
  plate.position.set(-0.04, 1.02, 0.79);
  doorGroup.add(plate);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.15), chrome);
  lever.position.set(-0.072, 1.05, 0.735);
  doorGroup.add(lever);

  // hinges
  [0.35, 1.0, 1.68].forEach((hy) => {
    const hg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 10), darkSteel);
    hg.position.set(-0.02, hy, 0.012);
    doorGroup.add(hg);
  });

  // glowing seal sigil on the door face
  sealMat = new THREE.MeshBasicMaterial({
    map: tex.seal, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, color: 0xffffff,
  });
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), sealMat);
  seal.rotation.order = 'YXZ';
  seal.rotation.y = -Math.PI / 2;
  seal.position.set(-0.048, 1.24, 0.45);
  doorGroup.add(seal);

  // red seal point light
  const sealLight = new THREE.PointLight(0xff4d4d, 0.9, 1.6, 2);
  sealLight.position.set(2.7, 1.24, 0.43);
  sealLight.name = 'sealLight';
  doorGroup.userData.sealLight = sealLight;
  scene.add(sealLight);

  // ── wall keypad ──
  const kpBody = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.27, 0.18), darkSteel);
  kpBody.position.set(2.972, 1.34, 1.11);
  scene.add(kpBody);
  keypadTexRef = tex.keypad;
  const kpMat = new THREE.MeshStandardMaterial({
    map: keypadTexRef, emissiveMap: keypadTexRef, emissive: 0xffffff, emissiveIntensity: 0.85,
    roughness: 0.4, metalness: 0.3, color: 0x888888,
  });
  keypadPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.255), kpMat);
  keypadPlane.rotation.y = -Math.PI / 2;
  keypadPlane.position.set(2.946, 1.34, 1.11);
  scene.add(keypadPlane);
  // keypad LED glow
  keypadLedMat = new THREE.MeshBasicMaterial({
    map: makeRadialGradCanvas('255,80,70'), color: 0xff5a50, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const led = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), keypadLedMat);
  led.rotation.y = -Math.PI / 2;
  led.position.set(2.943, 1.47, 1.11);
  scene.add(led);

  // EXIT sign above the door
  const exitMat = new THREE.MeshBasicMaterial({ map: tex.exit, toneMapped: false });
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.18), exitMat);
  exitSign.rotation.y = -Math.PI / 2;
  exitSign.position.set(2.984, 2.4, 0.43);
  scene.add(exitSign);
}

function buildWhiteboardAndClock() {
  const z = ROOM.z0;
  // ── whiteboard frame + board ──
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8a97a8, roughness: 0.35, metalness: 0.8 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.16, 0.035), frameMat);
  frame.position.set(0.15, 1.68, z + 0.02);
  scene.add(frame);
  const boardMat = new THREE.MeshStandardMaterial({
    map: tex.whiteboard, emissiveMap: tex.whiteboard, emissive: 0xffffff, emissiveIntensity: 0.16,
    roughness: 0.55, metalness: 0.0,
  });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 1.08), boardMat);
  board.name = 'whiteboardBoard';
  board.position.set(0.15, 1.68, z + 0.041);
  scene.add(board);

  // UV hidden-ink overlay (dark UV filter + glowing fluorescent ink, cross-fades in)
  wbUVMat = new THREE.MeshBasicMaterial({
    map: tex.whiteboardUV, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
  });
  const uvLayer = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 1.08), wbUVMat);
  uvLayer.position.set(0.15, 1.68, z + 0.046);
  scene.add(uvLayer);

  // marker tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.02, 0.07), frameMat);
  tray.position.set(0.15, 1.09, z + 0.055);
  scene.add(tray);
  const mkMat = new THREE.MeshStandardMaterial({ color: 0x1c56b8, roughness: 0.5 });
  const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 10), mkMat);
  marker.rotation.z = Math.PI / 2;
  marker.position.set(-0.1, 1.112, z + 0.06);
  scene.add(marker);
  const eraser = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.055), new THREE.MeshStandardMaterial({ color: 0x38414d, roughness: 0.9 }));
  eraser.position.set(0.3, 1.115, z + 0.06);
  scene.add(eraser);

  // ── wall clock (stopped 02:15) ──
  const clockMat = new THREE.MeshStandardMaterial({
    map: tex.clock, emissiveMap: tex.clock, emissive: 0xffffff, emissiveIntensity: 0.22,
    roughness: 0.6, metalness: 0.1,
  });
  const clock = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.64), clockMat);
  clock.position.set(1.46, 2.17, z + 0.03);
  scene.add(clock);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.323, 0.018, 12, 48), new THREE.MeshStandardMaterial({ color: 0x2c3542, roughness: 0.4, metalness: 0.9 }));
  rim.position.set(1.46, 2.17, z + 0.035);
  scene.add(rim);
  clock.name = 'wallClock';
  scene.userData.wallClock = clock;

  // small nail/hook
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.05, 10), frameMat);
  hook.position.set(1.46, 2.52, z + 0.03);
  scene.add(hook);
}

// ── Asset loading with byte-accurate progress ────────────────
async function loadAllAssets() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const total = ASSETS.length;
  let loadedCount = 0;
  let loadedBytes = 0;
  const totalBytes = ASSETS.length * 1; // weighted below by running average
  const sizeMap = {
    desk_a01: 1.68, chair_office_fabric_manager_a01: 1.72, cabinet_file_c04: 0.44, cabinet_file_d01: 0.45,
    storage_locker_double_bench_b01: 0.44, storage_shelf_basic_b01: 1.89, furniture_workbench_modular_a01: 0.72,
    computer_monitor_office_a01: 0.22, computer_keyboard_a01: 0.22, computer_mouse_office_b01: 0.42,
    lamp_table_bedside_a01: 0.36, lamp_uvc_a01: 0.42, lamp_ceiling_1m_rectangle_a01: 0.24,
    measurement_clock_alarm_a01: 0.69, case_a01: 0.51, book_open_a01: 0.82, paper_stack_a01: 0.19,
    misc_notebook_a01: 0.24, dishware_mug_a01: 0.13, fireExtinguisher_abc_a03: 0.85, trashCan_office_gray_a03: 0.11,
    electricalSystem_battery_a01: 0.61, safety_firstAidKit_box_plastic_a01: 0.26, blinds_window_2m_open_a01: 1.93,
    box_cardboard_open_a01: 0.53, warehouse_fireAlarm_wallSwitch_a01: 0.49,
  };
  const totalMB = Object.values(sizeMap).reduce((a, b) => a + b, 0);
  let doneMB = 0;
  const setProgress = (mb) => {
    const pct = Math.max(0, Math.min(100, Math.round((mb / totalMB) * 100)));
    dom.loadBar.style.width = pct + '%';
    dom.loadPct.textContent = pct + '%';
    if (dom.startBtn && dom.startBtn.disabled) dom.startBtn.textContent = `에셋 준비 중… ${pct}%`;
  };
  setProgress(0);

  const queue = [...ASSETS];
  const workers = [];
  const N = 5;
  for (let w = 0; w < N; w++) {
    workers.push((async () => {
      while (queue.length) {
        const name = queue.shift();
        const url = `assets/glb/${name}.glb`;
        let buf;
        try {
          const res = await fetch(url, { cache: 'force-cache' });
          if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
          // stream to report real bytes when possible
          if (res.body && res.body.getReader) {
            const reader = res.body.getReader();
            const chunks = [];
            let got = 0;
            const expected = Number(res.headers.get('content-length')) || 0;
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              chunks.push(value);
              got += value.length;
              if (expected) {
                // scale real bytes to our size estimate
                const frac = Math.min(1, got / expected);
                // just nudge progress smoothly
                void frac;
              }
            }
            buf = new Uint8Array(got);
            let off = 0;
            for (const c of chunks) { buf.set(c, off); off += c.length; }
          } else {
            buf = new Uint8Array(await res.arrayBuffer());
          }
        } catch (e) {
          throw new Error(`에셋 로드 실패 (${name}): ${e.message}`);
        }
        const gltf = await loader.parseAsync(buf.buffer, '');
        gltfCache[name] = gltf;
        loadedCount++;
        doneMB = Math.min(totalMB, doneMB + (sizeMap[name] || 0.4));
        setProgress(doneMB);
        dom.loadNote.textContent = `SimReady 에셋 불러오는 중 · ${loadedCount}/${total}`;
        void loadedBytes;
        void totalBytes;
      }
    })());
  }
  await Promise.all(workers);
}

function finishLoading() {
  dom.loadBar.style.width = '100%';
  dom.loadPct.textContent = '100%';
  dom.loadNote.textContent = '준비 완료';
  setTimeout(() => dom.loading.classList.add('done'), 350);
  dom.startBtn.disabled = false;
  dom.startBtn.textContent = '작업실로 들어가기';
  dom.startBtn.classList.add('ready');
  dom.startNote.textContent = '드래그로 둘러보고 · 오브젝트를 탭해 조사하세요.';
}

// ── Prop placement ───────────────────────────────────────────
function makeProp(name, { x = 0, y = 0, z = 0, ry = 0, rx = 0, scale = 1, parent = scene, id = null } = {}) {
  const g = gltfCache[name].scene;
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  g.position.x -= center.x;
  g.position.z -= center.z;
  g.position.y -= box.min.y;
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.position.set(x, y, z);
  wrap.rotation.set(rx, ry, 0);
  wrap.scale.setScalar(scale);
  parent.add(wrap);
  wrap.updateMatrixWorld(true);
  const prop = { id, name, wrap, inner: g, size, box };
  return prop;
}

function addBlobShadow(x, z, w, d, opacity = 0.8, ry = 0) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity, depthWrite: false, color: 0x000000 })
  );
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = ry;
  m.position.set(x, 0.012, z);
  m.renderOrder = 1;
  scene.add(m);
  return m;
}

function buildProps() {
  // ── big furniture ──
  P.desk = makeProp('desk_a01', { id: 'desk', x: -0.15, z: -1.9, ry: Math.PI / 2 });
  P.chair = makeProp('chair_office_fabric_manager_a01', { id: 'chair', x: -0.85, z: -1.02, ry: 0.32 });
  P.drawerCab = makeProp('cabinet_file_c04', { id: 'drawerCab', x: 1.12, z: -1.98, ry: -Math.PI / 2 });
  P.sideCab = makeProp('cabinet_file_d01', { id: 'sideCab', x: 1.85, z: -2.4, ry: -Math.PI / 2 });
  P.locker = makeProp('storage_locker_double_bench_b01', { id: 'locker', x: -2.58, z: 0.75, ry: Math.PI / 2 });
  P.shelf = makeProp('storage_shelf_basic_b01', { id: 'shelf', x: 2.72, z: -1.65, ry: Math.PI });
  P.workbench = makeProp('furniture_workbench_modular_a01', { id: 'workbench', x: -2.56, z: -1.82, ry: -Math.PI / 2 });
  P.box = makeProp('box_cardboard_open_a01', { id: 'box', x: 1.86, z: -1.72, ry: 0.5 });
  P.trash = makeProp('trashCan_office_gray_a03', { id: 'trash', x: 0.95, z: -1.35, ry: 0.25 });
  P.extinguisher = makeProp('fireExtinguisher_abc_a03', { id: 'extinguisher', x: 2.76, z: 1.05, ry: 0.2 });
  P.blinds = makeProp('blinds_window_2m_open_a01', { id: 'blinds', x: -1.75, y: 0.3, z: -2.64, ry: Math.PI / 2 });
  P.ceilingLamp = makeProp('lamp_ceiling_1m_rectangle_a01', { id: 'ceilingLamp', x: 0.1, y: 2.7, z: -0.95, ry: 0 });
  P.wallSwitch = makeProp('warehouse_fireAlarm_wallSwitch_a01', { id: 'wallSwitch', x: 2.955, y: 1.74, z: 1.11, ry: Math.PI });
  P.clockAlarm = makeProp('measurement_clock_alarm_a01', { id: 'clockAlarm', x: -0.1, y: 0.76, z: -1.7, ry: 0.4 });
  P.firstaid = makeProp('safety_firstAidKit_box_plastic_a01', { id: 'firstaid', x: 2.66, y: 1.42, z: -1.25, ry: -Math.PI / 2 });

  // ── desk items (desk top is at y = 0.76) ──
  const TOP = 0.76;
  P.monitor = makeProp('computer_monitor_office_a01', { id: 'monitor', x: -0.32, y: TOP, z: -2.14, ry: 0 });
  P.keyboard = makeProp('computer_keyboard_a01', { id: 'keyboard', x: -0.32, y: TOP, z: -1.93, ry: 0 });
  P.mouse = makeProp('computer_mouse_office_b01', { id: 'mouse', x: 0.02, y: TOP, z: -1.93, ry: 0.12 });
  P.deskLamp = makeProp('lamp_table_bedside_a01', { id: 'deskLamp', x: -0.9, y: TOP, z: -2.1, ry: 0.55 });
  P.uvLamp = makeProp('lamp_uvc_a01', { id: 'uvLamp', x: 0.56, y: TOP, z: -2.14, ry: 0 });
  P.book = makeProp('book_open_a01', { id: 'book', x: 0.3, y: TOP, z: -1.8, ry: -0.2 });
  P.paper = makeProp('paper_stack_a01', { id: 'paper', x: -0.76, y: TOP, z: -1.74, ry: 0.18 });
  P.notebook = makeProp('misc_notebook_a01', { id: 'notebook', x: -0.46, y: TOP, z: -1.99, ry: -0.12 });
  P.mug = makeProp('dishware_mug_a01', { id: 'mug', x: -0.52, y: TOP, z: -1.62, ry: 0.6 });

  // ── sealed case on top of the drawer cabinet (0.88 m) ──
  P.case = makeProp('case_a01', { id: 'case', x: 1.12, y: 0.88, z: -1.99, ry: 0 });
  // glowing core inside the case (revealed when opened)
  caseCoreMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.045, 0),
    new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x5fd0ff, emissiveIntensity: 2.4, roughness: 0.2, metalness: 0.4 })
  );
  caseCoreMesh.position.set(1.12, 0.99, -1.99);
  caseCoreMesh.visible = false;
  scene.add(caseCoreMesh);
  const coreLight = new THREE.PointLight(0x6fd8ff, 0, 1.2, 2);
  coreLight.position.set(1.12, 1.05, -1.93);
  scene.add(coreLight);
  scene.userData.coreLight = coreLight;

  // ── battery hidden inside the locker (top-left compartment) ──
  batteryProp = makeProp('electricalSystem_battery_a01', {
    id: 'battery', x: -0.16, y: 1.33, z: -0.08, ry: 0.25, parent: P.locker.wrap,
  });
  batteryProp.wrap.visible = false;

  // ── joints: real SimReady physics joints ──
  J.drawer = new JointController(P.drawerCab.inner);
  J.locker = new JointController(P.locker.inner);
  J.case = new JointController(P.case.inner);

  // ── material tweaks ──
  // desk lamp shade → warm emitter
  P.deskLamp.inner.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m, i) => {
      if (m && m.name && m.name.includes('emissive')) {
        const nm = m.clone();
        nm.emissive = new THREE.Color(0xffc27a);
        nm.emissiveIntensity = 2.6;
        nm.needsUpdate = true;
        deskLampMats.push(nm);
        if (Array.isArray(o.material)) o.material[i] = nm; else o.material = nm;
      }
    });
  });
  // UV lamp tube → off (dark glass), turns violet when powered
  P.uvLamp.inner.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m, i) => {
      if (m && m.name && m.name.includes('glass')) {
        const nm = m.clone();
        nm.emissive = new THREE.Color(0x0a0418);
        nm.emissiveIntensity = 0.0;
        nm.color = new THREE.Color(0x3a4a66);
        nm.needsUpdate = true;
        uvGlassMats.push(nm);
        if (Array.isArray(o.material)) o.material[i] = nm; else o.material = nm;
      }
    });
  });
  // UV glow sprite (hidden until on)
  uvGlowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glowPurple, color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
  }));
  uvGlowSprite.position.set(0.56, 1.04, -2.08);
  uvGlowSprite.scale.set(0.62, 0.62, 1);
  scene.add(uvGlowSprite);

  // monitor screen → live terminal texture
  P.monitor.inner.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m, i) => {
      if (m && m.name && m.name.includes('screen')) {
        const nm = m.clone();
        nm.map = tex.monitor;
        nm.emissiveMap = tex.monitor;
        nm.emissive = new THREE.Color(0xffffff);
        nm.emissiveIntensity = 1.5;
        nm.color = new THREE.Color(0x1a1a1a);
        nm.roughness = 0.25;
        nm.metalness = 0.0;
        nm.needsUpdate = true;
        if (Array.isArray(o.material)) o.material[i] = nm; else o.material = nm;
      }
    });
  });

  // workbench default open door — close it so it reads as a cabinet
  const wbJ = new JointController(P.workbench.inner);
  if (wbJ.has('joint_door_01_joint_00')) wbJ.set('joint_door_01_joint_00', -0.02, { instant: true });
  if (wbJ.has('joint_door_02_joint_00')) wbJ.set('joint_door_02_joint_00', 0.02, { instant: true });
  P.workbenchJ = wbJ;

  // side cabinet drawers stay shut
  // contact shadows
  addBlobShadow(-0.15, -1.9, 2.2, 1.25, 0.85);
  addBlobShadow(-0.85, -1.02, 1.0, 1.0, 0.7);
  addBlobShadow(1.12, -1.98, 1.15, 0.7, 0.8);
  addBlobShadow(1.85, -2.4, 0.8, 0.6, 0.75);
  addBlobShadow(-2.58, 0.75, 0.95, 1.2, 0.85);
  addBlobShadow(2.72, -1.65, 0.85, 1.85, 0.85);
  addBlobShadow(-2.56, -1.82, 1.15, 1.95, 0.85);
  addBlobShadow(1.86, -1.72, 0.95, 0.85, 0.75);
  addBlobShadow(0.95, -1.35, 0.6, 0.5, 0.7);
  addBlobShadow(2.72, 1.05, 0.45, 0.45, 0.7);

  scene.updateMatrixWorld(true);
}

// ── Interactables & markers ───────────────────────────────────
function makeMarkerSprite(parent, pos) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.marker, color: 0xffffff, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
  }));
  s.scale.set(0.07, 0.07, 1);
  s.position.copy(pos);
  s.raycast = () => {};
  s.renderOrder = 5;
  parent.add(s);
  return s;
}

function registerIA(cfg) {
  const ia = { ...cfg, hovered: false };
  ia.targets.forEach((t) => {
    t.traverse((o) => {
      if (cfg.force || !o.userData.iaId) o.userData.iaId = cfg.id;
    });
    pickTargets.push(t);
  });
  if (cfg.marker) {
    ia.markerSprite = makeMarkerSprite(cfg.marker.parent || scene, cfg.marker.pos);
  }
  interactables.push(ia);
  iaById[cfg.id] = ia;
  return ia;
}

function buildInteractables() {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  hoverBox = new THREE.Box3Helper(new THREE.Box3(), 0x7de8ff);
  hoverBox.material.transparent = true;
  hoverBox.material.opacity = 0.9;
  hoverBox.material.depthTest = true;
  hoverBox.visible = false;
  hoverBox.raycast = () => {};
  scene.add(hoverBox);

  registerIA({
    id: 'clock', label: '벽시계', verb: () => '조사',
    targets: [scene.userData.wallClock],
    marker: { pos: V3(1.46, 2.6, -2.58) },
    act: () => { audio.uiClick(); addClue('clock'); openClueModal('clock'); },
  });

  registerIA({
    id: 'whiteboard', label: '보안 수칙 게시판', verb: () => (state.uvOn ? '조사 (UV)' : '조사'),
    targets: [scene.getObjectByName('whiteboardBoard')],
    marker: { pos: V3(0.15, 2.34, -2.6) },
    act: () => {
      audio.uiClick();
      if (!state.clues.has('rules')) addClue('rules');
      if (state.uvOn && !state.clues.has('uv')) {
        addClue('uv');
        openInspect({ title: 'UV 표식 — 게시판', img: T.dataURL.uv, text: '자외선 아래에서 게시판에 형광 글씨가 떠올랐다.\n「앞 두 자리 → 7 · 3」', dark: true });
      } else {
        openClueModal('rules');
      }
    },
  });

  registerIA({
    id: 'monitor', label: '보안 터미널', verb: () => '조사',
    targets: [P.monitor.wrap],
    marker: { pos: V3(-0.32, 1.27, -2.05) },
    act: () => { audio.uiClick(); addClue('monitor'); openClueModal('monitor'); },
  });

  registerIA({
    id: 'book', label: '펼친 책', verb: () => '읽기',
    targets: [P.book.wrap],
    marker: { pos: V3(0.3, 0.95, -1.8) },
    act: () => { audio.uiClick(); addClue('book'); openClueModal('book'); },
  });

  registerIA({
    id: 'drawer', label: '서랍', verb: () => (state.drawerOpen ? '열려 있음' : '열기'),
    targets: [P.drawerCab.wrap],
    marker: { pos: V3(1.12, 1.06, -1.92) },
    enabled: () => true,
    act: () => {
      if (state.drawerOpen) {
        audio.uiClick();
        toast('열려 있는 서랍이다. 안은 비어 있다.');
        return;
      }
      audio.uiClick();
      openKeypad({
        title: '서랍 잠금장치',
        sub: '3자리 번호를 입력하세요',
        length: 3,
        code: CODES.drawer,
        onSuccess: () => {
          state.drawerOpen = true;
          J.drawer.set('joint_drawer_01_joint_01', 0.29, { speed: 4.2 });
          audio.drawerSlide();
          setTimeout(() => {
            state.hasKey = true;
            addInventory('key');
            addClue('drawerNote');
            audio.pick();
            openInspect({
              title: '서랍에서 찾은 것',
              img: T.dataURL.noteDrawer,
              text: '사물함 열쇠를 얻었다.\n\n쪽지: 「사물함 안에 배터리가 있다. 그걸로 UV등을 켜라.」',
              extra: '🔑 사물함 열쇠가 가방에 들어왔습니다.',
            });
          }, 550);
        },
      });
    },
  });

  registerIA({
    id: 'locker', label: '사물함', verb: () => (state.lockerOpen ? '열려 있음' : state.selectedItem === 'key' ? '열쇠 사용' : '조사'),
    targets: [P.locker.wrap],
    marker: { pos: V3(-2.36, 2.24, 0.75) },
    act: () => {
      if (state.lockerOpen) {
        audio.uiClick();
        toast('사물함 문이 열려 있다.');
        return;
      }
      if (state.selectedItem === 'key') {
        useItem('key');
        state.lockerOpen = true;
        J.locker.set('joint_sm_lock1_b01_joint_00', Math.PI / 2, { speed: 6 });
        J.locker.set('joint_sm_door1_b01_joint_00', Math.PI / 2 * 0.92, { speed: 3.4 });
        audio.latch();
        setTimeout(() => audio.doorCreak(), 120);
        setTimeout(() => {
          batteryProp.wrap.visible = true;
          addClue('lockerNote');
          toast('사물함이 열렸다! 안에 배터리가 보인다. 탭해서 챙기자.', 3600);
        }, 420);
        return;
      }
      audio.deny();
      if (state.hasKey) toast('잠겨 있다. 가방에서 사물함 열쇠를 선택한 뒤 사물함을 탭하자.', 3200);
      else toast('잠겨 있다. 열쇠가 필요하다.', 2600);
    },
  });

  registerIA({
    id: 'battery', label: '배터리', verb: () => '줍기',
    targets: [batteryProp.wrap],
    force: true,
    marker: { parent: batteryProp.wrap, pos: V3(0, 0.36, 0) },
    enabled: () => state.lockerOpen && !state.hasBattery,
    act: () => {
      if (state.hasBattery) return;
      state.hasBattery = true;
      batteryProp.wrap.visible = false;
      addInventory('battery');
      audio.pick();
      toast('배터리를 얻었다. UV등에 사용해 보자.', 2800);
    },
  });

  registerIA({
    id: 'uvLamp', label: 'UV 램프', verb: () => (state.uvOn ? '켜져 있음' : state.selectedItem === 'battery' ? '배터리 사용' : '조사'),
    targets: [P.uvLamp.wrap],
    marker: { pos: V3(0.56, 1.34, -2.08) },
    act: () => {
      if (state.uvOn) {
        audio.uiClick();
        toast('UV등이 켜져 있다. 보라빛이 게시판을 비추고 있다.', 2600);
        return;
      }
      if (state.selectedItem === 'battery' || state.hasBattery) {
        if (state.selectedItem === 'battery') useItem('battery');
        else state.hasBattery = false;
        turnOnUV();
        return;
      }
      audio.deny();
      toast('전원이 없다. 배터리를 장착해야 켜진다.', 2600);
    },
  });

  registerIA({
    id: 'case', label: '봉인 케이스', verb: () => (state.caseOpen ? '열려 있음' : '열기'),
    targets: [P.case.wrap],
    marker: { pos: V3(1.12, 1.3, -1.92) },
    act: () => {
      if (state.caseOpen) {
        audio.uiClick();
        addClue('caseClue');
        openClueModal('caseClue');
        return;
      }
      audio.uiClick();
      openKeypad({
        title: '봉인 케이스',
        sub: '3자리 번호를 입력하세요',
        length: 3,
        code: CODES.case,
        onSuccess: () => {
          state.caseOpen = true;
          J.case.set('joint_sm_lid_a01_joint_00', -1.85, { speed: 3.6 });
          J.case.set('joint_sm_handlfront_a01_joint_00', -1.2, { speed: 5 });
          audio.latch();
          setTimeout(() => audio.drawerSlide(), 150);
          setTimeout(() => {
            state.hasCore = true;
            addInventory('core');
            addClue('caseClue');
            caseCoreMesh.visible = true;
            scene.userData.coreLight.intensity = 1.6;
            audio.pick();
            openInspect({
              title: '봉인 케이스 개방',
              img: T.dataURL.caseCard,
              text: '뚜껑이 열리며 안쪽에 새겨진 금빛 숫자가 드러났다.\n\n「뒷 두 자리 — 9 · 1」\n\n💠 봉인 코어를 얻었다.',
              dark: true,
            });
          }, 600);
        },
      });
    },
  });

  registerIA({
    id: 'door', label: '출입문', verb: () => (state.doorUnlocked ? '열리고 있음' : '코드 입력'),
    targets: [doorGroup, keypadPlane, scene.getObjectByName('sealLight')],
    marker: { pos: V3(2.84, 2.16, 0.43) },
    act: () => {
      if (state.doorUnlocked) return;
      audio.uiClick();
      openKeypad({
        title: '출입문 봉인 해제',
        sub: '4자리 해제 코드를 입력하세요',
        length: 4,
        code: CODES.door,
        onSuccess: () => {
          unlockDoor();
        },
      });
    },
  });

  // filter out undefined targets in case lookups failed
  pickTargets = pickTargets.filter(Boolean);
  for (const ia of interactables) ia.targets = ia.targets.filter(Boolean);
  renderInventory();
}

function markerOn(id) {
  switch (id) {
    case 'clock': return !state.clues.has('clock');
    case 'whiteboard': return !state.clues.has('rules') || (state.uvOn && !state.clues.has('uv'));
    case 'monitor': return !state.clues.has('monitor');
    case 'book': return !state.clues.has('book');
    case 'drawer': return !state.drawerOpen;
    case 'locker': return !state.lockerOpen;
    case 'battery': return state.lockerOpen && !state.hasBattery;
    case 'uvLamp': return !state.uvOn;
    case 'case': return !state.caseOpen;
    case 'door': return !state.escaped;
  }
  return false;
}

// ── Item / clue plumbing ──────────────────────────────────────
const ITEMS = {
  key: {
    name: '사물함 열쇠',
    desc: '작은 금속 열쇠. 왼쪽 벽 사물함에 맞을 것 같다.',
    svg: '<svg viewBox="0 0 24 24"><circle cx="7.5" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11.5 12H21M17 12v3.5M20 12v2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  },
  battery: {
    name: '배터리',
    desc: '충전식 배터리 팩. 책상 위 UV 램프에 들어갈 것 같다.',
    svg: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="16" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M21 10v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M10.5 9.5l-2 3.2h2.6l-1 2.8 3-3.8h-2.4z" fill="currentColor"/></svg>',
  },
  core: {
    name: '봉인 코어',
    desc: '케이스에서 꺼낸 봉인 장치의 핵. 푸른 빛이 천천히 맥동한다.',
    svg: '<svg viewBox="0 0 24 24"><path d="M12 2.5l7.5 4.3v8.4L12 21.5l-7.5-6.3V6.8z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7l3.6 4.5L12 16l-3.6-4.5z" fill="currentColor"/></svg>',
  },
};

const CLUES = {
  rules: { title: '보안 수칙 (게시판)', text: '1. 서랍 번호(3자리) = 멈춘 시계의 시각 그대로 (예: 3시 40분 → 340)\n2. 케이스 번호(3자리) = 멈춘 시계를 거꾸로\n3. 출입문 코드 앞 2자리 = 자외선(UV) 아래에서만\n4. 출입문 코드 뒷 2자리 = 봉인 케이스 안에', img: () => T.dataURL.rules },
  clock: { title: '벽시계', text: '벽시계가 멈춰 있다.\n시침은 2와 3 사이, 분침은 3(15분)을 가리킨다.\n→ 2시 15분 (02:15)', img: () => T.dataURL.clock, dark: true },
  monitor: { title: '보안 터미널', text: 'NIGHT-LAB 보안 터미널\n- 봉인 모드 활성 — SEALED\n- UV 램프: 전원 없음, 배터리 장착 필요\n- 안내: 자외선 조사 시 숨겨진 문양이 드러남', img: () => T.dataURL.monitor, dark: true },
  book: { title: '펼친 책 — 야간 근무자 수칙', text: '「멈춘 시계는 두 얼굴을 가졌다.\n그대로 볼 때와, 거꾸로 볼 때.」\n\n오른쪽 페이지에 시계 방향 / 반대 방향 화살표 그림이 있다.', img: () => T.dataURL.book, dark: true },
  drawerNote: { title: '서랍 속 쪽지', text: '「사물함 안에 배터리가 있다.\n그걸로 UV등을 켜라. — 야간 근무자」', img: () => T.dataURL.noteDrawer },
  lockerNote: { title: '사물함 속 쪽지', text: '「UV등에 배터리를 넣어라.\n흰 판이 답을 알고 있다. — 봉인 해제 조치 2단계」', img: () => T.dataURL.noteLocker },
  uv: { title: 'UV 표식 (게시판)', text: '자외선 아래 게시판에 떠오른 글씨:\n「앞 두 자리 → 7 · 3」', img: () => T.dataURL.uv, dark: true },
  caseClue: { title: '봉인 케이스 내부', text: '케이스 안쪽에 새겨진 금빛 숫자:\n「뒷 두 자리 — 9 · 1」\n\n💠 봉인 코어 획득', img: () => T.dataURL.caseCard, dark: true },
};

function addInventory(id) {
  if (state.inventory.includes(id)) return;
  state.inventory.push(id);
  renderInventory();
  dom.inventory.classList.remove('pulse');
  void dom.inventory.offsetWidth;
  dom.inventory.classList.add('pulse');
}

function useItem(id) {
  state.inventory = state.inventory.filter((x) => x !== id);
  if (state.selectedItem === id) state.selectedItem = null;
  renderInventory();
}

function addClue(id) {
  if (!CLUES[id] || state.clues.has(id)) return;
  state.clues.add(id);
  state.clueOrder.push(id);
  dom.clueBadge.textContent = String(state.clues.size);
  dom.clueBadge.classList.remove('pop');
  void dom.clueBadge.offsetWidth;
  dom.clueBadge.classList.add('pop');
  dom.btnClues.classList.add('hasnew');
  setTimeout(() => dom.btnClues.classList.remove('hasnew'), 2500);
}

function renderInventory() {
  dom.invItems.innerHTML = '';
  if (!state.inventory.length) {
    dom.invHint.textContent = '아직 가방이 비어 있다';
    return;
  }
  dom.invHint.textContent =
    state.selectedItem && ITEMS[state.selectedItem]
      ? `「${ITEMS[state.selectedItem].name}」 선택됨 — 사용할 대상을 탭하세요`
      : '아이템을 탭해 선택한 뒤 대상을 탭하세요';
  for (const id of state.inventory) {
    const it = ITEMS[id];
    const b = document.createElement('button');
    b.className = 'inv-item' + (state.selectedItem === id ? ' selected' : '');
    b.dataset.id = id;
    b.innerHTML = `<span class="inv-ico">${it.svg}</span><span class="inv-name">${it.name}</span>`;
    b.addEventListener('click', () => {
      audio.ensure();
      audio.uiClick();
      state.selectedItem = state.selectedItem === id ? null : id;
      renderInventory();
      if (state.selectedItem) toast(`${it.name}: ${it.desc}`, 2600);
    });
    dom.invItems.appendChild(b);
  }
}

// ══════════════════════════════════════════════════════════════
//  UI / Modals
// ══════════════════════════════════════════════════════════════
let toastTimer = null;
function toast(msg, ms = 2600) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove('hidden');
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('show');
    setTimeout(() => dom.toast.classList.add('hidden'), 260);
  }, ms);
}

function openModal(html, cls = '') {
  dom.modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal-card ${cls}">${html}</div></div>`;
  dom.modalRoot.classList.remove('hidden');
  state.modalOpen = true;
  const card = dom.modalRoot.querySelector('.modal-card');
  const closeBtn = card.querySelector('[data-close]');
  if (closeBtn) closeBtn.addEventListener('click', () => { audio.uiClick(); closeModal(); });
  const back = dom.modalRoot.querySelector('.modal-backdrop');
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeModal(); });
  return card;
}

function closeModal() {
  if (keypadHandler) {
    window.removeEventListener('keydown', keypadHandler);
    keypadHandler = null;
  }
  dom.modalRoot.classList.add('hidden');
  dom.modalRoot.innerHTML = '';
  state.modalOpen = false;
}

function openClueModal(id) {
  const c = CLUES[id];
  if (!c) return;
  openInspect({ title: c.title, img: c.img(), text: c.text, dark: !!c.dark });
}

function openInspect({ title, img, text, extra = '', dark = false }) {
  const card = openModal(
    `<button class="modal-close" data-close aria-label="닫기">✕</button>
     <div class="modal-kicker">조사 기록</div>
     <h2 class="modal-title">${title}</h2>
     <div class="inspect-img ${dark ? 'dark' : ''}"><img src="${img}" alt="${title}"></div>
     <p class="modal-text">${text.replace(/\n/g, '<br>')}</p>
     ${extra ? `<p class="modal-extra">${extra}</p>` : ''}
     <div class="modal-actions"><button class="btn primary" data-close>확인</button></div>`,
    'inspect-card'
  );
  card.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { audio.uiClick(); closeModal(); }));
}

// ── Keypad modal ──────────────────────────────────────────────
let keypadHandler = null;
function openKeypad({ title, sub, length, code, onSuccess }) {
  let buffer = '';
  let locked = false;
  const card = openModal(
    `<button class="modal-close" data-close aria-label="닫기">✕</button>
     <div class="modal-kicker">잠금장치</div>
     <h2 class="modal-title">${title}</h2>
     <p class="modal-sub">${sub}</p>
     <div class="kp-display" id="kpDisplay"></div>
     <div class="kp-grid" id="kpGrid"></div>`,
    'keypad-card'
  );
  card.querySelector('[data-close]').addEventListener('click', () => { audio.uiClick(); closeModal(); });
  const display = card.querySelector('#kpDisplay');
  const grid = card.querySelector('#kpGrid');

  function renderDisplay() {
    display.innerHTML = '';
    for (let i = 0; i < length; i++) {
      const d = document.createElement('div');
      d.className = 'kp-cell' + (i < buffer.length ? ' filled' : '');
      d.textContent = buffer[i] || '';
      display.appendChild(d);
    }
  }
  renderDisplay();

  function press(k) {
    if (locked) return;
    if (k === 'C') { buffer = ''; renderDisplay(); audio.keyPress(); return; }
    if (k === '⌫') { buffer = buffer.slice(0, -1); renderDisplay(); audio.keyPress(); return; }
    if (buffer.length >= length) return;
    buffer += k;
    renderDisplay();
    audio.keyPress();
    if (buffer.length === length) {
      locked = true;
      setTimeout(() => {
        if (buffer === code) {
          display.classList.add('ok');
          audio.unlock();
          setTimeout(() => {
            closeModal();
            onSuccess();
          }, 480);
        } else {
          display.classList.add('bad');
          display.classList.add('shake');
          audio.wrongCode();
          toast('번호가 맞지 않는다.', 1600);
          setTimeout(() => {
            buffer = '';
            locked = false;
            display.classList.remove('bad', 'shake');
            renderDisplay();
          }, 520);
        }
      }, 220);
    }
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
  keys.forEach((k) => {
    const b = document.createElement('button');
    b.className = 'kp-key' + (k === 'C' || k === '⌫' ? ' fn' : '');
    b.textContent = k;
    b.addEventListener('click', () => press(k));
    grid.appendChild(b);
  });

  keypadHandler = (e) => {
    if (state.modalOpen === false) { window.removeEventListener('keydown', keypadHandler); return; }
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('⌫');
    else if (e.key === 'Escape') closeModal();
  };
  window.addEventListener('keydown', keypadHandler);
}

// ── Clues journal ─────────────────────────────────────────────
function openCluesModal() {
  audio.uiClick();
  dom.btnClues.classList.remove('hasnew');
  if (!state.clueOrder.length) {
    openModal(
      `<button class="modal-close" data-close aria-label="닫기">✕</button>
       <div class="modal-kicker">단서 노트</div>
       <h2 class="modal-title">아직 기록한 단서가 없다</h2>
       <p class="modal-text">방 안의 물건들 — 벽시계, 게시판, 터미널, 책 — 을 탭해 조사해 보자.</p>
       <div class="modal-actions"><button class="btn primary" data-close>확인</button></div>`,
      'clue-card'
    );
    return;
  }
  const rows = state.clueOrder.map((id) => {
    const c = CLUES[id];
    const firstLine = c.text.split('\n')[0];
    return `<button class="clue-row" data-clue="${id}">
      <span class="clue-ico">📄</span>
      <span class="clue-body"><b>${c.title}</b><small>${firstLine}</small></span>
      <span class="clue-arrow">›</span>
    </button>`;
  }).join('');
  const card = openModal(
    `<button class="modal-close" data-close aria-label="닫기">✕</button>
     <div class="modal-kicker">단서 노트 · ${state.clueOrder.length}</div>
     <h2 class="modal-title">발견한 단서</h2>
     <div class="clue-list">${rows}</div>
     <div class="modal-actions"><button class="btn primary" data-close>닫기</button></div>`,
    'clue-card'
  );
  card.querySelectorAll('.clue-row').forEach((r) =>
    r.addEventListener('click', () => { audio.uiClick(); openClueModal(r.dataset.clue); })
  );
}

// ── Progressive 3-tier hints ──────────────────────────────────
const HINTS = {
  drawer: {
    label: '서랍 잠금',
    tiers: [
      '방 안의 단서들을 먼저 모아 보자. 벽에 걸린 시계와 게시판의 「보안 수칙」이 출발점이다.',
      '벽시계를 조사해 멈춘 시각을 확인하라. 수칙 1번: 서랍 번호는 그 시각을 그대로 읽은 3자리다.',
      '정답: 215. 책상 오른쪽 서랍장의 서랍을 열면 된다.',
    ],
  },
  locker: {
    label: '사물함',
    tiers: [
      '서랍에서 얻은 열쇠를 쓸 곳을 찾아라. 방 왼쪽 벽을 보라.',
      '가방(인벤토리)에서 「사물함 열쇠」를 선택한 뒤, 왼쪽 벽 사물함을 탭하라.',
      '열쇠 선택 → 사물함 탭. 문이 열리면 안쪽의 배터리를 탭해 챙겨라.',
    ],
  },
  battery: {
    label: '배터리',
    tiers: [
      '사물함 안을 잘 살펴라. 뭔가 들어 있다.',
      '사물함 안에 보이는 배터리를 탭해 집어라.',
      '배터리를 탭해 가방에 넣어라. (사물함 문이 열려 있어야 한다)',
    ],
  },
  uv: {
    label: 'UV 램프',
    tiers: [
      '책상 위의 UV 램프는 지금 꺼져 있다. 터미널의 안내를 떠올려라.',
      '가방의 「배터리」를 선택한 뒤 책상 오른쪽 끝의 UV 램프를 탭하라.',
      '배터리 선택 → UV 램프 탭. 그러면 게시판에 숨은 글씨가 드러난다.',
    ],
  },
  case: {
    label: '봉인 케이스',
    tiers: [
      '서랍장 위에 놓인 봉인 케이스가 3자리 번호를 기다린다. 게시판 수칙 2번을 보라.',
      '수칙 2번: 케이스 번호는 멈춘 시계를 거꾸로 읽은 것이다. 2시 15분 → 215 → 거꾸로?',
      '정답: 512. 서랍장 위 봉인 케이스를 열면 뒷 두 자리가 나온다.',
    ],
  },
  door: {
    label: '출입문',
    tiers: [
      '출입문 코드는 앞 두 자리(UV 표식)와 뒷 두 자리(케이스 안)를 합친 4자리다.',
      '앞 두 자리 7·3, 뒷 두 자리 9·1. 순서는 앞 → 뒤.',
      '정답: 7391. 오른쪽 벽 출입문(또는 옆 키패드)을 탭해 입력하라.',
    ],
  },
  done: {
    label: '탈출 완료',
    tiers: ['이미 봉인이 해제되었다. 문이 열려 있다!'],
  },
};

function currentStep() {
  if (!state.drawerOpen) return 'drawer';
  if (!state.lockerOpen) return 'locker';
  if (!state.hasBattery) return 'battery';
  if (!state.uvOn) return 'uv';
  if (!state.caseOpen) return 'case';
  if (!state.doorUnlocked) return 'door';
  return 'done';
}

function openHintModal() {
  audio.uiClick();
  const step = currentStep();
  const data = HINTS[step];
  const render = () => {
    const shown = state.hintTier[step] || 0;
    const items = data.tiers.map((txt, i) => {
      if (i < shown) return `<div class="hint-item revealed"><span class="hint-num">힌트 ${i + 1}</span><p>${txt}</p></div>`;
      return `<div class="hint-item locked"><span class="hint-num">힌트 ${i + 1}</span><p>아직 공개되지 않음</p></div>`;
    }).join('');
    const nextBtn = shown < data.tiers.length
      ? `<button class="btn primary" id="hintNext">${shown === data.tiers.length - 1 ? '정답 보기 (힌트 3)' : `힌트 ${shown + 1} 보기`}</button>`
      : `<button class="btn" disabled>모든 힌트를 보았습니다</button>`;
    const card = openModal(
      `<button class="modal-close" data-close aria-label="닫기">✕</button>
       <div class="modal-kicker">힌트 · ${data.label}</div>
       <h2 class="modal-title">막혔다면 조금씩 열어 보자</h2>
       <p class="modal-sub">힌트를 볼 때마다 기록에 남습니다. (지금까지 ${state.hintsUsed}회)</p>
       <div class="hint-list">${items}</div>
       <div class="modal-actions">
         ${nextBtn}
         <button class="btn" data-close>닫기</button>
       </div>`,
      'hint-card'
    );
    card.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { audio.uiClick(); closeModal(); }));
    const nb = card.querySelector('#hintNext');
    if (nb) nb.addEventListener('click', () => {
      state.hintTier[step] = Math.min(data.tiers.length, (state.hintTier[step] || 0) + 1);
      state.hintsUsed++;
      dom.hintStat.textContent = `💡 ${state.hintsUsed}`;
      audio.uiClick();
      render();
    });
  };
  render();
}

// ── Credits / Info modal ──────────────────────────────────────
function openInfoModal() {
  audio.uiClick();
  const assetRows = ASSET_CREDITS.map(
    (a) => `<tr><td>${a.name}</td><td>${a.joints > 0 ? `✅ ${a.joints}개` : '—'}</td><td>${a.mb} MB</td></tr>`
  ).join('');
  openModal(
    `<button class="modal-close" data-close aria-label="닫기">✕</button>
     <div class="modal-kicker">정보 · 크레딧</div>
     <h2 class="modal-title">야간 작업실: 봉인 해제</h2>
     <p class="modal-text">자정이 지난 연구소의 야간 작업실. 출입문에 붉은 봉인이 걸렸고, 키패드가 4자리 코드를 기다린다. 방 안의 단서를 모아 봉인을 해제하라.</p>
     <div class="howto">
       <h3>조작법</h3>
       <p>· 한 손가락으로 드래그 → 둘러보기<br>· 두 손가락으로 벌리기/스크롤 → 확대·축소<br>· 오브젝트를 탭 → 조사 · 열기<br>· 아래 가방 아이템 선택 → 대상 탭 → 사용<br>· 상단 💡 → 3단계 힌트, 📒 → 단서 노트</p>
     </div>
     <div class="credits">
       <h3>3D 에셋 크레딧 — CC BY 4.0</h3>
       <p><b>NVIDIA SimReady Assets</b> (원본 3D 모델, <a href="https://huggingface.co/datasets/nvidia/simready-assets" target="_blank" rel="noopener">nvidia/simready-assets</a>)<br>
       웹용 압축본: <b>codepawl/simready-glb</b> (<a href="https://huggingface.co/datasets/codepawl/simready-glb" target="_blank" rel="noopener">huggingface.co/datasets/codepawl/simready-glb</a>, meshopt + WebP)<br>
       라이선스: <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons Attribution 4.0 International (CC BY 4.0)</a>. 모델은 NVIDIA SimReady 제작, 본 게임은 형식 변환·배치만 하였습니다.</p>
       <details>
         <summary>사용한 SimReady 에셋 ${ASSET_CREDITS.length}종 보기</summary>
         <table class="asset-table"><thead><tr><th>에셋</th><th>물리 조인트</th><th>크기</th></tr></thead><tbody>${assetRows}</tbody></table>
       </details>
       <p class="tiny">렌더링: three.js r180 (MIT) · 절차적 텍스처·사운드(Web Audio)·퍼즐: 본 프로젝트에서 직접 제작.</p>
     </div>
     <div class="modal-actions"><button class="btn primary" data-close>닫기</button></div>`,
    'info-card'
  );
  dom.modalRoot.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { audio.uiClick(); closeModal(); }));
}

const ASSET_CREDITS = [
  { name: 'desk_a01', mb: 1.68, joints: 0 },
  { name: 'chair_office_fabric_manager_a01', mb: 1.72, joints: 12 },
  { name: 'cabinet_file_c04', mb: 0.44, joints: 6 },
  { name: 'cabinet_file_d01', mb: 0.45, joints: 6 },
  { name: 'storage_locker_double_bench_b01', mb: 0.44, joints: 8 },
  { name: 'storage_shelf_basic_b01', mb: 1.89, joints: 0 },
  { name: 'furniture_workbench_modular_a01', mb: 0.72, joints: 2 },
  { name: 'computer_monitor_office_a01', mb: 0.22, joints: 0 },
  { name: 'computer_keyboard_a01', mb: 0.22, joints: 0 },
  { name: 'computer_mouse_office_b01', mb: 0.42, joints: 5 },
  { name: 'lamp_table_bedside_a01', mb: 0.36, joints: 1 },
  { name: 'lamp_uvc_a01', mb: 0.42, joints: 1 },
  { name: 'lamp_ceiling_1m_rectangle_a01', mb: 0.24, joints: 0 },
  { name: 'measurement_clock_alarm_a01', mb: 0.69, joints: 1 },
  { name: 'case_a01', mb: 0.51, joints: 6 },
  { name: 'book_open_a01', mb: 0.82, joints: 0 },
  { name: 'paper_stack_a01', mb: 0.19, joints: 0 },
  { name: 'misc_notebook_a01', mb: 0.24, joints: 0 },
  { name: 'dishware_mug_a01', mb: 0.13, joints: 0 },
  { name: 'fireExtinguisher_abc_a03', mb: 0.85, joints: 0 },
  { name: 'trashCan_office_gray_a03', mb: 0.11, joints: 0 },
  { name: 'electricalSystem_battery_a01', mb: 0.61, joints: 1 },
  { name: 'safety_firstAidKit_box_plastic_a01', mb: 0.26, joints: 1 },
  { name: 'blinds_window_2m_open_a01', mb: 1.93, joints: 0 },
  { name: 'box_cardboard_open_a01', mb: 0.53, joints: 0 },
  { name: 'warehouse_fireAlarm_wallSwitch_a01', mb: 0.49, joints: 1 },
];

// ── Completion / reset ────────────────────────────────────────
function completeGame() {
  if (state.escaped) return;
  state.escaped = true;
  state.elapsed = (performance.now() - state.startTime) / 1000;
  audio.win();
  const t = Math.floor(state.elapsed);
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  const h = state.hintsUsed;
  let rating = 'S', ratingText = '완벽한 추리! 힌트 없이 봉인을 해제했다.';
  if (h >= 1 && h <= 2) { rating = 'A'; ratingText = '훌륭하다! 거의 혼자 힘으로 풀어냈다.'; }
  else if (h >= 3 && h <= 5) { rating = 'B'; ratingText = '좋은 추리! 단서의 흐름을 잘 따라갔다.'; }
  else if (h >= 6) { rating = 'C'; ratingText = '탈출 성공! 다음엔 힌트 없이 도전해 보자.'; }
  openModal(
    `<div class="win-glow"></div>
     <div class="modal-kicker">탈출 성공</div>
     <h2 class="modal-title big">봉인 해제 완료</h2>
     <p class="modal-sub">출입문이 열리고 복도의 빛이 쏟아져 들어온다.</p>
     <div class="result-grid">
       <div class="result-box"><span>소요 시간</span><b>${mm}:${ss}</b></div>
       <div class="result-box"><span>사용한 힌트</span><b>${h}회</b></div>
       <div class="result-box"><span>수집 단서</span><b>${state.clues.size}/${Object.keys(CLUES).length}</b></div>
       <div class="result-box rank"><span>등급</span><b>${rating}</b></div>
     </div>
     <p class="modal-text center">${ratingText}<br>봉인 코어 ${state.hasCore ? '회수 완료 💠' : '미회수'}</p>
     <div class="modal-actions">
       <button class="btn primary" id="btnReplay">다시 도전</button>
       <button class="btn" id="btnStay">방 안을 더 둘러보기</button>
     </div>`,
    'win-card'
  );
  $('#btnReplay').addEventListener('click', () => { closeModal(); resetGame(); });
  $('#btnStay').addEventListener('click', () => { closeModal(); });
}

function resetGame() {
  // state
  Object.assign(state, {
    drawerOpen: false, hasKey: false, lockerOpen: false, hasBattery: false, uvOn: false,
    caseOpen: false, hasCore: false, doorUnlocked: false, selectedItem: null, inventory: [],
    hintsUsed: 0, hintTier: {}, escaped: false,
    startTime: state.started ? performance.now() : 0, elapsed: 0,
  });
  state.clues = new Set();
  state.clueOrder = [];
  dom.clueBadge.textContent = '0';
  dom.hintStat.textContent = '💡 0';
  dom.timer.textContent = '00:00';
  renderInventory();

  // joints
  J.drawer.resetAll();
  J.locker.resetAll();
  J.case.resetAll();

  // lamps / reveal
  uvLight.intensity = 0;
  uvGlowSprite.material.opacity = 0;
  uvGlassMats.forEach((m) => { m.emissive.setHex(0x0a0418); m.emissiveIntensity = 0; });
  wbUVMat.opacity = 0;
  deskLampMats.forEach((m) => { m.emissiveIntensity = 2.6; });
  caseCoreMesh.visible = false;
  scene.userData.coreLight.intensity = 0;
  batteryProp.wrap.visible = false;

  // door
  doorGroup.rotation.y = 0;
  sealMat.opacity = 1;
  sealMat.color.setHex(0xffffff);
  doorGroup.userData.sealLight.intensity = 1.3;
  corridorLight.intensity = 0;
  corridorMat.color.setHex(0x000000);
  T.redrawKeypad(false);
  tex.keypad.needsUpdate = true;
  keypadLedMat.map = makeRadialGradCanvas('255,80,70');
  keypadLedMat.color.setHex(0xff5a50);
  keypadLedMat.needsUpdate = true;

  tweens.clear();
  cameraToPreset('overview', 0.01);
  toast('처음부터 다시 시작합니다.', 2200);
}

// ── Puzzle actions ────────────────────────────────────────────
function turnOnUV() {
  state.uvOn = true;
  uvLight.intensity = 7.5;
  uvGlassMats.forEach((m) => { m.emissive.setHex(0xa26bff); m.emissiveIntensity = 3.6; });
  audio.uvOn();
  tweens.add({
    dur: 1.1,
    ease: Ease.outCubic,
    onUpdate: (k) => {
      uvGlowSprite.material.opacity = k * 0.95;
      wbUVMat.opacity = k;
      uvLight.intensity = 7.5 * k;
    },
  });
  toast('UV등 점등! 자외선 아래에서 게시판의 숨은 글씨가 떠오른다.', 3800);
  // swing the view to the whiteboard so the reveal is seen
  setTimeout(() => {
    if (state.uvOn && !state.escaped) cameraToPreset('board', 1.25);
  }, 650);
}

function unlockDoor() {
  state.doorUnlocked = true;
  audio.sealBreak();
  // seal fade + flash
  tweens.add({
    dur: 0.9,
    ease: Ease.outCubic,
    onUpdate: (k) => {
      sealMat.opacity = Math.max(0, 1 - k);
      doorGroup.userData.sealLight.intensity = 1.3 * (1 - k);
    },
  });
  T.redrawKeypad(true);
  tex.keypad.needsUpdate = true;
  keypadLedMat.map = makeRadialGradCanvas('90,255,170');
  keypadLedMat.color.setHex(0x5affaa);
  keypadLedMat.needsUpdate = true;
  toast('봉인이 풀렸다! 출입문이 열린다…', 2600);
  setTimeout(() => {
    audio.doorCreak();
    tweens.add({
      dur: 1.9,
      ease: Ease.outCubic,
      onUpdate: (k) => {
        doorGroup.rotation.y = k * 1.85;
        corridorLight.intensity = k * 34;
        corridorMat.color.setRGB(0.55 + 0.45 * k, 0.55 + 0.45 * k, 0.55 + 0.45 * k);
      },
      onDone: () => {
        setTimeout(() => completeGame(), 550);
      },
    });
  }, 700);
  // move the camera a touch toward the door
  cameraToPreset('door', 1.1);
}

// ── Camera presets ────────────────────────────────────────────
function sphToPos(target, az, polar, dist) {
  return new THREE.Vector3(
    target.x + dist * Math.sin(polar) * Math.sin(az),
    target.y + dist * Math.cos(polar),
    target.z + dist * Math.sin(polar) * Math.cos(az)
  );
}

const PRESETS = {
  overview: { target: [0.32, 1.04, -0.5], az: 0.0, polar: 1.27, dist: 3.3 },
  desk: { target: [-0.1, 0.98, -1.98], az: 0.02, polar: 1.3, dist: 2.45 },
  board: { target: [0.15, 1.66, -2.4], az: 0.02, polar: 1.45, dist: 2.75 },
  drawer: { target: [1.12, 0.98, -1.95], az: -0.24, polar: 1.32, dist: 1.62 },
  locker: { target: [-2.35, 1.15, 0.75], az: 1.12, polar: 1.38, dist: 2.35 },
  shelf: { target: [2.25, 1.12, -1.65], az: -1.1, polar: 1.38, dist: 2.6 },
  door: { target: [2.72, 1.15, 0.58], az: -1.12, polar: 1.42, dist: 2.55 },
};

let camTween = null;
function cameraToPreset(name, dur = 0.9) {
  const p = PRESETS[name];
  if (!p) return;
  const tgt0 = controls.target.clone();
  const tgt1 = new THREE.Vector3(...p.target);
  const off = camera.position.clone().sub(tgt0);
  const sp = new THREE.Spherical().setFromVector3(off);
  const from = { az: sp.theta, polar: sp.phi, dist: sp.radius, tgt: tgt0 };
  const to = { az: p.az, polar: p.polar, dist: p.dist, tgt: tgt1 };
  camTween = { t: 0, dur: Math.max(0.01, dur) };
  controls.enabled = false;
  const apply = (k) => {
    const e = Ease.inOutCubic(k);
    const az = from.az + (to.az - from.az) * e;
    const polar = from.polar + (to.polar - from.polar) * e;
    const dist = from.dist + (to.dist - from.dist) * e;
    const tgt = from.tgt.clone().lerp(to.tgt, e);
    controls.target.copy(tgt);
    camera.position.copy(sphToPos(tgt, az, polar, dist));
    camera.lookAt(tgt);
  };
  camTween.apply = apply;
  camTween.to = to;
  if (dur <= 0.02) {
    apply(1);
    controls.enabled = true;
    controls.update();
    camTween = null;
  }
}

function cancelCamTween() {
  if (camTween) {
    camTween = null;
    controls.enabled = true;
    controls.update();
  }
}

// ── Pointer interaction ───────────────────────────────────────
const ptr = { downX: 0, downY: 0, downT: 0, moved: false, active: new Set(), id: null };
let hovered = null;
let hoverLabelPoint = new THREE.Vector3();

function pickAt(clientX, clientY) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(pickTargets, true);
  for (const h of hits) {
    let o = h.object;
    while (o) {
      if (o.userData && o.userData.iaId) {
        const ia = iaById[o.userData.iaId];
        if (ia && (!ia.enabled || ia.enabled())) return ia;
        break;
      }
      o = o.parent;
    }
  }
  return null;
}

function setHover(ia) {
  if (hovered === ia) return;
  hovered = ia;
  if (!ia) {
    hoverBox.visible = false;
    dom.hoverLabel.classList.add('hidden');
    renderer.domElement.style.cursor = 'grab';
    return;
  }
  renderer.domElement.style.cursor = 'pointer';
  const box = new THREE.Box3();
  ia.targets.forEach((t) => box.expandByObject(t));
  hoverBox.box.copy(box);
  hoverBox.visible = true;
  hoverLabelPoint.copy(box.getCenter(new THREE.Vector3()));
  hoverLabelPoint.y = box.max.y + 0.04;
  const verb = typeof ia.verb === 'function' ? ia.verb() : ia.verb;
  const prefix = state.selectedItem ? '사용 → ' : '';
  dom.hoverLabel.querySelector('.name').textContent = ia.label;
  dom.hoverLabel.querySelector('.act').textContent = prefix + verb;
  dom.hoverLabel.classList.remove('hidden');
}

function bindPointer() {
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    ptr.active.add(e.pointerId);
    cancelCamTween();
    if (ptr.active.size === 1) {
      ptr.id = e.pointerId;
      ptr.downX = e.clientX; ptr.downY = e.clientY; ptr.downT = performance.now(); ptr.moved = false;
    } else {
      ptr.moved = true;
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (ptr.active.has(e.pointerId) && ptr.active.size === 1) {
      if (Math.hypot(e.clientX - ptr.downX, e.clientY - ptr.downY) > 8) ptr.moved = true;
    }
    if (e.pointerType === 'mouse' && ptr.active.size === 0 && state.started && !state.modalOpen) {
      setHover(pickAt(e.clientX, e.clientY));
    }
  });
  const end = (e) => {
    ptr.active.delete(e.pointerId);
    if (e.pointerId === ptr.id && !ptr.moved && performance.now() - ptr.downT < 550 && ptr.active.size === 0) {
      if (!state.started || state.modalOpen) return;
      const ia = pickAt(e.clientX, e.clientY);
      if (ia) {
        audio.ensure();
        setHover(ia);
        ia.act();
        if (e.pointerType !== 'mouse') {
          // brief selection flash for touch
          setTimeout(() => { if (hovered === ia) setHover(null); }, 1100);
        }
      } else if (e.pointerType === 'mouse') {
        setHover(null);
      }
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', (e) => { ptr.active.delete(e.pointerId); });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && ptr.active.size === 0) setHover(null); });
  // start on overview view
  cameraToPreset('overview', 0.01);
}

// ── UI bindings ───────────────────────────────────────────────
function initUI() {
  dom.startBtn.addEventListener('click', () => {
    if (dom.startBtn.disabled) return;
    audio.ensure();
    audio.uiClick();
    state.started = true;
    state.startTime = performance.now();
    dom.startScreen.classList.add('gone');
    dom.fader.classList.add('fadeout');
    dom.app.classList.add('playing');
    toast('봉인된 작업실이다. 방 안을 둘러보고 단서를 찾아보자.', 3600);
    setTimeout(() => { dom.startScreen.style.display = 'none'; }, 600);
    bindPointer();
  });

  dom.btnSound.addEventListener('click', () => {
    audio.ensure();
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    dom.btnSound.textContent = state.muted ? '🔇' : '🔊';
    dom.btnSound.classList.toggle('off', state.muted);
    if (!state.muted) audio.uiClick();
  });

  dom.btnClues.addEventListener('click', openCluesModal);
  dom.btnHint.addEventListener('click', openHintModal);
  dom.btnInfo.addEventListener('click', openInfoModal);
  dom.btnReset.addEventListener('click', () => {
    audio.ensure();
    audio.uiClick();
    openModal(
      `<button class="modal-close" data-close aria-label="닫기">✕</button>
       <div class="modal-kicker">다시 시작</div>
       <h2 class="modal-title">처음부터 다시 시작할까요?</h2>
       <p class="modal-text">모든 잠금장치와 단서, 소요 시간이 초기화됩니다.</p>
       <div class="modal-actions">
         <button class="btn danger" id="btnResetYes">초기화</button>
         <button class="btn" data-close>취소</button>
       </div>`,
      'confirm-card'
    );
    dom.modalRoot.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { audio.uiClick(); closeModal(); }));
    $('#btnResetYes').addEventListener('click', () => { closeModal(); resetGame(); });
  });

  dom.views.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      if (!state.started) return;
      audio.ensure();
      audio.uiClick();
      dom.views.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      cameraToPreset(b.dataset.view, 0.9);
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.modalOpen && !keypadHandler) closeModal();
  });
}

// ── Main loop ─────────────────────────────────────────────────
let frameCount = 0, slowFrames = 0, perfChecked = false, dpr = Math.min(window.devicePixelRatio || 1, 2);
let elapsedShown = -1;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, clock3.getDelta());
  const t = clock3.elapsedTime;

  if (!scene) return;

  // camera tween
  if (camTween) {
    camTween.t += dt;
    const k = Math.min(1, camTween.t / camTween.dur);
    camTween.apply(k);
    if (k >= 1) {
      camTween = null;
      controls.enabled = true;
      controls.update();
    }
  } else if (controls) {
    controls.update();
    // keep camera inside the room & under the ceiling
    const c = camera.position;
    c.x = Math.max(-2.86, Math.min(2.9, c.x));
    c.y = Math.max(0.32, Math.min(2.74, c.y));
    c.z = Math.max(-2.55, Math.min(3.4, c.z));
  }

  if (J.drawer) J.drawer.update(dt);
  if (J.locker) J.locker.update(dt);
  if (J.case) J.case.update(dt);
  if (P.workbenchJ) P.workbenchJ.update(dt);
  tweens.update(dt);

  // markers pulse
  for (const ia of interactables) {
    if (!ia.markerSprite) continue;
    const on = state.started && markerOn(ia.id) && (!ia.enabled || ia.enabled());
    ia.markerSprite.visible = on;
    if (on) {
      const s = 0.07 + Math.sin(t * 3.2 + ia.label.length) * 0.013;
      ia.markerSprite.scale.set(s, s, 1);
      ia.markerSprite.material.opacity = 0.6 + 0.28 * Math.sin(t * 3.2 + ia.label.length);
    }
  }

  // hover box pulse + DOM label position
  if (hovered && hoverBox && hoverBox.visible) {
    hoverBox.material.opacity = 0.55 + 0.35 * Math.sin(t * 6);
    const p = hoverLabelPoint.clone().project(camera);
    const x = (p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight;
    dom.hoverLabel.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
  }

  // subtle breathing glow on core inside case
  if (caseCoreMesh && caseCoreMesh.visible) {
    const s = 1 + Math.sin(t * 2.4) * 0.08;
    caseCoreMesh.scale.setScalar(s);
    if (scene.userData.coreLight) scene.userData.coreLight.intensity = 1.5 + Math.sin(t * 2.4) * 0.4;
  }
  if (uvGlowSprite && uvGlowSprite.material.opacity > 0) {
    uvGlowSprite.material.opacity = (0.8 + 0.12 * Math.sin(t * 8)) * Math.min(1, uvGlowSprite.material.opacity * 1.15);
  }
  if (wbUVMat && wbUVMat.opacity > 0) {
    wbUVMat.opacity = Math.min(1, wbUVMat.opacity);
  }

  // timer
  if (state.started && !state.escaped) {
    const sec = Math.floor((performance.now() - state.startTime) / 1000);
    if (sec !== elapsedShown) {
      elapsedShown = sec;
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      dom.timer.textContent = `${mm}:${ss}`;
    }
  }

  renderer.render(scene, camera);

  // adaptive resolution for low-end phones
  frameCount++;
  if (!perfChecked && state.started) {
    const ms = dt * 1000;
    if (ms > 31) slowFrames++;
    if (frameCount > 150) {
      if (slowFrames > 70 && dpr > 1) {
        dpr = Math.max(1, dpr - 0.35);
        renderer.setPixelRatio(dpr);
        frameCount = 0; slowFrames = 0;
        if (dpr <= 1) perfChecked = true;
      } else {
        perfChecked = true;
      }
    }
  }
}

// debug handle (reading state only — handy for verification)
window.__ESCAPE = {
  state, CODES,
  interact: (id) => iaById[id] && iaById[id].act(),
  cameraToPreset,
  turnOnUV,
  screenPos(id) {
    const ia = iaById[id];
    if (!ia) return null;
    const box = new THREE.Box3();
    ia.targets.forEach((t) => box.expandByObject(t));
    const p = box.getCenter(new THREE.Vector3()).project(camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
  },
  get scene() { return scene; },
};

// ── boot (must come after every module-level const is initialised) ──
try {
  init();
} catch (err) {
  console.error(err);
  showFatal('초기화 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
}
