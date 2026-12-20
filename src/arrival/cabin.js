// The cabin of the landing craft LM-03: a round crew deck. The ten seats
// stand in a ring with their backs to the centre, each facing its own big
// window. The deck is a ten-sided room (one flat wall panel per seat, so
// every window is a flat pane): white panels, dark window frames, a low
// console under each window with the seat screen and a small status
// screen, a status strip above each window, a sloping ceiling with a ring
// of lamps, and in the middle the column with the ladder and the hatch to
// the upper deck.
//
// The room is built around the viewer's own place ("slot 0"): its origin
// is the floor under the viewer's head, facing -z, and the centre of the
// ring is at (0, 0, R) with R = ARRIVAL.ringRadius. Slot k is slot 0 turned
// about the centre by -k * 36 degrees (see slotMatrix).
//
// Everything is merged into one geometry with baked vertex colours (one draw
// call); the screens share one canvas texture (one more draw call, see
// display.js); the seats are one mesh per seat material.

import * as THREE from 'three';
import { ARRIVAL, SEATS } from '../config.js';
import { MeshBuilder, makeLight, compose } from '../util/mesh.js';

const SLOTS = SEATS.count;
const STEP = (Math.PI * 2) / SLOTS;
const HALF = STEP / 2;

// Inner dimensions of the deck (metres). Distances "from the eyes" are
// measured from slot 0's head point (0, *, 0).
export const CABIN = {
  get R() { return ARRIVAL.ringRadius; },
  wallOut: 0.85,        // from the head point to the window wall
  wallTop: 2.12,        // where the wall meets the sloping ceiling
  ceiling: 2.5,
  ceilingApothem: 1.5,  // where the slope ends and the flat ceiling begins
  column: 0.34,         // radius of the central column
  window: { bottom: 0.5, top: 1.86, width: 1.4, radius: 0.24 },
  console: { depth: 0.24, top: 0.36 },
  strip: { y: 1.99, w: 0.72, h: 0.12 },
  // The screens on the console (slot frame). The seat screen itself is drawn
  // by main.js at (0, 0.6, -0.545), tilted back 0.3 rad, 0.34 x 0.17 m.
  seatScreen: { x: 0, y: 0.6, z: -0.545, tilt: -0.3, w: 0.34, h: 0.17 },
  status: { x: -0.385, y: 0.6, z: -0.565, tilt: -0.3, yaw: 0.32, w: 0.32, h: 0.16 },
};

const COL = {
  wall: '#ebe8e1',
  wallShade: '#d6d2c9',
  seam: '#a9a69f',
  kick: '#4b5058',
  floor: '#353a41',
  runner: '#4a5059',
  trim: '#aab1b9',
  frame: '#2c3137',
  gold: '#d4a64a',
  metal: '#8f969e',
  column: '#c9ccd0',
  dark: '#24282e',
  screenOff: '#0b1822',
  led: '#8fe6ff',
  lamp: '#fff4dc',
};

// Apothem (centre to the middle of a wall panel) and half-width of a panel.
function wallApothem() { return CABIN.R + CABIN.wallOut; }
function panelHalf(apothem) { return apothem * Math.tan(HALF); }

// Slot k's frame in arrival space (k = 0 is the viewer's place).
export function slotMatrix(k, out = new THREE.Matrix4()) {
  const R = CABIN.R;
  const r = new THREE.Matrix4().makeRotationY(-k * STEP);
  out.makeTranslation(0, 0, R).multiply(r);
  return out.multiply(new THREE.Matrix4().makeTranslation(0, 0, -R));
}

// A closed path through the points with rounded corners (radius r).
function roundedPath(path, pts, r) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const a = new THREE.Vector2().subVectors(p0, p1), b = new THREE.Vector2().subVectors(p2, p1);
    const rr = Math.min(r, a.length() * 0.45, b.length() * 0.45);
    const s = p1.clone().addScaledVector(a.normalize(), rr);
    const e = p1.clone().addScaledVector(b.normalize(), rr);
    if (i === 0) path.moveTo(s.x, s.y); else path.lineTo(s.x, s.y);
    path.quadraticCurveTo(p1.x, p1.y, e.x, e.y);
  }
  path.closePath();
  return path;
}
const V2 = (x, y) => new THREE.Vector2(x, y);
function roundRect(path, x0, y0, x1, y1, r) {
  return roundedPath(path, [V2(x0, y0), V2(x1, y0), V2(x1, y1), V2(x0, y1)], r);
}

