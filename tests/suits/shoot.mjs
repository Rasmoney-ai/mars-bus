// Pictures of the passengers in a suit, from a few places in the bus.
//
//   node tests/suits/shoot.mjs <suit id> [out folder] [--t=<ride time>] [--views=a,b]
//
// Opens the site in headless Chromium (desktop mode, seat 10, so seats 1-9
// are drawn), stops the ride at a moment, places the camera and saves one
// PNG per view in tests/suits/out/<suit id>/ (or the folder given). Also
// prints triangle counts of the suit and any page errors. Needs Playwright
// with Chromium.

import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const [suit = 'basic', outArg] = args.filter((a) => !a.startsWith('--'));
const OUT = resolve(outArg || join(HERE, 'out', suit));

async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* not local */ }
  const root = execSync('npm root -g').toString().trim();
  return createRequire(join(root, 'x.js'))('playwright');
}

// Views: camera position and the point it looks at, in bus coordinates
// (x right, y up from the bus floor, -z towards the front). Seats: x = ±0.75,
// rows at z = -2.2, -1.3, -0.4, 0.5, 1.4 (seat 1 front left, 2 front right ...).
const VIEWS = {
  'seat4-looks-at-seat3': { from: [0.32, 1.18, -1.28], to: [-0.75, 0.85, -1.3], fov: 80 },
  'aisle-side': { from: [0.05, 1.35, -1.95], to: [-0.75, 0.7, -1.3], fov: 70 },
  'front-looking-back': { from: [0, 1.65, -3.1], to: [0, 0.75, -0.2], fov: 75 },
  'close-seat1': { from: [-0.45, 1.0, -2.95], to: [-0.75, 0.8, -2.2], fov: 60 },
  'ahead-from-seat5': { from: [-0.75, 1.18, -0.38], to: [-0.2, 1.0, -5], fov: 85 },
  'window-from-seat6': { from: [0.75, 1.18, -0.38], to: [4, 1.0, -1.5], fov: 85 },
  'ahead-from-seat9': { from: [-0.75, 1.18, 1.42], to: [-0.1, 0.95, -5], fov: 85 },
  'ahead-from-seat1': { from: [-0.75, 1.18, -2.18], to: [-0.3, 1.0, -6], fov: 85 },
  'ahead-from-seat10': { from: [0.75, 1.18, 1.42], to: [0.1, 0.95, -5], fov: 85 },
  'right-from-seat9': { from: [-0.75, 1.18, 1.42], to: [1.8, 1.05, -3.5], fov: 85 },
  'sunlit-floor': { from: [0, 1.0, 0.1], to: [1.2, 0.3, -1.3], fov: 80 },
  'mars-close': { from: [0, 1.18, -2.2], to: [0, 0.2, -6], fov: 50 },
  'behind-seat5': { from: [0.15, 1.55, 0.35], to: [-0.75, 0.75, -0.45], fov: 65 },
  // Views from your own place (rig space: the floor under your head, -z
  // ahead). In the landing craft the seats stand in a ring around you; its
  // centre is at (0, 0, ARRIVAL.ringRadius = 2), seat 9 to the left, seat 1
  // to the right (you are seat 10).
  'viewer-ahead': { rig: true, from: [0, 1.18, 0], to: [0.15, 1.05, -3], fov: 90 },
  'viewer-mars': { rig: true, from: [0, 1.18, 0], to: [0.9, 1.2, -3], fov: 75 },
  'viewer-down': { rig: true, from: [0, 1.18, 0], to: [-0.1, 0.2, -1.2], fov: 90 },
  'viewer-left': { rig: true, from: [0, 1.18, 0], to: [-1.3, 0.95, 0.15], fov: 90 },
  'viewer-right': { rig: true, from: [0, 1.18, 0], to: [1.3, 0.95, 0.15], fov: 90 },
  'viewer-behind': { rig: true, from: [0, 1.18, 0], to: [0, 1.15, 2], fov: 100 },
  'viewer-up': { rig: true, from: [0, 1.18, 0], to: [0.2, 2.6, -0.9], fov: 90 },
  'ring-overview': { rig: true, from: [0.5, 2.3, 3.0], to: [0, 0.4, 0.2], fov: 105 },
  // Views out of the bus at the end destination (the bus front is about
  // 15 m from the site's front edge).
  'out-front': { from: [0, 1.6, -2.6], to: [0, 0.5, -30], fov: 80 },
  'out-front-seat1': { from: [-0.75, 1.18, -2.18], to: [-3, 0.2, -30], fov: 85 },
  'out-left': { from: [-0.75, 1.2, -1.3], to: [-20, 0, -15], fov: 85 },
  'out-right': { from: [0.75, 1.2, -1.3], to: [20, 0, -15], fov: 85 },
  'site-overview': { from: [0, 30, 15], to: [0, -1, -28], fov: 70 },
  'site-close-left': { from: [-7, 3.5, -12], to: [-18, 0.5, -24], fov: 60 },
  'site-close-right': { from: [12, 3.5, -10], to: [20, 0.6, -22], fov: 60 },
  'site-side': { from: [45, 14, -10], to: [0, 0, -30], fov: 70 },
};

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/?seat=10&speak=0&suit=${suit}${opt.site ? `&site=${opt.site}` : ''}`;

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url);
await page.waitForFunction(() => window.marsbus && !document.getElementById('btn-desktop').disabled, null, { timeout: 120_000 })
  .catch((err) => { console.log(JSON.stringify({ error: 'the page did not start', errors }, null, 2)); throw err; });
await page.click('#btn-desktop');
await page.waitForTimeout(1500);

// Hide the on-screen panels, so only the 3D view is in the pictures.
await page.evaluate(() => {
  const canvas = window.marsbus.renderer.domElement;
  const hide = (el) => {
    for (const child of el.children) {
      if (child === canvas) continue;
      if (child.contains(canvas)) hide(child);
      else child.style.setProperty('display', 'none', 'important');
    }
  };
  hide(document.body);
});

// Stop the ride at a moment: by default a few seconds into the first stop.
const t = await page.evaluate((wanted) => {
  const { clock, timeline, desktop } = window.marsbus;
  desktop.apply = () => {}; // the test places the camera itself
  let time = wanted !== undefined ? Number(wanted) : null;
  if (time === null) {
    const stops = timeline.stops.map((s, i) => timeline.phaseAt ? i : i);
    const ph = (x) => timeline.phaseAt(x);
    for (let x = 5; x < timeline.duration; x += 0.5) {
      if (ph(x).type === 'stop') { time = x + 7; break; }
    }
    if (time === null) time = 30;
    void stops;
  }
  clock.seek(time);
  clock.pause();
  return time;
}, opt.t);

const stats = await page.evaluate(() => {
  const { passengers } = window.marsbus;
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const out = {};
  for (const [name, set] of Object.entries(passengers.sets)) {
    let suit = 0, helmetGloves = 0;
    for (const m of set.meshes) {
      const n = tris(m.geometry);
      if (m.name.startsWith('suit-')) suit += n * (m.name.includes('Arm') || m.name.includes('forearm') ? 2 : 1);
      else if (m !== set.visor) helmetGloves += n;
    }
    out[name] = { suitTrianglesPerPassenger: Math.round(suit), drawn: set.n };
  }
  return out;
});

await mkdir(OUT, { recursive: true });
const wanted = opt.views ? opt.views.split(',') : Object.keys(VIEWS);
for (const name of wanted) {
  const v = VIEWS[name];
  if (!v) { console.log(`unknown view ${name}`); continue; }
  await page.evaluate(({ from, to, fov, rig: inRig }) => {
    const { camera, rig, bus } = window.marsbus;
    bus.group.updateMatrixWorld(true);
    if (inRig) {
      rig.updateMatrixWorld(true);
      const p = rig.localToWorld(camera.position.clone().set(...from));
      const target = rig.localToWorld(camera.position.clone().set(...to));
      camera.parent.worldToLocal(p);
      camera.position.copy(p);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      camera.lookAt(target);
      return;
    }
    const floor = rig.position.y; // the bus floor (the rig stands on it)
    from = [from[0], from[1] + floor, from[2]];
    to = [to[0], to[1] + floor, to[2]];
    const p = camera.position.clone().set(...from);
    bus.group.localToWorld(p);
    rig.worldToLocal(p);
    camera.position.copy(p);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const target = camera.position.clone().set(...to);
    bus.group.localToWorld(target);
    camera.lookAt(target);
  }, v);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}
// Draw calls and triangles of the landing craft (the 'arrival' group).
const arrivalStats = await page.evaluate((groupName) => {
  const g = window.marsbus.scene.getObjectByName(groupName);
  if (!g) return null;
  let draws = 0, tris = 0, drawsVisible = 0;
  const parts = [];
  g.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isSprite)) return;
    draws++;
    let vis = true;
    for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
    if (vis) drawsVisible++;
    const geo = o.geometry;
    const n = o.isMesh ? (geo.index ? geo.index.count : geo.attributes.position.count) / 3 : 0;
    tris += n;
    parts.push(`${o.name || o.type}:${Math.round(n)}${vis ? '' : ' (hidden)'}`);
  });
  return { draws, drawsVisible, triangles: Math.round(tris), parts };
}, opt.group || 'arrival');
console.log(JSON.stringify({ suit, rideTime: t, stats, arrival: arrivalStats, pictures: OUT, errors }, null, 2));
await browser.close();
server.close();
