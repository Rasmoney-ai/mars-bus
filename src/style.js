// "Marsstøv": the look shared by the project overview, the model upload page,
// Mars-Lab and the Mars bus. Colours and typefaces for everything painted on
// canvases and models; css/style.css has the same colours for the web pages.
// The rules are written down in docs/marsstoev.md.

export const C = {
  bg: '#1a0f0c', bg2: '#26160f', bg3: '#361f15', line: '#4a2c1f',
  ink: '#f7ede5', soft: '#c9ada0', dark: '#1a0f0c',
  mars: '#ff6a3d', dust: '#e8a87c', sun: '#ffd166', mint: '#7ee0b5',
  sky: '#6fc6d0', lilac: '#b9a3ff', pink: '#ff8fb8',
};

const FALLBACK = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
// Headings, names and numbers.
export const titleFont = (px, weight = 900) => `${weight} ${px}px Archivo, ${FALLBACK}`;
// Everything else.
export const textFont = (px, weight = 600) => `${weight} ${px}px Inter, ${FALLBACK}`;

// Canvases are painted once, so the typefaces (css/style.css) must be there
// first. Never holds the page up for long: then the fallback is used.
export function loadFonts(seconds = 3) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const wanted = [titleFont(20), textFont(20)].map((f) => document.fonts.load(f, 'Mæøå'));
  return Promise.race([Promise.all(wanted).catch(() => {}), new Promise((ok) => setTimeout(ok, seconds * 1000))]);
}

// The mission badge (invented, no real logos): Mars with a ring around it and
// the name of the bus. Used on the bus, the landing craft, helmets and gloves.
export function drawBadge(g, cx, cy, R) {
  const disc = (x, y, r, color) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); };
  g.save();
  g.translate(cx, cy);
  disc(0, 0, R, C.mars);
  disc(0, 0, R * 0.94, C.bg);
  for (const [x, y, r] of [[-0.78, -0.12, 0.022], [0.8, 0.1, 0.028], [0.6, 0.42, 0.02], [-0.58, 0.52, 0.026]]) disc(x * R, y * R, r * R, C.ink);

  const y0 = 0.04 * R, r = 0.42 * R;
  const ring = (from, to) => {
    g.save();
    g.translate(0, y0);
    g.rotate(-0.32);
    g.beginPath();
    g.ellipse(0, 0, 0.68 * R, 0.19 * R, 0, from, to);
    g.lineWidth = 0.045 * R;
    g.strokeStyle = C.sun;
    g.stroke();
    g.restore();
  };
  ring(Math.PI - 0.05, Math.PI * 2 + 0.05); // behind the planet
  const light = g.createRadialGradient(-r * 0.35, y0 - r * 0.4, 0, 0, y0, r * 1.25);
  light.addColorStop(0, '#ff9a62');
  light.addColorStop(0.6, '#d9532c');
  light.addColorStop(1, '#7a2410');
  disc(0, y0, r, light);
  for (const [x, y, s] of [[-0.35, -0.45, 0.16], [0.42, -0.5, 0.11], [0.45, 0.5, 0.2], [-0.45, 0.52, 0.12]]) disc(x * r, y0 + y * r, s * r, 'rgba(122,36,16,0.5)');
  ring(0, Math.PI); // in front of it

  g.fillStyle = C.ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = titleFont(0.2 * R);
  const chars = [...'mars-bussen'], gap = 0.012 * R, at = 0.72 * R;
  const widths = chars.map((ch) => g.measureText(ch).width + gap);
  let a = -Math.PI / 2 - widths.reduce((x, y) => x + y, 0) / at / 2;
  chars.forEach((ch, i) => {
    a += widths[i] / at / 2;
    g.save();
    g.translate(Math.cos(a) * at, Math.sin(a) * at);
    g.rotate(a + Math.PI / 2);
    g.fillText(ch, 0, 0);
    g.restore();
    a += widths[i] / at / 2;
  });
  g.font = titleFont(0.17 * R);
  g.fillText('R-10', 0, 0.74 * R);
  g.restore();
}
