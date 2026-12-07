import * as THREE from 'three';
import { klossAtlas, flisUV, FLIS } from '../../grafikk/klossteksturer.js';

// Klosseverden for Parkour: 1×1×1 m klosser i et rutenett.
// Kloss (x, y, z) dekker [x, x+1] × [y, y+1] × [z, z+1]. Står man på klossen, er føttene i høyde y+1.
// Alt tegnes som få samlede meshes (bare synlige flater), så det ikke flimrer der klosser møtes.
export const KLOSSER = {
  gress: { flis: { topp: FLIS.gressTopp, side: FLIS.gressSide, bunn: FLIS.jord } },
  jord: { flis: FLIS.jord },
  stein: { flis: FLIS.stein },
  planke: { flis: FLIS.planke },
  mur: { flis: FLIS.mur },
  kvarts: { flis: FLIS.kvarts },
  gull: { flis: FLIS.gull },
  is: { flis: FLIS.is, is: true },
  sprett: { flis: FLIS.sprett, sprett: true },
  magma: { flis: FLIS.magma, magma: true, gruppe: 'glød' },
  glass: { flis: FLIS.glass, gruppe: 'glass' },
  lava: { flis: FLIS.lava, væske: true, dødelig: true, gruppe: 'glød' },
  vann: { flis: FLIS.vann, væske: true, vann: true, gruppe: 'vann' },
  stige: { flis: FLIS.stige, stige: true, gruppe: 'stige' },
};
const fast = (t) => t && !KLOSSER[t].væske && !KLOSSER[t].stige;
const dekker = (t) => fast(t) && t !== 'glass'; // skjuler naboflater

// Flatene til en kloss: normal, fire hjørner (mot klokka sett utenfra)
const FLATER = [
  { n: [0, 1, 0], side: 'topp', h: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], side: 'bunn', h: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [1, 0, 0], side: 'side', h: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], side: 'side', h: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 0, 1], side: 'side', h: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], side: 'side', h: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];
// Klossestil-skygge: toppen lysest, sidene litt mørkere
const LYS = { topp: 1, bunn: 0.55, side: 0.8 };

export function lagVerden(scene) {
  const klosser = new Map();
  const nøkkel = (x, y, z) => `${x},${y},${z}`;
  const ekstra = []; // bokser som ikke er klosser (porter)

  const api = {
    minY: Infinity,
    sett(x, y, z, type) {
      if (!type) return klosser.delete(nøkkel(x, y, z));
      klosser.set(nøkkel(x, y, z), type);
      if (y < api.minY) api.minY = y;
    },
    hent: (x, y, z) => klosser.get(nøkkel(x, y, z)),
    get antall() { return klosser.size; },
    ekstra,

    // Hva er rundt spilleren? Brukes av spiller.js hver frame.
    omgivelser(p) {
      const hindringer = [], vann = [], stiger = [];
      const x0 = Math.floor(p.x), y0 = Math.floor(p.y), z0 = Math.floor(p.z);
      for (let x = x0 - 1; x <= x0 + 1; x++) for (let z = z0 - 1; z <= z0 + 1; z++) for (let y = y0 - 3; y <= y0 + 3; y++) {
        const t = klosser.get(nøkkel(x, y, z));
        if (!t) continue;
        const k = KLOSSER[t];
        const boks = { x: x + 0.5, z: z + 0.5, hx: 0.5, hz: 0.5, bunn: y, topp: y + 1, type: t, is: k.is, sprett: k.sprett, magma: k.magma };
        if (k.vann) { if (klosser.get(nøkkel(x, y + 1, z)) !== 'vann') boks.topp = y + 0.875; vann.push(boks); }
        else if (k.stige) stiger.push(boks);
        else if (!k.væske) hindringer.push(boks);
      }
      for (const e of ekstra) if (e.aktiv) hindringer.push(e);
      return { hindringer, vann, stiger };
    },
    // Rører spilleren en dødelig kloss (lava)?
    rørerLava(p) {
      for (const [dx, dz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) for (const dy of [0.05, 0.9]) {
        const t = klosser.get(nøkkel(Math.floor(p.x + dx), Math.floor(p.y + dy), Math.floor(p.z + dz)));
        if (t && KLOSSER[t].dødelig) return true;
      }
      return false;
    },

    // Lag meshene (kalles én gang når banen er bygd)
    byggMesh() {
      const grupper = {};
      for (const [k, t] of klosser) {
        const [x, y, z] = k.split(',').map(Number);
        const info = KLOSSER[t];
        const g = (grupper[info.gruppe || 'fast'] ||= { pos: [], uv: [], farge: [], ind: [] });
        if (info.stige) { stigeFlate(g, x, y, z, info.flis); continue; }
        for (const f of FLATER) {
          const nb = klosser.get(nøkkel(x + f.n[0], y + f.n[1], z + f.n[2]));
          if (info.væske ? nb === t || dekker(nb) : t === 'glass' ? nb === 'glass' || dekker(nb) : dekker(nb)) continue;
          // Vannflaten ligger litt lavere enn klosskanten
          const senk = info.vann && klosser.get(nøkkel(x, y + 1, z)) !== 'vann' ? 0.125 : 0;
          const flis = typeof info.flis === 'number' ? info.flis : info.flis[f.side];
          leggTilFlate(g, f, x, y, z, flis, LYS[f.side] * (f.n[0] ? 0.92 : 1), senk);
        }
      }
      const tex = klossAtlas();
      const mat = {
        fast: new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }),
        glød: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }),
        glass: new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false }),
        vann: new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }),
        stige: new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
      };
      for (const [navn, g] of Object.entries(grupper)) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(g.farge, 3));
        geo.setIndex(g.ind);
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, mat[navn]);
        mesh.receiveShadow = navn === 'fast';
        mesh.castShadow = navn === 'fast';
        if (navn === 'vann' || navn === 'glass') mesh.renderOrder = 1;
        scene.add(mesh);
      }
    },
  };
  return api;
}

function leggTilFlate(g, f, x, y, z, flis, lys, senk = 0) {
  const { u0, u1, v0, v1 } = flisUV(flis);
  const start = g.pos.length / 3;
  f.h.forEach(([hx, hy, hz]) => g.pos.push(x + hx, y + hy - (hy === 1 ? senk : 0), z + hz));
  g.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
  for (let i = 0; i < 4; i++) g.farge.push(lys, lys, lys);
  g.ind.push(start, start + 1, start + 2, start, start + 2, start + 3);
}
// Stigen er en flat plate inntil veggen foran (mot −z)
function stigeFlate(g, x, y, z, flis) {
  leggTilFlate(g, { h: [[0, 0, 0.06], [1, 0, 0.06], [1, 1, 0.06], [0, 1, 0.06]] }, x, y, z, flis, 1);
}
