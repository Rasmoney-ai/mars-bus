// The start screen in VR, in the same style as the one in Mars-Lab: a still
// sky of stars all the way round, and Mars with the bus driving on it, a title
// and a Start button that calmly follow your gaze. It waits until Start is pressed, so the
// teacher can open the ride on every headset before the pupils put them on.
// Then everything fades to black, and the ride begins.
//
// Lives in the rig (the headset's own tracking space, floor at y = 0).
// While it is shown main.js hides the bus and the landscape. All sizes and
// times are in SPLASH in config.js.

import * as THREE from 'three';
import { SPLASH } from './config.js';
import { buildPlanet } from './arrival/planet.js';
import { buildStars } from './arrival/outside.js';
import { buildMiniBus } from './bus.js';
import { CanvasScreen, roundRect } from './ui/screens.js';
import { smooth } from './timeline.js';
import { C, titleFont, textFont } from './style.js';

const COLORS = {
  background: '#0b0304', skyTop: '#040103', skyMiddle: '#1b0706',
};
const PX = 1000;           // canvas pixels per metre
const LEFT = -0.98;        // left edge of the text (m)
const TEXT = { w: 1.0, h: 1.25 };
const BUTTON = { w: 0.72, h: 0.22, y: -0.39 };
// The bus on top of the planet: metres on the start screen per bus metre, and
// how it is turned (radians): towards you, along the rim, and its heading.
const PLANET = { r: 0.62, x: 0.74, y: -0.04, z: -0.35 };
const BUS = { scale: 0.03, lean: 0.3, along: -0.35, heading: -Math.PI / 2 - 0.42 };
const AIM_MARGIN = 0.06;   // a little air around the button makes it easier to hit
const SUN = new THREE.Vector3(-0.72, 0.42, 0.56).normalize();

export class Splash {
  // textures: Mars' textures (from the arrival's planet, so they are painted
  // only once). onStart(): the button was pressed;
  // onBlack({ yaw, x, z }): the picture is black and the ride may begin
  // (where the user sat and which way they faced, in tracking space).
  constructor({ bus, textures, controllers, rays, camera, onStart, onBlack }) {
    Object.assign(this, { controllers, rays, camera, onStart, onBlack });
    this.state = 'off';      // off | waiting | leaving | arriving
    this.background = new THREE.Color(COLORS.background);
    this.group = new THREE.Group();
    this.group.name = 'splash';
    this.group.visible = false;

    // Sky: stands still, only its centre follows the head.
    this.sky = new THREE.Group();
    this.sky.add(buildSkyDome(), buildStars().points);
    this.group.add(this.sky);

    // Planet, text and button, on a plane in front of you.
    this.content = new THREE.Group();
    this.group.add(this.content);
    this.planet = buildPlanet(textures);
    // Everything here is turned like the bus: it stands still on the top, and
    // the planet rolls backwards under its wheels.
    this.globe = new THREE.Group();
    this.globe.position.set(PLANET.x, PLANET.y, PLANET.z);
    this.globe.rotation.set(BUS.lean, 0, BUS.along);
    this.content.add(this.globe);
    const heading = new THREE.Group();
    heading.rotation.y = BUS.heading;
    this.globe.add(heading);
    this.roll = new THREE.Group();
    this.roll.scale.setScalar(PLANET.r);
    this.planet.group.rotation.set(0, 0.6, 1.35);
    this.roll.add(this.planet.group);
    this.bus = buildMiniBus(bus, PLANET.r / BUS.scale);
    this.bus.group.position.y = PLANET.r;
    this.bus.group.scale.setScalar(BUS.scale);
    heading.add(this.roll, this.bus.group);

    this.text = new CanvasScreen(TEXT.w, TEXT.h, TEXT.w * PX, TEXT.h * PX, { transparent: true });
    this.text.mesh.position.set(LEFT + TEXT.w / 2, 0, 0);
    this.button = new CanvasScreen(BUTTON.w, BUTTON.h, BUTTON.w * PX, BUTTON.h * PX, { transparent: true });
    this.button.mesh.position.set(LEFT + BUTTON.w / 2, BUTTON.y, 0);
    for (const s of [this.text, this.button]) {
      s.material.depthWrite = false;
      s.mesh.renderOrder = 5;
      this.content.add(s.mesh);
    }

    this.aimed = [false, false];
    controllers.forEach((c, i) => c.addEventListener('selectstart', () => {
      if (this.state === 'waiting' && this.aimed[i]) this.start();
    }));

    this._plane = { o: new THREE.Vector3(), d: new THREE.Vector3(), m: new THREE.Matrix4() };
    this._want = new THREE.Quaternion();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._f = new THREE.Vector3();
    this._draw(false, false);
  }

  // True while the start screen covers the ride.
  get covering() { return this.state === 'waiting' || this.state === 'leaving'; }

  open(now) {
    this.state = 'waiting';
    this.group.visible = true;
    this.openedAt = now;
    this.placed = false;
    this.aimed.fill(false);
  }

  close() {
    this.state = 'off';
    this.group.visible = false;
    this.aimed.fill(false);
  }

  start() {
    if (this.state !== 'waiting' || !this.button.mesh.visible) return;
    this.state = 'leaving';
    this.changedAt = performance.now();
    this.onStart();
  }

