import * as THREE from 'three';
import { lagModell, lagSkjold } from './modeller.js';

// Medspilleren i co-op: soldat i uniform med hjelm og våpen, navn over hodet.
// Posisjonen kommer over nettet ca. 15 ganger i sekundet og glattes ut (interpolering).
// valg: uniform (farge), navnFarge, navnGjennomVegg (false = navnet skjules bak vegger) – GunGame bruker samme figur til bots og motspiller.
export function lagMedspiller(scene, navn, { uniform: uFarge = 0x55603a, navnFarge = '#7fd4ff', navnGjennomVegg = true } = {}) {
  const g = new THREE.Group();
  const kropp = new THREE.Group(); // skaleres ned når figuren står på kne
  g.add(kropp);
  const uniform = new THREE.MeshStandardMaterial({ color: uFarge, roughness: 0.9 });
  const hud = new THREE.MeshStandardMaterial({ color: 0xc08a68, roughness: 0.7 });
  const mørk = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.9 });
  const hjelmMat = new THREE.MeshStandardMaterial({ color: 0x4a5536, roughness: 0.6 });
  const boks = (w, h, d, m, x, y, z, f = kropp) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; f.add(b); return b; };
  const ledd = (x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); kropp.add(p); return p; };
  boks(0.5, 0.68, 0.28, uniform, 0, 1.18, 0); // overkropp
  boks(0.54, 0.08, 0.32, mørk, 0, 0.86, 0); // belte
  const hode = ledd(0, 1.62, 0);
  boks(0.3, 0.3, 0.3, hud, 0, 0.05, 0, hode);
  const hjelm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hjelmMat);
  hjelm.position.y = 0.14; hjelm.scale.set(1, 0.85, 1.1); hode.add(hjelm);
  const benV = ledd(-0.13, 0.84, 0), benH = ledd(0.13, 0.84, 0);
  for (const b of [benV, benH]) { boks(0.2, 0.8, 0.22, uniform, 0, -0.4, 0, b); boks(0.22, 0.12, 0.3, mørk, 0, -0.78, 0.04, b); }
  // Armene holder våpenet foran seg
  const armer = ledd(0, 1.42, 0);
  boks(0.12, 0.12, 0.45, uniform, -0.26, -0.08, 0.2, armer).rotation.y = 0.35;
  boks(0.12, 0.12, 0.45, uniform, 0.26, -0.08, 0.2, armer).rotation.y = -0.35;
  let våpen = null, våpenId = null;
  const navnSkilt = lagNavn(navn, navnFarge, navnGjennomVegg);
  navnSkilt.position.y = 2.15;
  g.add(navnSkilt);
  scene.add(g);

  const mål = new THREE.Vector3(), forrige = new THREE.Vector3();
  let målYaw = 0, målPitch = 0, gang = 0, harPos = false;
  return {
    pos: g.position,
    gruppe: g,
    get synlig() { return harPos && g.visible; },
    vis(på) { g.visible = på; },
    // p = [x, y, z, yaw, pitch], v = våpen-id (eller null = kniv), nede = ligger nede
    // valg.kne = står på kne, valg.direkte = hopp rett dit (bots, respawn) i stedet for å gli
    sett(p, v, nede, { kne = false, direkte = false } = {}) {
      mål.set(p[0], p[1], p[2]); målYaw = p[3] + Math.PI; // modellen ser mot +z, kameraet mot −z
      målPitch = p[4] || 0;
      if (!harPos || direkte) { g.position.copy(mål); harPos = true; }
      if (direkte) g.rotation.y = målYaw;
      g.rotation.x = nede ? -Math.PI / 2 : 0;
      kropp.scale.y = kne ? 0.68 : 1;
      if (v !== våpenId) {
        if (våpen) armer.remove(våpen);
        våpenId = v;
        våpen = v === 'skjold' ? lagSkjold() : v ? lagModell(v, false) : null;
        if (våpen) { våpen.scale.setScalar(1.3); våpen.position.set(0.05, -0.05, 0.45); våpen.rotation.y = Math.PI; armer.add(våpen); }
      }
    },
    oppdater(dt) {
      if (!harPos) return;
      g.position.lerp(mål, Math.min(1, dt * 12));
      let d = målYaw - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      g.rotation.y += d * Math.min(1, dt * 12);
      armer.rotation.x = -målPitch; hode.rotation.x = -målPitch * 0.6;
      const fart = forrige.distanceTo(g.position) / Math.max(dt, 0.001); // også når sett(..., { direkte }) flyttet figuren
      forrige.copy(g.position);
      gang += dt * Math.min(fart, 8) * 2.2;
      const sving = fart > 0.3 ? Math.sin(gang) * 0.6 : 0;
      benV.rotation.x = sving; benH.rotation.x = -sving;
    },
    // Munningen (omtrent) – for lysspor
    munning(v = new THREE.Vector3()) { return v.set(0, 1.4, 0.9).applyMatrix4(g.matrixWorld); },
    fjern() { scene.remove(g); },
  };
}

function lagNavn(navn, farge, gjennomVegg) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, 8, 256, 48);
  x.fillStyle = farge; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(navn, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: !gjennomVegg, fog: false }));
  s.scale.set(1.2, 0.3, 1);
  return s;
}
