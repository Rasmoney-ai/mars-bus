// The building site at the end of the ride: an empty, levelled and surveyed
// plot where the pupils' own Mars base is to be built. No buildings: only
// survey stakes, tape, chalk lines, levelled areas and a mixed delivery of
// generic building materials lying in piles (panels, beams, pipes, crates,
// containers, cable drums, fabric rolls, regolith bags, barrels, work lights).
//   const { group } = buildBuildingSite(THREE, { sunDir, groundColor });
// Same footprint and bus zone as marsBaseSite.js: 1 unit = 1 m, y-up, origin
// at ground level in the middle of the site, the bus arrives from +Z and
// stops in the clear zone x -6..6, z 20..60 (its front at about z = 25).
// Light and shadow are baked into vertex colours from sunDir (model space).
// MeshBasicMaterial + vertexColors, merged into three meshes (plain, atlas,
// ground). Static: nothing is updated per frame. Needs a DOM for the canvas.

import { titleFont } from './style.js';
let _tex = null, _mats = null;
const A = 512;
// Atlas regions [x, y, w, h] in pixels.
const R = {
  sign: [0, 0, 512, 128],
  hazard: [0, 128, 512, 32],
  cont: [0, 160, 256, 256],
  crate: [256, 160, 128, 128],
  panel: [384, 160, 128, 128],
  num: (i) => [256 + 64 * (i % 4), 288 + 64 * Math.floor(i / 4), 64, 64], // digits 1..8 -> i 0..7
};

function textures(THREE) {
  if (_tex) return _tex;
  const c = document.createElement('canvas'); c.width = A; c.height = A;
  const g = c.getContext('2d');
  const F = (w, s) => titleFont(s, w);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, A, A);
  // BYGGEPLADS sign: white board, orange bands, dark text
  { const [x, y, w, h] = R.sign;
    g.fillStyle = '#f4f1ea'; g.fillRect(x, y, w, h);
    g.fillStyle = '#e8742a'; g.fillRect(x, y, w, 14); g.fillRect(x, y + h - 14, w, 14);
    g.fillStyle = '#1d2a36'; g.font = F(900, 74); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('BYGGEPLADS', x + w / 2, y + h / 2 + 3, w - 36); }
  // hazard stripes
  { const [x, y, w, h] = R.hazard; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#f2c230'; g.fillRect(x, y, w, h); g.fillStyle = '#1a1a1a';
    for (let k = x - h; k < x + w + h; k += 32) { g.beginPath(); g.moveTo(k, y + h); g.lineTo(k + 16, y + h); g.lineTo(k + 16 + h, y); g.lineTo(k + h, y); g.closePath(); g.fill(); }
    g.restore(); }
  // container side: white corrugation (tinted by vertex colour), dark frame
  { const [x, y, w, h] = R.cont;
    for (let k = 0; k < w; k += 16) { g.fillStyle = '#d2d2d2'; g.fillRect(x + k, y, 5, h); g.fillStyle = '#f7f7f7'; g.fillRect(x + k + 7, y, 4, h); }
    g.fillStyle = '#8a8a8a'; g.fillRect(x, y, w, 12); g.fillRect(x, y + h - 12, w, 12); g.fillRect(x, y, 10, h); g.fillRect(x + w - 10, y, 10, h); }
  // crate face: frame and cross brace
  { const [x, y, w, h] = R.crate;
    g.fillStyle = '#e9e9e9'; g.fillRect(x, y, w, h);
    g.fillStyle = '#a9a9a9'; g.fillRect(x, y, w, 12); g.fillRect(x, y + h - 12, w, 12); g.fillRect(x, y, 12, h); g.fillRect(x + w - 12, y, 12, h);
    g.strokeStyle = '#bdbdbd'; g.lineWidth = 9; g.beginPath(); g.moveTo(x + 14, y + 14); g.lineTo(x + w - 14, y + h - 14); g.stroke();
    g.fillStyle = '#8c8c8c'; [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]].forEach(([u, v]) => { g.beginPath(); g.arc(x + u, y + v, 4, 0, 7); g.fill(); }); }
  // panel face: light board with a thin border and rivets
  { const [x, y, w, h] = R.panel;
    g.fillStyle = '#f6f6f4'; g.fillRect(x, y, w, h);
    g.fillStyle = '#b4b4b0'; g.fillRect(x, y, w, 4); g.fillRect(x, y + h - 4, w, 4); g.fillRect(x, y, 4, h); g.fillRect(x + w - 4, y, 4, h);
    g.fillStyle = '#cdcdc9'; for (let k = 12; k < h; k += 16) { g.fillRect(x + 8, y + k, 3, 3); g.fillRect(x + w - 11, y + k, 3, 3); } }
  // number plates 1..8
  for (let i = 0; i < 8; i++) {
    const [x, y, w, h] = R.num(i);
    g.fillStyle = '#1d2a36'; g.fillRect(x, y, w, h);
    g.fillStyle = '#f4f1ea'; g.fillRect(x + 4, y + 4, w - 8, h - 8);
    g.fillStyle = '#1d2a36'; g.font = F(900, 46); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), x + w / 2, y + h / 2 + 3);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (_tex = { atlas: t });
}