  // Every frame in VR. ready: the sound is there, so the ride can begin.
  // Returns how black the picture is (0..1).
  update(now, dt, ready) {
    if (this.state === 'off') return 0;
    const e = (now - this.changedAt) / 1000;
    if (this.state === 'arriving') {
      if (e >= SPLASH.fadeInSeconds) { this.state = 'off'; return 0; }
      return 1 - smooth(e / SPLASH.fadeInSeconds);
    }
    if (this.state === 'leaving' && e >= SPLASH.fadeOutSeconds) {
      const d = this._f.set(0, 0, -1).applyQuaternion(this.content.quaternion);
      const from = { yaw: Math.atan2(-d.x, -d.z), x: this.camera.position.x, z: this.camera.position.z };
      this.close();
      this.state = 'arriving';
      this.changedAt = now;
      this.onBlack(from);
      return 1;
    }

    const shown = (now - this.openedAt) / 1000;
    const showButton = this.state === 'leaving'
      || (shown > SPLASH.atLeastSeconds && ready) || shown > SPLASH.atMostSeconds;
    this._follow(dt, shown);
    const turned = shown * SPLASH.spinPerSecond;
    this.roll.rotation.x = turned;
    this.bus.drive((turned * PLANET.r) / BUS.scale);
    this.group.updateWorldMatrix(true, true);
    // The planet's shader wants the Sun's direction in world space.
    this.planet.uniforms.sunDir.value.copy(SUN).transformDirection(this.content.matrixWorld);
    if (this.state === 'waiting') this._aim(showButton);
    this._draw(showButton, this.aimed[0] || this.aimed[1]);
    return this.state === 'leaving' ? smooth(e / SPLASH.fadeOutSeconds) : 0;
  }

  _follow(dt, shown) {
    const head = this.camera;
    this.sky.position.copy(head.position);
    // The button stands still while you point at it.
    if (this.placed && (this.aimed[0] || this.aimed[1] || this.state === 'leaving')) return;
    const f = this._f.set(0, 0, -1).applyQuaternion(head.quaternion);
    // The text is always level, also when the head is tilted. Looking
    // straight up or down gives no direction, so it then keeps its own.
    if (!this.placed || Math.abs(f.y) < 0.97) {
      this._euler.set(Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)), Math.atan2(-f.x, -f.z), 0);
      this._want.setFromEuler(this._euler);
      // The first moments the headset has not found its place yet.
      if (!this.placed || shown < 0.4) this.content.quaternion.copy(this._want);
      else this.content.quaternion.slerp(this._want, 1 - Math.exp(-SPLASH.followSpeed * dt));
      this.placed = true;
    }
    this.content.position.set(0, 0, -SPLASH.distance).applyQuaternion(this.content.quaternion).add(head.position);
  }

  // Which hands or controllers point at the button. The rays are always
  // shown here, so you can see where you point.
  _aim(showButton) {
    const { o, d, m } = this._plane;
    const mesh = this.button.mesh;
    m.copy(mesh.matrixWorld).invert();
    this.controllers.forEach((c, i) => {
      this.aimed[i] = false;
      if (!c.visible) return;
      c.updateWorldMatrix(true, false);
      o.setFromMatrixPosition(c.matrixWorld).applyMatrix4(m);
      d.set(0, 0, -1).transformDirection(c.matrixWorld).transformDirection(m);
      const far = d.z < -1e-4 ? -o.z / d.z : -1;
      if (showButton && far > 0) {
        const x = o.x + d.x * far, y = o.y + d.y * far;
        this.aimed[i] = Math.abs(x) < BUTTON.w / 2 + AIM_MARGIN && Math.abs(y) < BUTTON.h / 2 + AIM_MARGIN;
      }
      this.rays[i].visible = true;
      this.rays[i].scale.set(1, 1, this.aimed[i] ? far - 0.02 : SPLASH.distance);
    });
  }

  _draw(showButton, hot) {
    this.text.redraw(`${showButton}`, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const line = (text, y, size, color, font) => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(text, size * 0.02 * PX, h / 2 - y * PX);
      };
      line('mars-bussen', 0.43, 0.14, C.mars, titleFont(140));
      line('Klar til', 0.165, 0.2, C.ink, titleFont(200));
      line('Mars?', -0.045, 0.2, C.ink, titleFont(200));
      if (!showButton) line('Gør turen klar …', -0.39, 0.055, C.sun, textFont(55));
    });
    this.button.mesh.visible = showButton;
    this.button.redraw(`${hot}`, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = hot ? C.sun : C.mars;
      roundRect(ctx, 2, 2, w - 4, h - 4, 60);
      ctx.fill();
      ctx.fillStyle = C.dark;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = titleFont(110);
      ctx.fillText('Start', w / 2, h / 2 + 6);
    });
  }
}

// Almost black, with a faint reddish glow around the horizon. A little noise
// keeps the soft gradient from showing as stripes.
function buildSkyDome() {
  const material = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(COLORS.skyTop) }, middle: { value: new THREE.Color(COLORS.skyMiddle) } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 middle;
      varying vec3 vDir;
      void main() {
        float h = abs(normalize(vDir).y);
        gl_FragColor = vec4(mix(middle, top, smoothstep(0.0, 0.8, h)), 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2700, 32, 16), material);
  mesh.name = 'splash-sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
