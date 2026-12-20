// The cabin of the landing craft LM-03, around the bus seats: white panels
// with seams, big rounded windows along the sides, a wide panorama window in
// front above a low console, gold handrails, a light strip in the ceiling,
// floor guide lights and the round airlock hatch in the back wall.
//
// Everything is merged into one geometry with baked vertex colours (one draw
// call); the screens (console and the strip under the ceiling) share one
// canvas texture (one more draw call). Cabin-local coordinates: the floor is
// at y = 0, -z is forward, seats at x = +-0.75, rows at z = -2.2 ... 1.4.

import * as THREE from 'three';
import { MeshBuilder, makeLight, compose } from '../util/mesh.js';

// Inner dimensions of the cabin (metres).
export const CABIN = {
  halfWidth: 1.2,       // inner width 2.4 m
  wallTop: 1.75,        // where the side wall bends in towards the ceiling
  ceiling: 2.3,
  ceilingHalf: 0.85,
  front: -3.4,          // front wall (panorama window)
  back: 2.15,           // back wall (airlock)
  rows: [-2.2, -1.3, -0.4, 0.5, 1.4],
  window: { bottom: 0.8, top: 1.66, width: 0.62, radius: 0.2 },
  frontWindow: { bottom: 0.86, side: 1.06, shoulderY: 1.7, top: 2.16, topHalf: 0.74, radius: 0.16 },
  console: { back: -3.0, top: 0.62, frontTop: 0.84 },
  strip: { z: -2.93, y: 2.14, w: 0.96, h: 0.12 },
};

const COL = {
  wall: '#ebe8e1',
  wallShade: '#d9d5cc',
  seam: '#a9a69f',
  kick: '#4b5058',
  floor: '#353a41',
  runner: '#454b54',
  trim: '#aab1b9',
  frame: '#2c3137',
  gold: '#d4a64a',
  metal: '#8f969e',
  dark: '#24282e',
  led: '#8fe6ff',
  lamp: '#fff4dc',
  hatch: '#d8d4cb',
};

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

// The cabin cross-section (x, y), counter-clockwise.
function crossSection(inset = 0) {
  const C = CABIN;
  return [
    V2(-C.halfWidth + inset, inset), V2(C.halfWidth - inset, inset),
    V2(C.halfWidth - inset, C.wallTop), V2(C.ceilingHalf - inset * 0.6, C.ceiling - inset),
    V2(-C.ceilingHalf + inset * 0.6, C.ceiling - inset), V2(-C.halfWidth + inset, C.wallTop),
  ];
}

// The window positions along each side wall (z centres and widths).
function sideWindows() {
  const W = CABIN.window;
  return [
    { z: -2.98, w: 0.4 },
    ...CABIN.rows.map((z) => ({ z, w: W.width })),
  ];
}

// Matrix that maps shape (u, v, extrusion) to cabin (x, y, z) via axes.
function basis(ax, ay, az, origin) {
  return new THREE.Matrix4().makeBasis(ax, ay, az).setPosition(origin);
}

