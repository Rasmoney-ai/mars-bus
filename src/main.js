// Mars-bussen: wires the modules together and runs the frame loop.
//
// Each frame: clock -> ride time t -> timeline (bus pose, texts, cues) ->
// bus, landscape, passengers, screens -> render. Nothing moves by adding up
// small steps; everything is computed from t.

import * as THREE from 'three';
import { RENDER, SEATS, NARRATION, NETWORK, ARRIVAL, SPLASH } from './config.js';
import { Path, ROUTE } from './route.js';
import { Timeline, smooth } from './timeline.js';
import { createWorld } from './terrain.js';
import { Bus, buildSeat, floorY, seatOrigin, seatPanelMatrix, screenPlacements } from './bus.js';
import { Arrival } from './arrival.js';
import { loadFonts } from './style.js';
import { Splash } from './splash.js';
import { PassengerView } from './passengers.js';
import { PassengerSimulation } from './simulated.js';
import { UserHands } from './hands.js';
import { LocalClock } from './clock.js';
import { Sound } from './audio.js';
import { Narration } from './narration.js';
import { RoverMotion } from './rover.js';
import { CabinScreens } from './ui/screens.js';
import { SeatPanel, PanelInteraction } from './ui/panel.js';
import { DomUI } from './ui/dom.js';
import { DesktopControls } from './desktop.js';
import { VRSession } from './xr.js';
import { createNetwork, roomName, POSE_LENGTH } from './network.js';

// The typefaces must be there before the signs and screens are painted.
await loadFonts();

// --- Settings (start page or URL: ?seat=3&comfort=1&sim=0&speak=0&voice=rasmus&debug)
// ?room=<name> joins the shared ride with that name (see network.js).

const params = new URLSearchParams(location.search);
const settings = {
  seat: clampSeat(parseInt(params.get('seat') || '1', 10)),
  comfort: params.get('comfort') === '1',
  simulated: params.get('sim') !== '0',
  speak: params.get('speak') !== '0',
  voice: NARRATION.voices[params.get('voice')] ? params.get('voice') : NARRATION.defaultVoice,
  debug: params.has('debug'),
};

function clampSeat(n) {
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), SEATS.count) : 1;
}

function saveSettingsToUrl() {
  const p = new URLSearchParams(location.search);
  p.set('seat', String(settings.seat));
  if (settings.comfort) p.set('comfort', '1'); else p.delete('comfort');
  if (!settings.simulated) p.set('sim', '0'); else p.delete('sim');
  if (settings.voice !== NARRATION.defaultVoice) p.set('voice', settings.voice); else p.delete('voice');
  history.replaceState(null, '', `${location.pathname}?${p.toString()}`);
}

// --- Renderer and scene -----------------------------------------------------

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDER.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(RENDER.foveation);
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, RENDER.near, RENDER.far);
const outsideCamera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, RENDER.far);

// The route, the landscape (which also grades the road heights) and the timeline.
const path = new Path(ROUTE);
const world = createWorld(path);
const timeline = new Timeline(path);
scene.add(world.group, world.sky);
scene.fog = world.fog;
scene.background = world.background;

// The bus, with the passenger's "rig" (the real floor under their head).
const bus = new Bus();
scene.add(bus.group);
const rig = new THREE.Group();
rig.name = 'rig';
bus.group.add(rig, outsideCamera);
rig.add(camera);

// Light for the moving objects (passengers, gloves, wheels). The landscape
// and cabin have their light baked in.
scene.add(new THREE.HemisphereLight('#fff4e8', '#5a4a42', 2.0));
const cabinLight = new THREE.DirectionalLight('#ffffff', 1.3);
cabinLight.position.set(0.6, 4, 1.5);
bus.group.add(cabinLight, cabinLight.target);

const screens = new CabinScreens(bus, screenPlacements(), timeline);