export function buildBuildingSite(THREE, { sunDir = new THREE.Vector3(0.4, 0.72, 0.56), groundColor = '#9a4f32' } = {}) {
  const T = textures(THREE);
  if (!_mats) {
    const basic = (name, o) => new THREE.MeshBasicMaterial({ name, vertexColors: true, toneMapped: false, ...o });
    _mats = {
      plain: basic('bsite_plain', { side: THREE.DoubleSide }),
      atlas: basic('bsite_atlas', { map: T.atlas, side: THREE.DoubleSide }),
      ground: basic('bsite_ground', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    };
  }
  // Everything is authored with the plot's front edge at z = 8 and moved
  // ZO metres towards the bus at the end, so the piles are close to it.
  const ZO = 6;
  const s = sunDir.clone().normalize();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const C = {
    white: lin('#eeece6'), offwhite: lin('#dedbd2'), grey: lin('#c3c5c4'), dgrey: lin('#7d8287'), dark: lin('#2b2f34'),
    orange: lin('#e8742a'), yellow: lin('#f0bf2e'), red: lin('#d9452e'), steel: lin('#aab0b6'), slate: lin('#6f8494'),
    teal: lin('#4f8a8b'), tan: lin('#c9a97c'), canvas: lin('#d8cdb6'), glass: lin('#dfe6ea'),
    dust: lin('#a8603e'), sky: lin('#f3e4d4'), sun: lin('#fff1dc'), bounce: lin('#c0643c'),
    full: [1, 1, 1], ground: lin(groundColor), chalk: lin('#f1e9dc'),
  };

  // ---------- occluders for baked sun shadows ----------
  const OCC = [];
  const box = (x0, y0, z0, x1, y1, z1) => (OCC.push({ b: [x0, y0, z0, x1, y1, z1] }), OCC.length - 1);
  function hit(p, d, skip) {
    for (let i = 0; i < OCC.length; i++) {
      if (i === skip) continue; const b = OCC[i].b;
      let t0 = 0.02, t1 = 1e9; const P = [p.x, p.y, p.z], D = [d.x, d.y, d.z]; let ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(D[a]) < 1e-8) { if (P[a] < b[a] || P[a] > b[a + 3]) { ok = false; break; } continue; }
        let ta = (b[a] - P[a]) / D[a], tb = (b[a + 3] - P[a]) / D[a]; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }
  const _q = V3(0, 0, 0);
  function shade(p, n, alb, o) {
    const ndl = Math.max(0, n.dot(s));
    let vis = 1;
    if (ndl > 0 && !o.noCast) { _q.copy(p).addScaledVector(n, 0.05); vis = hit(_q, s, o.self ?? -1) ? 0.14 : 1; }
    let ao = (o.ao ?? 1) * (0.72 + 0.28 * sm(-0.2, 1.8, p.y));
    if (n.y < -0.4) ao *= 0.8;
    const amb = (0.33 + 0.11 * (n.y * 0.5 + 0.5)) * ao, bnc = 0.08 * Math.max(0, -n.y) * ao, sun = 0.64 * ndl * vis;
    if (!o.noDust) alb = mix(alb, C.dust, Math.min(1, (sm(1.4, 0, p.y) * 0.5 + (n.y > 0.7 ? 0.14 : 0)) * (o.dust ?? 1)));
    return [0, 1, 2].map(i => alb[i] * (amb * C.sky[i] + bnc * C.bounce[i] + sun * C.sun[i]));
  }

  const B = { plain: [], atlas: [], ground: [] };
  const _p = V3(0, 0, 0), _n = V3(0, 0, 0);
  function add(mat, geo, tint, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i).normalize();
      const alb = typeof tint === 'function' ? tint(_p, _n) : tint;
      col.set(o.emit ? alb : shade(_p, _n, alb, o), i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    B[mat].push(g); return g;
  }

  // ---------- helpers ----------
  const xf = (g, p = [0, 0, 0], r = [0, 0, 0], sc = [1, 1, 1]) => g.applyMatrix4(new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V3(...sc)));
  const BB = (x0, y0, z0, x1, y1, z1) => xf(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
  const tube = (a, b, r, seg = 6, open = true) => {
    const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, open);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()));
    return g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
  };
  const toA = (u, v, [x0, y0, w, h]) => [(x0 + 2 + u * (w - 4)) / A, 1 - (y0 + 2 + (1 - v) * (h - 4)) / A];
  const uvRect = (g, rect) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ...toA(uv.getX(i), uv.getY(i), rect)); return g; };
  const plane = (w, h, rect, p, ry = 0) => uvRect(xf(new THREE.PlaneGeometry(w, h), p, [0, ry, 0]), rect);
  // rotate a point (dx, dz) about y by ry and add (x, z)
  const rot = (x, z, ry, dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];
  // axis-aligned footprint of a w x d rectangle centred at (x, z) turned by ry
  const foot = (x, z, w, d, ry, y0, y1) => {
    const hw = (Math.abs(Math.cos(ry)) * w + Math.abs(Math.sin(ry)) * d) / 2, hd = (Math.abs(Math.sin(ry)) * w + Math.abs(Math.cos(ry)) * d) / 2;
    return box(x - hw, y0, z - hd, x + hw, y1, z + hd);
  };
  // tiny deterministic jitter (no randomness at run time: same every load)
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // =================== MATERIAL PILES ===================
  // Pallet: low grey skid (the base of most piles).
  const pallet = (x, z, w, d, ry, self) => {
    add('plain', xf(new THREE.BoxGeometry(w, 0.05, d), [x, 0.17, z], [0, ry, 0]), C.dgrey, { self });
    [-0.4, 0, 0.4].forEach(f => { const [px, pz] = rot(x, z, ry, 0, f * d); add('plain', xf(new THREE.BoxGeometry(w, 0.14, 0.12), [px, 0.07, pz], [0, ry, 0]), C.dark, { self }); });
  };
  // Stack of flat panels on a pallet.
  const panelStack = (x, z, w, d, n, ry, tint) => {
    const th = 0.11, id = foot(x, z, w + 0.2, d + 0.2, ry, 0, 0.2 + n * th);
    pallet(x, z, w + 0.1, d + 0.1, ry, id);
    for (let k = 0; k < n; k++) {
      const j = (rnd() - 0.5) * 0.04, [px, pz] = rot(x, z, ry, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.05);
      const g = xf(new THREE.BoxGeometry(w, th - 0.008, d), [px, 0.2 + th * (k + 0.5), pz], [0, ry + j, 0]);
      add('atlas', uvRect(g, R.panel), mul(tint, k % 2 ? 0.95 : 1), { self: id });
    }
    // two dark straps over the stack
    [-0.3, 0.3].forEach(f => { const [px, pz] = rot(x, z, ry, f * w, 0); add('plain', xf(new THREE.BoxGeometry(0.06, n * th + 0.02, d + 0.02), [px, 0.2 + n * th / 2, pz], [0, ry, 0]), C.dark, { self: id }); });
    return id;
  };
  // Bundle of square beams (rows x layers) on two sleepers.
  const beamBundle = (x, z, len, rows, layers, ry, tint, size = 0.2) => {
    const id = foot(x, z, len, rows * size + 0.2, ry, 0, 0.16 + layers * size);
    [-0.35, 0.35].forEach(f => { const [px, pz] = rot(x, z, ry, f * len, 0); add('plain', xf(new THREE.BoxGeometry(0.2, 0.16, rows * size + 0.3), [px, 0.08, pz], [0, ry, 0]), C.dark, { self: id }); });
    for (let l = 0; l < layers; l++) for (let r = 0; r < rows; r++) {
      const off = (r - (rows - 1) / 2) * size, [px, pz] = rot(x, z, ry, (rnd() - 0.5) * 0.3, off);
      add('plain', xf(new THREE.BoxGeometry(len, size * 0.92, size * 0.92), [px, 0.16 + size * (l + 0.5), pz], [0, ry, 0]), mul(tint, 0.94 + 0.06 * ((l + r) % 2)), { self: id });
    }
    return id;
  };
  // I-beams: three flat boxes each.
  const iBeams = (x, z, len, n, ry, tint) => {
    const h = 0.3, w = 0.2, id = foot(x, z, len, n * 0.32 + 0.2, ry, 0, 0.16 + h);
    [-0.35, 0.35].forEach(f => { const [px, pz] = rot(x, z, ry, f * len, 0); add('plain', xf(new THREE.BoxGeometry(0.2, 0.16, n * 0.32 + 0.3), [px, 0.08, pz], [0, ry, 0]), C.dark, { self: id }); });
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * 0.32, [px, pz] = rot(x, z, ry, (rnd() - 0.5) * 0.4, off), y = 0.16;
      add('plain', xf(new THREE.BoxGeometry(len, 0.03, w), [px, y + 0.015, pz], [0, ry, 0]), tint, { self: id });
      add('plain', xf(new THREE.BoxGeometry(len, 0.03, w), [px, y + h - 0.015, pz], [0, ry, 0]), tint, { self: id });
      add('plain', xf(new THREE.BoxGeometry(len, h - 0.06, 0.025), [px, y + h / 2, pz], [0, ry, 0]), mul(tint, 0.85), { self: id });
    }
    return id;
  };
  // Pipes stacked as a pyramid (bottom row n).
  const pipePile = (x, z, len, n, r, ry, tint, endTint) => {
    const id = foot(x, z, len, n * 2 * r + 0.3, ry, 0, 0.16 + n * 1.75 * r);
    [-0.35, 0.35].forEach(f => { const [px, pz] = rot(x, z, ry, f * len, 0); add('plain', xf(new THREE.BoxGeometry(0.2, 0.16, n * 2 * r + 0.3), [px, 0.08, pz], [0, ry, 0]), C.dark, { self: id }); });
    for (let l = 0; l < n; l++) for (let k = 0; k < n - l; k++) {
      const off = (k - (n - l - 1) / 2) * 2 * r, y = 0.16 + r + l * 1.73 * r, [px, pz] = rot(x, z, ry, (rnd() - 0.5) * 0.25, off);
      add('plain', xf(new THREE.CylinderGeometry(r * 0.96, r * 0.96, len, 8, 1, true), [px, y, pz], [0, ry, Math.PI / 2]), tint, { self: id });
      // dark open ends
      [-1, 1].forEach(sg => { const [ex, ez] = rot(px, pz, ry, sg * len / 2, 0); add('plain', xf(new THREE.CircleGeometry(r * 0.96, 8), [ex, y, ez], [0, ry + sg * Math.PI / 2, 0]), endTint, { self: id, noDust: true }); });
    }
    return id;
  };
  // Closed crate with framed faces; optional number plate on its +z face (before rotation).
  const crate = (x, y, z, w, h, d, ry, tint, num, self) => {
    const id = self ?? foot(x, z, w, d, ry, y, y + h);
    add('atlas', uvRect(xf(new THREE.BoxGeometry(w, h, d), [x, y + h / 2, z], [0, ry, 0]), R.crate), tint, { self: id });
    if (num) { const [px, pz] = rot(x, z, ry, -w * 0.22, d / 2 + 0.012); add('atlas', plane(Math.min(0.42, h * 0.5), Math.min(0.42, h * 0.5), R.num(num - 1), [px, y + h * 0.62, pz], ry), C.full, { self: id, ao: 1.05, noDust: true }); }
    return id;
  };
  // Shipping-type container, closed, number plates on both long sides.
  const container = (x, y, z, ry, tint, num, self) => {
    const L = 6.1, H = 2.6, D = 2.44, id = self ?? foot(x, z, L, D, ry, y, y + H);
    add('atlas', uvRect(xf(new THREE.BoxGeometry(L, H, D), [x, y + H / 2, z], [0, ry, 0]), R.cont), tint, { self: id });
    // door end: two dark lock bars
    [-0.5, 0.5].forEach(f => { const [px, pz] = rot(x, z, ry, L / 2 + 0.03, f * D * 0.6); add('plain', xf(new THREE.BoxGeometry(0.05, H * 0.85, 0.07), [px, y + H / 2, pz], [0, ry, 0]), C.dark, { self: id }); });
    if (num) [-1, 1].forEach(sg => { const [px, pz] = rot(x, z, ry, -L * 0.3 * sg, sg * (D / 2 + 0.015)); add('atlas', plane(0.75, 0.75, R.num(num - 1), [px, y + H * 0.62, pz], ry + (sg < 0 ? Math.PI : 0)), C.full, { self: id, noDust: true }); });
    return id;
  };
  // Cable drum lying on its side or standing on a rim.
  const drum = (x, z, r, wdt, ry, coreTint, rimTint) => {
    const id = foot(x, z, wdt + 0.1, 2 * r, ry, 0, 2 * r);
    add('plain', xf(new THREE.CylinderGeometry(r * 0.72, r * 0.72, wdt, 14), [x, r, z], [0, ry, Math.PI / 2]), coreTint, { self: id });
    [-1, 1].forEach(sg => { const [px, pz] = rot(x, z, ry, sg * wdt / 2, 0); add('plain', xf(new THREE.CylinderGeometry(r, r, 0.06, 16), [px, r, pz], [0, ry, Math.PI / 2]), rimTint, { self: id }); });
    return id;
  };
  // Roll of fabric / membrane.
  const roll = (x, y, z, r, len, ry, tint, self) => {
    add('plain', xf(new THREE.CylinderGeometry(r, r, len, 12), [x, y + r, z], [0, ry, Math.PI / 2]), tint, { self });
    [-1, 1].forEach(sg => { const [px, pz] = rot(x, z, ry, sg * (len / 2 + 0.02), 0); add('plain', xf(new THREE.CircleGeometry(r * 0.3, 8), [px, y + r, pz], [0, ry + sg * Math.PI / 2, 0]), C.dark, { self, noDust: true }); });
  };
  // Regolith bag (filled sack, flattened).
  const bag = (x, y, z, ry, tint, self) => add('plain', xf(new THREE.SphereGeometry(0.5, 8, 5), [x, y + 0.22, z], [0, ry, 0], [1.0, 0.46, 0.62]), tint, { self, dust: 1.1 });
  // Barrel standing or lying.
  const barrel = (x, z, ry, tint, lying, self) => {
    const r = 0.3, h = 0.9;
    if (lying) {
      add('plain', xf(new THREE.CylinderGeometry(r, r, h, 12), [x, r, z], [0, ry, Math.PI / 2]), tint, { self });
      [-0.28, 0.28].forEach(f => { const [px, pz] = rot(x, z, ry, f, 0); add('plain', xf(new THREE.CylinderGeometry(r + 0.015, r + 0.015, 0.04, 12, 1, true), [px, r, pz], [0, ry, Math.PI / 2]), mul(tint, 0.75), { self }); });
    } else {
      add('plain', xf(new THREE.CylinderGeometry(r, r, h, 12), [x, h / 2, z]), tint, { self });
      [0.3, 0.6].forEach(f => add('plain', xf(new THREE.CylinderGeometry(r + 0.015, r + 0.015, 0.04, 12, 1, true), [x, h * f, z]), mul(tint, 0.75), { self }));
      add('plain', xf(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 6), [x + 0.14, h + 0.015, z + 0.05]), C.dark, { self });
    }
  };
  // Mobile work light on a small trailer (unlit in daylight).
  const workLight = (x, z, ry) => {
    const id = foot(x, z, 2.2, 1.4, ry, 0, 1.1);
    add('plain', xf(new THREE.BoxGeometry(2.0, 0.7, 1.2), [x, 0.75, z], [0, ry, 0]), C.yellow, { self: id });
    add('plain', xf(new THREE.BoxGeometry(2.04, 0.08, 1.24), [x, 1.12, z], [0, ry, 0]), C.dark, { self: id });
    [-1, 1].forEach(sg => { const [px, pz] = rot(x, z, ry, 0, sg * 0.66); add('plain', xf(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12), [px, 0.32, pz], [0, ry + Math.PI / 2, Math.PI / 2]), C.dark, { dust: 1.6 }); });
    { const [ax, az] = rot(x, z, ry, 1.0, 0), [bx, bz] = rot(x, z, ry, 1.6, 0); add('plain', tube(V3(ax, 0.45, az), V3(bx, 0.12, bz), 0.04, 4), C.dark); }
    const [mx, mz] = rot(x, z, ry, -0.5, 0), top = 6.0;
    add('plain', tube(V3(mx, 1.12, mz), V3(mx, top, mz), 0.07, 6), C.steel);
    // cross bar with four lamp heads facing the plot (−z after rotation)
    const [l0x, l0z] = rot(mx, mz, ry, 0, -0.9), [l1x, l1z] = rot(mx, mz, ry, 0, 0.9);
    add('plain', tube(V3(l0x, top, l0z), V3(l1x, top, l1z), 0.05, 4), C.dark);
    [-0.65, -0.22, 0.22, 0.65].forEach(f => {
      const [hx, hz] = rot(mx, mz, ry, -0.12, f);
      add('plain', xf(new THREE.BoxGeometry(0.22, 0.32, 0.38), [hx, top + 0.05, hz], [0, ry, 0]), C.dark);
      const [gx, gz] = rot(mx, mz, ry, -0.235, f);
      add('plain', xf(new THREE.PlaneGeometry(0.3, 0.24), [gx, top + 0.05, gz], [0, ry - Math.PI / 2, 0]), C.glass, { noDust: true });
    });
    // outriggers
    [-1, 1].forEach(sg => { const [p0x, p0z] = rot(x, z, ry, -0.5, sg * 0.55), [p1x, p1z] = rot(x, z, ry, -0.5, sg * 1.5); add('plain', tube(V3(p0x, 0.55, p0z), V3(p1x, 0.08, p1z), 0.04, 4), C.dark); add('plain', BB(p1x - 0.12, 0, p1z - 0.12, p1x + 0.12, 0.08, p1z + 0.12), C.dgrey); });
  };

  // ---------- 1. Panels (front left, inside the plot) ----------
  panelStack(-17, 3.2, 3.0, 1.5, 11, 0.06, C.white);
  panelStack(-13.2, 2.4, 2.4, 1.2, 7, -0.08, C.offwhite);
  panelStack(-17.4, 0.0, 3.0, 1.5, 5, 0.1, C.grey);
  panelStack(-21.0, 2.0, 2.0, 2.0, 14, 0.25, C.white);
  { // a few panels leaning against a stack
    const id = box(-15.4, 0, 4.3, -12.4, 1.5, 4.9);
    [0, 1, 2].forEach(k => add('atlas', uvRect(xf(new THREE.BoxGeometry(1.3, 2.0, 0.06), [-14.6 + k * 0.85, 0.95, 4.55 + k * 0.05], [-0.32, 0.03 * k, 0]), R.panel), mul(C.white, 1 - k * 0.04), { self: id }));
  }
  // ---------- 2. Beams and pipes (front right) ----------
  beamBundle(15, 3.5, 6, 4, 3, 0.04, C.steel);
  beamBundle(14.8, 0.6, 5, 3, 2, -0.06, C.orange, 0.22);
  iBeams(20.5, 1.8, 6.5, 4, 1.45, C.slate);
  pipePile(16.2, -2.6, 5.5, 4, 0.17, 0.12, C.white, C.dgrey);
  pipePile(11.2, 3.2, 4, 3, 0.26, -0.15, C.grey, C.dark);
  // steel storage rack with beams and pipes on its arms (tall, front right)
  {
    const x0 = 19.5, x1 = 27.5, z = 6.2, id = box(x0 - 0.2, 0, z - 0.9, x1 + 0.2, 3.3, z + 0.9);
    const ups = [x0, (x0 + x1) / 2, x1];
    ups.forEach(x => {
      add('plain', BB(x - 0.12, 0, z - 0.12, x + 0.12, 3.2, z + 0.12), C.orange, { self: id });
      add('plain', BB(x - 0.15, 0, z - 0.85, x + 0.15, 0.12, z + 0.85), C.dark, { self: id });
      [0.9, 1.9, 2.9].forEach(y => add('plain', BB(x - 0.07, y, z - 0.75, x + 0.07, y + 0.1, z + 0.12), C.orange, { self: id }));
    });
    add('plain', BB(x0, 3.05, z - 0.08, x1, 3.2, z + 0.08), C.orange, { self: id });
    // lower level: square beams, middle: pipes, top: a few long flats
    for (let k = 0; k < 4; k++) add('plain', BB(x0 - 0.6, 1.0, z - 0.7 + k * 0.17, x1 + 0.6, 1.15, z - 0.55 + k * 0.17), mul(C.steel, 0.95 + 0.05 * (k % 2)), { self: id });
    for (let k = 0; k < 4; k++) add('plain', xf(new THREE.CylinderGeometry(0.08, 0.08, x1 - x0 + 1.6, 6, 1, true), [(x0 + x1) / 2 + (k % 2 ? 0.3 : -0.2), 2.08, z - 0.62 + k * 0.17], [0, 0, Math.PI / 2]), k % 2 ? C.white : C.slate, { self: id });
    for (let k = 0; k < 3; k++) add('plain', BB(x0 - 0.3, 3.0 - 0.0 + k * 0.0, z - 0.7 + k * 0.22, x1 + 0.3, 3.05, z - 0.5 + k * 0.22), C.offwhite, { self: id, ao: 1 });
  }
  // ---------- 3. Containers (back left) ----------
  {
    const id = box(-28.4, 0, -28.6, -15.3, 5.3, -21.4);
    container(-24.6, 0, -23, 0.0, C.orange, 1, id);
    container(-24.4, 0, -26.3, 0.03, C.white, 2, id);
    container(-24.5, 2.6, -24.7, -0.04, C.slate, 3, id);
    container(-18.3, 0, -25.5, Math.PI / 2 - 0.06, C.teal, 4, id);
  }
  // ---------- 4. Crates (several small groups) ----------
  {
    // by the containers
    const a = box(-16, 0, -20.6, -11.6, 2.4, -17.4);
    crate(-14.8, 0, -19.4, 1.6, 1.2, 1.2, 0.1, C.orange, 5, a); crate(-13, 0, -19.1, 1.4, 1.1, 1.1, -0.2, C.white, 6, a);
    crate(-14.6, 1.2, -19.3, 1.3, 1.0, 1.0, 0.25, C.grey, 0, a); crate(-12.6, 0, -17.9, 1.0, 0.8, 0.8, 0.5, C.orange, 0, a);
    // front middle-right (just delivered near the entrance)
    const b = box(5.5, 0, 2.6, 9.6, 2.1, 6.4);
    crate(6.6, 0, 4.6, 1.8, 1.3, 1.4, -0.05, C.white, 7, b); crate(8.6, 0, 4.2, 1.2, 1.0, 1.2, 0.3, C.slate, 0, b);
    crate(6.7, 1.3, 4.6, 1.2, 0.8, 1.0, 0.15, C.orange, 0, b); crate(8.2, 0, 5.8, 0.9, 0.7, 0.8, -0.4, C.grey, 0, b);
    // back right
    const c = box(9.5, 0, -27.5, 15.2, 2.0, -23.5);
    crate(11, 0, -25.4, 2.2, 1.6, 1.6, 0.05, C.grey, 8, c); crate(13.6, 0, -25.2, 1.6, 1.2, 1.4, -0.12, C.orange, 0, c);
    crate(13.2, 0, -26.9, 1.2, 0.9, 0.9, 0.4, C.white, 0, c); crate(11.1, 1.6, -25.4, 1.4, 1.0, 1.2, -0.1, C.slate, 0, c);
  }
  // ---------- 5. Regolith bags (back right) ----------
  {
    const id = box(18.2, 0, -26.6, 26.4, 1.25, -21.2);
    for (let row = 0; row < 3; row++) for (let l = 0; l < 3; l++) for (let k = 0; k < 6 - l; k++) {
      const x = 19 + (k + l * 0.5) * 1.1 + (rnd() - 0.5) * 0.1, z = -25.6 + row * 0.72 + (rnd() - 0.5) * 0.08 - l * 0.0;
      if (l > 0 && row === 0) continue;
      if (l === 2 && row === 2) continue;
      bag(x, l * 0.38, z, (rnd() - 0.5) * 0.25, mul(C.tan, 0.92 + rnd() * 0.1), id);
    }
    // a few loose bags and a stack of empty folded bags on a pallet
    bag(22.4, 0, -19.6, 0.6, C.tan); bag(23.6, 0, -20.1, -0.3, mul(C.tan, 0.95));
    const p = box(15.5, 0, -21.4, 17.3, 0.6, -19.6); pallet(16.4, -20.5, 1.6, 1.6, 0.1, p);
    add('plain', xf(new THREE.BoxGeometry(1.4, 0.32, 1.3), [16.4, 0.36, -20.5], [0, 0.14, 0]), C.canvas, { self: p });
  }
  // ---------- 6. Barrels (right) ----------
  {
    const id = box(22.4, 0, -9.8, 26.6, 0.95, -6.2);
    [[23, -7, C.white], [23.65, -7.2, C.orange], [23.3, -7.8, C.white], [24.0, -8.0, C.slate], [24.4, -7.3, C.white], [23.6, -8.7, C.orange], [24.4, -9.0, C.white]]
      .forEach(([x, z, t]) => barrel(x, z, 0, t, false, id));
    barrel(25.6, -7.4, 0.5, C.orange, true, id);
    barrel(25.4, -9.0, -0.3, C.white, true, id);
  }
  // ---------- 7. Cable drums and fabric rolls (left) ----------
  drum(-24.2, -6.2, 0.85, 0.9, 0.4, C.dark, C.orange);
  drum(-22.0, -4.6, 0.65, 0.75, -0.2, C.red, C.grey);
  drum(-24.8, -9.0, 0.55, 0.6, 1.1, C.dark, C.yellow);
  {
    // rolls lying in a low rack: three on the ground, two on top
    const id = box(-27, 0, -1.4, -20.8, 1.6, 1.6);
    [-0.5, 0.5].forEach(f => add('plain', BB(-27 + 0.6, 0, f * 2 - 0.15 + 0.1, -20.8 - 0.6, 0.12, f * 2 + 0.15 + 0.1), C.dark, { self: id }));
    [[-0.9, 0, C.white], [0, 0, C.canvas], [0.9, 0, C.offwhite], [-0.45, 0.78, C.white], [0.45, 0.78, C.yellow]].forEach(([dz, y, t]) => roll(-23.9, 0.12 + y, dz + 0.1, 0.4, 5.2, 0.0, t, id));
  }
  // ---------- 7b. Drop zones beside the road (seen from the side windows) ----------
  {
    // left: panels, crates and a few bags, just unloaded
    panelStack(-13.5, 17.5, 3.0, 1.5, 9, 0.5, C.white);
    const d = box(-18.6, 0, 13.6, -14.2, 2.3, 17.0);
    crate(-17.2, 0, 15.4, 1.8, 1.3, 1.4, 0.2, C.orange, 3, d); crate(-15.3, 0, 15.0, 1.4, 1.1, 1.2, -0.15, C.white, 0, d);
    crate(-17.0, 1.3, 15.5, 1.3, 1.0, 1.1, 0.35, C.grey, 0, d); crate(-15.6, 0, 16.5, 1.0, 0.8, 0.9, 0.6, C.slate, 0, d);
    const g = box(-12.8, 0, 21.5, -9.0, 0.9, 24.0);
    for (let k = 0; k < 4; k++) bag(-12.2 + k * 1.05, 0, 22.4, 0.05 * k, mul(C.tan, 0.95 + 0.05 * (k % 2)), g);
    for (let k = 0; k < 3; k++) bag(-11.7 + k * 1.05, 0.38, 22.6, -0.1, C.tan, g);
    for (let k = 0; k < 4; k++) bag(-12.0 + k * 1.0, 0, 23.15, 0.1, mul(C.tan, 0.92), g);
    // right: pipes, a beam bundle and a cable drum
    pipePile(13.5, 21.5, 5, 4, 0.2, Math.PI / 2 - 0.25, C.grey, C.dark);
    beamBundle(16.8, 16.8, 5.5, 3, 3, 0.35, C.orange, 0.2);
    drum(11.0, 16.6, 0.7, 0.8, 1.2, C.dark, C.orange);
    barrel(10.4, 25.0, 0, C.white, false); barrel(11.1, 25.3, 0, C.orange, false); barrel(10.7, 25.9, 0.7, C.white, true);
  }
  // ---------- 8. Work lights (unlit) ----------
  workLight(-9.6, 6.6, Math.PI * 0.75);
  workLight(26.5, -13.5, -Math.PI * 0.15);
  // ---------- 9. Survey instrument on a tripod (open middle) ----------
  {
    const x = 3.2, z = -3.8, h = 1.45;
    [0, 1, 2].forEach(k => { const a = k * 2.1 + 0.4; add('plain', tube(V3(x + Math.cos(a) * 0.55, 0, z + Math.sin(a) * 0.55), V3(x, h, z), 0.025, 4), C.yellow, { noCast: true }); });
    add('plain', BB(x - 0.13, h, z - 0.1, x + 0.13, h + 0.24, z + 0.1), C.yellow);
    add('plain', xf(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 8), [x, h + 0.3, z], [Math.PI / 2, 0, 0]), C.dark);
    // its case on the ground
    add('plain', BB(x + 0.6, 0, z + 0.3, x + 1.2, 0.35, z + 0.75), C.orange);
    // a measuring staff (striped) a little away
    for (let k = 0; k < 6; k++) add('plain', BB(-7.8, k * 0.4, -14.1, -7.7, k * 0.4 + 0.4, -14.0), k % 2 ? C.white : C.red, { noCast: true, noDust: k > 2 });
  }
  // ---------- 10. Sign and cones at the entrance ----------
  {
    const sx = 8, sz = 13.5, ry = -0.35;
    const id = box(6.2, 1.1, 12.7, 9.8, 2.3, 14.3);
    [-1.4, 1.4].forEach(f => { const [px, pz] = rot(sx, sz, ry, f, -0.06); add('plain', tube(V3(px, 0, pz), V3(px, 2.35, pz), 0.06, 6), C.dgrey); });
    add('plain', xf(new THREE.BoxGeometry(3.4, 1.0, 0.08), [sx, 1.8, sz], [0, ry, 0]), C.dark, { self: id });
    { const [px, pz] = rot(sx, sz, ry, 0, 0.045); add('atlas', plane(3.3, 0.83, R.sign, [px, 1.8, pz], ry), C.full, { self: id, ao: 1.1, noDust: true }); }
    { const [px, pz] = rot(sx, sz, ry, 0, -0.045); add('plain', xf(new THREE.PlaneGeometry(3.3, 0.9), [px, 1.8, pz], [0, ry + Math.PI, 0]), C.grey, { self: id }); }
    { const [px, pz] = rot(sx, sz, ry, 0, 0.04); add('atlas', plane(3.4, 0.14, R.hazard, [px, 1.22, pz], ry), C.full, { self: id }); }
    // entrance cones
    [[-4.6, 9.2], [4.6, 9.2], [-3.2, 11.5], [3.2, 11.5]].forEach(([cx, cz]) => {
      add('plain', xf(new THREE.ConeGeometry(0.2, 0.62, 8, 1, true), [cx, 0.31 + 0.04, cz]), C.orange, { noCast: true });
      add('plain', xf(new THREE.CylinderGeometry(0.205, 0.205, 0.08, 8, 1, true), [cx, 0.32, cz]), C.white, { noCast: true, noDust: true });
      add('plain', BB(cx - 0.26, 0, cz - 0.26, cx + 0.26, 0.04, cz + 0.26), C.dark);
    });
  }

  // =================== SURVEY: stakes, tape, flags ===================
  const PX0 = -30, PX1 = 30, PZ0 = -30, PZ1 = 8, GATE = 4.2;
  const flag = (x, y, z, ry, tint, sz = 0.42) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -sz * 0.7, 0, sz, -sz * 0.33, 0], 3));
    g.computeVertexNormals(); xf(g, [x, y, z], [0, ry, 0]); add('plain', g, tint, { noCast: true, noDust: true });
  };
  const stake = (x, z, h, tip = C.orange) => {
    add('plain', BB(x - 0.035, 0, z - 0.035, x + 0.035, h, z + 0.035), C.offwhite, { noCast: true });
    add('plain', BB(x - 0.04, h - 0.18, z - 0.04, x + 0.04, h, z + 0.04), tip, { noCast: true, noDust: true });
  };
  // red/white tape from a to b at height y, sagging a little
  const tape = (a, b, y) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(2, Math.round(L / 0.5)), ry = Math.atan2(-dz, dx);
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, sag = t => -0.12 * 4 * t * (1 - t);
      const p = [], hh = 0.045;
      [[t0, -hh], [t1, -hh], [t0, hh], [t1, hh]].forEach(([t, o]) => p.push(a[0] + dx * t, y + sag(t) + o, a[1] + dz * t));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p.slice(0, 3), ...p.slice(3, 6), ...p.slice(6, 9), ...p.slice(3, 6), ...p.slice(9, 12), ...p.slice(6, 9)], 3));
      g.computeVertexNormals(); void ry;
      add('plain', g, k % 2 ? C.white : C.red, { noCast: true, noDust: true });
    }
  };
  {
    const edge = (a, b, gap) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 4);
      const pts = []; for (let k = 0; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
      pts.forEach((p, k) => { if (gap && gap(p)) return; stake(p[0], p[1], k === 0 || k === n ? 2.6 : 1.05); });
      for (let k = 0; k < n; k++) { if (gap && (gap(pts[k]) || gap(pts[k + 1]))) continue; tape(pts[k], pts[k + 1], 0.88); }
    };
    edge([PX0, PZ1], [PX0, PZ0]); edge([PX0, PZ0], [PX1, PZ0]); edge([PX1, PZ0], [PX1, PZ1]);
    // front edge with an open gate in the middle (|x| < GATE)
    edge([PX1, PZ1], [PX0, PZ1], p => Math.abs(p[0]) < GATE);
    // gate posts with flags
    [-GATE - 0.2, GATE + 0.2].forEach(x => { stake(x, PZ1, 2.6); tape([x, PZ1], [Math.sign(x) * 8, PZ1], 0.88); });
    // corner flags
    [[PX0, PZ1], [PX0, PZ0], [PX1, PZ0], [PX1, PZ1], [-GATE - 0.2, PZ1], [GATE + 0.2, PZ1]].forEach(([x, z], i) => flag(x + 0.04, 2.58, z, i * 1.3 + 0.4, C.orange, 0.7));
  }

  // =================== GROUND: baked patch, levelled areas, chalk lines ===================
  const footprints = OCC.map(o => o.b);
  const jitter = [[0, 0], [1.0, 0], [-1.0, 0], [0, 1.0], [0, -1.0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  const _g = V3(0, 0, 0);
  function groundK(x, z) {
    let v = 0;
    for (const [jx, jz] of jitter) { _g.set(x + jx * 0.6, 0.05, z + jz * 0.6); v += hit(_g, s, -1) ? 1 : 0; }
    const sh = v / jitter.length * 0.5 * sm(0.02, 0.25, s.y);
    let ao = 0;
    for (const b of footprints) {
      const dx = Math.max(b[0] - x, 0, x - b[3]), dz = Math.max(b[2] - z, 0, z - b[5]);
      let d = Math.hypot(dx, dz); if (b[1] > 0.2) d += 1.5;
      ao = Math.max(ao, (1 - sm(0, 1.8, d)) * 0.3);
    }
    return 1 - Math.max(sh, ao);
  }
  // the plot interior is raked a little smoother and lighter than the land around
  const plotTone = (x, z) => {
    const ox = Math.max(PX0 - x, 0, x - PX1), oz = Math.max(PZ0 - z, 0, z - PZ1);
    return 1 + 0.05 * (1 - sm(0, 3, Math.hypot(ox, oz)));
  };
  {
    const X0 = -66, X1 = 66, Z0 = -56 - ZO, Z1 = 66 - ZO, st = 1.5, nx = Math.round((X1 - X0) / st), nz = Math.round((Z1 - Z0) / st);
    const pos = [], col = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = X0 + (X1 - X0) * i / nx, z = Z0 + (Z1 - Z0) * j / nz, u = i / nx * 2 - 1, v = j / nz * 2 - 1;
      const edge = sm(0.84, 1.0, Math.max(Math.abs(u), Math.abs(v)));
      const k = 1 - (1 - groundK(x, z) * plotTone(x, z)) * (1 - edge);
      pos.push(x, 0.02, z); col.push(C.ground[0] * k, C.ground[1] * k, C.ground[2] * k);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const ng = g.toNonIndexed(); ng.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    B.ground.push(ng);
  }
  // flat ground pieces: quads with colour from a function of (x, z)
  const gpush = (P, Cc) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    B.ground.push(g);
  };
  // levelled area: a slightly lighter, greyer compacted rectangle
  const levelled = (x0, z0, x1, z1) => {
    const P = [], Cc = [], st = 2, nx = Math.ceil((x1 - x0) / st), nz = Math.ceil((z1 - z0) / st);
    const tone = mix(C.ground, [0.55, 0.42, 0.34], 0.1);
    const v = (i, j) => { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, k = groundK(x, z) * 1.02; return [x, z, k]; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const q = [v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)];
      [[0, 2, 1], [1, 2, 3]].forEach(tri => tri.forEach(n => { const [x, z, k] = q[n]; P.push(x, 0.03, z); Cc.push(tone[0] * k, tone[1] * k, tone[2] * k); }));
    }
    gpush(P, Cc);
  };
  // chalk line from a to b (optionally dashed)
  const chalk = (a, b, w = 0.22, dash = 0, y = 0.05) => {
    const P = [], Cc = [], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nxv = -dz / L * w / 2, nzv = dx / L * w / 2;
    const segs = dash ? Math.floor(L / dash) : Math.max(1, Math.ceil(L / 3));
    for (let k = 0; k < segs; k++) {
      if (dash && k % 2) continue;
      const t0 = k / segs, t1 = (k + 1) / segs;
      const p0 = [a[0] + dx * t0, a[1] + dz * t0], p1 = [a[0] + dx * t1, a[1] + dz * t1];
      const q = [[p0[0] - nxv, p0[1] - nzv], [p0[0] + nxv, p0[1] + nzv], [p1[0] - nxv, p1[1] - nzv], [p1[0] + nxv, p1[1] + nzv]];
      [[0, 2, 1], [1, 2, 3]].forEach(tri => tri.forEach(n => { const [x, z] = q[n], k2 = groundK(x, z), c = mix(mul(C.ground, k2), mul(C.chalk, 0.55 + 0.35 * k2), 0.72); P.push(x, y, z); Cc.push(...c); }));
    }
    gpush(P, Cc);
  };
  const rectLine = (x0, z0, x1, z1) => { chalk([x0, z0], [x1, z0]); chalk([x1, z0], [x1, z1]); chalk([x1, z1], [x0, z1]); chalk([x0, z1], [x0, z0]); };
  // three levelled areas of different sizes, outlined in chalk, pegs with flags at the corners
  const AREAS = [[-15, -17, -3, -6], [5, -14, 21, -6], [-6, -26, 8, -19]];
  AREAS.forEach(([x0, z0, x1, z1], i) => {
    levelled(x0, z0, x1, z1); rectLine(x0, z0, x1, z1);
    [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(([x, z], k) => { stake(x, z, 0.6, C.yellow); flag(x + 0.035, 0.58, z, i + k * 1.7, C.yellow, 0.26); });
  });
  // dashed survey axes across the plot and a few grid ticks
  chalk([0, PZ1 - 0.5], [0, PZ0 + 0.5], 0.18, 1.0);
  chalk([PX0 + 0.5, -2], [PX1 - 0.5, -2], 0.18, 1.0);
  for (let x = -24; x <= 24; x += 8) if (x) chalk([x, -2.7], [x, -1.3], 0.18);
  for (let z = -26; z <= 6; z += 8) if (z !== -2) chalk([-0.7, z], [0.7, z], 0.18);
  // benchmark peg where the axes cross
  add('plain', BB(-0.12, 0, -2.12, 0.12, 0.25, -1.88), C.orange, { noCast: true });

  // road into the site, ending in a turning area in front of the gate, and wheel tracks
  function strip(pts, width, dark, y = 0.04) {
    const P = [], Cc = [];
    const smooth = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5)); for (let k = 0; k < n; k++) smooth.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
    smooth.push(pts[pts.length - 1]);
    const rowsV = smooth.map((p, i) => {
      const a = smooth[Math.max(0, i - 1)], b = smooth[Math.min(smooth.length - 1, i + 1)];
      const t = new THREE.Vector2(b[0] - a[0], b[1] - a[1]).normalize(), nrm = new THREE.Vector2(-t.y, t.x);
      return [-1, 0, 1].map(o => { const x = p[0] + nrm.x * o * width / 2, z = p[1] + nrm.y * o * width / 2, k = groundK(x, z) * plotTone(x, z) * (o === 0 ? dark : 1); return [x, z, k]; });
    });
    for (let i = 0; i < rowsV.length - 1; i++) for (let o = 0; o < 2; o++) {
      const q = [rowsV[i][o], rowsV[i][o + 1], rowsV[i + 1][o], rowsV[i + 1][o + 1]];
      [[0, 2, 1], [1, 2, 3]].forEach(tri => tri.forEach(k => { const [x, z, kk] = q[k]; P.push(x, y, z); Cc.push(C.ground[0] * kk, C.ground[1] * kk, C.ground[2] * kk); }));
    }
    gpush(P, Cc);
  }
  strip([[0, 66 - ZO], [0, 9]], 6.5, 0.9, 0.03);
  [-1.18, 1.18].forEach(x => strip([[x, 66 - ZO], [x, 9.5]], 0.55, 0.74));
  // delivery tracks fanning out to the piles
  [-0.8, 0.8].forEach(o => strip([[-1 + o, 12], [-6 + o, 9.5 + o * 0.3], [-11 + o, 6.5 + o * 0.5]], 0.45, 0.78));
  [-0.8, 0.8].forEach(o => strip([[1 + o, 12], [6 + o, 10 + o * 0.3], [11 + o * 0.6, 7 + o * 0.6], [13.5 + o, 5.6]], 0.45, 0.78));
  strip([[0, 7.5], [-1.5, -6], [-6, -18], [-12, -22.5]], 1.4, 0.86);
  strip([[1.5, 7], [9, -1], [17, -12], [21, -21]], 1.4, 0.86);

  // ---------- merge ----------
  const group = new THREE.Group(); group.name = 'building-site';
  for (const k of Object.keys(B)) {
    if (!B[k].length) continue;
    let n = 0; B[k].forEach(g => n += g.attributes.position.count);
    const out = new THREE.BufferGeometry();
    ['position', 'normal', 'uv', 'color'].forEach(a => {
      const size = a === 'uv' ? 2 : 3, arr = new Float32Array(n * size); let o = 0;
      B[k].forEach(g => { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; });
      out.setAttribute(a, new THREE.BufferAttribute(arr, size));
    });
    out.translate(0, 0, ZO);
    out.computeBoundingSphere();
    const m = new THREE.Mesh(out, _mats[k]); m.name = _mats[k].name;
    if (k === 'ground') m.renderOrder = -1;
    group.add(m);
  }
  return { group };
}
