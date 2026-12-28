// Mars seen from orbit: a sphere with a texture painted in code (no image
// files), lit by the Sun in its own shader (no scene lights, so nothing has
// to recompile when the arrival is shown or hidden), and a thin hazy rim of
// atmosphere.
//
// The texture is an equirectangular map (longitude x latitude) of a
// stylised Mars: ochre and rust plains, dark regions, the long canyon of
// Valles Marineris, the Tharsis volcanoes with Olympus Mons, the bright
// Hellas basin, craters and white polar caps. Seeded, so it is the same on
// every headset.

import * as THREE from 'three';

const W = 1024, H = 512;
const DEG = Math.PI / 180;

// --- Small, fast 3D value noise (seeded permutation table) -----------------
function makeNoise(seed) {
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) vals[i] = rnd() * 2 - 1;
  const fade = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, z) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const X = ix & 255, Y = iy & 255, Z = iz & 255;
    const u = fade(fx), v = fade(fy), w = fade(fz);
    const a = perm[X] + Y, b = perm[X + 1] + Y;
    const aa = perm[a] + Z, ab = perm[a + 1] + Z, ba = perm[b] + Z, bb = perm[b + 1] + Z;
    const l = (q, r, t) => q + (r - q) * t;
    return l(
      l(l(vals[perm[aa]], vals[perm[ba]], u), l(vals[perm[ab]], vals[perm[bb]], u), v),
      l(l(vals[perm[aa + 1]], vals[perm[ba + 1]], u), l(vals[perm[ab + 1]], vals[perm[bb + 1]], u), v),
      w,
    );
  };
  return (x, y, z, octaves, freq = 1) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += amp * noise(x * freq + o * 17.3, y * freq - o * 9.1, z * freq + o * 5.7);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  };
}

const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Longitude (radians, texture u * 2pi) where the canyon is centred. The
// planet's spin is set so this side faces the pupils as it grows big.
export const CANYON_LON = 3.2;

