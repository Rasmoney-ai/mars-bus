// The building site at the end of the ride: an empty, levelled site where
// the pupils' own Mars base is to be built, with piles of materials.
// (Placeholder: being designed.)
//   const { group } = buildBuildingSite(THREE, { sunDir, groundColor });
// Same footprint and bus zone as marsBaseSite.js: 1 unit = 1 m, y-up, origin
// at ground level in the middle of the site, the bus arrives from +Z and
// stops in the clear zone x -6..6, z 20..60.

export function buildBuildingSite(THREE, { groundColor = '#9a4f32' } = {}) {
  const group = new THREE.Group();
  group.name = 'building-site';
  const mat = new THREE.MeshBasicMaterial({ color: '#b9b4aa' });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(3, 1, 2), mat);
    m.position.set(-12 + i * 5, 0.5, 0);
    group.add(m);
  }
  void groundColor;
  return { group };
}