// The arrival in the landing craft before the bus ride (see arrival.js).
// The craft stands where the lander stands at the landing site.
const arrival = new Arrival(buildSeat());
// In the craft the seats stand in a ring facing out (see ARRIVAL.ringRadius).
// The craft is built around your own seat, so you face Mars from wherever
// you sit; the others sit around the ring in seat-number order.
const ring = { v: new THREE.Vector3(), r: new THREE.Matrix4(), t: new THREE.Matrix4() };
function ringPlace(seat, m) {
  const n = SEATS.count, R = ARRIVAL.ringRadius;
  const k = (((seat - settings.seat) % n) + n) % n;
  seatOrigin(settings.seat, ring.v);
  m.makeTranslation(ring.v.x, ring.v.y, ring.v.z + R);
  m.multiply(ring.r.makeRotationY((-k * 2 * Math.PI) / n));
  return m.multiply(ring.t.makeTranslation(0, 0, -R));
}
bus.group.add(arrival.group);
const arrivalState = { background: new THREE.Color(), fog: world.fog, world: true, engine: 0 };
const landerPose = {
  x: world.layout.lander.x, z: world.layout.lander.z,
  // The craft's deck stands higher above the ground than the bus floor.
  y: world.terrain.heightAt(world.layout.lander.x, world.layout.lander.z) + Math.max(0, ARRIVAL.deckHeight - floorY()),
  heading: timeline.poseAt(ARRIVAL.seconds).heading, s: 0, v: 0,
};
let arrivalShown = null;
function showArrival(on) {
  if (on !== arrivalShown) {
    arrivalShown = on;
    arrival.group.visible = on;
    bus.model.visible = bus.extras.visible = bus.stands.visible = !on;
    screens.info.mesh.visible = screens.dash.mesh.visible = !on;
    world.lander.visible = !on; // we are sitting in it
  }
  const outside = !on || arrivalState.world;
  world.group.visible = world.sky.visible = outside;
  scene.background = on ? arrivalState.background : world.background;
  scene.fog = on ? arrivalState.fog : world.fog;
}
const passengers = new PassengerView();
bus.group.add(passengers.group);
const simulation = new PassengerSimulation(timeline, world.layout);
const hands = new UserHands(renderer, rig);
// The shared ride (?room=<name>): one clock for the whole bus and the other
// passengers' real poses from the relay. Without a room: the solo ride.
const network = createNetwork({
  params,
  seat: params.has('seat') ? settings.seat : null, // no seat in the address: the first free one
  duration: timeline.duration,
});
const shared = network !== null;
const clock = shared ? network.clock : new LocalClock(timeline.duration);
if (shared) settings.comfort = false;
const sound = new Sound();
const rover = new RoverMotion(world.rover, world.layout.rover, world.layout.stop.cliff,
  timeline.stops.find((st) => st.id === 'cliff').arrival, world.terrain);
const narration = new Narration(timeline, sound);
narration.setEnabled(settings.speak);
narration.setVoice(settings.voice);

// Fade to black (comfort mode): a small black sphere around the eyes.
const fade = new THREE.Mesh(
  new THREE.SphereGeometry(0.3, 16, 8),
  new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, fog: false }),
);
fade.renderOrder = 1000;
fade.frustumCulled = false;
camera.add(fade);

// --- Actions ------------------------------------------------------------------

let autoPaused = false;
let offSince = null; // when the headset was last taken off (or its menu opened)
let userEyeReset = false;
// VR: how much your seat is raised or lowered so your eyes end up at
// SEATS.eyeHeight (measured shortly after entering VR and after recentering).
let seatLift = 0;
let calibrateIn = 0;
// VR: where you sit and which way you face in the headset's own tracking
// space, if the ride had to be turned to fit (see startRide).
const align = { yaw: 0, x: 0, z: 0 };
let comfortSwitch = null;
const SWITCH_HALF = 0.35; // seconds to fade out (and in again)

// Move to another seat (in the shared ride: once the relay has given it to us).
function setSeat(n) {
  settings.seat = clampSeat(n);
  applySeat();
  dom.refreshSettings();
  saveSettingsToUrl();
}