// Matrix that maps shape (u, v, extrusion) to (x, y, z) via axes.
function basis(ax, ay, az, origin) {
  return new THREE.Matrix4().makeBasis(ax, ay, az).setPosition(origin);
}

// Adds one slot's share of the room to the builder, in the slot frame, then
// transformed by `m` (slot frame -> arrival space).
function addSlot(mb, k, m) {
  const C = CABIN, R = C.R, W = C.window;
  const A = wallApothem(), hw = panelHalf(A), D = C.wallOut;
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), nZ = new THREE.Vector3(0, 0, -1);
  const P = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const centre = new THREE.Vector3(0, 1.2, R);
  // A quad turned so it faces the inside of the room (towards `towards`).
  const quadIn = (a, b, c, d, col, shade = true, towards = centre) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const mid = a.clone().add(c).multiplyScalar(0.5);
    const tw = towards.clone().applyMatrix4(m);
    if (n.dot(tw.sub(mid)) >= 0) mb.quad(a, b, c, d, col, shade);
    else mb.quad(a, d, c, b, col, shade);
  };
  const box = (w, h, d, x, y, z, col, rot = null, shade = true) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    mb.geometry(geo, m.clone().multiply(compose(x, y, z, rot)), col, shade);
    geo.dispose();
  };
  const geo = (g, local, col, shade = true) => {
    mb.geometry(g, m.clone().multiply(local), col, shade);
    g.dispose();
  };
  const x0 = -W.width / 2, x1 = W.width / 2;

  // --- Wall panel with the window (shape in (x, y), extruded outwards) ----
  {
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0); shape.lineTo(hw, 0); shape.lineTo(hw, C.wallTop); shape.lineTo(-hw, C.wallTop); shape.closePath();
    shape.holes.push(roundRect(new THREE.Path(), x0, W.bottom, x1, W.top, W.radius));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false, curveSegments: 6 });
    geo(g, basis(X, Y, nZ, new THREE.Vector3(0, 0, -D)), (c, n) => (Math.abs(n.z) > 0.9 ? COL.wall : COL.wallShade));
    // Dark frame around the window, standing a little into the room.
    const f = 0.075;
    const ring = roundRect(new THREE.Shape(), x0 - f, W.bottom - f, x1 + f, W.top + f, W.radius + f);
    ring.holes.push(roundRect(new THREE.Path(), x0, W.bottom, x1, W.top, W.radius));
    const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.035, bevelEnabled: false, curveSegments: 6 });
    geo(rg, basis(X, Y, nZ, new THREE.Vector3(0, 0, -D + 0.035)), COL.frame);
    // thin light trim around the frame
    const t2 = roundRect(new THREE.Shape(), x0 - f - 0.022, W.bottom - f - 0.022, x1 + f + 0.022, W.top + f + 0.022, W.radius + f + 0.022);
    t2.holes.push(roundRect(new THREE.Path(), x0 - f, W.bottom - f, x1 + f, W.top + f, W.radius + f));
    const tg = new THREE.ExtrudeGeometry(t2, { depth: 0.012, bevelEnabled: false, curveSegments: 6 });
    geo(tg, basis(X, Y, nZ, new THREE.Vector3(0, 0, -D + 0.012)), COL.trim);
  }
  const zi = -D + 0.004; // just in front of the wall
  // Kick panel and seams.
  box(hw * 2, 0.26, 0.012, 0, 0.13, zi, COL.kick);
  box(hw * 2, 0.012, 0.012, 0, 0.275, zi, COL.seam, null, false);
  box(hw * 2, 0.012, 0.012, 0, C.wallTop - 0.03, zi, COL.seam, null, false);
  for (const sx of [-1, 1]) {
    // vertical seams on the pillars, and a vent grille on the left one
    box(0.012, W.top - 0.3, 0.012, sx * (hw - 0.05), (W.top + 0.3) / 2 + 0.03, zi, COL.seam, null, false);
  }
  for (let i = 0; i < 5; i++) box(0.14, 0.014, 0.012, -(hw + x1 + 0.075) / 2 - 0.02, 0.62 + i * 0.035, zi, COL.seam, null, false);
  // gold grab handle on the right pillar
  {
    const hx = (hw + x1 + 0.075) / 2 + 0.01;
    const bar = new THREE.CylinderGeometry(0.016, 0.016, 0.62, 8);
    geo(bar, compose(hx, 1.25, zi + 0.075), COL.gold);
    for (const y of [0.97, 1.53]) box(0.03, 0.03, 0.08, hx, y, zi + 0.04, COL.metal);
  }
  // corner post where this panel meets the next (at +hw)
  box(0.07, C.wallTop, 0.05, hw, C.wallTop / 2, -D + 0.02, COL.trim, [0, -HALF, 0]);
  // small lamps: green "seat ready" under the window, label plate
  box(0.05, 0.02, 0.01, 0.62, 0.43, zi, '#7cff9e', null, false);
  box(0.16, 0.035, 0.01, -0.58, 0.43, zi, COL.gold);

  // --- Status strip above the window (housing; the screen is display.js) --
  {
    const S = C.strip;
    box(S.w + 0.05, S.h + 0.045, 0.03, 0, S.y, zi + 0.015, COL.frame);
  }

  // --- Sloping ceiling with a warm cove light ---------------------------
  {
    const A2 = C.ceilingApothem, hw2 = panelHalf(A2), D2 = A2 - R;
    const a = P(-hw, C.wallTop, -D), b = P(hw, C.wallTop, -D);
    const c = P(hw2, C.ceiling, -D2), d = P(-hw2, C.ceiling, -D2);
    quadIn(a, b, c, d, COL.wall);
    // cove light strip a little up the slope
    const u0 = 0.06, u1 = 0.1;
    const L = (u, s) => {
      const y = C.wallTop + (C.ceiling - C.wallTop) * u;
      const z = -D + (D - D2) * u, h = hw + (hw2 - hw) * u;
      return P(s * (h - 0.05), y - 0.004, z + 0.004);
    };
    quadIn(L(u0, -1), L(u0, 1), L(u1, 1), L(u1, -1), COL.lamp, false);
    // --- flat ceiling ring from the slope to the column ---
    const Ac = C.column + 0.2, hwc = panelHalf(Ac), Dc = Ac - R;
    quadIn(P(-hw2, C.ceiling, -D2), P(hw2, C.ceiling, -D2), P(hwc, C.ceiling, -Dc), P(-hwc, C.ceiling, -Dc), COL.wallShade);
    // a lamp panel in each slot of the ceiling ring
    const lz0 = R - 1.32, lz1 = R - 0.82, lw0 = panelHalf(1.32) - 0.12, lw1 = panelHalf(0.82) - 0.09;
    quadIn(P(-lw0 - 0.03, C.ceiling - 0.006, lz0 - 0.03), P(lw0 + 0.03, C.ceiling - 0.006, lz0 - 0.03),
      P(lw1 + 0.03, C.ceiling - 0.006, lz1 + 0.03), P(-lw1 - 0.03, C.ceiling - 0.006, lz1 + 0.03), COL.trim);
    quadIn(P(-lw0, C.ceiling - 0.012, lz0), P(lw0, C.ceiling - 0.012, lz0),
      P(lw1, C.ceiling - 0.012, lz1), P(-lw1, C.ceiling - 0.012, lz1), COL.lamp, false);
  }

  // --- Floor: dark, with a lighter walkway round the column and LEDs ----
  {
    const y = 0;
    const ring = (a0, a1, col, h = 0) => {
      const w0 = panelHalf(a0), w1 = panelHalf(a1);
      quadIn(P(-w0, y + h, R - a0), P(w0, y + h, R - a0), P(w1, y + h, R - a1), P(-w1, y + h, R - a1), col, true, new THREE.Vector3(0, 2, 0));
    };
    ring(A, 1.25, COL.floor);
    ring(1.25, 1.15, COL.trim, 0.002);
    ring(1.15, C.column, COL.runner);
    for (const s of [-0.3, 0.3]) box(0.06, 0.012, 0.03, s, 0.006, R - 1.2, COL.led, [0, 0, 0], false);
    // floor plate under the seat
    box(0.5, 0.008, 0.5, 0, 0.004, -0.02, '#2c3036');
  }

  // --- Console under the window, with the two screens on short arms ------
  {
    const K = C.console, z1 = -D, z0 = -D + K.depth;
    const w = W.width / 2 + 0.02;
    box(w * 2, K.top, K.depth, 0, K.top / 2, (z0 + z1) / 2, COL.wall);
    box(w * 2, 0.07, 0.012, 0, 0.035, z0 + 0.006, COL.kick);
    // dark top
    box(w * 2, 0.02, K.depth + 0.02, 0, K.top + 0.01, (z0 + z1) / 2, COL.dark);
    box(w * 2, 0.022, 0.022, 0, K.top + 0.012, z0, COL.gold);
    // lit buttons along the top, either side
    const lamps = ['#5dff9a', '#ffc44d', '#58c8ff', '#ff6a5a', '#ffffff'];
    let n = k * 3;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        for (let row = 0; row < 2; row++) {
          const x = sx * (0.36 + i * 0.075);
          const lit = (i + row * 2 + (sx > 0 ? 1 : 0) + k) % 3 !== 0;
          box(0.045, 0.012, 0.04, x, K.top + 0.026, z0 - 0.06 - row * 0.07, lit ? lamps[n++ % lamps.length] : '#3b4048', null, !lit);
        }
      }
    }
    // the screens' back plates and arms
    const S = C.seatScreen, T = C.status;
    box(S.w + 0.03, S.h + 0.03, 0.02, S.x, S.y, S.z - 0.013, COL.frame, [S.tilt, 0, 0]);
    box(T.w + 0.03, T.h + 0.03, 0.02, T.x, T.y, T.z - 0.013, COL.frame, [T.tilt, T.yaw, 0]);
    for (const [x, z] of [[S.x, S.z], [T.x, T.z]]) {
      const a = new THREE.Vector3(x, K.top + 0.02, z0 - 0.05), b = new THREE.Vector3(x, 0.55, z - 0.04);
      const len = a.distanceTo(b);
      const arm = new THREE.CylinderGeometry(0.018, 0.022, len, 8);
      arm.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      arm.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      geo(arm, new THREE.Matrix4(), COL.metal);
    }
    // The other passengers' seat screens (main.js draws only your own):
    // a dim screen with a few lit lines.
    if (k !== 0) {
      const face = (x, y, w, h, col) => box(w, h, 0.004, S.x + x, S.y + y, S.z - 0.001, col, [S.tilt, 0, 0], false);
      face(0, 0, S.w, S.h, COL.screenOff);
      face(-0.06, 0.045, 0.16, 0.018, '#5fb7e0');
      face(-0.04, 0.005, 0.2, 0.012, '#2f6b88');
      face(-0.07, -0.025, 0.14, 0.012, '#2f6b88');
      face(0.11, -0.045, 0.06, 0.03, '#3fa56a');
    }
  }
}