export function buildCabin() {
  const C = CABIN;
  const light = makeLight({ dir: new THREE.Vector3(0.25, 1, 0.35), diffuse: 0.32, sky: 0.86, ground: 0.6 });
  const mb = new MeshBuilder(light);
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const nX = X.clone().negate(), nZ = Z.clone().negate();
  const W = C.window;

  // --- Side walls with windows (shape in (z, y), extruded outwards) ------
  for (const side of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(C.front, 0); shape.lineTo(C.back, 0); shape.lineTo(C.back, C.wallTop); shape.lineTo(C.front, C.wallTop); shape.closePath();
    for (const w of sideWindows()) {
      shape.holes.push(roundRect(new THREE.Path(), w.z - w.w / 2, W.bottom, w.z + w.w / 2, W.top, W.radius));
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 6 });
    // shape x -> cabin z, shape y -> cabin y, extrusion -> outwards (side * x)
    const m = basis(Z, Y, side > 0 ? X : nX, new THREE.Vector3(side * C.halfWidth, 0, 0));
    mb.geometry(geo, m, (c, n) => (Math.abs(n.x) > 0.9 ? COL.wall : COL.wallShade));
    geo.dispose();

    // Trim rings around the windows (slightly inside the wall).
    for (const w of sideWindows()) {
      const ring = roundRect(new THREE.Shape(), w.z - w.w / 2 - 0.05, W.bottom - 0.05, w.z + w.w / 2 + 0.05, W.top + 0.05, W.radius + 0.05);
      ring.holes.push(roundRect(new THREE.Path(), w.z - w.w / 2, W.bottom, w.z + w.w / 2, W.top, W.radius));
      const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.025, bevelEnabled: false, curveSegments: 6 });
      const rm = basis(Z, Y, side > 0 ? X : nX, new THREE.Vector3(side * (C.halfWidth - 0.025), 0, 0));
      mb.geometry(rg, rm, COL.trim);
      rg.dispose();
    }

    const xi = side * (C.halfWidth - 0.004);
    // Kick panel and seams below the windows.
    mb.box(0.012, 0.3, C.back - C.front, xi, 0.15, (C.front + C.back) / 2, COL.kick);
    for (const y of [0.31, 0.68]) mb.box(0.012, 0.012, C.back - C.front, xi, y, (C.front + C.back) / 2, COL.seam, null, false);
    mb.box(0.012, 0.012, C.back - C.front, xi, 1.72, (C.front + C.back) / 2, COL.seam, null, false);
    const wins = sideWindows();
    for (let i = 0; i < wins.length; i++) {
      const z = i + 1 < wins.length ? (wins[i].z + wins[i + 1].z) / 2 : (wins[i].z + C.back) / 2;
      mb.box(0.012, 0.37, 0.012, xi, 0.495, z, COL.seam, null, false);
      // small gold label plate under each window
      if (i > 0) mb.box(0.01, 0.04, 0.12, side * (C.halfWidth - 0.008), 0.74, wins[i].z, COL.gold);
    }

    // Upper wall bending in to the ceiling, with a warm light strip.
    const a = new THREE.Vector3(side * C.halfWidth, C.wallTop, C.front);
    const b = new THREE.Vector3(side * C.ceilingHalf, C.ceiling, C.front);
    const bb = b.clone().setZ(C.back), ab = a.clone().setZ(C.back);
    if (side > 0) mb.quad(a, ab, bb, b, COL.wall); else mb.quad(a, b, bb, ab, COL.wall);
    const sx = side * (C.halfWidth - 0.16), sy = C.wallTop + 0.24;
    mb.box(0.012, 0.05, C.back - C.front - 0.4, sx - side * 0.006, sy, (C.front + C.back) / 2, COL.lamp, [0, 0, side * 0.57], false);

    // Gold handrail with brackets.
    const rail = new THREE.CylinderGeometry(0.018, 0.018, C.back - C.front - 0.6, 8);
    mb.geometry(rail, compose(side * 0.93, 2.06, (C.front + C.back) / 2, [Math.PI / 2, 0, 0]), COL.gold);
    rail.dispose();
    for (let z = C.front + 0.5; z < C.back - 0.2; z += 1.1) {
      mb.box(0.02, 0.09, 0.02, side * 0.93, 2.13, z, COL.metal);
    }
  }

  // --- Ceiling ----------------------------------------------------------
  {
    const y = C.ceiling, h = C.ceilingHalf;
    mb.quad(new THREE.Vector3(-h, y, C.front), new THREE.Vector3(h, y, C.front), new THREE.Vector3(h, y, C.back), new THREE.Vector3(-h, y, C.back), COL.wall);
    // light panels along the aisle
    for (let z = C.front + 0.55; z < C.back - 0.3; z += 0.9) {
      mb.box(0.36, 0.02, 0.62, 0, y - 0.01, z + 0.33, COL.trim);
      mb.box(0.3, 0.02, 0.56, 0, y - 0.015, z + 0.33, COL.lamp, null, false);
    }
    for (const x of [-0.5, 0.5]) mb.box(0.012, 0.012, C.back - C.front, x, y - 0.006, (C.front + C.back) / 2, COL.seam, null, false);
  }

  // --- Floor with aisle runner and guide lights -------------------------
  mb.box(C.halfWidth * 2, 0.04, C.back - C.front, 0, -0.02, (C.front + C.back) / 2, COL.floor);
  mb.box(0.62, 0.006, C.back - C.front - 0.1, 0, 0.003, (C.front + C.back) / 2, COL.runner);
  for (let z = C.front + 0.4; z < C.back; z += 0.45) {
    for (const x of [-0.33, 0.33]) mb.box(0.03, 0.012, 0.06, x, 0.008, z, COL.led, null, false);
  }

  // --- Front wall with the panorama window ------------------------------
  {
    const F = C.frontWindow;
    const shape = new THREE.Shape(crossSection());
    const win = [V2(-F.side, F.bottom), V2(F.side, F.bottom), V2(F.side, F.shoulderY), V2(F.topHalf, F.top), V2(-F.topHalf, F.top), V2(-F.side, F.shoulderY)];
    shape.holes.push(roundedPath(new THREE.Path(), win.slice().reverse(), F.radius));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false, curveSegments: 6 });
    // shape (x, y) -> cabin (x, y), extruded forwards (-z)
    mb.geometry(geo, basis(X, Y, nZ, new THREE.Vector3(0, 0, C.front)), (c, n) => (n.z > 0.9 ? COL.wall : COL.wallShade));
    geo.dispose();
    // Dark frame around the window.
    const outer = win.map((p) => V2(p.x + Math.sign(p.x) * 0.07, p.y + (p.y > 1.2 ? 0.07 : -0.07)));
    const ring = roundedPath(new THREE.Shape(), outer, F.radius + 0.06);
    ring.holes.push(roundedPath(new THREE.Path(), win.slice().reverse(), F.radius));
    const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.03, bevelEnabled: false, curveSegments: 6 });
    mb.geometry(rg, basis(X, Y, nZ, new THREE.Vector3(0, 0, C.front + 0.03)), COL.frame);
    rg.dispose();
  }

  // --- Console under the front window -----------------------------------
  {
    const K = C.console, w = C.halfWidth - 0.04;
    const z0 = K.back, z1 = C.front;
    // body
    mb.box(w * 2, K.top, z0 - z1, 0, K.top / 2, (z0 + z1) / 2, COL.wall);
    mb.box(w * 2, 0.08, 0.02, 0, 0.04, z0 + 0.01, COL.kick);
    // slanted top (dark), tilted towards the cabin
    const p = (x, y, z) => new THREE.Vector3(x, y, z);
    mb.quad(p(-w, K.top, z0), p(w, K.top, z0), p(w, K.frontTop, z1), p(-w, K.frontTop, z1), COL.dark);
    // gold edge
    mb.box(w * 2, 0.025, 0.025, 0, K.top, z0, COL.gold);
    // buttons on the slant: small lit squares
    const slope = Math.atan2(K.frontTop - K.top, z0 - z1);
    const onTop = (x, t, h = 0.012) => {
      const z = z0 + (z1 - z0) * t, y = K.top + (K.frontTop - K.top) * t + h / 2 + 0.002;
      return [x, y, z];
    };
    const lamps = ['#5dff9a', '#ffc44d', '#58c8ff', '#ff6a5a', '#ffffff'];
    let k = 0;
    for (const sx of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 5; i++) {
          const x = sx * (0.5 + i * 0.085);
          const [bx, by, bz] = onTop(x, 0.25 + row * 0.22);
          const lit = (i + row * 2 + (sx > 0 ? 1 : 0)) % 3 !== 0;
          mb.box(0.05, 0.012, 0.045, bx, by, bz, lit ? lamps[k++ % lamps.length] : '#3b4048', [slope, 0, 0], !lit);
        }
      }
    }
    // two round dials either side of the screen
    for (const sx of [-1, 1]) {
      const [dx, dy, dz] = onTop(sx * 0.4, 0.5, 0.01);
      const dial = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16);
      mb.geometry(dial, compose(dx, dy, dz, [slope, 0, 0]), COL.metal);
      dial.dispose();
      mb.box(0.006, 0.014, 0.04, dx + sx * 0.01, dy + 0.004, dz, '#ffb347', [slope, sx * 0.6, 0], false);
    }
    // screen bezel
    const [cx, cy, cz] = onTop(0, 0.5, 0.01);
    mb.box(0.62, 0.012, 0.32, cx, cy, cz, COL.frame, [slope, 0, 0]);
  }

  // --- Strip display under the ceiling (housing + rods) ------------------
  {
    const S = C.strip;
    mb.box(S.w + 0.05, S.h + 0.05, 0.04, 0, S.y, S.z - 0.022, COL.frame);
    for (const x of [-0.35, 0.35]) mb.box(0.02, C.ceiling - S.y - S.h / 2, 0.02, x, (C.ceiling + S.y + S.h / 2) / 2, S.z - 0.022, COL.metal);
  }

  // --- Back wall with the airlock hatch ---------------------------------
  {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(crossSection()));
    mb.geometry(geo, basis(nX, Y, nZ, new THREE.Vector3(0, 0, C.back)), COL.wall);
    geo.dispose();
    const hy = 1.08, z = C.back - 0.012;
    const ring = new THREE.RingGeometry(0.56, 0.66, 40);
    mb.geometry(ring, compose(0, hy, z - 0.004, [0, Math.PI, 0]), COL.gold);
    ring.dispose();
    const door = new THREE.CircleGeometry(0.56, 40);
    mb.geometry(door, compose(0, hy, z, [0, Math.PI, 0]), COL.hatch);
    door.dispose();
    const wheel = new THREE.TorusGeometry(0.17, 0.022, 6, 20);
    mb.geometry(wheel, compose(0, hy, z - 0.06, [0, Math.PI, 0]), COL.metal);
    wheel.dispose();
    for (let i = 0; i < 3; i++) mb.box(0.34, 0.018, 0.018, 0, hy, z - 0.06, COL.metal, [0, 0, (i * Math.PI) / 3]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      mb.box(0.05, 0.05, 0.02, Math.cos(a) * 0.61, hy + Math.sin(a) * 0.61, z - 0.012, COL.metal);
    }
    // hazard band below and lamp above the hatch
    for (let i = 0; i < 10; i++) mb.box(0.12, 0.06, 0.01, -0.6 + i * 0.133, 0.33, z, i % 2 ? '#1d1d1d' : '#f2c230', [0, 0, 0.5]);
    mb.box(1.3, 0.012, 0.012, 0, 0.36, z - 0.004, COL.seam, null, false);
    mb.box(1.3, 0.012, 0.012, 0, 0.30, z - 0.004, COL.seam, null, false);
    mb.box(0.16, 0.05, 0.03, 0, 1.86, z - 0.01, '#7cff9e', null, false);
  }

  const geometry = mb.build();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'lander-cabin';
  mesh.matrixAutoUpdate = false;
  return { mesh, material, triangles: mb.triangleCount };
}

