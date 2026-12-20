// "Moderne rejsedragt": a slim, tailored crew suit for travelling.
// White and light grey with charcoal side panels, inner arms and shins,
// thin raised seams, high dark boots, a connector panel at the right hip and
// bold seat-coloured bands: a diagonal sash over the chest and a stripe down
// the outside of each leg. See README.md for the contract.

import { kit } from './kit.js';

export const info = { id: 'flight', name: 'Moderne rejsedragt' };

const WHITE = '#efeee9', LIGHT = '#d9dadc', SEAM = '#b9bcc1', CHAR = '#3a3e44', BOOT = '#2a2d32',
  SOLE = '#1b1d20', METAL = '#bcc0c4', GOLD = '#d9ad4c';

// Catmull-Rom through evenly spaced keys (t from 0 to 1).
function curve1(keys) {
  const n = keys.length - 1;
  return (t) => {
    const x = Math.min(n - 1e-6, Math.max(0, t * n));
    const i = Math.floor(x), f = x - i;
    const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(n, i + 2)];
    return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
  };
}

export function buildSuit(THREE, { detail = 0.5 } = {}) {
  const k = kit(THREE, detail);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // A grid surface f(u, v) -> Vector3 with smooth normals from finite
  // differences, pushed out along the normal by `off` (for panels, seams and
  // bands lying on a body surface). Faces always wind outwards.
  // `inner(u, v)` (optional) gives a point inside the body, so the normals
  // point away from it.
  function surface(f, [u0, u1, nu], [v0, v1, nv], off = 0, inner = null) {
    nu = Math.max(1, nu); nv = Math.max(1, nv);
    const P = [], N = [];
    const e = 1e-4;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv;
        const p = f(u, v);
        const du = f(u + e, v).sub(f(u - e, v));
        const dv = f(u, v + e).sub(f(u, v - e));
        const n = du.cross(dv).normalize();
        if (inner && n.dot(p.clone().sub(inner(u, v, p))) < 0) n.negate();
        P.push(p.addScaledVector(n, off)); N.push(n);
      }
    }
    const pos = [], nor = [];
    const push = (a) => { pos.push(P[a].x, P[a].y, P[a].z); nor.push(N[a].x, N[a].y, N[a].z); };
    const tri = (a, b, c) => {
      const fn = P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a]));
      const avg = N[a].clone().add(N[b]).add(N[c]);
      if (fn.dot(avg) >= 0) { push(a); push(b); push(c); } else { push(a); push(c); push(b); }
    };
    const W = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
        tri(a, b, d); tri(a, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }

  // ------------------------------------------------------------------ TORSO
  // Torso space: pelvis at origin, neck at y = 0.56, chest towards -z.
  // Cross-section: a slightly squared ellipse, half-width A, front depth BF,
  // back depth BB, centred at z = Z. Keys from y = -0.07 to 0.56.
  const Y0 = -0.07, Y1 = 0.56;
  const tA = curve1([0.150, 0.155, 0.150, 0.142, 0.150, 0.166, 0.182, 0.186, 0.142, 0.105]);
  const tBF = curve1([0.100, 0.105, 0.100, 0.095, 0.102, 0.112, 0.114, 0.104, 0.092, 0.085]);
  const tBB = curve1([0.085, 0.088, 0.085, 0.082, 0.086, 0.092, 0.095, 0.092, 0.086, 0.080]);
  const tZ = curve1([0.000, 0.000, -0.005, -0.008, -0.010, -0.012, -0.012, -0.008, 0.000, 0.000]);
  const sq = (s, p = 0.82) => Math.sign(s) * Math.pow(Math.abs(s), p);
  // phi: 0 = front centre, +pi/2 = wearer's right (+x), +-pi = back.
  const torsoAt = (phi, y) => {
    const t = (y - Y0) / (Y1 - Y0);
    const s = Math.sin(phi), c = Math.cos(phi);
    const B = c > 0 ? tBF(t) : tBB(t);
    return V(tA(t) * sq(s), y, tZ(t) - B * sq(c));
  };
  const TIN = (u, v, p) => V(0, p.y, 0), AIN = (u, v, p) => V(0, 0, p.z);
  const TU = k.q(24, 12), TV = k.q(12, 6);
  k.add('plain', surface(torsoAt, [-Math.PI, Math.PI, TU], [Y0, Y1, TV], 0, TIN), WHITE);
  // Charcoal side panels from the hip to under the arm, tapering at the top.
  for (const s of [-1, 1]) {
    const c = s * Math.PI / 2;
    const panel = (u, v) => torsoAt(c + s * (u - 0.5) * (0.95 - 0.45 * v) + s * 0.12, 0.0 + v * 0.36);
    k.add('plain', surface(panel, [0, 1, k.q(5, 3)], [0, 1, k.q(5, 3)], 0.003, TIN), CHAR);
    // Raised seams along both panel edges.
    for (const e of [0, 1]) {
      const seam = (u, v) => panel(e + (u - 0.5) * 0.04, v);
      k.add('plain', surface(seam, [0, 1, 1], [0, 1, k.q(5, 3)], 0.006, TIN), SEAM);
    }
  }
  // Waist seam all the way round.
  k.add('plain', surface((u, v) => torsoAt(u, 0.13 + v * 0.012), [-Math.PI, Math.PI, TU], [0, 1, 1], 0.004, TIN), SEAM);
  // Seat-coloured diagonal sash: from the wearer's right shoulder over the
  // chest to the left hip, with a thin pinstripe below it.
  const sash = (y0, y1, w) => (u, v) => {
    const phi = 1.15 - u * 2.5;
    const y = y0 + (y1 - y0) * u + (v - 0.5) * w;
    return torsoAt(phi, y);
  };
  k.add('accent', surface(sash(0.46, 0.06, 0.075), [0, 1, k.q(12, 6)], [0, 1, 1], 0.007, TIN));
  k.add('accent', surface(sash(0.375, -0.02, 0.014), [0, 1, k.q(12, 6)], [0, 1, 1], 0.007, TIN));
  // Back: a charcoal panel between the shoulder blades and a seat-coloured
  // band across the upper back (seen by the passengers behind).
  k.add('plain', surface((u, v) => torsoAt(Math.PI + (u - 0.5) * (1.1 + 0.3 * v), 0.2 + v * 0.18), [0, 1, k.q(5, 3)], [0, 1, k.q(3, 2)], 0.004, TIN), CHAR);
  k.add('accent', surface((u, v) => torsoAt(Math.PI + (u - 0.5) * 2.3, 0.425 + v * 0.035), [0, 1, k.q(8, 4)], [0, 1, 1], 0.006, TIN));
  // Collar: a slim light-grey neck tube with a metal ring (hides in the helmet).
  k.add('plain', k.tube([0, 0.46, 0], [0, 0.515, 0], 0.122, 0.112, 18, true), LIGHT);
  k.add('plain', k.tube([0, 0.515, 0], [0, 0.6, 0], 0.104, 0.1, 18, false), LIGHT);
  k.add('plain', k.tube([0, 0.49, 0], [0, 0.515, 0], 0.12, 0.115, 18, false), METAL);
  // Small chest plate on the left: a charcoal tab with a gold mark.
  {
    const p = torsoAt(-0.42, 0.33), n = torsoAt(-0.42, 0.33).sub(V(0, 0.33, 0)).setY(0).normalize();
    const g = k.box([0, 0, 0], [0.05, 0.03, 0.008]);
    g.rotateY(Math.atan2(-n.x, -n.z) + Math.PI); g.translate(p.x + n.x * 0.006, p.y, p.z + n.z * 0.006);
    // (box faces -z after rotation: keep it simple and flat on the chest)
    k.add('plain', g, CHAR);
    k.add('plain', k.ball([p.x + n.x * 0.011 - 0.012, p.y, p.z + n.z * 0.011], 0.006, [1, 1, 0.5], 8, 6), GOLD);
  }
  // Shoulder caps, round over the joint.
  const SH = [0.165, 0.45, 0.0];
  for (const s of [-1, 1]) {
    k.add('plain', k.ball([s * (SH[0] - 0.004), SH[1] + 0.004, SH[2]], 1, [0.058, 0.05, 0.064], 12, 8), WHITE);
  }
  const torso = k.take();

  // ------------------------------------------------------------------- LEGS
  // Seat space. Each leg is one sweep along a curve hip -> knee -> ankle, so
  // the bent knee is smooth. Cross-section angle u: 0 = outside, pi/2 = top
  // of the thigh / front of the shin.
  for (const side of [-1, 1]) {
    const x = side * 0.092;
    const path = new THREE.CatmullRomCurve3([
      V(x, 0.505, 0.09), V(x, 0.50, -0.06), V(x + side * 0.004, 0.49, -0.22),
      V(x + side * 0.006, 0.43, -0.33), V(x + side * 0.006, 0.28, -0.355), V(x + side * 0.006, 0.08, -0.36),
    ], false, 'centripetal');
    const rad = curve1([0.082, 0.075, 0.066, 0.058, 0.054, 0.056, 0.050, 0.046]);
    const X = V(side, 0, 0);
    const plen = path.getLength();
    const legAt = (u, s, r0 = 0) => {
      const sc = Math.min(1, Math.max(0, s));
      const T = path.getTangentAt(sc), C = path.getPointAt(sc).addScaledVector(T, (s - sc) * plen);
      const Nn = X.clone().cross(T).multiplyScalar(side).normalize(); // up on the thigh, forward on the shin
      const B = Nn.clone().cross(T).multiplyScalar(-side).normalize(); // outwards
      const r = rad(sc) + r0;
      return C.addScaledVector(B, Math.cos(u) * r * 1.04).addScaledVector(Nn, Math.sin(u) * r);
    };
    const legIn = (u, s) => path.getPointAt(Math.min(1, Math.max(0, s)));
    const LU = k.q(14, 8), LS = k.q(12, 7);
    k.add('plain', surface(legAt, [-Math.PI, Math.PI, LU], [0, 1, LS], 0, legIn), WHITE);
    // Charcoal shin panel from below the knee to the boot.
    k.add('plain', surface(legAt, [Math.PI / 2 - 0.85, Math.PI / 2 + 0.85, k.q(5, 3)], [0.66, 0.86, k.q(3, 2)], 0.003, legIn), CHAR);
    // Knee seam (raised line across the knee).
    k.add('plain', surface(legAt, [-0.2, Math.PI + 0.2, k.q(8, 4)], [0.535, 0.545, 1], 0.005, legIn), SEAM);
    // Seat-coloured stripe down the outside, from the hip to the boot.
    k.add('accent', surface(legAt, [-0.32, 0.32, 2], [0.02, 0.86, k.q(14, 7)], 0.006, legIn));
    // Seam lines beside the stripe.
    for (const e of [-0.42, 0.42]) {
      k.add('plain', surface(legAt, [e - 0.03, e + 0.03, 1], [0.04, 0.86, k.q(12, 6)], 0.004, legIn), SEAM);
    }
    // High boot: shaft around the lower shin, then the foot.
    const bootAt = (u, s) => legAt(u, s, 0.008);
    k.add('plain', surface(bootAt, [-Math.PI, Math.PI, LU], [0.86, 1, k.q(3, 2)], 0, legIn), BOOT);
    k.add('plain', surface(bootAt, [-Math.PI, Math.PI, LU], [0.858, 0.872, 1], 0.004, legIn), LIGHT); // boot rim
    const bx = x + side * 0.006;
    k.add('plain', k.ball([bx, 0.05, -0.41], 1, [0.058, 0.058, 0.118], 10, 6), BOOT);
    k.add('plain', k.box([bx, 0.012, -0.415], [0.115, 0.024, 0.2]), SOLE);
    k.add('plain', k.box([bx, 0.035, -0.505], [0.1, 0.02, 0.02]), SOLE); // toe cap
  }
  // Seat of the trousers between the thighs.
  k.add('plain', k.ball([0, 0.51, 0.07], 1, [0.165, 0.09, 0.11], 10, 5), WHITE);
  // Connector panel on the outside of the right hip: a slim charcoal plate
  // with two metal ports.
  {
    const px = 0.092 + 0.082 + 0.006;
    k.add('plain', k.box([px, 0.53, -0.02], [0.014, 0.05, 0.11]), CHAR);
    k.add('plain', k.tube([px, 0.53, -0.05], [px + 0.014, 0.53, -0.05], 0.012, 0.012, 10), METAL);
    k.add('plain', k.tube([px, 0.53, 0.01], [px + 0.014, 0.53, 0.01], 0.012, 0.012, 10), GOLD);
  }
  const legs = k.take();

  // ------------------------------------------------------------------- ARMS
  // Arm space: along -z from the joint; +y points to the outside of the elbow,
  // so -y is the inner arm (charcoal panel).
  const armAt = (len, r0, r1) => (u, s) => {
    const r = r0 + (r1 - r0) * s;
    return V(Math.sin(u) * r, -Math.cos(u) * r, -s * len); // u = 0 on the inner side (-y)
  };
  const UA = 0.27, FA = 0.25;
  const upper = armAt(UA, 0.056, 0.049);
  k.add('plain', k.ball([0, 0, 0], 0.056, [1, 1, 1], 12, 7), WHITE);
  k.add('plain', surface(upper, [-Math.PI, Math.PI, k.q(14, 7)], [0, 1, 2], 0, AIN), WHITE);
  k.add('plain', surface(upper, [-0.6, 0.6, k.q(4, 2)], [0.2, 0.92, 2], 0.003, AIN), CHAR);
  k.add('accent', k.tube([0, 0, -0.07], [0, 0, -0.1], 0.059, 0.0585, 14, false));
  const upperArm = k.take();

  const fore = armAt(FA, 0.049, 0.043);
  k.add('plain', k.ball([0, 0, 0], 0.05, [1, 1, 1], 12, 7), WHITE);
  k.add('plain', surface(fore, [-Math.PI, Math.PI, k.q(14, 7)], [0, 0.94, 2], 0, AIN), WHITE);
  k.add('plain', surface(fore, [-0.6, 0.6, k.q(4, 2)], [0.1, 0.8, 2], 0.003, AIN), CHAR);
  k.add('plain', k.tube([0, 0, -FA * 0.82], [0, 0, -FA], 0.049, 0.048, 14, false), LIGHT); // cuff
  k.add('plain', k.tube([0, 0, -FA * 0.82], [0, 0, -FA * 0.82 - 0.006], 0.052, 0.052, 14, false), SEAM);
  const forearm = k.take();

  return { legs, torso, upperArm, forearm, shoulder: SH, upperArmLength: UA, forearmLength: FA };
}
