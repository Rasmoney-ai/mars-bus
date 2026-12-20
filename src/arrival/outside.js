// What is seen outside the landing craft besides Mars: the stars and the
// Sun in space, the glowing gas of the atmosphere entry, a dust dome that
// hides the world while the craft is in the clouds of dust, and dust motes
// drifting past the windows during the descent and the touchdown.
// All built once; update functions only change uniforms and transforms.

import * as THREE from 'three';

// Seeded random numbers (build time only).
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function buildStars() {
  const rnd = rng(7);
  const n = 2200;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const tints = [[1, 1, 1], [0.8, 0.88, 1], [1, 0.92, 0.8], [1, 0.85, 0.7]];
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = 2600;
    const s = Math.sqrt(1 - u * u);
    pos.set([s * Math.cos(a) * r, u * r, s * Math.sin(a) * r], i * 3);
    const b = 0.25 + 0.75 * Math.pow(rnd(), 3);
    const t = tints[Math.floor(rnd() * tints.length)];
    col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const material = new THREE.PointsMaterial({
    size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geo, material);
  points.name = 'stars';
  points.frustumCulled = false;
  points.renderOrder = -3;
  return { points, material };
}

// The Sun: a bright disc with a soft halo, far away.
export function buildSun(dir) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,250,1)');
  grad.addColorStop(0.1, 'rgba(255,252,240,1)');
  grad.addColorStop(0.14, 'rgba(255,240,210,0.5)');
  grad.addColorStop(0.4, 'rgba(255,225,180,0.12)');
  grad.addColorStop(1, 'rgba(255,220,170,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
  const sprite = new THREE.Sprite(material);
  sprite.name = 'space-sun';
  sprite.position.copy(dir).multiplyScalar(2400);
  sprite.scale.setScalar(380);
  sprite.renderOrder = -2;
  return { sprite, material };
}

// A dome around the craft that shows the colour of the glow during the
// entry and of the dust during the descent. Opacity 0 = clear view.
// It hugs the round cabin (an ellipsoid just outside the walls, reaching
// below the floor), so it also covers the ground right next to the craft.
export function buildDustDome() {
  const geo = new THREE.SphereGeometry(1, 32, 16);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // brighter above, darker below (light from the sky above the dust)
    const b = y > 0 ? 1.0 + 0.1 * y : 1.0 + 0.4 * y;
    col.set([b, b, b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, transparent: true, opacity: 0,
    fog: false, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'dust-dome';
  mesh.scale.set(3.65, 2.6, 3.65);
  mesh.position.y = -0.2;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, material };
}

// Glowing gas streaming past the craft during the atmosphere entry: an
// upright tube around the cabin with soft, slowly rising streaks (additive).
const plasmaVertex = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const plasmaFragment = /* glsl */ `
  uniform float time;
  uniform float intensity;
  uniform vec3 colA;
  uniform vec3 colB;
  varying vec3 vPos;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  void main() {
    float ang = atan(vPos.z, vPos.x);           // around the tube
    float along = vPos.y;                        // up the tube
    float flow = along - time * 1.6;             // gas streams upwards, slowly
    float a = ang * 21.0;
    float s = noise(vec2(a, flow * 0.3)) * 0.65 + noise(vec2(a * 2.3 + 4.0, flow * 0.7)) * 0.35;
    s = smoothstep(0.35, 1.0, s);
    float below = smoothstep(8.0, -5.0, along);  // brighter towards the heat shield below
    vec3 col = mix(colA, colB, s) * (0.35 + 0.9 * s) * (0.3 + 0.9 * below) * intensity;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function buildPlasma() {
  // Upright around the round cabin: the craft comes down heat shield first,
  // so the gas streams up past every window alike.
  const geo = new THREE.CylinderGeometry(3.9, 3.9, 16, 48, 1, true);
  const uniforms = {
    time: { value: 0 },
    intensity: { value: 0 },
    colA: { value: new THREE.Color('#c2441c') },
    colB: { value: new THREE.Color('#ffb070') },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: plasmaVertex, fragmentShader: plasmaFragment,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'entry-plasma';
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// Dust motes outside the windows. Two copies of the same cloud stacked on
// top of each other, so the cloud can scroll upwards without end.
export const MOTE_SPAN = 12;
export function buildMotes() {
  const rnd = rng(31);
  const pts = [];
  while (pts.length < 900 * 3) {
    const x = (rnd() * 2 - 1) * 8, y = rnd() * MOTE_SPAN, z = (rnd() * 2 - 1) * 8;
    // keep them outside the round cabin
    if (x * x + z * z < 3.4 * 3.4) continue;
    pts.push(x, y, z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  const material = new THREE.PointsMaterial({
    size: 0.09, sizeAttenuation: true, map: tex, color: new THREE.Color('#e3c39b'),
    transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const group = new THREE.Group();
  group.name = 'dust-motes';
  const a = new THREE.Points(geo, material);
  const b = new THREE.Points(geo, material);
  a.frustumCulled = b.frustumCulled = false;
  a.renderOrder = b.renderOrder = 4;
  group.add(a, b);
  return { group, a, b, material };
}
