// The screens of the landing craft: a status screen on each console (beside
// the seat screen) and a status strip above each window. All ten of each
// show the same picture, so there are only two pictures, both drawn on one
// small canvas, redrawn only when
// the shown text changes (a few times a second at most), so the texture
// upload stays cheap. The text is a pure function of the arrival time.

import * as THREE from 'three';

const SIZE = 512;
const CONSOLE = { x: 0, y: 0, w: 512, h: 256 };
const STRIP = { x: 0, y: 256, w: 512, h: 64 };

const FONT = (w, s) => `${w} ${s}px system-ui, "Segoe UI", Roboto, sans-serif`;

function fmtNumber(n) {
  return Math.round(n).toLocaleString('da-DK');
}

// Altitude above Mars in a readable unit.
function fmtAltitude(m) {
  if (m >= 10000) return `${fmtNumber(m / 1000)} km`;
  if (m >= 1000) return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  return `${fmtNumber(m)} m`;
}

function fmtSpeed(ms) {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1).replace('.', ',')} km/s`;
  return `${fmtNumber(ms)} m/s`;
}

export class Displays {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.generateMipmaps = true;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, fog: false, toneMapped: false });
    this.key = '';
  }

  // Geometry with the screen quads, UV-mapped to their canvas regions.
  // layout: { console: [places], strip: [places] }, place: { pos, quat, w, h }.
  buildMesh(layout) {
    const pos = [], uv = [], idx = [];
    const add = (place, rect) => {
      const m = new THREE.Matrix4().makeRotationFromQuaternion(place.quat).setPosition(place.pos);
      const base = pos.length / 3;
      const u0 = rect.x / SIZE, u1 = (rect.x + rect.w) / SIZE;
      const v1 = 1 - rect.y / SIZE, v0 = 1 - (rect.y + rect.h) / SIZE;
      const corners = [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]];
      for (const [sx, sy, u, v] of corners) {
        const p = new THREE.Vector3(sx * place.w / 2, sy * place.h / 2, 0).applyMatrix4(m);
        pos.push(p.x, p.y, p.z);
        uv.push(u, v);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (const place of layout.console) add(place, CONSOLE);
    for (const place of layout.strip) add(place, STRIP);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.name = 'lander-screens';
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  // info: { phase, title, altitude (m), speed (m/s), progress 0..1, note }
  update(info) {
    const key = `${info.title}|${fmtAltitude(info.altitude)}|${fmtSpeed(info.speed)}|${Math.round(info.progress * 60)}|${info.note}|${info.blink}`;
    if (key === this.key) return;
    this.key = key;
    this.draw(info);
    this.texture.needsUpdate = true;
  }

  draw(info) {
    const g = this.ctx;
    const accent = info.phase === 'entry' ? '#ffb35c' : info.phase === 'landed' ? '#7dffa8' : '#7fd8ff';

    // --- console screen ---
    {
      const { x, y, w, h } = CONSOLE;
      g.fillStyle = '#081420';
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(127,216,255,0.12)';
      g.lineWidth = 1;
      for (let gx = 16; gx < w; gx += 32) { g.beginPath(); g.moveTo(x + gx, y); g.lineTo(x + gx, y + h); g.stroke(); }
      for (let gy = 16; gy < h; gy += 32) { g.beginPath(); g.moveTo(x, y + gy); g.lineTo(x + w, y + gy); g.stroke(); }
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.fillStyle = 'rgba(200,230,255,0.7)';
      g.font = FONT(700, 20);
      g.fillText('LM-03 · LANDINGSFARTØJ', x + 18, y + 24);
      g.textAlign = 'right';
      g.fillStyle = accent;
      g.fillText(info.blink ? '●' : '○', x + w - 18, y + 24);
      g.textAlign = 'left';
      g.fillStyle = accent;
      g.font = FONT(800, 38);
      g.fillText(info.title, x + 18, y + 70, w - 36);
      g.fillStyle = '#e8f4ff';
      g.font = FONT(600, 24);
      g.fillText(`Højde: ${fmtAltitude(info.altitude)}`, x + 18, y + 118);
      g.fillText(`Fart: ${fmtSpeed(info.speed)}`, x + 18, y + 150);
      g.fillStyle = 'rgba(200,230,255,0.75)';
      g.font = FONT(500, 20);
      g.fillText(info.note, x + 18, y + 184, w - 160);

      // Mars and the craft's path to it.
      const mx = x + w - 70, my = y + 140, mr = 44;
      const grad = g.createRadialGradient(mx - 14, my - 14, 4, mx, my, mr);
      grad.addColorStop(0, '#f0a06a'); grad.addColorStop(0.7, '#b8532c'); grad.addColorStop(1, '#6e2c18');
      g.fillStyle = grad;
      g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(mx - 4, my - mr + 6, 14, 5, 0, 0, Math.PI * 2); g.fill();

      // progress bar
      const bx = x + 18, by = y + h - 34, bw = w - 36;
      g.fillStyle = 'rgba(127,216,255,0.18)';
      g.fillRect(bx, by, bw, 12);
      g.fillStyle = accent;
      g.fillRect(bx, by, bw * info.progress, 12);
      g.fillStyle = 'rgba(200,230,255,0.75)';
      g.font = FONT(600, 14);
      g.textAlign = 'left';
      g.fillText('KREDSLØB', bx, by - 12);
      g.textAlign = 'center';
      g.fillText('ATMOSFÆRE', bx + bw * 0.46, by - 12);
      g.textAlign = 'right';
      g.fillText('LANDING', bx + bw, by - 12);
    }

    // --- strip under the ceiling ---
    {
      const { x, y, w, h } = STRIP;
      g.fillStyle = '#061018';
      g.fillRect(x, y, w, h);
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.fillStyle = accent;
      g.font = FONT(800, 30);
      g.fillText(info.title, x + 14, y + h / 2 + 1, 300);
      g.textAlign = 'right';
      g.fillStyle = '#e8f4ff';
      g.font = FONT(700, 30);
      g.fillText(fmtAltitude(info.altitude), x + w - 14, y + h / 2 + 1, 190);
    }
  }
}
