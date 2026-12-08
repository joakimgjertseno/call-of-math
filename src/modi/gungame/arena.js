import * as THREE from 'three';
import { tekstur } from '../../grafikk/teksturer.js';
import { leggTilSvai, vind } from '../zombies/vind.js';

// GunGame-arena: 70 × 70 m jungellysning i Vietnam-stil med mye dekning:
// pålehytte i midten, trailere, sandsekkvoller (dukk bak dem), kassestabler, ruinmurer, bilvrak og trær.
// Hindringer er bokser { x, z, hx, hz, bunn, topp } (samme format som spiller.js).
export const ARENA = 35; // halv bredde

export function byggArena(scene) {
  const hindringer = [], treffbare = [];
  const matCache = {};
  const mat = (navn, rx = 1, ry = rx, farge = 0xffffff) => matCache[`${navn}${rx}${ry}${farge}`] ||= new THREE.MeshStandardMaterial({ map: tekstur(navn, rx, ry), color: farge, roughness: 0.92 });
  const DEKK = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 });

  // Boks med bunn på y. kvart = 0/1 (dreid 90°). usynlig = bare kollisjon.
  function boks(x, y, z, w, h, d, m, { kvart = 0, kollisjon = true, usynlig = false } = {}) {
    const [bx, bz] = kvart ? [d, w] : [w, d];
    if (!usynlig) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bx, h, bz), m);
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh); treffbare.push(mesh);
    }
    if (kollisjon) hindringer.push({ x, z, hx: bx / 2, hz: bz / 2, bunn: y, topp: y + h });
  }

  // Bakke og stier
  const bakke = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2 + 60, ARENA * 2 + 60), mat('gress', 25));
  bakke.rotation.x = -Math.PI / 2; bakke.receiveShadow = true;
  scene.add(bakke); treffbare.push(bakke);
  for (const [w, d] of [[5, ARENA * 2], [ARENA * 2, 5]]) {
    const sti = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tekstur('gjørme', Math.max(1, w / 5), Math.max(1, d / 5)), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }));
    sti.rotation.x = -Math.PI / 2; sti.position.y = 0.02; sti.receiveShadow = true; scene.add(sti);
  }

  // Bambusgjerde rundt
  const gjerde = mat('bambus', 20, 1, 0xb8a070);
  boks(0, 0, -ARENA, ARENA * 2, 3.5, 0.4, gjerde); boks(0, 0, ARENA, ARENA * 2, 3.5, 0.4, gjerde);
  boks(-ARENA, 0, 0, 0.4, 3.5, ARENA * 2, gjerde); boks(ARENA, 0, 0, 0.4, 3.5, ARENA * 2, gjerde);

  // Pålehytte i midten (gulv på 1 m, døråpninger på to sider)
  {
    const B = mat('bambus', 2, 1), P = mat('planker', 2, 1);
    boks(0, 0, 0, 6, 1, 6, P);
    for (const s of [-1, 1]) { boks(0, 0, s * 3.6, 1.6, 0.66, 0.6, P); boks(0, 0, s * 4.2, 1.6, 0.33, 0.6, P); } // trapper
    for (const s of [-1, 1]) {
      boks(s * 2.93, 1, 0, 0.14, 2, 6, B); // sidevegger med vindu
      boks(-1.9, 1, s * 2.93, 2.2, 2, 0.14, B); boks(1.9, 1, s * 2.93, 2.2, 2, 0.14, B); // for-/bakvegg med dør
    }
    const tak = new THREE.Mesh(new THREE.ConeGeometry(5.4, 2.4, 4), mat('halm', 3, 1));
    tak.position.set(0, 4.2, 0); tak.rotation.y = Math.PI / 4; tak.castShadow = true; scene.add(tak);
  }

  // Trailere
  function trailer(x, z, kvart) {
    boks(x, 0, z, 7, 3, 2.5, mat('korrugert', 3, 1, 0xa89f88), { kvart });
    for (const dx of [-2.3, 2.3]) for (const dz of [-1.3, 1.3]) {
      const [hx, hz] = kvart ? [dz, dx] : [dx, dz];
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12).rotateX(Math.PI / 2), DEKK);
      h.position.set(x + hx, 0.42, z + hz); if (kvart) h.rotation.y = Math.PI / 2; scene.add(h);
    }
  }
  trailer(-18, -12, 0); trailer(18, 12, 0); trailer(-14, 20, 1); trailer(14, -20, 1);

  // Sandsekkvoller: lave (1,1 m – dukk bak dem) og høye (1,6 m)
  const SS = mat('sandsekk', 2, 1);
  for (const [x, z, l, k, h] of [
    [-8, -6, 5, 0, 1.1], [8, 6, 5, 0, 1.1], [-8, 8, 4, 1, 1.1], [8, -8, 4, 1, 1.1],
    [0, -14, 6, 0, 1.1], [0, 14, 6, 0, 1.1], [-24, 0, 6, 1, 1.1], [24, 0, 6, 1, 1.1],
    [-26, -24, 5, 0, 1.6], [26, 24, 5, 0, 1.6], [-26, 26, 4, 1, 1.6], [26, -26, 4, 1, 1.6],
    [-12, -26, 4, 0, 1.1], [12, 26, 4, 0, 1.1], [-30, 12, 4, 1, 1.1], [30, -12, 4, 1, 1.1],
  ]) boks(x, 0, z, l, h, 0.8, SS, { kvart: k });

  // Kassestabler
  const K = mat('kasse');
  for (const [x, z, n] of [[-4, -22, 2], [4, 22, 2], [-22, 8, 1], [22, -8, 1], [-30, -30, 2], [30, 30, 2], [-6, 28, 1], [6, -28, 1], [-28, 20, 1], [28, -20, 1]]) {
    boks(x, 0, z, 1.4, 1.4, 1.4, K);
    if (n > 1) boks(x + 0.2, 1.4, z + 0.1, 1.2, 1.2, 1.2, K);
    boks(x + 1.5, 0, z + 0.3, 1.2, 1.2, 1.2, K);
  }

  // Ruinmurer med hull
  const V = mat('vegg', 2, 1, 0xd8cfb8);
  for (const [x, z, k] of [[-20, -28, 0], [20, 28, 0], [-30, -6, 1], [30, 6, 1]]) {
    boks(k ? x : x - 2.5, 0, k ? z - 2.5 : z, 3, 2.6, 0.35, V, { kvart: k });
    boks(k ? x : x + 2.2, 0, k ? z + 2.2 : z, 2.4, 1.2, 0.35, V, { kvart: k });
  }

  // Bilvrak
  const R = mat('rust', 1, 1, 0x9a9a7a);
  for (const [x, z, k] of [[-12, 2, 1], [12, -2, 1], [-2, -30, 0], [2, 30, 0]]) boks(x, 0, z, 3.8, 1.3, 1.9, R, { kvart: k });

  // Trær (svaier i vinden) – stammene stopper kuler og spillere
  const trær = [[-31, -15], [-17, -31], [17, 31], [31, 15], [-31, 30], [31, -31], [-10, 18], [10, -18], [-20, 14], [20, -14], [-32, 2], [32, -2], [-6, -32], [6, 32]];
  const stammeMat = new THREE.MeshStandardMaterial({ color: 0x6b5a40, roughness: 1 }), kroneMat = new THREE.MeshStandardMaterial({ color: 0x2f5a22, roughness: 1 });
  leggTilSvai(stammeMat, { styrke: 0.3 }); leggTilSvai(kroneMat, { styrke: 0.3 });
  const stamme = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.32, 8, 10).translate(0, 4, 0), stammeMat, trær.length);
  const krone = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.6, 2).scale(1, 0.6, 1).translate(0, 8.2, 0), kroneMat, trær.length);
  const m4 = new THREE.Matrix4();
  trær.forEach(([x, z], i) => { m4.makeTranslation(x, 0, z); stamme.setMatrixAt(i, m4); krone.setMatrixAt(i, m4); hindringer.push({ x, z, hx: 0.32, hz: 0.32, bunn: 0, topp: 8 }); });
  for (const im of [stamme, krone]) { im.castShadow = true; scene.add(im); }
  treffbare.push(stamme);

  // ---------- Hjelpere for spawn og bots ----------
  const ledig = (x, z, r = 0.7) => Math.abs(x) < ARENA - 1.5 && Math.abs(z) < ARENA - 1.5
    && !hindringer.some((h) => h.bunn < 1.8 && Math.abs(x - h.x) < h.hx + r && Math.abs(z - h.z) < h.hz + r);
  // Rutenett av ledige punkter (bots går mellom dem, spawn velges blant dem)
  const punkter = [];
  for (let x = -ARENA + 3; x <= ARENA - 3; x += 3.5) for (let z = -ARENA + 3; z <= ARENA - 3; z += 3.5) if (ledig(x, z, 0.9)) punkter.push(new THREE.Vector3(x, 0, z));

  // Fri sikt mellom to punkter i øyehøyde? (lave sandsekker blokkerer ikke)
  function friSikt(a, b, høyde = 1.5) {
    for (const h of hindringer) {
      if (h.topp < høyde || h.bunn > høyde) continue;
      if (segmentTrefferBoks(a.x, a.z, b.x, b.z, h)) return false;
    }
    return true;
  }

  return { hindringer, treffbare, punkter, ledig, friSikt, oppdater: (t) => { vind.tid.value = t; } };
}

// Skjærer linjestykket (x1,z1)–(x2,z2) boksen i planet? (slab-metoden)
function segmentTrefferBoks(x1, z1, x2, z2, h) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dz = z2 - z1;
  for (const [p, d, lo, hi] of [[x1, dx, h.x - h.hx, h.x + h.hx], [z1, dz, h.z - h.hz, h.z + h.hz]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    let a = (lo - p) / d, b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return true;
}