export function paintMars() {
  const fbm = makeNoise(1976);
  const fbm2 = makeNoise(4242);
  const data = new Uint8ClampedArray(W * H * 4);

  // Colours (linear, for mixing).
  const C = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const bright = C('#d97a4c'), ochre = C('#c0532c'), rust = C('#97321b');
  const dark = C('#5a261a'), darker = C('#3a1a13'), ice = C('#f6f1ea');
  const canyon = C('#6b3322'), rimLight = C('#e8996c');

  const L0 = CANYON_LON;
  const col = [0, 0, 0];
  const mix = (a, b, t) => { col[0] = a[0] + (b[0] - a[0]) * t; col[1] = a[1] + (b[1] - a[1]) * t; col[2] = a[2] + (b[2] - a[2]) * t; };
  const mixTo = (b, t) => { col[0] += (b[0] - col[0]) * t; col[1] += (b[1] - col[1]) * t; col[2] += (b[2] - col[2]) * t; };
  const hellasLat = -42 * DEG, hellasLon = L0 + 150 * DEG;

  for (let y = 0; y < H; y++) {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    const latD = lat / DEG;
    for (let x = 0; x < W; x++) {
      const lon = ((x + 0.5) / W) * Math.PI * 2;
      const px = cl * Math.cos(lon), py = sl, pz = cl * Math.sin(lon);

      // Albedo: large light and dark provinces with finer mottling.
      const n1 = fbm(px, py, pz, 4, 1.25);
      const n2 = fbm(px, py, pz, 4, 4.5);
      const n3 = fbm2(px, py, pz, 3, 16);
      // Southern mid-latitudes are darker on Mars, the north is smoother.
      const southBelt = sstep(-2, -20, latD) * (1 - sstep(-45, -60, latD));
      const darkAmt = sstep(0.04, 0.2, n1 + 0.2 * southBelt + 0.14 * n2 - 0.05);
      mix(ochre, bright, sstep(-0.2, 0.25, -n1 + n2 * 0.6));
      mixTo(rust, sstep(-0.05, 0.35, n2 + n3 * 0.4) * 0.5);
      mixTo(dark, darkAmt * 0.88);
      mixTo(darker, darkAmt * sstep(0.0, 0.35, n2 + 0.3 * n3) * 0.6);
      // fine bright/dark speckle
      const sp = n3 * 0.12;
      col[0] *= 1 + sp; col[1] *= 1 + sp; col[2] *= 1 + sp;

      // Hellas: a large bright basin in the south.
      const dh = Math.hypot(lat - hellasLat, Math.atan2(Math.sin(lon - hellasLon), Math.cos(lon - hellasLon)) * Math.cos(lat));
      if (dh < 0.4) mixTo(bright, (1 - sstep(10 * DEG, 20 * DEG, dh)) * 0.65);

      // Valles Marineris: a long canyon system south of the equator, with
      // a bright rim on its northern edge.
      let dl = lon - L0;
      dl = Math.atan2(Math.sin(dl), Math.cos(dl));
      if (dl > -38 * DEG && dl < 36 * DEG) {
        const along = (dl + 38 * DEG) / (74 * DEG);
        const centre = -10 + 2.0 * Math.sin(along * 3.2) + 3 * along + 0.9 * n2;
        const width = (1.0 + 2.6 * Math.sin(Math.PI * Math.min(1, along * 1.05))) * (1 + 0.3 * n3);
        const d = latD - centre;
        const ad = Math.abs(d);
        const fadeEnds = sstep(0, 0.08, along) * sstep(1, 0.9, along);
        // Soft and patchy, as it looks from orbit: a brownish scar, not a line.
        const patchy = Math.min(1, Math.max(0.35, 0.7 + 0.4 * n2));
        mixTo(rimLight, (1 - sstep(width, width * 2.2, ad)) * (d > 0 ? 0.22 : 0.08) * fadeEnds);
        mixTo(canyon, (1 - sstep(width * 0.2, width * 1.3, ad)) * 0.6 * patchy * fadeEnds);
        // A parallel branch to the north (Ius / Coprates).
        const d2 = Math.abs(latD - (centre + 4.2 + 0.5 * n3));
        if (along > 0.3 && along < 0.75) mixTo(canyon, (1 - sstep(0.2, 1.2, d2)) * 0.3 * sstep(0.3, 0.4, along) * sstep(0.75, 0.65, along));
      }

      // Polar caps with ragged edges and a little frost around them.
      const capN = sstep(67 + 6 * n2, 70 + 6 * n2, latD);
      const capS = sstep(-80 - 4 * n2, -83 - 4 * n2, latD);
      const frost = sstep(54, 66, latD) * 0.35 * sstep(-0.05, 0.25, n3 + n2) + sstep(-70, -80, latD) * 0.2;
      mixTo(ice, Math.max(capN, capS, frost));

      const i = (y * W + x) * 4;
      data[i] = Math.pow(Math.min(1, col[0]), 1 / 2.2) * 255;
      data[i + 1] = Math.pow(Math.min(1, col[1]), 1 / 2.2) * 255;
      data[i + 2] = Math.pow(Math.min(1, col[2]), 1 / 2.2) * 255;
      data[i + 3] = 255;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.putImageData(new ImageData(data, W, H), 0, 0);

  // Volcanoes and craters, painted as ellipses (wider towards the poles,
  // where the map is stretched).
  const toXY = (latDeg, lonRad) => [((lonRad / (Math.PI * 2)) % 1 + 1) % 1 * W, (0.5 - latDeg / 180) * H];
  const spot = (latDeg, lonRad, rDeg, stops) => {
    const [x, y] = toXY(latDeg, lonRad);
    const ry = (rDeg / 180) * H;
    const sx = 1 / Math.max(0.2, Math.cos(latDeg * DEG));
    for (const dx of [0, -W, W]) {
      g.save();
      g.translate(x + dx, y);
      g.scale(sx, 1);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, ry);
      for (const [o, c] of stops) grad.addColorStop(o, c);
      g.fillStyle = grad;
      g.beginPath(); g.arc(0, 0, ry, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  };
  // Tharsis: Olympus Mons and the three Tharsis Montes, plus Alba.
  const volcanoes = [[18, -50, 7], [-1, -30, 3.2], [11, -25, 3.2], [-9, -35, 3], [38, -38, 5]];
  for (const [la, lo, r] of volcanoes) {
    spot(la, L0 + lo * DEG, r, [[0, 'rgba(110,62,42,0.7)'], [0.07, 'rgba(120,68,45,0.55)'], [0.13, 'rgba(240,180,130,0.55)'], [0.5, 'rgba(228,158,108,0.3)'], [0.8, 'rgba(130,66,38,0.18)'], [1, 'rgba(130,66,38,0)']]);
  }
  // Craters: seeded, mostly in the southern highlands.
  let cs = 99;
  const crnd = () => ((cs = (Math.imul(cs, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 220; i++) {
    const la = -65 + crnd() * 90 - (crnd() < 0.3 ? 0 : 10);
    const lo = crnd() * Math.PI * 2;
    const r = 0.5 + Math.pow(crnd(), 3) * 3.5;
    spot(la, lo, r, [[0, 'rgba(80,45,30,0.32)'], [0.65, 'rgba(90,50,35,0.25)'], [0.8, 'rgba(240,185,140,0.22)'], [1, 'rgba(240,185,140,0)']]);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// A small tiling texture of fine mottling and tiny craters, repeated over
// the planet in the shader, so the surface stays crisp when Mars is big.
function paintDetail() {
  const N = 256;
  const lattice = (period, seed) => {
    const v = new Float32Array(period * period);
    let s = seed;
    for (let i = 0; i < v.length; i++) v[i] = ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    return (x, y) => {
      const fx = x * period, fy = y * period;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const u = tx * tx * (3 - 2 * tx), w = ty * ty * (3 - 2 * ty);
      const g = (a, b) => v[((b % period + period) % period) * period + ((a % period + period) % period)];
      const a0 = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * u;
      const a1 = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * u;
      return a0 + (a1 - a0) * w;
    };
  };
  const octaves = [[8, 0.4], [16, 0.28], [32, 0.2], [64, 0.12]].map(([p, a], i) => [lattice(p, 17 + i * 31), a]);
  const data = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const [f, a] of octaves) v += f(x / N, y / N) * a;
    const c = Math.max(0, Math.min(255, (0.5 + (v - 0.5) * 1.6) * 255));
    const i = (y * N + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = c;
    data[i + 3] = 255;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d');
  g.putImageData(new ImageData(data, N, N), 0, 0);
  // tiny craters (wrapped at the edges)
  let cs = 5;
  const r = () => ((cs = (Math.imul(cs, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let k = 0; k < 70; k++) {
    const x = r() * N, y = r() * N, rad = 1.5 + Math.pow(r(), 2) * 7;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      grad.addColorStop(0, 'rgba(60,60,60,0.5)');
      grad.addColorStop(0.7, 'rgba(90,90,90,0.35)');
      grad.addColorStop(0.85, 'rgba(230,230,230,0.4)');
      grad.addColorStop(1, 'rgba(230,230,230,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x + dx, y + dy, rad, 0, Math.PI * 2); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const planetVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const planetFragment = /* glsl */ `
  uniform sampler2D map;
  uniform sampler2D detail;
  uniform vec3 sunDir;
  uniform vec3 haze;
  uniform vec3 glow;
  uniform float glowAmount;
  uniform float brightness;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 albedo = texture2D(map, vUv).rgb;
    float d = texture2D(detail, vUv * vec2(24.0, 12.0)).r * 0.6 + texture2D(detail, vUv * vec2(7.0, 3.5)).r * 0.4;
    albedo *= 0.62 + 0.76 * d;
    float ndl = dot(n, sunDir);
    // Soft terminator; the dark side keeps a faint glow so it reads as a ball.
    float light = smoothstep(-0.12, 0.55, ndl) * (0.55 + 0.45 * max(ndl, 0.0)) + 0.02;
    float rim = 1.0 - max(dot(n, normalize(vView)), 0.0);
    vec3 col = albedo * light * brightness;
    // Hazy limb: the thin dusty atmosphere seen edge-on.
    col += haze * pow(rim, 5.0) * smoothstep(-0.1, 0.5, ndl) * 0.25;
    col = mix(col, glow, glowAmount);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const atmoFragment = /* glsl */ `
  uniform vec3 sunDir;
  uniform vec3 haze;
  uniform float opacity;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormal);
    float ndv = max(dot(n, normalize(vView)), 0.0);
    // Zero at the very edge of the shell, strongest just outside the
    // planet's limb, fading in over the disc.
    float a = smoothstep(0.0, 0.2, ndv) * pow(1.0 - ndv, 6.0);
    float lit = smoothstep(-0.25, 0.35, dot(n, sunDir));
    gl_FragColor = vec4(haze * a * lit * 3.0 * opacity, 1.0);
    #include <colorspace_fragment>
  }
`;

// textures: { map, detail } from another planet, to share them.
export function buildPlanet(textures = null) {
  const group = new THREE.Group();
  group.name = 'mars-planet';
  const uniforms = {
    map: { value: textures ? textures.map : paintMars() },
    detail: { value: textures ? textures.detail : paintDetail() },
    sunDir: { value: new THREE.Vector3(-0.7, 0.35, 0.6).normalize() },
    haze: { value: new THREE.Color('#f0b894') },
    glow: { value: new THREE.Color('#d0602c') },
    glowAmount: { value: 0 },
    brightness: { value: 1.05 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: planetVertex, fragmentShader: planetFragment, fog: false,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
  ball.name = 'mars-ball';
  ball.frustumCulled = false;
  group.add(ball);

  const atmoUniforms = {
    sunDir: uniforms.sunDir, haze: { value: new THREE.Color('#ead8c6') }, opacity: { value: 1 },
  };
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(1.014, 72, 36),
    new THREE.ShaderMaterial({
      uniforms: atmoUniforms, vertexShader: planetVertex, fragmentShader: atmoFragment,
      fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  atmo.name = 'mars-atmosphere';
  atmo.frustumCulled = false;
  atmo.renderOrder = 1;
  group.add(atmo);
  return { group, ball, atmo, uniforms, atmoUniforms };
}
