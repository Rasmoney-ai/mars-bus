// "Mars-arbejdsdragt": a rugged surface work suit for people who live on Mars.
// Sand-coloured fabric, grey hard shell plates (upper torso, shoulders, knees,
// shins), a utility belt with pouches, a compact chest pack and boots with
// reddish Mars dust. Seat colour on the shoulder plates, forearm bands and
// knee pads. See README.md for the contract and the spaces.

import { kit } from './kit.js';

export const info = { id: 'field', name: 'Mars-arbejdsdragt' };

const FABRIC = '#e4dccb';   // sand / off-white fabric
const FABRIC_DK = '#cfc4ae'; // seams and folds
const DUSTY = '#c9a48a';    // fabric with Mars dust (lower legs)
const SHELL = '#a4a9ad';    // grey hard shell plates
const SHELL_DK = '#6f757b'; // darker shell details
const STRAP = '#4a4e53';    // belt and straps
const BOOT = '#5b4a42';     // boots, warm dusty dark
const SOLE = '#3a2f2a';
const METAL = '#bcc0c4';
const GOLD = '#d9ad4c';

export function buildSuit(THREE, { detail = 0.5 } = {}) {
  const k = kit(THREE, detail);
  const { q } = k;
  const far = detail < 0.4;

  // An elliptic tube from a to b: radius r scaled by sx (sideways) and sz
  // (front-back) before it is turned. Axis is mostly vertical or along z.
  function etube(a, b, ra, rb, sx = 1, sz = 1, radial = 14, caps = true) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(rb, ra, len, q(radial), 1, !caps);
    g.translate(0, len / 2, 0);
    g.scale(sx, 1, sz);
    const dir = B.clone().sub(A).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate(A.x, A.y, A.z);
    return g;
  }
  // Part of a sphere (a shell / cap), turned by Euler rot, scaled, at p.
  function cap(p, r, scale, rot, thetaLen = Math.PI / 2, w = 12, h = 5, wMin = 5) {
    const g = new THREE.SphereGeometry(r, q(w, wMin), q(h, 3), 0, Math.PI * 2, 0, thetaLen);
    g.scale(...scale);
    g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]);
    g.translate(...p);
    return g;
  }

  // ---------------------------------------------------------------- LEGS
  // Seat space. Hips on the cushion, thighs forward, knees bent, feet flat.
  k.add('plain', k.ball([0, 0.505, 0.07], 0.165, [1.08, 0.5, 0.95], 14, 8), FABRIC); // seat of the trousers
  for (const s of [-1, 1]) {
    const x = s * 0.095;
    const KNEE = [x, 0.495, -0.315];
    const ANKLE = [x, 0.13, -0.35];
    // Thigh with a seam band at the hip.
    k.add('plain', k.tube([x, 0.51, 0.06], KNEE, 0.078, 0.066, 12, false), FABRIC);
    if (!far) k.add('plain', k.tube([x, 0.506, -0.115], [x, 0.505, -0.135], 0.075, 0.074, 12, false), FABRIC_DK);
    // Thigh pocket on the outside.
    k.add('plain', k.box([s * 0.168, 0.5, -0.12], [0.03, 0.08, 0.1]), FABRIC_DK);
    // Knee joint.
    k.add('plain', k.ball(KNEE, 0.068, [1, 1, 1], 10, 6), FABRIC);
    // Knee pad: hard grey plate with a seat-coloured centre.
    k.add('plain', cap([x, 0.495, -0.352], 0.076, [1, 0.4, 1.05], [-Math.PI / 2 - 0.2, 0, 0], Math.PI / 2, 12, 2), SHELL);
    k.add('accent', cap([x, 0.495, -0.362], 0.064, [1, 0.45, 1.02], [-Math.PI / 2 - 0.2, 0, 0], Math.PI / 2, 12, 3, 8));
    // Shin: clean fabric at the top, dusty lower down.
    k.add('plain', k.tube(KNEE, [x, 0.3, -0.333], 0.064, 0.06, 12, false), FABRIC);
    k.add('plain', k.tube([x, 0.3, -0.333], ANKLE, 0.06, 0.056, 12, false), DUSTY);
    // Shin guard: grey half shell on the front.
    {
      const g = new THREE.CylinderGeometry(0.071, 0.066, 0.22, q(10), 1, true, -Math.PI * 0.42, Math.PI * 0.84);
      g.rotateY(Math.PI); // open side towards +z, plate towards -z
      g.rotateX(0.1);
      g.translate(x, 0.29, -0.334);
      k.add('plain', g, SHELL);
      // A seat-coloured stripe down the guard (visible from the aisle).
      k.add('accent', k.box([x, 0.29, -0.41], [0.026, 0.15, 0.012], [0.1, 0, 0]));
    }
    // Boot: cuff, sturdy upper, toe cap and a thick sole.
    k.add('plain', k.tube([x, 0.1, -0.35], [x, 0.18, -0.35], 0.068, 0.066, 12), BOOT);
    k.add('plain', k.tube([x, 0.17, -0.35], [x, 0.195, -0.35], 0.072, 0.07, 12, false), SOLE);
    k.add('plain', k.box([x, 0.07, -0.395], [0.12, 0.1, 0.2]), BOOT);
    k.add('plain', k.ball([x, 0.07, -0.49], 0.062, [0.95, 0.8, 0.75], 10, 6), BOOT);
    k.add('plain', k.box([x, 0.018, -0.405], [0.13, 0.036, 0.25]), SOLE);
  }
  const legs = k.take();

  // ---------------------------------------------------------------- TORSO
  // Torso space: pelvis at the origin, neck at y = 0.56, front towards -z.
  // The back stays within z ≈ +0.09 so it does not cut the seat back.
  const ZC = -0.025; // body centre a little forward of the spine line
  // Hips and belly (fabric).
  k.add('plain', etube([0, -0.02, ZC], [0, 0.26, ZC], 0.155, 0.15, 1, 0.74, 16), FABRIC);
  // Waist seam ring.
  if (!far) k.add('plain', etube([0, 0.235, ZC], [0, 0.255, ZC], 0.156, 0.156, 1, 0.76, 16, false), FABRIC_DK);
  // Hard upper torso: grey shell.
  k.add('plain', k.ball([0, 0.38, ZC], 0.18, [1.06, 0.78, 0.66], 16, 10), SHELL);
  // Lower rim of the shell.
  k.add('plain', etube([0, 0.27, ZC], [0, 0.31, ZC], 0.168, 0.178, 1, 0.72, 16, false), SHELL_DK);
  // Utility belt with buckle, pouches and tool loops.
  k.add('plain', etube([0, 0.085, ZC], [0, 0.135, ZC], 0.162, 0.162, 1, 0.77, 16, false), STRAP);
  k.add('plain', k.box([0, 0.11, ZC - 0.125], [0.06, 0.05, 0.02]), METAL);
  for (const s of [-1, 1]) {
    k.add('plain', k.box([s * 0.1, 0.1, ZC - 0.1], [0.06, 0.075, 0.045], [0, s * 0.55, 0]), SHELL_DK); // front pouch
    k.add('plain', k.box([s * 0.1, 0.14, ZC - 0.103], [0.064, 0.016, 0.05], [0, s * 0.55, 0]), STRAP);  // pouch flap
    k.add('plain', k.box([s * 0.158, 0.09, ZC - 0.02], [0.035, 0.085, 0.07]), SHELL_DK);                // hip pouch
  }
  if (!far) {
    // Tool loop with a little hammer handle on the right hip.
    k.add('plain', k.ring([0.15, 0.075, ZC - 0.065], [0.16, 0.075, ZC - 0.065], 0.016, 0.005, 8), METAL);
    k.add('plain', k.tube([0.155, 0.12, ZC - 0.07], [0.155, -0.02, ZC - 0.07], 0.009, 0.009, 6), STRAP);
  }
  // Chest pack: a compact control box on the hard upper torso.
  k.add('plain', k.box([0, 0.33, ZC - 0.122], [0.17, 0.1, 0.05], [-0.12, 0, 0]), SHELL_DK);
  k.add('plain', k.box([0, 0.345, ZC - 0.149], [0.13, 0.045, 0.01], [-0.12, 0, 0]), '#2b2f34'); // little display
  if (!far) {
    k.add('plain', k.ball([-0.05, 0.302, ZC - 0.148], 0.011, [1, 1, 0.6], 6, 4), GOLD); // knobs
    k.add('plain', k.ball([0.0, 0.302, ZC - 0.148], 0.011, [1, 1, 0.6], 6, 4), METAL);
    k.add('plain', k.ball([0.05, 0.302, ZC - 0.148], 0.011, [1, 1, 0.6], 6, 4), '#c4552f');
  }
  // Slim back plate (life support), well inside z = +0.09.
  k.add('plain', k.box([0, 0.33, 0.06], [0.22, 0.24, 0.04]), SHELL);
  // Neck collar: narrow, hides inside the helmet ring.
  k.add('plain', k.tube([0, 0.46, -0.005], [0, 0.6, 0], 0.112, 0.1, 14), FABRIC_DK);
  k.add('plain', k.tube([0, 0.48, -0.005], [0, 0.505, -0.005], 0.118, 0.116, 14, false), METAL);
  // Shoulder bulges and seat-coloured shoulder plates.
  const SH = [0.185, 0.43, -0.005];
  for (const s of [-1, 1]) {
    k.add('plain', k.ball([s * SH[0], SH[1] - 0.005, SH[2]], 0.064, [1, 1, 1], 10, 6), FABRIC);
    k.add('accent', cap([s * 0.175, 0.462, SH[2]], 0.088, [1.0, 0.55, 0.92], [0, 0, -s * 0.45], Math.PI / 2, 14, 4, 12));
    if (!far) k.add('plain', cap([s * 0.175, 0.456, SH[2]], 0.09, [1.0, 0.25, 0.94], [0, 0, -s * 0.45], Math.PI / 2, 14, 1), SHELL_DK);
  }
  const torso = k.take();

  // ---------------------------------------------------------------- ARMS
  // Arm space: joint at the origin, segment along -z. +y is the elbow's
  // outer side. Both arms use the same geometry, so keep it symmetric in x.
  const UA = 0.27, FA = 0.25;
  k.add('plain', k.ball([0, 0, 0], 0.064, [1, 1, 1], 10, 6), FABRIC);
  k.add('plain', k.tube([0, 0, 0], [0, 0, -UA], 0.06, 0.054, 12, false), FABRIC);
  if (!far) k.add('plain', k.tube([0, 0, -0.095], [0, 0, -0.115], 0.06, 0.06, 10, false), FABRIC_DK);
  // Elbow pad (grey shell) on the outer side.
  k.add('plain', k.ball([0, 0.012, -UA], 0.062, [1, 1, 1], 10, 6), SHELL);
  const upperArm = k.take();

  k.add('plain', k.ball([0, 0, 0], 0.056, [1, 1, 1], 10, 6), FABRIC);
  k.add('plain', k.tube([0, 0, 0], [0, 0, -FA + 0.02], 0.054, 0.047, 12, false), FABRIC);
  // Seat-coloured band on the forearm.
  k.add('accent', k.tube([0, 0, -0.08], [0, 0, -0.14], 0.056, 0.053, 12, false));
  // Wrist: grey cuff ring and a gold bearing that meets the glove.
  k.add('plain', k.tube([0, 0, -FA + 0.04], [0, 0, -FA + 0.005], 0.052, 0.054, 12, false), SHELL_DK);
  k.add('plain', k.tube([0, 0, -FA + 0.012], [0, 0, -FA], 0.056, 0.056, 12, false), GOLD);
  const forearm = k.take();

  return { legs, torso, upperArm, forearm, shoulder: [SH[0], SH[1], SH[2]], upperArmLength: UA, forearmLength: FA };
}