const actions = {
  selectSeat(n) {
    if (shared) network.claimSeat(clampSeat(n));
    else setSeat(n);
  },
  setComfort(on) {
    if (shared) on = false; // no comfort mode in the shared ride
    settings.comfort = on;
    dom.refreshSettings();
    saveSettingsToUrl();
  },
  setSimulated(on) {
    settings.simulated = on;
    dom.refreshSettings();
    saveSettingsToUrl();
  },
  // During the ride, switching comfort mode fades through black, so the
  // view never jumps.
  toggleComfort() {
    if (shared) return;
    if (!clock.playing) actions.setComfort(!settings.comfort);
    else if (!comfortSwitch) comfortSwitch = { to: !settings.comfort, start: performance.now(), done: false };
  },
  toggleSimulated() { actions.setSimulated(!settings.simulated); },
  setVoice(key) {
    settings.voice = key;
    narration.setVoice(key);
    dom.refreshSettings();
    saveSettingsToUrl();
  },
  async enterVR() {
    sound.unlock();
    try {
      await vr.enter();
    } catch (err) {
      dom.setVRStatus(true, `Kunne ikke starte VR: ${err.message || err}`);
    }
  },
  startDesktop() {
    sound.unlock();
    dom.showHud();
    desktop.enabled = true;
    if (shared) {
      // The shared ride starts for everyone at once (teacher's page or seat panel).
      network.setActive(true);
      return;
    }
    if (clock.getTime() >= timeline.duration) clock.seek(0);
    clock.play();
  },
  togglePlay() {
    sound.unlock();
    if (clock.playing) clock.pause(); else clock.play();
  },
  play() { clock.play(); },
  pause() { clock.pause(); },
  restart() { clock.restart(); },
  seek(t) { clock.seek(t); },
  seekBy(dt) { clock.seek(clock.getTime() + dt); },
  nextStop() {
    const t = clock.getTime();
    const next = timeline.stopTimes().find((s) => s > t + 0.5);
    clock.seek(next ?? timeline.duration);
  },
  prevStop() {
    const t = clock.getTime();
    const prev = timeline.stopTimes().filter((s) => s < t - 1.5).pop();
    clock.seek(prev ?? 0);
  },
  toggleMute() { sound.setMuted(!sound.muted); },
  toggleHelp() { dom.toggleHelp(); },
  showMenu() {
    if (shared) network.setActive(false);
    else clock.pause();
    desktop.enabled = false;
    dom.showStart();
  },
};

function applySeat() {
  seatOrigin(settings.seat, arrival.group.position);
  seatOrigin(settings.seat, rig.position);
  rig.rotation.y = 0;
  if (vr.active) {
    rig.position.y += seatLift;
    const c = Math.cos(align.yaw), s = Math.sin(align.yaw);
    rig.rotation.y = -align.yaw;
    rig.position.x -= c * align.x - s * align.z;
    rig.position.z -= s * align.x + c * align.z;
  }
  panel.mesh.matrix.copy(seatPanelMatrix(settings.seat));
  hands.setSeat(settings.seat);
}

// Personal screen in front of the seat (buttons in VR).
const panel = new SeatPanel((id) => {
  sound.unlock();
  if (id === 'pause') clock.pause();
  else if (id === 'play') clock.play();
  else if (id === 'restart') clock.restart();
  else if (id === 'comfort') actions.toggleComfort();
});
panel.mesh.matrixAutoUpdate = false;
bus.group.add(panel.mesh);
const interaction = new PanelInteraction(renderer, rig, panel, hands);