// The central column: a tube from floor to ceiling with the ladder up to
// the hatch of the upper deck, cables, handles and a soft light ring.
function addColumn(mb) {
  const C = CABIN, R = C.R, r = C.column;
  const at = (x, y, z, rot) => compose(x, y, z + R, rot);
  const add = (g, m, col, shade = true) => { mb.geometry(g, m, col, shade); g.dispose(); };
  add(new THREE.CylinderGeometry(r, r, C.ceiling, 20, 1, true), at(0, C.ceiling / 2, 0), COL.column);
  // base and collar rings
  add(new THREE.CylinderGeometry(r + 0.06, r + 0.08, 0.12, 20), at(0, 0.06, 0), COL.kick);
  add(new THREE.CylinderGeometry(r + 0.035, r + 0.035, 0.05, 20, 1, true), at(0, 0.9, 0), COL.gold);
  // soft light ring
  add(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.09, 20, 1, true), at(0, 1.62, 0), '#ffe9c2', false);
  add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.02, 20, 1, true), at(0, 1.565, 0), COL.trim);
  add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.02, 20, 1, true), at(0, 1.675, 0), COL.trim);
  // hatch ring in the ceiling around the column
  add(new THREE.RingGeometry(r + 0.02, r + 0.2, 20), at(0, C.ceiling - 0.004, 0, [Math.PI / 2, 0, 0]), COL.dark);
  add(new THREE.RingGeometry(r + 0.2, r + 0.25, 20), at(0, C.ceiling - 0.006, 0, [Math.PI / 2, 0, 0]), COL.gold);
  // vertical light/cable channels on the column
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const x = Math.sin(a) * (r + 0.015), z = Math.cos(a) * (r + 0.015);
    add(new THREE.BoxGeometry(0.03, 1.3, 0.012), at(x, 0.85 + 0.65 + 0.05, z, [0, a, 0]), i % 2 ? COL.led : COL.dark, i % 2 === 0);
  }
  // cables running up the column
  for (const [a, rr] of [[2.2, 0.025], [2.32, 0.018], [4.1, 0.022]]) {
    const x = Math.sin(a) * (r + 0.03), z = Math.cos(a) * (r + 0.03);
    add(new THREE.CylinderGeometry(rr, rr, C.ceiling, 6), at(x, C.ceiling / 2, z), a > 3 ? '#c4553a' : '#3d4652');
  }
  // the ladder on the side facing slot 0 (-z)
  const lz = -(r + 0.11);
  for (const x of [-0.19, 0.19]) {
    add(new THREE.BoxGeometry(0.035, C.ceiling - 0.1, 0.035), at(x, (C.ceiling - 0.1) / 2 + 0.05, lz), COL.metal);
    for (const y of [0.6, 1.5, 2.25]) add(new THREE.BoxGeometry(0.03, 0.03, 0.1), at(x, y, lz + 0.06), COL.metal);
  }
  for (let y = 0.32; y < C.ceiling - 0.1; y += 0.3) {
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 8), at(0, y, lz, [0, 0, Math.PI / 2]), COL.gold);
  }
  // hand wheel of the hatch above the ladder (in the ceiling ring)
  add(new THREE.TorusGeometry(0.1, 0.014, 6, 16), at(0, C.ceiling - 0.05, -(r + 0.13), [Math.PI / 2, 0, 0]), COL.metal);
}

