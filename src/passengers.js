// Draws the other passengers from a plain data list: a suit with body, arms
// and legs (src/suits/), helmet with visor and two gloves per passenger
// (helmet and gloves from Claude Design, see suit.js). The body is placed
// from the head and hand poses: the torso reaches from the seat up to the
// helmet, and each arm bends from the shoulder to the glove.
// The list comes from the simulation now (simulated.js) and from the
// network later. Rendering never decides anything itself.
//
// Passenger data (all poses in *seat space*: origin on the floor under the
// passenger's head, -z forward, the same as that passenger's XR space):
// {
//   seat: 1..10,
//   head: { position: [x, y, z], quaternion: [x, y, z, w] },
//   hands: [left, right]  // each { position, quaternion, pose: 'rest' | 'point' } or null
// }

import * as THREE from 'three';
import { SEATS, SUIT } from './config.js';
import { seatInfo, seatOrigin } from './bus.js';
import { helmetParts, bakedGlove } from './suit.js';
import { SUITS } from './suits/index.js';

// The suit style: ?suit=<id> in the address, else SUIT.style.
function suitModule() {
  const wanted = new URLSearchParams(globalThis.location ? globalThis.location.search : '').get('suit');
  return SUITS[wanted] || SUITS[SUIT.style] || SUITS.basic;
}

const MAX = SEATS.count;

// Every seat where it is in the bus, facing forward.
const _v = new THREE.Vector3();
function defaultPlace(seat, matrix) {
  seatOrigin(seat, _v);
  return matrix.makeTranslation(_v.x, _v.y, _v.z);
}

// --- Renderer ------------------------------------------------------------------

// Passengers further away than this (metres from your seat) are drawn with
// less detail; you cannot see the difference at that distance.
const FAR = 2.0;
const DETAIL = { near: 0.5, far: 0.3 };

