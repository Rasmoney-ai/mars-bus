// The arrival before the bus ride: the pupils sit in a landing craft that
// approaches Mars, enters the atmosphere and lands at the landing site, next
// to where the bus waits. Inside the round craft the ten seats stand in a
// ring, backs to the centre, each at its own window. The craft is built
// around your own seat, so everyone looks out at Mars (see cabin.js).
//
// Comfort: the cabin never moves relative to the pupils. Only the view
// outside changes (Mars growing, glow and dust, the landing site appearing).
//
// Contract (main.js uses only this):
//   const arrival = new Arrival(seat);    // seat: buildSeat() from bus.js (one seat)
//   bus.group.add(arrival.group);         // placed at your seat's origin by main.js:
//                                         // floor y = 0 under your head, facing -z,
//                                         // ring centre at (0, 0, ARRIVAL.ringRadius)
//   arrival.update(time, state);          // time: seconds since the arrival began
//     fills state.background (THREE.Color), state.fog (a THREE.Fog, never null),
//     state.world (true: show the Mars landscape outside), state.engine (0..1)
//
// Like everything else, the picture is a pure function of `time`.
//
// The parts (in src/arrival/): the cabin and the ring of seats (cabin.js),
// its screens (display.js), Mars from orbit (planet.js), and the stars, Sun,
// entry glow, dust and dust motes (outside.js).
//
// The story, with the times from ARRIVAL in config.js:
//   0 .. entryAt        coasting in space; Mars grows from a small disc to a
//                       huge planet whose horizon fills the lower view
//   entryAt .. landAt   entry: orange glow and slowly streaming gas, then
//                       thick butterscotch dust with motes rising past the
//                       windows (we are descending); the ground appears
//   landAt .. end       touchdown: a puff of dust, which settles and clears

import * as THREE from 'three';
import { ARRIVAL, WORLD } from './config.js';
import { buildCabin, buildSeatRing, buildSunPatches, screenLayout } from './arrival/cabin.js';
import { Displays } from './arrival/display.js';
import { buildPlanet, CANYON_LON } from './arrival/planet.js';
import { buildStars, buildSun, buildDustDome, buildPlasma, buildMotes, MOTE_SPAN } from './arrival/outside.js';