// The start screen in VR (solo ride): stars, Mars and a Start button. While
// it is shown, everything else but your hands is hidden.
const splash = new Splash({
  bus,
  textures: { map: arrival.planet.uniforms.map.value, detail: arrival.planet.uniforms.detail.value },
  controllers: interaction.controllers, rays: interaction.rays, camera,
  onStart() { sound.unlock(); },
  onBlack: startRide,
});
rig.add(splash.group);
let hiddenBySplash = null;
function coverRide(on) {
  if (on && !hiddenBySplash) {
    hiddenBySplash = [...scene.children, ...bus.group.children]
      .filter((o) => o.visible && !o.isLight && o !== bus.group && o !== rig);
    for (const o of hiddenBySplash) o.visible = false;
  } else if (!on && hiddenBySplash) {
    for (const o of hiddenBySplash) o.visible = true;
    hiddenBySplash = null;
  }
}
function openSplash() {
  clock.pause();
  clock.seek(0);
  splash.open(performance.now());
  coverRide(true);
}
function closeSplash() {
  splash.close();
  coverRide(false);
}
// Start was pressed, and the picture is black. The headset may have been
// started by the teacher, so fit the ride to the one who wears it now.
function startRide(from) {
  coverRide(false);
  const far = Math.hypot(from.x - align.x, from.z - align.z) > SPLASH.alignDistance;
  const turn = Math.abs(Math.atan2(Math.sin(from.yaw - align.yaw), Math.cos(from.yaw - align.yaw)));
  if (far || turn > THREE.MathUtils.degToRad(SPLASH.alignYawDeg)) Object.assign(align, from);
  calibrateIn = 0;
  calibrateEyes();
  applySeat();
  clock.play();
}

const dom = new DomUI(timeline, settings, actions);
const desktop = new DesktopControls(renderer.domElement, camera, outsideCamera, actions);

// Desktop: clicking the seat panel presses its buttons (handy for testing).
const clickRay = new THREE.Raycaster();
desktop.onClick = (x, y) => {
  if (desktop.outside) return;
  const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  clickRay.setFromCamera(ndc, camera);
  const hit = clickRay.intersectObject(panel.mesh, false)[0];
  if (hit) panel.press(panel.hitTest(hit.uv));
};

const vr = new VRSession(renderer, {
  onStart() {
    userEyeReset = true;
    seatLift = vr.floorLevel ? 0 : SEATS.eyeHeight;
    Object.assign(align, { yaw: 0, x: 0, z: 0 });
    calibrateIn = 10; // frames, so the headset pose has settled
    dom.hideAll();
    desktop.enabled = false;
    applySeat();
    autoPaused = false;
    if (shared) {
      // Everyone waits in the bus until the ride is started for all.
      network.setActive(true);
      return;
    }
    // A new ride begins at the start screen; a ride left halfway goes on.
    const t = clock.getTime();
    if (t <= 0 || t >= timeline.duration) openSplash();
    else clock.play();
  },
  onEnd() {
    closeSplash();
    offSince = null;
    if (shared) network.setActive(false);
    else clock.pause();
    applySeat();
    dom.showStart();
    onResize();
  },
  onVisibility(state) {
    // Solo ride: pause while the Quest menu is open, continue afterwards.
    // The shared ride goes on for everyone else, so it is never paused here.
    if (shared) return;
    // After the ride, a headset that has been off gets ready for the next pupil.
    if (state !== 'visible') offSince ??= Date.now();
    else {
      const off = offSince === null ? 0 : (Date.now() - offSince) / 1000;
      offSince = null;
      if (off >= SPLASH.offSecondsBeforeReset && clock.getTime() >= timeline.duration) openSplash();
    }
    if (state !== 'visible' && clock.playing) {
      clock.pause();
      autoPaused = true;
    } else if (state === 'visible' && autoPaused) {
      autoPaused = false;
      clock.play();
    }
  },
  onReset() {
    Object.assign(align, { yaw: 0, x: 0, z: 0 });
    applySeat();
    calibrateIn = 3;
    panel.flash('Billedet er rettet ind', performance.now());
  },
});

applySeat();

// --- Shared ride: start page status, our seat, and our own pose -----------------

let offlineSince = 0;
function refreshShared() {
  dom.setShared({
    room: network.room, status: network.status, seat: network.seat,
    peers: network.peers, control: network.control,
  });
  if (network.status === 'online') offlineSince = 0;
  else if (!offlineSince) offlineSince = performance.now();
}
if (shared) {
  network.onSeat = (seat) => { if (seat !== settings.seat) setSeat(seat); };
  network.onChange = refreshShared;
  network.onDenied = () => panel.flash('Læreren styrer turen', performance.now());
  refreshShared();
} else if (params.get('room')) {
  // A room was asked for, but there is no relay (or the name is not usable).
  dom.setShared({ room: roomName(params.get('room')), status: 'unavailable', seat: null, peers: [], control: false });
}