// One set of instanced meshes (helmet parts and gloves) at a detail level.
function makeSet(detail, materials) {
  const helmet = helmetParts(detail);
  const set = {
    body: new THREE.InstancedMesh(helmet.body, materials.plain, MAX),
    visor: new THREE.InstancedMesh(helmet.visor, new THREE.MeshBasicMaterial({ map: helmet.visorMap }), MAX),
    stripes: new THREE.InstancedMesh(helmet.stripe, materials.tinted, MAX),
    signMaterial: new THREE.MeshBasicMaterial({ map: helmet.signMap, toneMapped: false }),
    gloves: {},
    n: 0,
    counts: { rest: { '-1': 0, 1: 0 }, point: { '-1': 0, 1: 0 } },
  };
  for (let i = 0; i < MAX; i++) set.stripes.setColorAt(i, new THREE.Color('#ffffff'));
  // Seat number decals: one small mesh per seat number.
  set.signs = helmet.signs.map((geo) => {
    const m = new THREE.Mesh(geo, set.signMaterial);
    m.matrixAutoUpdate = false;
    m.visible = false;
    m.frustumCulled = false;
    return m;
  });
  for (const pose of ['rest', 'point']) {
    for (const side of [-1, 1]) set.gloves[pose + side] = new THREE.InstancedMesh(bakedGlove(side, pose, detail), materials.plain, MAX);
  }
  // The suit: one plain and one seat-coloured mesh per part. Arms have two
  // instances per passenger.
  const suit = suitModule().buildSuit(THREE, { detail });
  set.suit = { shoulder: suit.shoulder, upperArmLength: suit.upperArmLength, forearmLength: suit.forearmLength, parts: {} };
  const suitMeshes = [];
  for (const part of ['legs', 'torso', 'upperArm', 'forearm']) {
    const n = part === 'upperArm' || part === 'forearm' ? 2 * MAX : MAX;
    const meshes = [];
    for (const kind of ['plain', 'accent']) {
      const geo = suit[part] && suit[part][kind];
      if (!geo) continue;
      const mesh = new THREE.InstancedMesh(geo, materials.plain, n);
      mesh.name = `suit-${part}-${kind}`;
      if (kind === 'accent') for (let i = 0; i < n; i++) mesh.setColorAt(i, new THREE.Color('#ffffff'));
      meshes.push({ mesh, accent: kind === 'accent' });
      suitMeshes.push(mesh);
    }
    set.suit.parts[part] = meshes;
  }
  set.meshes = [set.body, set.visor, set.stripes, ...Object.values(set.gloves), ...suitMeshes];
  for (const m of set.meshes) {
    m.count = 0;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  return set;
}

export class PassengerView {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'passengers';
    const materials = {
      plain: new THREE.MeshLambertMaterial({ vertexColors: true }),
      tinted: new THREE.MeshLambertMaterial({ color: '#ffffff' }),
    };
    this.sets = { near: makeSet(DETAIL.near, materials), far: makeSet(DETAIL.far, materials) };
    for (const set of Object.values(this.sets)) this.group.add(...set.meshes, ...set.signs);
    this.seatColors = SEATS.colors.map((c) => new THREE.Color(c));
    this._origin = new THREE.Vector3();
    this._own = new THREE.Vector3();
    // Seat space -> bus space for the passenger being drawn (where its seat
    // is and which way it faces), and its rotation.
    this._seat = new THREE.Matrix4();
    this._seatQ = new THREE.Quaternion();
    this._ownM = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3(1, 1, 1);
    this._m = new THREE.Matrix4();
    // Work vectors for the body.
    this._hp = new THREE.Vector3();
    this._hq = new THREE.Quaternion();
    this._neck = new THREE.Vector3();
    this._pelvis = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._ax = new THREE.Vector3();
    this._ay = new THREE.Vector3();
    this._az = new THREE.Vector3();
    this._torso = new THREE.Matrix4();
    this._sh = new THREE.Vector3();
    this._wr = new THREE.Vector3();
    this._el = new THREE.Vector3();
    this._u = new THREE.Vector3();
    this._pole = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this._out = new THREE.Vector3();
    this._down = new THREE.Vector3();
  }

  // passengers: array of passenger data (see top of file).
  // ownSeat: this user's seat, never drawn.
  // place(seat, matrix): optional, sets the seat-space -> bus matrix of a
  // seat (used in the landing craft, where the seats stand in a ring).
  // Without it every seat is where it is in the bus.
  update(passengers, ownSeat, place = null) {
    const seatMatrix = place || defaultPlace;
    for (const set of Object.values(this.sets)) {
      set.n = 0;
      set.arms = 0;
      set.counts.rest[-1] = set.counts.rest[1] = set.counts.point[-1] = set.counts.point[1] = 0;
      for (const sign of set.signs) sign.visible = false;
    }
    seatMatrix(ownSeat, this._ownM);
    this._own.setFromMatrixPosition(this._ownM);
    for (const p of passengers) {
      if (!p || p.seat === ownSeat || p.seat < 1 || p.seat > MAX) continue;
      seatMatrix(p.seat, this._seat);
      this._origin.setFromMatrixPosition(this._seat);
      // The armrest is towards the aisle; in the landing craft all seats are
      // copies of seat 1, with the armrest on the right.
      this._armrest = -Math.sign(seatInfo(place ? 1 : p.seat).x);
      this._seatQ.setFromRotationMatrix(this._seat);
      const set = this._origin.distanceTo(this._own) > FAR ? this.sets.far : this.sets.near;
      const head = p.head;
      if (head) {
        const n = set.n++;
        this._place(head.position, head.quaternion);
        set.body.setMatrixAt(n, this._m);
        set.visor.setMatrixAt(n, this._m);
        set.stripes.setMatrixAt(n, this._m);
        set.stripes.setColorAt(n, this.seatColors[p.seat - 1]);
        const sign = set.signs[p.seat - 1];
        sign.matrix.copy(this._m);
        sign.visible = true;
        this._body(set, n, p);
      }
      const hands = p.hands || [];
      for (let i = 0; i < 2; i++) {
        const h = hands[i];
        if (!h) continue;
        const side = i === 0 ? -1 : 1;
        const pose = h.pose === 'point' ? 'point' : 'rest';
        const k = set.counts[pose][side]++;
        this._place(h.position, h.quaternion);
        set.gloves[pose + side].setMatrixAt(k, this._m);
      }
    }
    for (const set of Object.values(this.sets)) {
      set.body.count = set.visor.count = set.stripes.count = set.n;
      for (const [part, meshes] of Object.entries(set.suit.parts)) {
        for (const { mesh } of meshes) mesh.count = part === 'upperArm' || part === 'forearm' ? set.arms : set.n;
      }
      for (const pose of ['rest', 'point']) {
        for (const side of [-1, 1]) set.gloves[pose + side].count = set.counts[pose][side];
      }
      for (const m of set.meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  }

  // Legs, torso and arms of passenger number n (in this set) on its seat.
  _body(set, n, p) {
    const parts = set.suit.parts;
    const colour = this.seatColors[p.seat - 1];
    const put = (meshes, i, matrix) => {
      for (const { mesh, accent } of meshes) {
        mesh.setMatrixAt(i, matrix);
        if (accent) mesh.setColorAt(i, colour);
      }
    };

    // Legs: fixed on the seat.
    this._m.copy(this._seat);
    put(parts.legs, n, this._m);

    // Torso: from the pelvis up to the helmet's neck ring, turned with part
    // of the head's turn.
    const hp = this._hp.fromArray(p.head.position);
    const hq = this._hq.fromArray(p.head.quaternion);
    const neck = this._neck.set(0, -0.12, 0.07).applyQuaternion(hq).add(hp);
    const pelvis = this._pelvis.fromArray(SUIT.pelvis);
    const fwd = this._fwd.set(0, 0, -1).applyQuaternion(hq);
    const yaw = Math.atan2(-fwd.x, -fwd.z) * SUIT.torsoYaw;
    const ay = this._ay.copy(neck).sub(pelvis);
    const stretch = Math.min(1.3, Math.max(0.75, ay.length() / SUIT.torsoLength));
    ay.normalize();
    // Back of the torso (+z) points away from where it faces, kept square to the spine.
    const az = this._az.set(Math.sin(yaw), 0, Math.cos(yaw));
    az.addScaledVector(ay, -az.dot(ay)).normalize();
    const ax = this._ax.crossVectors(ay, az);
    const T = this._torso.makeBasis(ax, ay.multiplyScalar(stretch), az).setPosition(pelvis);
    T.premultiply(this._m); // seat space -> bus
    put(parts.torso, n, T);
    ay.normalize();

    // Arms: two segments from the shoulder to the wrist, the elbow bent
    // outwards and down.
    const a = set.suit.upperArmLength, b = set.suit.forearmLength;
    const hands = p.hands || [];
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const S = this._sh.set(side * set.suit.shoulder[0], set.suit.shoulder[1], set.suit.shoulder[2]).applyMatrix4(T);
      const h = hands[i];
      // A hand that is not tracked rests on the thigh.
      const W = (h ? this._wr.fromArray(h.position) : this._wr.set(side * 0.13, 0.57, -0.22)).applyMatrix4(this._seat);
      const u = this._u.copy(W).sub(S);
      let d = u.length();
      u.normalize();
      // Elbows point outwards, down and a bit back.
      const pole = this._pole.set(side * 0.55, -1, 0.35).applyQuaternion(this._seatQ);
      pole.addScaledVector(u, -pole.dot(u)).normalize();
      const E = this._el;
      if (d >= a + b) {
        E.copy(S).addScaledVector(u, (d * a) / (a + b));
      } else {
        d = Math.max(d, Math.abs(a - b) + 0.02);
        const cos = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
        const r = a * Math.sqrt(1 - cos * cos);
        E.copy(S).addScaledVector(u, a * cos);
        if (side === this._armrest) this._raiseElbow(pole, u, side, E.y - this._seat.elements[13], r);
        E.addScaledVector(pole, r);
      }
      const k = set.arms++;
      this._segment(S, E, pole, a);
      put(parts.upperArm, k, this._m);
      this._segment(E, W, pole, b);
      put(parts.forearm, k, this._m);
    }
  }

  // Swing the elbow outwards and up around the line from shoulder to wrist
  // (direction u), just enough that it stays above the armrest. pole: the
  // direction from that line to the elbow, changed here. y: height of the
  // elbow's circle centre above the floor, r: its radius.
  _raiseElbow(pole, u, side, y, r) {
    // Level direction across the arm, pointing away from the body.
    const out = this._out.set(-u.z, 0, u.x);
    if (out.lengthSq() < 1e-6) return;
    out.normalize();
    if (out.dot(this._tmp.set(side, 0, 0).applyQuaternion(this._seatQ)) < 0) out.negate();
    const down = this._down.crossVectors(u, out);
    if (down.y > 0) down.negate();
    const most = (y - SUIT.elbowMinHeight) / Math.max(1e-4, -down.y * r);
    const c = Math.max(0, Math.min(pole.dot(down), most));
    pole.copy(down).multiplyScalar(c).addScaledVector(out, Math.sqrt(1 - c * c));
  }

  // this._m = a segment from `from` to `to` (bus space): arm space -z along
  // it, stretched from `length`, +y towards `up`.
  _segment(from, to, up, length) {
    const z = this._az.copy(from).sub(to);
    const len = z.length();
    z.normalize();
    const x = this._ax.crossVectors(up, z);
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
    x.normalize();
    const y = this._ay.crossVectors(z, x);
    this._m.makeBasis(x, y, z.multiplyScalar(len / length)).setPosition(from);
  }

  _place(position, quaternion) {
    this._p.set(position[0], position[1], position[2]).applyMatrix4(this._seat);
    this._q.set(quaternion[0], quaternion[1], quaternion[2], quaternion[3]).premultiply(this._seatQ);
    this._m.compose(this._p, this._q, this._s);
  }
}