const DEG = Math.PI / 180;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Integral of smooth(a, b, x) from -infinity to t (closed form, so motion
// driven by a smooth speed stays a pure function of time).
const smoothIntegral = (a, b, t) => {
  if (t <= a) return 0;
  if (t >= b) return (b - a) * 0.5 + (t - b);
  const u = (t - a) / (b - a);
  return (b - a) * (u * u * u - 0.5 * u * u * u * u);
};
const lerp = THREE.MathUtils.lerp;

// The look over time (tune here).
const LOOK = {
  // Mars: distance from its centre in planet radii, start and at entry.
  startDistance: 6.5,
  entryDistance: 1.12,
  // Elevation (degrees) of the planet's upper edge seen from the cabin:
  // a little above eye height, so it shows over the heads in front.
  limbStart: 9,
  limbEnd: 9,
  azimuth: 16,             // degrees, + = to the right (inside your window)
  renderDistance: 2000,    // where the planet's centre is drawn (m)
  spinPerSecond: 0.009,    // radians per second
  tilt: 0.25,              // the planet's axis tilted a little (radians)
  // Direction towards the Sun (cabin space): left, a little behind, above.
  sun: new THREE.Vector3(-0.72, 0.32, 0.55).normalize(),
  // Colours
  glowDeep: new THREE.Color('#8e2f12'),
  glowBright: new THREE.Color('#e5793e'),
  dust: new THREE.Color('#c49a70'),
  dustLanding: new THREE.Color('#b98b62'),
  cabinSpace: new THREE.Color(0.8, 0.83, 0.88),
  cabinEntry: new THREE.Color(1.0, 0.88, 0.78),
  cabinDust: new THREE.Color(1.0, 0.94, 0.86),
  cabinLanded: new THREE.Color(1.0, 0.97, 0.93),
};

export class Arrival {
  constructor(seat) {
    this.group = new THREE.Group();
    this.group.name = 'arrival';

    // --- Inside: seats and cabin ----------------------------------------
    const seats = buildSeatRing(seat);
    this.group.add(seats);
    // The seats are lit like the cabin and not fogged (the cabin air is clear).
    this.seatMaterials = [];
    seats.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (this.seatMaterials.some((s) => s.material === m)) continue;
        m.fog = false;
        this.seatMaterials.push({ material: m, color: m.color.clone() });
      }
    });

    const cabin = buildCabin();
    this.cabinMaterial = cabin.material;
    this.cabinTriangles = cabin.triangles;
    this.group.add(cabin.mesh);

    // Sunlight falling in through the windows while in space.
    this.sunPatches = buildSunPatches(LOOK.sun);
    this.group.add(this.sunPatches.mesh);

    this.displays = new Displays();
    const screens = this.displays.buildMesh(screenLayout());
    this.group.add(screens);

    // --- Outside --------------------------------------------------------
    // Everything outside is centred on the cabin (the centre of the ring).
    this.outside = new THREE.Group();
    this.outside.name = 'arrival-outside';
    this.outside.position.set(0, 1.2, ARRIVAL.ringRadius);
    this.group.add(this.outside);

    const stars = buildStars();
    this.stars = stars;
    this.outside.add(stars.points);
    const sun = buildSun(LOOK.sun);
    this.sun = sun;
    this.outside.add(sun.sprite);

    this.planet = buildPlanet();
    this.planetTilt = new THREE.Group();
    this.planetTilt.add(this.planet.group);
    this.outside.add(this.planetTilt);

    this.dome = buildDustDome();
    this.outside.add(this.dome.mesh);
    this.plasma = buildPlasma();
    this.outside.add(this.plasma.mesh);
    this.motes = buildMotes();
    this.outside.add(this.motes.group);

    this.space = new THREE.Color('#000000');
    this.fog = new THREE.Fog(new THREE.Color(WORLD.skyHorizon), 1e6, 2e6);
    this.worldFog = new THREE.Color(WORLD.skyHorizon);
    this._c = new THREE.Color();
    this._tint = new THREE.Color();
    this._v = new THREE.Vector3();
    this.screenTime = null;
  }

  // Distance to Mars in planet radii at a time in space (exponential
  // approach: the planet grows slowly at first, then faster).
  marsDistance(time) {
    const x = Math.min(1, Math.max(0, time / ARRIVAL.entryAt));
    return LOOK.startDistance * Math.pow(LOOK.entryDistance / LOOK.startDistance, x);
  }

  update(time, state) {
    const A = ARRIVAL, L = LOOK;
    const entry = A.entryAt, land = A.landAt;

    // --- Phase weights (all smooth) --------------------------------------
    const glowIn = smooth(entry - 1.5, entry + 2.5, time);     // dome covers space
    const glowPeak = smooth(entry, entry + 4, time) * (1 - smooth(entry + 5, entry + 10, time));
    const dustIn = smooth(entry + 6, entry + 10, time);        // glow -> dust colour
    const descentClear = smooth(entry + 10, land + 1, time);         // dust thins while descending
    const puff = smooth(land - 0.5, land + 1.2, time) * (1 - smooth(land + 2, land + 12, time));
    const settled = smooth(land + 2, land + 14, time);

    // --- Mars from orbit --------------------------------------------------
    const inSpace = time < entry + 4;
    this.planet.group.visible = inSpace;
    this.stars.points.visible = inSpace;
    this.sun.sprite.visible = inSpace;
    if (inSpace) {
      const d = this.marsDistance(time);
      const radius = Math.asin(1 / d); // angular radius
      const limb = lerp(L.limbStart, L.limbEnd, Math.min(1, time / entry)) * DEG;
      const el = limb - radius, az = L.azimuth * DEG;
      const R = L.renderDistance;
      this.planetTilt.position.set(
        Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, -Math.cos(az) * Math.cos(el) * R,
      );
      this.planetTilt.rotation.set(-0.45, 0, L.tilt);
      this.planetTilt.scale.setScalar(R / d);
      // Spin: the canyon faces us about two thirds of the way in.
      this.planet.group.rotation.y = -Math.PI / 2 - (CANYON_LON - Math.PI) - 0.55 + time * L.spinPerSecond;
      // Sun direction in world space for the planet's shader.
      this.group.updateWorldMatrix(true, false);
      this._v.copy(L.sun).transformDirection(this.group.matrixWorld);
      this.planet.uniforms.sunDir.value.copy(this._v);
      this.planet.uniforms.glowAmount.value = smooth(entry - 2, entry + 2.5, time) * 0.85;
      this.planet.atmoUniforms.opacity.value = (1 - smooth(entry - 2, entry + 1, time)) * (1 - 0.5 * smooth(entry - 10, entry - 2, time));
      const fadeStars = 1 - smooth(entry - 4, entry + 1, time);
      this.stars.material.opacity = fadeStars;
      this.sun.material.opacity = fadeStars;
    }
    const sunlight = 0.2 * (1 - smooth(entry - 5, entry, time));
    this.sunPatches.material.opacity = sunlight;
    this.sunPatches.mesh.visible = sunlight > 0.002;

    // --- Glow and dust around the craft ----------------------------------
    const domeColor = this._c.copy(L.glowDeep).lerp(L.glowBright, glowPeak)
      .lerp(L.dust, dustIn).lerp(L.dustLanding, puff);
    this.dome.material.color.copy(domeColor);
    const domeOpacity = Math.max(glowIn * (1 - 0.6 * descentClear), puff * 0.75) * (1 - settled);
    this.dome.material.opacity = domeOpacity;
    this.dome.mesh.visible = domeOpacity > 0.002;

    this.plasma.uniforms.time.value = time;
    this.plasma.uniforms.intensity.value = glowPeak * 0.45;
    this.plasma.mesh.visible = glowPeak > 0.002;

    // Dust motes: rising past the windows while we descend (speed 0 -> v
    // -> 0 at touchdown), then blown outwards by the engines.
    const riseSpeed = 1.4; // m/s
    const rise = riseSpeed * (smoothIntegral(entry + 7, entry + 10, time) - smoothIntegral(land - 3, land, time));
    const o = ((rise % MOTE_SPAN) + MOTE_SPAN) % MOTE_SPAN;
    this.motes.b.position.y = -6 + o;
    this.motes.a.position.y = -6 + o - MOTE_SPAN;
    const blow = Math.max(0, time - land);
    this.motes.group.scale.set(1 + blow * 0.12, 1 + blow * 0.02, 1 + blow * 0.12);
    const moteOpacity = smooth(entry + 6, entry + 10, time) * (1 - smooth(land + 3, land + 10, time)) * 0.8;
    this.motes.material.opacity = moteOpacity;
    this.motes.group.visible = moteOpacity > 0.002;

    // --- Sky, fog and world -----------------------------------------------
    state.background.copy(this.space).lerp(L.glowDeep, glowIn).lerp(L.dust, dustIn)
      .lerp(this.worldFog, settled);
    state.world = time > entry + 7;
    // (The scene always keeps a fog, also in space where it is pushed far
    // away: switching fog off would make the headset rebuild its shaders.)
    if (state.world) {
      this.fog.color.copy(domeColor).lerp(this.worldFog, settled);
      const far = lerp(18, 140, descentClear) * (1 - 0.6 * puff);
      this.fog.near = lerp(6, WORLD.fogNear, settled * settled);
      this.fog.far = lerp(far, WORLD.fogFar, settled * settled * settled);
    } else {
      this.fog.color.copy(state.background);
      this.fog.near = 1e6;
      this.fog.far = 2e6;
    }
    state.fog = this.fog;

    // Engine: a low rumble through the entry, the landing burn, then quiet.
    const rumble = smooth(entry - 1, entry + 2, time) * (1 - smooth(entry + 7, entry + 10, time)) * 0.45;
    const burn = smooth(entry + 8, entry + 10, time) * (1 - smooth(land - 0.3, land + 1.5, time));
    state.engine = Math.min(1, rumble + burn);

    // --- Cabin light: cool in space, warm during the entry ----------------
    const tint = this._tint.copy(L.cabinSpace).lerp(L.cabinEntry, glowPeak + (1 - glowPeak) * glowIn * (1 - dustIn) * 0.5)
      .lerp(L.cabinDust, dustIn * (1 - settled)).lerp(L.cabinLanded, settled);
    this.cabinMaterial.color.copy(tint);
    for (const s of this.seatMaterials) s.material.color.copy(s.color).multiply(tint);

    // --- Screens ------------------------------------------------------------
    // (Text changes at most four times a second; nothing is redrawn or
    // allocated in between.)
    const tq = Math.floor(time * 4) / 4;
    if (tq !== this.screenTime) {
      this.screenTime = tq;
      this.displays.update(this.screenInfo(tq));
    }
  }

  // What the screens show at a time (quantised by the caller).
  screenInfo(t) {
    const A = ARRIVAL, entry = A.entryAt, land = A.landAt;
    const blink = Math.floor(t) % 2 === 0;
    if (t < entry) {
      const alt = (this.marsDistance(t) - 1) * 3390e3;
      const alt2 = lerp(alt, 125e3, smooth(entry - 6, entry, t));
      return {
        phase: 'space', title: 'PÅ VEJ MOD MARS', altitude: alt2,
        speed: lerp(4200, 5600, t / entry), progress: 0.46 * t / entry,
        note: t < entry - 6 ? 'Autopilot: kurs mod landingsstedet' : 'Varmeskjold klar · spænd selen', blink,
      };
    }
    if (t < entry + 9) {
      const u = (t - entry) / 9;
      return {
        phase: 'entry', title: 'IND I ATMOSFÆREN', altitude: lerp(125e3, 9e3, smooth(0, 1, u)),
        speed: lerp(5600, 450, smooth(0, 1, u)), progress: 0.46 + 0.3 * u,
        note: 'Varmeskjold: 1.300 °C · alt OK', blink,
      };
    }
    if (t < land) {
      const u = (t - entry - 9) / (land - entry - 9);
      const s = 1 - smooth(0, 1, u);
      return {
        phase: 'descent', title: 'LANDING', altitude: 9000 * s * s,
        speed: lerp(2, 450, s), progress: 0.76 + 0.24 * u,
        note: 'Bremseraketter tændt · støv udenfor', blink,
      };
    }
    return {
      phase: 'landed', title: 'LANDET PÅ MARS', altitude: 0, speed: 0, progress: 1,
      note: 'Velkommen! Bussen venter udenfor', blink,
    };
  }
}
