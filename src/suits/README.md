# Rumdragter til passagererne

Hver fil her er en rumdragt til de andre passagerer: krop, ben og arme. Hjelm og handsker kommer fra `src/suitGear.js` og er de samme for alle dragter. Hvilken dragt der bruges, står i `src/config.js` (`SUIT.style`) og kan skiftes med `?suit=<navn>` i adressen.

## Kontrakt (for code)

A suit module exports:

```js
export const info = { id: 'eva', name: 'Klassisk EVA' };
export function buildSuit(THREE, { detail }) // detail: 0.5 near, 0.3 far
  → {
    legs:     { plain, accent },   // static, seat space
    torso:    { plain, accent },   // torso space
    upperArm: { plain, accent },   // arm space, length upperArmLength
    forearm:  { plain, accent },   // arm space, length forearmLength
    shoulder: [x, y, z],           // right shoulder joint in torso space (left is mirrored)
    upperArmLength, forearmLength, // metres
  }
```

Each `plain` / `accent` is a `THREE.BufferGeometry` with `position`, `normal` and `color` attributes (non-indexed or indexed, no groups), or `null`. `plain` is drawn with its vertex colours. `accent` is multiplied by the seat colour, so paint it white (or grey for a darker shade of the seat colour). Lambert shading, no textures.

Spaces (metres, y up, -z forward, as in the rest of the app):

- **Seat space**: origin on the bus floor under the passenger's head. Seat cushion top at y = 0.42, cushion x from -0.21 to 0.21, z from -0.22 to 0.18. The seat back starts at z = 0.2 and leans back. The seat in front has its back at about z = -0.63, so knees and feet must stay in front of the cushion but behind z = -0.55. Feet on the floor (y = 0). Head (eyes) at about y = 1.18, z = 0. Hands rest on the thighs at about (±0.13, 0.59, -0.25). `legs` contains everything that never moves: seat of the trousers, thighs, knees, shins, boots.
- **Torso space**: origin = the pelvis point, at seat-space (0, 0.50, 0.10) when sitting straight. +y runs up the spine to the neck point at (0, TORSO_LENGTH, 0) with TORSO_LENGTH = 0.56 (seat-space (0, 1.06, 0.07), just inside the helmet's neck ring, radius 0.13). The renderer turns and stretches this space so the neck point always meets the helmet, and turns it with half of the head's yaw. Belly and chest towards -z. Keep the top a narrow collar (radius ≤ 0.12 at y ≥ 0.50) so it hides inside the helmet ring.
- **Arm space**: the joint at the origin, the segment along -z to (0, 0, -length). The renderer places the upper arm from shoulder to elbow and the forearm from elbow to wrist and stretches each a little if needed. Both arms use the same geometry. The forearm ends at the glove's cuff (radius about 0.045). Bulky ends (shoulder, elbow) are fine: they overlap.

Budget: at detail 0.5 at most about 4000 triangles for the whole suit (all parts together), at detail 0.3 about half. No textures, no extra materials.
