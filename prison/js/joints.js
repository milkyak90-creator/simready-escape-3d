import * as THREE from 'three';

// Drives the real SimReady physics-joint nodes that ship inside the .glb
// (KHR_physics_rigid_bodies extras → node.userData.joints).
export class JointController {
  constructor(root) {
    this.map = new Map(); // name → { node, def, basePos, baseQuat, axis, current, goal, speed }
    root.traverse((o) => {
      const js = o.userData && o.userData.joints;
      if (!Array.isArray(js)) return;
      for (const def of js) {
        if (!def || !def.name) continue;
        this.map.set(def.name, {
          node: o,
          def,
          basePos: o.position.clone(),
          baseQuat: o.quaternion.clone(),
          axis: new THREE.Vector3().fromArray(def.axis || [1, 0, 0]).normalize(),
          current: 0,
          goal: 0,
          speed: 5,
        });
      }
    });
    this._q = new THREE.Quaternion();
  }

  has(name) {
    return this.map.has(name);
  }

  // value: meters for prismatic, radians for revolute
  set(name, value, { instant = false, speed = 5 } = {}) {
    const j = this.map.get(name);
    if (!j) return;
    j.goal = value;
    j.speed = speed;
    if (instant) {
      j.current = value;
      this.apply(name);
    }
  }

  get(name) {
    const j = this.map.get(name);
    return j ? j.current : 0;
  }

  isSettled(name) {
    const j = this.map.get(name);
    return !j || Math.abs(j.goal - j.current) < 0.0005;
  }

  apply(name) {
    const j = this.map.get(name);
    if (!j) return;
    if (j.def.type === 'prismatic') {
      j.node.position.copy(j.basePos).addScaledVector(j.axis, j.current);
    } else if (j.def.type === 'revolute') {
      this._q.setFromAxisAngle(j.axis, j.current);
      j.node.quaternion.copy(j.baseQuat).multiply(this._q);
    }
  }

  resetAll() {
    for (const [name, j] of this.map) {
      j.current = 0;
      j.goal = 0;
      j.node.position.copy(j.basePos);
      j.node.quaternion.copy(j.baseQuat);
    }
  }

  update(dt) {
    for (const [name, j] of this.map) {
      const d = j.goal - j.current;
      if (Math.abs(d) < 0.0004) {
        if (d !== 0) {
          j.current = j.goal;
          this.apply(name);
        }
        continue;
      }
      const k = 1 - Math.exp(-j.speed * dt);
      j.current += d * k;
      this.apply(name);
    }
  }
}

// Generic easing tween runner (numbers + vectors).
export const Ease = {
  linear: (t) => t,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};

export class Tweens {
  constructor() {
    this.list = [];
  }
  add({ dur = 0.6, ease = Ease.inOutCubic, onUpdate, onDone, delay = 0 }) {
    const tw = { t: -delay, dur, ease, onUpdate, onDone, done: false };
    this.list.push(tw);
    return tw;
  }
  clear() {
    this.list.length = 0;
  }
  update(dt) {
    for (const tw of this.list) {
      if (tw.done) continue;
      tw.t += dt;
      if (tw.t < 0) continue;
      const k = Math.min(1, tw.t / tw.dur);
      if (tw.onUpdate) tw.onUpdate(tw.ease(k), k);
      if (k >= 1) {
        tw.done = true;
        if (tw.onDone) tw.onDone();
      }
    }
    if (this.list.some((t) => t.done)) this.list = this.list.filter((t) => !t.done);
  }
}
