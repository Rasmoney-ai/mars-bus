// "Klassisk EVA": a bulky white spacewalk suit (see README.md for the contract).
// Layered white fabric, bellows at knees and elbows, metal bearing rings at the
// upper arms and thighs, a chest control box with hose connectors, chunky
// boots. The seat colour shows as crew ID stripes on upper arms and thighs.

import { kit } from './kit.js';

export const info = { id: 'eva', name: 'Klassisk EVA' };

const WHITE = '#f1efe9';   // outer fabric
const SHADE = '#d9d5cb';   // bellows, under-layers
const METAL = '#b4b9c0';   // bearings
const TRIM = '#ff6a3d';   // orange details (style.js)
const DARK = '#3b2a23';    // soles, panel
const GREY = '#8d9298';

export function buildSuit(THREE, { detail = 0.5 } = {}) {
  const k = kit(THREE, detail);
  const near = detail >= 0.45;
  const Y = new THREE.Vector3(0, 1, 0);
  const R = 10; // radial segments of limbs at detail 0.5

  // A lathe (round limb with a radius profile) from a to b.
  // profile: [[t 0..1, radius], ...]; scale: [sx, sz] squashes the cross-section.
  function lathe(a, b, profile, radial = R, scale = [1, 1]) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(r, 0.0001), t * len));
    const g = new THREE.LatheGeometry(pts, k.q(radial, 6));
    g.scale(scale[0], 1, scale[1]);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, B.clone().sub(A).normalize()));
    g.translate(A.x, A.y, A.z);
    return g;
  }

  // Bellows profile between t0 and t1: n bulges from r (valley) to r + h (crest).
  function bellows(t0, t1, r, h, n) {
    const out = [];
    const m = near ? n : Math.max(1, Math.round(n / 2));
    for (let i = 0; i <= m * 2; i++) out.push([t0 + ((t1 - t0) * i) / (m * 2), i % 2 ? r + h : r]);
    return out;
  }

  // A raised rim (bearing ring, stripe edge) of radius r + t over a limb.
  const rim = (a, b, r, t, radial = R) => lathe(a, b, [[0, r], [0.5, r + t], [1, r]], radial);
  // A smooth band over a limb (stripes, fabric layers), radius ra -> rb.
  const band = (a, b, ra, rb = ra, radial = R) => lathe(a, b, [[0, ra * 0.93], [0.04, ra], [0.96, rb], [1, rb * 0.93]], radial);

  // ---------------------------------------------------------------- LEGS
  // Seat space. Hips on the cushion (top y = 0.42), thighs forward, knees
  // bent, shins down, boots flat on the floor.
  k.add('plain', k.ball([0, 0.525, 0.055], 0.175, [1.08, 0.6, 0.72], 12, 6), WHITE); // seat of the trousers
  for (const s of [-1, 1]) {
    const x = s * 0.098;
    const knee = [x, 0.51, -0.285];
    // thigh: from the hip forward to the knee (closed at the hip end)
    k.add('plain', lathe([x, 0.522, 0.06], knee, [[0, 0.03], [0.05, 0.08], [0.2, 0.086], [0.85, 0.078], [1, 0.072]]), WHITE);
    k.add('plain', rim([x, 0.522, 0.005], [x, 0.521, -0.02], 0.084, 0.008), METAL); // thigh bearing
    if (near) k.add('plain', rim([x, 0.521, -0.02], [x, 0.52, -0.027], 0.084, 0.005), TRIM);
    k.add('accent', band([x, 0.519, -0.065], [x, 0.516, -0.175], 0.0865, 0.0835)); // crew ID stripe
    // knee joint, bellows below it, smooth shin
    k.add('plain', k.ball(knee, 0.077, [1, 1, 1], 9, 6), WHITE);
    const kneeLow = [x, 0.4, -0.302], ankle = [x, 0.16, -0.338];
    k.add('plain', lathe([x, 0.47, -0.291], kneeLow, [[0, 0.072], ...bellows(0.08, 1, 0.066, 0.009, 3)]), SHADE);
    k.add('plain', lathe(kneeLow, ankle, [[0, 0.066], [0.15, 0.068], [0.85, 0.063], [1, 0.06]]), WHITE);
    // boot: ankle ring, upper, toe, chunky sole
    k.add('plain', rim([x, 0.172, -0.338], [x, 0.15, -0.341], 0.061, 0.008), METAL);
    k.add('plain', k.tube([x, 0.155, -0.342], [x, 0.045, -0.355], 0.064, 0.072, R), WHITE);
    k.add('plain', k.ball([x, 0.07, -0.42], 0.068, [1.0, 0.72, 1.45], 10, 6), WHITE);
    k.add('plain', k.box([x, 0.022, -0.39], [0.13, 0.044, 0.25]), DARK);
    if (near) k.add('plain', k.box([x, 0.05, -0.272], [0.12, 0.03, 0.03]), GREY); // heel tab
    if (near) k.add('plain', k.box([x, 0.047, -0.512], [0.11, 0.026, 0.014]), GREY); // toe bumper
  }
  const legs = k.take();

  // ---------------------------------------------------------------- TORSO
  // Torso space: pelvis at the origin, neck at y = 0.56, belly towards -z.
  k.add('plain', k.ball([0, 0.05, -0.005], 0.16, [1.05, 0.6, 0.62], 10, 5), WHITE); // briefs
  k.add('plain', lathe([0, 0.04, -0.01], [0, 0.21, -0.01], [
    [0, 0.14], ...bellows(0.1, 0.75, 0.142, 0.01, 3), [1, 0.15],
  ], 12, [1, 0.72]), SHADE); // waist convolutes
  k.add('plain', lathe([0, 0.185, -0.01], [0, 0.215, -0.01], [[0, 0.15], [0.3, 0.165], [0.7, 0.165], [1, 0.15]], 12, [1, 0.74]), METAL); // waist bearing
  // hard upper torso, tapering smoothly up into the helmet's neck ring
  k.add('plain', lathe([0, 0.17, -0.02], [0, 0.6, -0.01], [
    [0, 0.15], [0.12, 0.178], [0.3, 0.2], [0.48, 0.202], [0.6, 0.19], [0.7, 0.162], [0.77, 0.12], [1, 0.1],
  ], 14, [1, 0.68]), WHITE);
  // shoulders
  for (const s of [-1, 1]) k.add('plain', k.ball([s * 0.185, 0.41, 0.0], 0.082, [1, 1, 1], 10, 6), WHITE);
  // flat chest control panel with buttons, close to the chest (tilted a little upwards)
  const tilt = [-0.15, 0, 0], cz = -0.15;
  k.add('plain', k.box([0, 0.285, cz], [0.17, 0.095, 0.034], tilt), '#e6e4de');
  k.add('plain', k.box([0, 0.29, cz - 0.017], [0.13, 0.062, 0.006], tilt), DARK);
  const btn = [['#ff6a3d', -0.045], ['#ffd166', -0.017], ['#7ee0b5', 0.011]];
  for (const [c, bx] of btn) k.add('plain', k.box([bx, 0.3, cz - 0.02], [0.018, 0.018, 0.006], tilt), c);
  k.add('plain', k.tube([0.045, 0.297, cz - 0.018], [0.045, 0.297, cz - 0.026], 0.013, 0.013, 8), '#cfd3d7'); // dial
  if (near) {
    k.add('plain', k.box([0, 0.272, cz - 0.02], [0.1, 0.012, 0.004], tilt), '#6fc6d0'); // little display strip
    for (const s of [-1, 1]) k.add('plain', k.box([s * 0.055, 0.338, cz + 0.004], [0.022, 0.014, 0.018]), GREY); // knobs on top
  }
  // hose connectors on the lower chest
  for (const [s, c] of [[-1, '#6fc6d0'], [1, '#ff6a3d']]) {
    const p = [s * 0.12, 0.21, -0.12], q = [s * 0.13, 0.205, -0.148];
    k.add('plain', k.tube(p, q, 0.02, 0.019, 8), METAL);
    k.add('plain', k.tube(q, [s * 0.132, 0.204, -0.16], 0.023, 0.023, 8), c);
  }
  const torso = k.take();

  // ---------------------------------------------------------------- ARMS
  // Arm space: joint at the origin, segment along -z.
  const UA = 0.28, FA = 0.25;
  k.add('plain', lathe([0, 0, 0.06], [0, 0, -UA], [
    [0, 0], [0.044, 0.04], [0.118, 0.065], [0.235, 0.07], [0.38, 0.065], [0.7, 0.061],
    ...bellows(0.74, 0.98, 0.058, 0.008, 2), [1, 0.059],
  ]), WHITE);
  k.add('plain', rim([0, 0, -0.035], [0, 0, -0.06], 0.067, 0.008), METAL); // arm bearing
  k.add('accent', band([0, 0, -0.08], [0, 0, -0.18], 0.067, 0.064));      // crew ID stripe
  const upperArm = k.take();

  k.add('plain', k.ball([0, 0, 0], 0.064, [1, 1, 1], 10, 6), SHADE);
  k.add('plain', lathe([0, 0, -0.01], [0, 0, -0.1], [[0, 0.062], ...bellows(0.1, 1, 0.056, 0.008, 3)]), SHADE);
  k.add('plain', lathe([0, 0, -0.1], [0, 0, -FA + 0.005], [[0, 0.058], [0.1, 0.059], [0.85, 0.05], [1, 0.047]]), WHITE);
  k.add('plain', rim([0, 0, -0.228], [0, 0, -0.245], 0.047, 0.007), METAL); // wrist disconnect
  if (near) k.add('plain', rim([0, 0, -0.218], [0, 0, -0.226], 0.049, 0.004), TRIM);
  const forearm = k.take();

  return { legs, torso, upperArm, forearm, shoulder: [0.2, 0.41, 0], upperArmLength: UA, forearmLength: FA };
}