export function buildCabin() {
  const light = makeLight({ dir: new THREE.Vector3(0.25, 1, 0.35), diffuse: 0.32, sky: 0.86, ground: 0.6 });
  const mb = new MeshBuilder(light);
  const m = new THREE.Matrix4();
  for (let k = 0; k < SLOTS; k++) addSlot(mb, k, slotMatrix(k, m));
  addColumn(mb);
  const geometry = mb.build();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'lander-cabin';
  mesh.matrixAutoUpdate = false;
  return { mesh, material, triangles: mb.triangleCount };
}

// Ten copies of one seat around the ring: one mesh per seat material.
// `seat` is buildSeat() from bus.js (floor at y = 0, centred under the
// cushion, facing -z).
export function buildSeatRing(seat) {
  const group = new THREE.Group();
  group.name = 'lander-seats';
  const place = new THREE.Matrix4().makeTranslation(0, 0, -SEATS.headOffsetZ);
  const m = new THREE.Matrix4();
  seat.updateMatrixWorld(true);
  seat.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const own = o.matrixWorld.clone().premultiply(new THREE.Matrix4().copy(seat.matrixWorld).invert());
    const names = Object.keys(src.attributes);
    const n = src.attributes.position.count;
    const out = new THREE.BufferGeometry();
    for (const name of names) {
      const a = src.attributes[name];
      out.setAttribute(name, new THREE.BufferAttribute(new a.array.constructor(n * a.itemSize * SLOTS), a.itemSize));
    }
    for (let k = 0; k < SLOTS; k++) {
      const g = src.clone();
      g.applyMatrix4(slotMatrix(k, m).multiply(place).multiply(own));
      for (const name of names) out.attributes[name].array.set(g.attributes[name].array, k * n * g.attributes[name].itemSize);
      g.dispose();
    }
    out.computeBoundingSphere();
    const mesh = new THREE.Mesh(out, o.material);
    mesh.name = `lander-seats-${o.material.name || 'part'}`;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  });
  return group;
}