// Places of the two screens in cabin coordinates (centre, size, rotation).
export function screenLayout() {
  const C = CABIN, K = C.console;
  const slope = Math.atan2(K.frontTop - K.top, K.back - C.front);
  const t = 0.5;
  return {
    console: {
      pos: new THREE.Vector3(0, K.top + (K.frontTop - K.top) * t + 0.017, K.back + (C.front - K.back) * t),
      // lying on the slant, readable from the cabin
      rot: new THREE.Euler(-Math.PI / 2 + slope, 0, 0),
      w: 0.56, h: 0.28,
    },
    strip: { pos: new THREE.Vector3(0, C.strip.y, C.strip.z), rot: new THREE.Euler(0, 0, 0), w: C.strip.w, h: C.strip.h },
  };
}

// Patches of sunlight that fall through the windows on one side onto the
// opposite wall and the floor (no real-time light: the window shapes are
// projected along the sunlight once, at build time). `sun` points towards
// the Sun in cabin space. One mesh, faded with its material's opacity.
export function buildSunPatches(sun) {
  const C = CABIN, W = C.window;
  const d = sun.clone().normalize().negate(); // direction the light travels
  const side = d.x > 0 ? -1 : 1;              // windows facing the Sun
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
    const flat = poly.map(to2d);
    const tris = THREE.ShapeUtils.triangulateShape(flat, []);
    for (const t of tris) for (const k of t) pos.push(poly[k].x, poly[k].y, poly[k].z);
  };
  for (const w of sideWindows()) {
    const path = roundRect(new THREE.Path(), w.z - w.w / 2, W.bottom, w.z + w.w / 2, W.top, W.radius);
    const pts = path.getPoints(4).map((p) => new THREE.Vector3(side * C.halfWidth, p.y, p.x));
    // onto the opposite wall
    const xw = -side * (C.halfWidth - 0.012);
    let wall = pts.map((p) => p.clone().addScaledVector(d, (xw - p.x) / d.x));
    wall = clip(wall, (p) => p.y - 0.01);
    wall = clip(wall, (p) => C.wallTop - p.y);
    emit(wall, (p) => new THREE.Vector2(p.z, p.y));
    // onto the floor
    const yf = 0.012;
    let floor = pts.map((p) => p.clone().addScaledVector(d, (yf - p.y) / d.y));
    floor = clip(floor, (p) => (C.halfWidth - 0.01) - p.x);
    floor = clip(floor, (p) => p.x + C.halfWidth - 0.01);
    floor = clip(floor, (p) => p.z - C.front);
    emit(floor, (p) => new THREE.Vector2(p.x, p.z));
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
