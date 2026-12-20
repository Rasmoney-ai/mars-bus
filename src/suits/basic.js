// A plain placeholder suit: shows the contract (README.md) in its simplest form.

import { kit } from './kit.js';

export const info = { id: 'basic', name: 'Enkel' };

const WHITE = '#eeece6', GREY = '#8c8f94', DARK = '#3b3f45';

export function buildSuit(THREE, { detail = 0.5 } = {}) {
  const k = kit(THREE, detail);

  // Legs (seat space): thighs along the cushion, shins down, boots on the floor.
  k.add('plain', k.ball([0, 0.5, 0.1], 0.17, [1.1, 0.55, 0.9]), WHITE); // seat of the trousers
  for (const s of [-1, 1]) {
    const x = s * 0.1;
    k.add('plain', k.tube([x, 0.5, 0.06], [x, 0.5, -0.27], 0.075, 0.065), WHITE);
    k.add('plain', k.ball([x, 0.49, -0.28], 0.07), WHITE);
    k.add('plain', k.tube([x, 0.49, -0.28], [x, 0.1, -0.33], 0.06, 0.055), WHITE);
    k.add('accent', k.ring([x, 0.3, -0.31], [x, 0.31, -0.31], 0.06, 0.012));
    k.add('plain', k.box([x, 0.05, -0.38], [0.11, 0.1, 0.22]), DARK);
  }
  const legs = k.take();

  // Torso (torso space): pelvis at the origin, neck at y = 0.56.
  k.add('plain', k.tube([0, 0, 0], [0, 0.3, -0.02], 0.15, 0.17), WHITE);
  k.add('plain', k.ball([0, 0.36, -0.02], 0.19, [1.05, 0.85, 0.75]), WHITE);
  k.add('plain', k.tube([0, 0.45, 0], [0, 0.58, 0], 0.11, 0.1), GREY);
  k.add('plain', k.box([0, 0.3, -0.15], [0.16, 0.1, 0.05]), GREY); // chest unit
  k.add('accent', k.tube([0, 0.02, 0], [0, 0.06, 0], 0.158, 0.158, 18, false));
  for (const s of [-1, 1]) k.add('plain', k.ball([s * 0.19, 0.44, 0], 0.075), WHITE); // shoulders
  const torso = k.take();

  // Arms (arm space): along -z from the joint.
  k.add('plain', k.tube([0, 0, 0], [0, 0, -0.28], 0.06, 0.055), WHITE);
  k.add('accent', k.ring([0, 0, -0.12], [0, 0, -0.13], 0.06, 0.01));
  const upperArm = k.take();
  k.add('plain', k.ball([0, 0, 0], 0.06), WHITE);
  k.add('plain', k.tube([0, 0, 0], [0, 0, -0.24], 0.055, 0.048), WHITE);
  k.add('plain', k.ring([0, 0, -0.24], [0, 0, -0.25], 0.048, 0.008), GREY);
  const forearm = k.take();

  return { legs, torso, upperArm, forearm, shoulder: [0.19, 0.44, 0], upperArmLength: 0.28, forearmLength: 0.25 };
}
