// The arrival before the bus ride: the pupils sit in a landing craft (the
// same ten seats as in the bus) that approaches Mars, enters the atmosphere
// and lands at the landing site, next to where the bus waits.
//
// Comfort: the cabin never moves relative to the pupils. Only the view
// outside changes (Mars growing, glow and dust, the landing site appearing).
//
// Contract (main.js uses only this):
//   const arrival = new Arrival(seats);   // seats: buildSeats() from bus.js
//   bus.group.add(arrival.group);         // bus-local coordinates, floor at floorY()
//   arrival.update(time, state);          // time: seconds since the arrival began
//     fills state.background (THREE.Color), state.fog (a THREE.Fog, never null),
//     state.world (true: show the Mars landscape outside), state.engine (0..1)
//
// Like everything else, the picture is a pure function of `time`.

import * as THREE from 'three';
import { ARRIVAL, WORLD } from './config.js';
import { floorY } from './bus.js';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Arrival {
  constructor(seats) {
    this.group = new THREE.Group();
    this.group.name = 'arrival';
    this.group.add(seats);
    const F = floorY();

    // Placeholder cabin: walls, floor and roof with a wide front window.
    const wall = new THREE.MeshBasicMaterial({ color: '#c9ccd0' });
    const dark = new THREE.MeshBasicMaterial({ color: '#3a3f46' });
    const box = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      this.group.add(m);
    };
    box(2.6, 0.05, 6, 0, F - 0.025, -0.4, dark);        // floor
    box(2.6, 0.05, 6, 0, F + 2.3, -0.4, wall);          // roof
    for (const s of [-1, 1]) {
      box(0.05, 0.9, 6, s * 1.3, F + 0.45, -0.4, wall); // below the side windows
      box(0.05, 0.5, 6, s * 1.3, F + 2.05, -0.4, wall); // above them
    }
    box(2.6, 2.3, 0.05, 0, F + 1.15, 2.6, wall);        // back wall
    box(2.6, 0.9, 0.05, 0, F + 0.45, -3.4, wall);       // below the front window

    // Outside: stars and Mars, ahead and a little below.
    const stars = new THREE.BufferGeometry();
    const pos = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1500; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = 2500;
      pos.push(Math.sqrt(1 - u * u) * Math.cos(a) * r, u * r, Math.sqrt(1 - u * u) * Math.sin(a) * r);
    }
    stars.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.starMaterial = new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false, transparent: true });
    this.stars = new THREE.Points(stars, this.starMaterial);
    this.group.add(this.stars);

    this.mars = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.MeshLambertMaterial({ color: '#b5532f', fog: false }),
    );
    this.group.add(this.mars);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.5);
    this.sun.position.set(1, 0.6, 0.3);
    this.group.add(this.sun);

    this.space = new THREE.Color('#000000');
    this.sky = new THREE.Color(WORLD.skyHorizon);
    this.glow = new THREE.Color('#e8803c');
    this.fog = new THREE.Fog(new THREE.Color(WORLD.skyHorizon), 1, 10);
  }

  update(time, state) {
    const A = ARRIVAL;
    // Mars: from small and far to filling the front window (angular radius).
    const approach = smooth(0, A.entryAt, time);
    const angle = THREE.MathUtils.lerp(0.06, 0.9, approach * approach);
    const dist = 2000;
    this.mars.scale.setScalar(Math.tan(angle) * dist);
    this.mars.position.set(0, floorY() + 1.2 - dist * 0.25, -dist);
    this.mars.rotation.y = time * 0.01;
    const inSpace = time < A.entryAt + 4;
    this.mars.visible = inSpace;
    this.stars.visible = inSpace;
    this.starMaterial.opacity = 1 - smooth(A.entryAt - 4, A.entryAt + 2, time);

    // Atmosphere: black space -> glowing entry -> dusty sky -> clear landing site.
    const entry = smooth(A.entryAt - 2, A.entryAt + 6, time);
    const calm = smooth(A.entryAt + 6, A.landAt - 4, time);
    state.background.copy(this.space).lerp(this.glow, entry * (1 - calm)).lerp(this.sky, calm);
    state.world = time > A.entryAt + 4;
    // Thick dust that clears after the touchdown.
    const clear = smooth(A.landAt, A.landAt + 7, time);
    // (The scene always keeps a fog, also in space where it is pushed far
    // away: switching fog off would make the headset rebuild its shaders.)
    this.fog.color.copy(state.background);
    this.fog.near = state.world ? 2 + clear * (WORLD.fogNear - 2) : 1e6;
    this.fog.far = state.world ? 25 + clear * clear * (WORLD.fogFar - 25) : 2e6;
    state.fog = this.fog;
    state.engine = smooth(A.entryAt, A.entryAt + 3, time) * (1 - smooth(A.landAt - 1, A.landAt + 1, time));
  }
}
