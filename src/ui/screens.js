// Screens inside the cabin, drawn on canvases:
// - the info screen above the windshield (stop names, countdown),
// - the instrument panel with "AUTOPILOT" and a small route map,
// - the (made-up) mission badge.
// Canvases are only redrawn when their content changes, to keep texture
// uploads rare.

import * as THREE from 'three';
import { formatTime } from '../timeline.js';
import { C, drawBadge, textFont, titleFont } from '../style.js';


export class CanvasScreen {
  constructor(width, height, pxW, pxH, { transparent = false } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = pxW;
    this.canvas.height = pxH;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false, transparent, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.material);
    this.width = width;
    this.height = height;
    this.key = null;
  }

  // Calls draw(ctx, w, h) only if `key` differs from last time.
  redraw(key, draw) {
    if (key === this.key) return false;
    this.key = key;
    draw(this.ctx, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
    return true;
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Fits text into maxWidth by shrinking the font if needed.
export function fitText(ctx, text, x, y, maxWidth, size, font = titleFont) {
  let s = size;
  ctx.font = font(s);
  while (ctx.measureText(text).width > maxWidth && s > 10) {
    s -= 2;
    ctx.font = font(s);
  }
  ctx.fillText(text, x, y);
}

// --- Cabin screens -----------------------------------------------------------

export class CabinScreens {
  constructor(bus, placements, timeline) {
    this.timeline = timeline;
    this.info = new CanvasScreen(placements.info.width, placements.info.height, 1024, 236);
    this.info.mesh.matrix.copy(placements.info.matrix);
    this.info.mesh.matrixAutoUpdate = false;
    bus.group.add(this.info.mesh);

    this.dash = new CanvasScreen(placements.dash.width, placements.dash.height, 512, 256);
    this.dash.mesh.matrix.copy(placements.dash.matrix);
    this.dash.mesh.matrixAutoUpdate = false;
    bus.group.add(this.dash.mesh);

    const badge = new CanvasScreen(1, 1, 256, 256, { transparent: true });
    badge.redraw('badge', (ctx, w) => drawBadge(ctx, w / 2, w / 2, w / 2));
    badge.material.alphaTest = 0.5;
    badge.material.transparent = false;
    for (const b of placements.badges) {
      const m = new THREE.Mesh(badge.mesh.geometry, badge.material);
      m.matrix.copy(b.matrix).multiply(new THREE.Matrix4().makeScale(b.size, b.size, 1));
      m.matrixAutoUpdate = false;
      bus.group.add(m);
    }
    this._buildMapBackground();
    this._lastDash = 0;
  }

  _buildMapBackground() {
    const path = this.timeline.path;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < path.count; i++) {
      minX = Math.min(minX, path.x[i]); maxX = Math.max(maxX, path.x[i]);
      minZ = Math.min(minZ, path.z[i]); maxZ = Math.max(maxZ, path.z[i]);
    }
    const size = 256, pad = 26;
    const scale = (size - 2 * pad) / Math.max(maxX - minX, maxZ - minZ);
    const ox = size / 2 - ((minX + maxX) / 2) * scale;
    const oz = size / 2 - ((minZ + maxZ) / 2) * scale;
    this.map = { scale, ox, oz, size };
    const bg = document.createElement('canvas');
    bg.width = bg.height = size;
    const ctx = bg.getContext('2d');
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(201,173,160,0.12)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= size; g += 32) {
      ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(size, g); ctx.stroke();
    }
    ctx.strokeStyle = C.mars;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < path.count; i += 8) {
      const x = ox + path.x[i] * scale, y = oz + path.z[i] * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.lineTo(ox + path.x[path.count - 1] * scale, oz + path.z[path.count - 1] * scale);
    ctx.stroke();
    this.timeline.stops.forEach((stop, i) => {
      const p = path.sample(stop.s);
      const x = ox + p.x * scale, y = oz + p.z * scale;
      ctx.fillStyle = stop.final ? C.sun : i === 0 ? C.soft : C.ink;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.bg;
      ctx.font = titleFont(12);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(i === 0 ? 'L' : stop.final ? 'B' : String(i), x, y + 1);
    });
    this.mapBg = bg;
  }

  update(status, view, playing, now) {
    // Info screen above the windshield.
    this.info.redraw(`${status.title}|${status.subtitle}|${status.big}`, (ctx, w, h) => {
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (status.big) {
        ctx.fillStyle = C.ink;
        fitText(ctx, status.title, w * 0.4, h / 2, w * 0.66, 64);
        ctx.fillStyle = C.sun;
        ctx.font = titleFont(170);
        ctx.fillText(status.big, w * 0.84, h / 2 + 8);
      } else {
        ctx.fillStyle = C.ink;
        fitText(ctx, status.title, w / 2, status.subtitle ? h * 0.36 : h / 2, w - 60, 72);
        if (status.subtitle) {
          ctx.fillStyle = C.sun;
          fitText(ctx, status.subtitle, w / 2, h * 0.72, w - 60, 50, textFont);
        }
      }
    });

    // Instrument panel: map + AUTOPILOT, at most 4 redraws per second.
    const pose = view.pose;
    const m = this.map;
    const mx = Math.round((m.ox + pose.x * m.scale) * 2) / 2;
    const my = Math.round((m.oz + pose.z * m.scale) * 2) / 2;
    const hd = Math.round(pose.heading / 0.05);
    const kmh = Math.round(pose.v * 3.6);
    const mode = !playing ? (status.phase === 'end' ? 'SLUT' : 'PAUSE') : pose.v > 0.05 ? 'KØRER' : 'HOLDER';
    const dist = status.distance != null ? Math.round(status.distance / 10) * 10 : null;
    const eta = status.eta != null ? formatTime(status.eta) : '';
    const key = `${mx}|${my}|${hd}|${kmh}|${mode}|${status.next ? status.next.name : ''}|${dist}|${eta}`;
    if (key !== this.dash.key && now - this._lastDash > 250) {
      this._lastDash = now;
      this.dash.redraw(key, (ctx, w, h) => {
        ctx.drawImage(this.mapBg, 0, 0);
        // Bus marker: a triangle pointing in the driving direction.
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(-pose.heading);
        ctx.fillStyle = C.sky;
        ctx.strokeStyle = C.bg;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();

        ctx.fillStyle = C.bg2;
        ctx.fillRect(256, 0, 256, h);
        ctx.fillStyle = C.mars;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = titleFont(34);
        ctx.fillText('AUTOPILOT', 272, 44);
        const pill = { KØRER: C.mint, HOLDER: C.sun, PAUSE: C.soft, SLUT: C.soft }[mode];
        ctx.fillStyle = pill;
        roundRect(ctx, 272, 58, 110, 30, 15); ctx.fill();
        ctx.fillStyle = C.bg;
        ctx.font = titleFont(18);
        ctx.textAlign = 'center';
        ctx.fillText(mode, 327, 80);
        ctx.textAlign = 'left';
        ctx.fillStyle = C.ink;
        ctx.font = titleFont(22);
        ctx.fillText(`${kmh} km/t`, 396, 81);
        if (status.next) {
          ctx.fillStyle = C.soft;
          ctx.font = textFont(18);
          ctx.fillText('Næste stop', 272, 130);
          ctx.fillStyle = C.ink;
          fitText(ctx, status.next.name, 272, 162, 228, 28);
          ctx.fillStyle = C.sun;
          ctx.font = titleFont(40);
          ctx.fillText(`${dist} m`, 272, 214);
          ctx.fillStyle = C.soft;
          ctx.font = textFont(20);
          ctx.fillText(eta ? `om ${eta}` : '', 272, 242);
        } else {
          ctx.fillStyle = C.ink;
          fitText(ctx, this.timeline.stops[this.timeline.stops.length - 1].name, 272, 162, 228, 28);
        }
      });
    }
  }
}
