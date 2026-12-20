// Small helpers for building suit parts (see README.md in this folder).
//
//   const k = kit(THREE, detail);
//   k.add('plain', geometry, '#f2f0ea');   // collect a coloured piece
//   k.add('accent', geometry);             // white: becomes the seat colour
//   const torso = k.take();                // -> { plain, accent }, and starts over
//
// Pieces are any three.js geometries already placed with translate/rotate.

export function kit(THREE, detail = 0.5) {
  let pieces = { plain: [], accent: [] };
  // Segment counts scaled by detail, never below `min`.
  const q = (n, min = 5) => Math.max(min, Math.round(n * detail * 2));

  function add(kind, geometry, color = '#ffffff') {
    pieces[kind].push({ geometry, color: new THREE.Color(color) });
    return geometry;
  }

  function merge(list) {
    if (!list.length) return null;
    const parts = list.map(({ geometry, color }) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      if (!g.attributes.normal) g.computeVertexNormals();
      return { g, color };
    });
    let n = 0;
    for (const { g } of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let o = 0;
    for (const { g, color } of parts) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      for (let i = 0; i < c; i++) { col[(o + i) * 3] = color.r; col[(o + i) * 3 + 1] = color.g; col[(o + i) * 3 + 2] = color.b; }
      o += c;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }

  function take() {
    const out = { plain: merge(pieces.plain), accent: merge(pieces.accent) };
    pieces = { plain: [], accent: [] };
    return out;
  }

  // A round tube from a to b (arrays [x, y, z]) with radii ra at a and rb at b.
  function tube(a, b, ra, rb = ra, radial = 14, caps = true) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(rb, ra, len, q(radial), 1, !caps);
    g.translate(0, len / 2, 0);
    const dir = B.clone().sub(A).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate(A.x, A.y, A.z);
    return g;
  }

  // A sphere (or ellipsoid with scale [sx, sy, sz]) at p.
  function ball(p, r, scale = [1, 1, 1], w = 14, h = 10) {
    const g = new THREE.SphereGeometry(r, q(w), q(h, 4));
    g.scale(...scale);
    g.translate(...p);
    return g;
  }

  // A box with size [w, h, d] centred at p, optionally turned (Euler [x, y, z]).
  function box(p, size, rot = [0, 0, 0]) {
    const g = new THREE.BoxGeometry(...size);
    g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]);
    g.translate(...p);
    return g;
  }

  // A ring (torus) around the axis from a to b, at a.
  function ring(a, b, r, tubeR, radial = 16) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const g = new THREE.TorusGeometry(r, tubeR, q(6, 3), q(radial));
    const dir = B.clone().sub(A).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir));
    g.translate(A.x, A.y, A.z);
    return g;
  }

  return { add, take, tube, ball, box, ring, q, detail };
}
