import * as THREE from 'three';

// Pikseltegnede klossteksturer (16×16 per flis) samlet i ett atlas på 4×4 fliser.
// Egne tegninger – lyse, enkle farger i klossestil.
export const FLIS = {
  gressTopp: 0, gressSide: 1, jord: 2, stein: 3,
  planke: 4, mur: 5, is: 6, sprett: 7,
  lava: 8, vann: 9, glass: 10, magma: 11,
  stige: 12, gull: 13, kvarts: 14, port: 15,
};
const N = 16, RUTER = 4;

// Fast frø, så teksturene ser like ut hver gang
let frø = 7;
const tilf = () => ((frø = (frø * 16807) % 2147483647) / 2147483647);

function tegn(ctx, flis, fn) {
  const ox = (flis % RUTER) * N, oy = Math.floor(flis / RUTER) * N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const f = fn(x, y);
    if (!f) continue;
    ctx.fillStyle = `rgba(${f[0]},${f[1]},${f[2]},${f[3] ?? 1})`;
    ctx.fillRect(ox + x, oy + y, 1, 1);
  }
}
// Fargevariasjon rundt en grunnfarge
const vari = ([r, g, b], m = 18) => { const d = (tilf() - 0.5) * 2 * m; return [r + d, g + d, b + d].map((v) => Math.max(0, Math.min(255, Math.round(v)))); };

let atlas = null;
export function klossAtlas() {
  if (atlas) return atlas;
  const c = document.createElement('canvas');
  c.width = c.height = N * RUTER;
  const ctx = c.getContext('2d');
  const GRESS = [98, 178, 64], JORD = [134, 96, 67], STEIN = [128, 128, 132];

  tegn(ctx, FLIS.gressTopp, () => vari(GRESS, 22));
  tegn(ctx, FLIS.gressSide, (x, y) => (y < 3 + (x * 7 % 3 === 0 ? 1 : 0) ? vari(GRESS, 20) : vari(JORD, 20)));
  tegn(ctx, FLIS.jord, () => vari(JORD, 22));
  tegn(ctx, FLIS.stein, () => vari(STEIN, 20));
  tegn(ctx, FLIS.planke, (x, y) => (y % 4 === 3 ? [120, 86, 50] : (x === (y < 4 || (y > 7 && y < 12) ? 5 : 12) ? [140, 100, 60] : vari([184, 142, 88], 10))));
  tegn(ctx, FLIS.mur, (x, y) => (y % 4 === 3 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 7 ? [150, 150, 150] : vari([168, 82, 66], 12)));
  tegn(ctx, FLIS.is, (x, y) => ((x + y) % 7 === 0 ? [235, 248, 255] : vari([150, 200, 245], 10)));
  tegn(ctx, FLIS.sprett, (x, y) => (x < 2 || y < 2 || x > 13 || y > 13 ? [70, 170, 70] : x > 4 && x < 11 && y > 4 && y < 11 ? [90, 200, 90] : vari([130, 225, 120], 8)));
  tegn(ctx, FLIS.lava, () => (tilf() < 0.2 ? [255, 230, 90] : vari([240, 110, 20], 25)));
  tegn(ctx, FLIS.vann, () => [...vari([50, 110, 220], 12), 0.75]);
  tegn(ctx, FLIS.glass, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 || (x === y && x > 3 && x < 8) ? [230, 245, 255, 0.9] : [200, 230, 255, 0.12]));
  tegn(ctx, FLIS.magma, () => (tilf() < 0.18 ? [255, 120, 30] : vari([90, 40, 30], 14)));
  tegn(ctx, FLIS.stige, (x, y) => (x === 2 || x === 3 || x === 12 || x === 13 ? [150, 110, 60] : y % 4 === 1 && x > 3 && x < 12 ? [170, 125, 70] : null));
  tegn(ctx, FLIS.gull, (x, y) => ((x + y) % 5 === 0 ? [255, 250, 180] : vari([245, 200, 60], 14)));
  tegn(ctx, FLIS.kvarts, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? [210, 205, 198] : vari([238, 234, 228], 6)));
  tegn(ctx, FLIS.port, (x, y) => ((x + y) % 4 < 2 ? [255, 70, 70, 0.6] : [180, 20, 20, 0.45]));

  atlas = new THREE.CanvasTexture(c);
  atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.NearestFilter;
  atlas.generateMipmaps = false;
  atlas.colorSpace = THREE.SRGBColorSpace;
  return atlas;
}

// UV-hjørner for en flis (litt innenfor kanten, så nabofliser ikke blør inn)
export function flisUV(flis) {
  const u0 = (flis % RUTER) / RUTER, v1 = 1 - Math.floor(flis / RUTER) / RUTER;
  const e = 0.5 / (N * RUTER), s = 1 / RUTER;
  return { u0: u0 + e, u1: u0 + s - e, v0: v1 - s + e, v1: v1 - e };
}