// Our own head and hands in seat space (the floor of the bus under our
// head), sent a few times a second while riding. See relay/PROTOCOL.md.
const ownPose = new Array(POSE_LENGTH).fill(0);
let poseSentAt = 0;
function sendOwnPose(now) {
  const riding = vr.active || desktop.enabled;
  if (!riding || network.seat !== settings.seat || now - poseSentAt < 1000 / NETWORK.sendHz) return;
  poseSentAt = now;
  const lift = vr.active ? seatLift : 0;
  const d = ownPose;
  camera.position.toArray(d, 0);
  d[1] += lift;
  camera.quaternion.toArray(d, 3);
  ['left', 'right'].forEach((side, i) => {
    const o = 7 + 8 * i;
    const wrist = vr.active ? hands.wrist(side) : null;
    d[o] = wrist ? (hands.pointing(side) ? 2 : 1) : 0;
    if (!wrist) return;
    wrist.position.toArray(d, o + 1);
    d[o + 2] += lift;
    wrist.quaternion.toArray(d, o + 4);
  });
  network.sendPose(d);
}

// The guide's ceiling speaker, above and a little ahead of your seat; the
// listener is your head, both in bus coordinates, so the voice stays up in
// the roof when you turn your head.
const spk = { m: new THREE.Matrix4(), inv: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(),
  head: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3(), pos: new THREE.Vector3() };
function placeSpeaker() {
  seatOrigin(settings.seat, spk.pos);
  spk.pos.set(0, spk.pos.y + NARRATION.speaker.height, spk.pos.z - NARRATION.speaker.ahead);
  spk.inv.copy(bus.group.matrixWorld).invert();
  spk.m.multiplyMatrices(spk.inv, camera.matrixWorld).decompose(spk.head, spk.q, spk.s);
  spk.fwd.set(0, 0, -1).applyQuaternion(spk.q);
  spk.up.set(0, 1, 0).applyQuaternion(spk.q);
  narration.setListener(spk.pos, spk.head, spk.fwd, spk.up);
}

// Raise or lower the seat, so your eyes are at SEATS.eyeHeight.
function calibrateEyes() {
  const y = camera.position.y;
  if (!SEATS.autoEyeHeight || y <= -1 || y >= 2.5 || y === 0) return;
  seatLift = SEATS.eyeHeight - y;
  applySeat();
  userEyeReset = true;
}

// --- Frame loop -----------------------------------------------------------------

const view = { pose: {}, fade: 0, phase: null };
const NO_PASSENGERS = [];
let lastT = clock.getTime();
let userEye = SEATS.eyeHeight;
let lastFrame = performance.now();
let fps = 0, frames = 0, fpsStart = performance.now();

