// splash.mjs: the VR start screen, tried with one simulated headset.
// Checks that the ride waits for Start, that the text follows the head and
// the stars do not, that a pinch on the button starts the ride, and that the
// ride is turned to face a pupil who sits another way than the teacher did.
// Pictures go to out/. Run: node splash.mjs

import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launchBrowser, openHeadset, startStaticServer } from './sim-headset.mjs';

const root = new URL('../../', import.meta.url).pathname;
const out = new URL('./out/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const server = await startStaticServer(root);
const browser = await launchBrowser();

const state = () => {
  const { splash, clock, panel, world, arrival, bus, camera, rig, hands } = window.marsbus;
  bus.group.updateMatrixWorld(true);
  const dir = camera.position.clone().set(0, 0, -1).transformDirection(camera.matrixWorld).transformDirection(bus.group.matrixWorld.clone().invert());
  const at = bus.group.worldToLocal(camera.getWorldPosition(camera.position.clone()));
  const wanted = bus.group.worldToLocal(rig.parent.localToWorld(rig.position.clone()));
  return {
    state: splash.state, button: splash.button.mesh.visible, t: clock.getTime(), playing: clock.playing,
    panel: panel.mesh.visible, world: world.group.visible, hidden: rig.parent.children.filter((o) => o.visible && !o.isLight).length,
    contentYaw: splash.content.rotation.reorder('YXZ').y * 180 / Math.PI, skyYaw: splash.sky.rotation.y,
    yawInBus: Math.atan2(-dir.x, -dir.z) * 180 / Math.PI, eye: at.toArray(), rig: wanted.toArray(), aimed: [...splash.aimed],
  };
};
// Turn the hand until its pointing ray hits the button.
async function aimAtButton(h) {
  let yawDeg = 0, pitchDeg = 0;
  const { head } = await h.evaluate(() => window.__simHeadset.state);
  const a = (head.yawDeg * Math.PI) / 180;
  const position = [head.position[0] + 0.2 * Math.cos(a) - 0.35 * Math.sin(a), head.position[1] - 0.25, head.position[2] - 0.2 * Math.sin(a) - 0.35 * Math.cos(a)];
  yawDeg = head.yawDeg;
  for (let i = 0; i < 8; i++) {
    await h.setHand('right', { position, yawDeg, pitchDeg, pose: 'relaxed' });
    await h.waitFrames(3);
    const e = await h.evaluate(() => {
      const { splash } = window.marsbus;
      const c = splash.controllers.find((x) => x.visible);
      if (!c) return null;
      const o = c.getWorldPosition(c.position.clone()), b = splash.button.mesh.getWorldPosition(c.position.clone());
      const inv = splash.group.matrixWorld.clone().invert();
      const d = c.position.clone().set(0, 0, -1).transformDirection(c.matrixWorld).transformDirection(inv);
      const w = b.sub(o).transformDirection(inv);
      const deg = 180 / Math.PI;
      return { yaw: (Math.atan2(-w.x, -w.z) - Math.atan2(-d.x, -d.z)) * deg, pitch: (Math.asin(w.y) - Math.asin(d.y)) * deg };
    });
    if (!e) continue;
    yawDeg += e.yaw; pitchDeg += e.pitch;
  }
}

// Leaving VR halfway goes on where you left; a new ride and a headset that has
// been off after the ride get the start screen; the desktop has none.
async function lifecycle() {
  const h = await openHeadset(browser, `${server.url}?seat=3`, { name: 'lifecycle', render: 'onDemand' });
  const get = () => h.evaluate(state);
  await h.enterVR();
  await h.waitFrames(3);
  assert.equal((await get()).state, 'waiting');
  await h.exitVR();
  await h.waitFrames(3);
  let s = await get();
  assert.ok(s.state === 'off' && s.t === 0 && s.panel, 'left before Start');
  await h.page.click('#btn-desktop');
  await h.waitFrames(3);
  s = await get();
  assert.ok(s.state === 'off' && s.playing, 'desktop starts straight away');
  await h.evaluate(() => { const { actions, clock } = window.marsbus; clock.seek(150); actions.showMenu(); });
  await h.enterVR();
  await h.waitFrames(3);
  s = await get();
  assert.ok(s.state === 'off' && s.playing && s.t >= 150 && s.world, 'goes on halfway');
  // The ride ends, and the headset is off for 25 seconds.
  await h.evaluate(() => { const { clock, timeline } = window.marsbus; clock.seek(timeline.duration); });
  await h.waitFrames(3);
  await h.evaluate(() => { window.__simHeadset.device.updateVisibilityState('hidden'); });
  await h.page.waitForTimeout(300);
  await h.evaluate(() => { const now = Date.now; Date.now = () => now() + 25000; window.__simHeadset.device.updateVisibilityState('visible'); });
  await h.page.waitForFunction(() => window.marsbus.splash.state === 'waiting', null, { timeout: 20000 });
  await h.waitFrames(3);
  s = await get();
  assert.ok(s.t === 0 && !s.playing && !s.world, 'ready for the next pupil');
  await h.page.waitForFunction(() => window.marsbus.splash.button.mesh.visible, null, { timeout: 60000 });
  await h.evaluate(() => window.marsbus.splash.start());
  await h.page.waitForFunction(() => window.marsbus.clock.getTime() > 2, null, { timeout: 60000 });
  await h.waitFrames(3);
  s = await get();
  assert.ok(s.state === 'off' && !s.world && s.panel, 'the next ride begins in the landing craft');
  assert.deepEqual(h.errors().pageErrors, []);
  await h.close();
  console.log('lifecycle OK');
}

try {
  await Promise.all([lifecycle(), ...[false, true].map(async (turned) => {
    const name = turned ? 'turned' : 'straight';
    const h = await openHeadset(browser, `${server.url}?seat=3`, { name, width: 1280, height: 880, fovyDeg: 80, antialias: true });
    await h.enterVR();
    if (!turned) await h.screenshot(`${out}splash-loading.png`);
    await h.page.waitForFunction(() => window.marsbus.splash.button.mesh.visible, null, { timeout: 60000 });
    await h.setHead({ yawDeg: 20 });
    await h.waitFrames(2);
    if (!turned) await h.screenshot(`${out}splash-head-turned.png`);
    await h.setHead(turned ? { position: [0.6, 1.0, 0.5], yawDeg: 100 } : { yawDeg: 0 });
    await h.page.waitForTimeout(3000);
    let s = await h.evaluate(state);
    assert.equal(s.state, 'waiting');
    assert.equal(s.t, 0, 'the ride waits for Start');
    assert.ok(!s.playing && !s.panel && !s.world, 'the ride is hidden');
    assert.ok(Math.abs(s.contentYaw - (turned ? 100 : 0)) < 3, `the text follows the head (${s.contentYaw})`);
    assert.equal(s.skyYaw, 0, 'the stars stand still');
    if (!turned) await h.screenshot(`${out}splash-ready.png`);
    await aimAtButton(h);
    s = await h.evaluate(state);
    assert.ok(s.aimed.includes(true), 'the hand points at Start');
    if (!turned) await h.screenshot(`${out}splash-aimed.png`);
    await h.setHand('right', { pose: 'pinch' });
    await h.page.waitForFunction(() => window.marsbus.splash.state === 'off', null, { timeout: 60000 });
    await h.setHand('right', null);
    await h.page.waitForFunction(() => window.marsbus.clock.getTime() > 1.5, null, { timeout: 60000 });
    await h.waitFrames(3);
    s = await h.evaluate(state);
    assert.ok(s.playing && s.t > 1, 'the ride runs');
    assert.ok(s.panel, 'the seat screen is back');
    assert.ok(Math.abs(s.yawInBus) < 12, `you face forward in the craft (${s.yawInBus})`);
    assert.ok(Math.abs(s.eye[0] + 0.75) < 0.05 && Math.abs(s.eye[1] - 2.32) < 0.02, `your eyes are at the seat's eye height (${s.eye})`);
    console.log(name, JSON.stringify(s));
    await h.screenshot(`${out}splash-after-${name}.png`);
    const e = h.errors();
    assert.deepEqual([...e.pageErrors, ...e.consoleErrors.filter((x) => !/favicon/.test(x))], []);
    console.log(name, 'warnings', [...new Set(e.warnings)].slice(0, 5));
    await h.close();
  })]);
  console.log('OK');
} finally {
  await browser.close();
  await server.close();
}