// Places of the screens in arrival space (centre, size, rotation): the
// status screen on each console and the strip above each window.
export function screenLayout() {
  const C = CABIN, T = C.status, S = C.strip;
  const out = { console: [], strip: [] };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let k = 0; k < SLOTS; k++) {
    slotMatrix(k, m);
    q.setFromRotationMatrix(m);
    const tq = new THREE.Quaternion().setFromEuler(new THREE.Euler(T.tilt, T.yaw, 0));
    out.console.push({
      pos: new THREE.Vector3(T.x, T.y, T.z).applyMatrix4(m),
      quat: q.clone().multiply(tq), w: T.w, h: T.h,
    });
    out.strip.push({
      pos: new THREE.Vector3(0, S.y, -C.wallOut + 0.034).applyMatrix4(m),
      quat: q.clone(), w: S.w, h: S.h,
    });
  }
  return out;
}

// Patches of sunlight that fall through the windows facing the Sun onto the
// floor and the walls on the other side (no real-time light: the window
// shapes are projected along the sunlight once, at build time). `sun`
// points towards the Sun in arrival space. One mesh, faded with its
// material's opacity.
export function buildSunPatches(sun) {
  const C = CABIN, W = C.window, R = C.R;
  const A = wallApothem(), hw = panelHalf(A);
  const d = sun.clone().normalize().negate(); // direction the light travels
  const centre = new THREE.Vector3(0, 0, R);
  const pos = [];
  const clip = (poly, keep) => {               // Sutherland-Hodgman, one plane
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ka = keep(a), kb = keep(b);
      if (ka >= 0) out.push(a);
      if ((ka >= 0) !== (kb >= 0)) out.push(a.clone().lerp(b, ka / (ka - kb)));
    }
    return out;
  };
  const emit = (poly, to2d) => {
    if (poly.length < 3) return;
    const tris = THREE.ShapeUtils.triangulateShape(poly.map(to2d), []);
    for (const t of tris) for (const k of t) pos.push(poly[k].x, poly[k].y, poly[k].z);
  };
  // Outward normal and tangent of each wall panel.
  const normal = (k) => new THREE.Vector3(Math.sin(k * STEP), 0, -Math.cos(k * STEP));
  const tangent = (k) => new THREE.Vector3(Math.cos(k * STEP), 0, Math.sin(k * STEP));
  const rel = (p) => p.clone().sub(centre).setY(0);
  const m = new THREE.Matrix4();
  for (let i = 0; i < SLOTS; i++) {
    if (normal(i).dot(sun) < 0.05) continue;    // this window faces away
    slotMatrix(i, m);
    const path = roundRect(new THREE.Path(), -W.width / 2, W.bottom, W.width / 2, W.top, W.radius);
    const pts = path.getPoints(4).map((p) => new THREE.Vector3(p.x, p.y, -C.wallOut).applyMatrix4(m));
    // onto the floor, clipped to the inside of the room
    let floor = pts.map((p) => p.clone().addScaledVector(d, (0.012 - p.y) / d.y));
    for (let j = 0; j < SLOTS; j++) floor = clip(floor, (p) => (A - 0.01) - rel(p).dot(normal(j)));
    floor = clip(floor, (p) => rel(p).length() - C.column - 0.05);
    emit(floor, (p) => new THREE.Vector2(p.x, p.z));
    // onto the wall panels the light reaches, around their windows
    for (let j = 0; j < SLOTS; j++) {
      const n = normal(j), t = tangent(j), dn = d.dot(n);
      if (j === i || dn <= 0.02) continue;
      const Aj = A - 0.012;
      let wall = pts.map((p) => p.clone().addScaledVector(d, (Aj - rel(p).dot(n)) / dn));
      const u = (p) => rel(p).dot(t);
      wall = clip(wall, (p) => p.y - 0.01);
      wall = clip(wall, (p) => C.wallTop - p.y);
      wall = clip(wall, (p) => hw - u(p));
      wall = clip(wall, (p) => u(p) + hw);
      // leave out the window opening of that panel (pieces around it)
      const x0 = -W.width / 2 - 0.075, x1 = W.width / 2 + 0.075;
      const to2d = (p) => new THREE.Vector2(u(p), p.y);
      emit(clip(wall, (p) => x0 - u(p)), to2d);
      emit(clip(wall, (p) => u(p) - x1), to2d);
      const mid = clip(clip(wall, (p) => u(p) - x0), (p) => x1 - u(p));
      emit(clip(mid, (p) => (W.bottom - 0.075) - p.y), to2d);
      emit(clip(mid, (p) => p.y - (W.top + 0.075)), to2d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const material = new THREE.MeshBasicMaterial({
    color: '#ffc98a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'sun-patches';
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 5;
  return { mesh, material };
}