function frame() {
  const now = performance.now();
  const frameDt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  // May start the ride (at black), so before the ride time is read.
  interaction.hideRays();
  const splashFade = vr.active ? splash.update(now, frameDt, narration.ready) : 0;
  const t = clock.getTime();

  // Sound cues passed since the last frame (not when jumping in time).
  if (clock.playing && t > lastT && t - lastT < 0.5) timeline.eventsBetween(lastT, t, (e) => sound.cue(e));
  lastT = t;

  let switchFade = 0;
  if (comfortSwitch) {
    const e = (now - comfortSwitch.start) / 1000;
    if (e < SWITCH_HALF) switchFade = smooth(e / SWITCH_HALF);
    else {
      if (!comfortSwitch.done) {
        comfortSwitch.done = true;
        actions.setComfort(comfortSwitch.to);
      }
      switchFade = 1 - smooth((e - SWITCH_HALF) / SWITCH_HALF);
      if (e >= 2 * SWITCH_HALF) comfortSwitch = null;
    }
  }

  timeline.view(t, settings.comfort, view);
  const inArrival = view.phase.type === 'arrival';
  if (inArrival) arrival.update(t - view.phase.t0, arrivalState);
  if (splash.covering) {
    scene.background = splash.background;
    scene.fog = arrivalState.fog; // far away; no fog at all would rebuild the shaders
  } else showArrival(inArrival);
  bus.setPose(inArrival ? landerPose : view.pose);
  // World matrices of everything in the bus (panel, rig, hands) must match
  // this frame's bus pose before the hands and buttons are checked.
  bus.group.updateMatrixWorld(true);
  world.update(inArrival ? landerPose : view.pose);
  rover.update(t);

  const status = timeline.status(t, settings.comfort, view.pose);
  screens.update(status, view, clock.playing, now);
  // Simulated classmates follow your own eye height (slowly, so they do not
  // bob when you move your head).
  if (vr.active && calibrateIn > 0 && --calibrateIn === 0) calibrateEyes();
  const eye = camera.position.y + (vr.active ? seatLift : 0);
  if (vr.active && eye > 0.5 && eye < 2.2) {
    if (userEyeReset) { userEye = eye; userEyeReset = false; }
    userEye += (eye - userEye) * Math.min(1, frameDt / 4);
  }
  // The others in the bus: real passengers in the shared ride, otherwise the
  // simulated ones.
  const others = shared ? network.passengers(now)
    : settings.simulated ? simulation.update(t, userEye) : NO_PASSENGERS;
  passengers.update(others, settings.seat, inArrival ? ringPlace : null);

  if (vr.active) {
    hands.update();
    if (!splash.covering) interaction.update();
  }
  if (shared) sendOwnPose(now);
  let line = status.big ? `${status.title} ${status.big}` : status.title;
  if (shared) {
    if (offlineSince && now - offlineSince > 3000) line = 'Forbindelsen er afbrudt. Prøver igen …';
    else if (t <= 0 && !clock.playing) line = 'Venter på afgang';
    if (settings.debug) line += ` · ${network.riders} om bord · ${network.rtt === null ? '?' : Math.round(network.rtt)} ms`;
  }
  panel.update({
    playing: clock.playing,
    started: t > 0,
    ended: t >= timeline.duration,
    comfort: settings.comfort,
    // Shared ride: no buttons on the seat screen, only texts. The teacher's
    // page steers the ride (a pupil who feels unwell takes the headset off).
    buttons: !shared,
    line: settings.debug ? `${line} · ${fps} fps` : line,
  }, now);

  const fadeLevel = Math.max(view.fade, switchFade, splashFade);
  fade.visible = fadeLevel > 0.001;
  fade.material.opacity = fadeLevel;
  sound.setEngine(inArrival ? arrivalState.engine * 3 : view.pose.v, clock.playing);
  narration.update(t, clock.playing);
  placeSpeaker();

  if (!vr.active) desktop.apply();
  dom.update(t, clock.playing, status, fps, now);

  renderer.render(scene, vr.active ? camera : desktop.activeCamera);

  frames++;
  if (now - fpsStart >= 1000) {
    fps = Math.round((frames * 1000) / (now - fpsStart));
    frames = 0;
    fpsStart = now;
  }
}

function onResize() {
  if (renderer.xr.isPresenting) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = outsideCamera.aspect = w / h;
  camera.updateProjectionMatrix();
  outsideCamera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

// Compile all shaders up front, so nothing stalls in the middle of the ride.
// Everything visible at once, the landing craft too.
arrival.group.visible = bus.model.visible = bus.extras.visible = true;
screens.info.mesh.visible = screens.dash.mesh.visible = world.lander.visible = true;
world.group.visible = world.sky.visible = true;
fade.visible = true;
splash.group.visible = splash.button.mesh.visible = true;
interaction.cursor.visible = true;
for (const r of interaction.rays) r.visible = true;
renderer.compile(scene, camera);
arrivalShown = null; // the first frame sets what is shown
fade.visible = false;
splash.group.visible = false;
interaction.cursor.visible = false;
for (const r of interaction.rays) r.visible = false;

renderer.setAnimationLoop(frame);

vr.checkSupport().then(({ supported, message }) => dom.setVRStatus(supported, message));
dom.setReady();

// For testing in the browser console.
window.marsbus = { arrival, clock, timeline, settings, narration, actions, renderer, scene, network, desktop, world, panel, interaction, splash, vr, hands, camera, rig, bus, passengers, simulation };
