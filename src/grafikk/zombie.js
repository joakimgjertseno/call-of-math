import * as THREE from 'three';

const HUD = [0x5b6b4c, 0x6d7458, 0x4d5e52, 0x7a7560, 0x596650];
const KLÆR = [0x2b2a33, 0x3a2f28, 0x27323a, 0x40302f, 0x2f3a2a, 0x4a4436];
const øyeMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff7700, emissiveIntensity: 6 });
const blodMat = new THREE.MeshStandardMaterial({ color: 0x3a0a08, roughness: 0.6 });
const velg = (a) => a[Math.floor(Math.random() * a.length)];

// Low-poly vandrer. Boss er større, rødlig og har pigger.
export function lagZombie(boss = false) {
  const g = new THREE.Group();
  const hud = new THREE.MeshStandardMaterial({ color: boss ? 0x7a3030 : velg(HUD), roughness: 0.85 });
  const klær = new THREE.MeshStandardMaterial({ color: velg(KLÆR), roughness: 1 });
  const bukse = new THREE.MeshStandardMaterial({ color: 0x1e2026, roughness: 1 });
  const mats = [hud, klær, bukse];
  const del = (w, h, d, mat, x, y, z, forelder = g) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    forelder.add(m);
    return m;
  };
  const ledd = (x, y, z, forelder = g) => { const p = new THREE.Group(); p.position.set(x, y, z); forelder.add(p); return p; };

  // Overkropp vippet fremover
  const torso = ledd(0, 0.95, 0);
  torso.rotation.x = 0.25;
  del(0.56, 0.75, 0.32, klær, 0, 0.38, 0, torso);
  del(0.5, 0.12, 0.3, hud, 0, 0.05, 0.01, torso); // bar mage under revet skjorte
  del(0.18, 0.2, 0.02, blodMat, 0.12, 0.45, 0.17, torso);
  const nakke = ledd(0, 0.8, 0.02, torso);
  const hode = new THREE.Group();
  nakke.add(hode);
  del(0.36, 0.36, 0.36, hud, 0, 0.2, 0.02, hode);
  del(0.3, 0.08, 0.2, hud, 0, -0.02, 0.1, hode).rotation.x = 0.35; // hengende kjeve
  del(0.07, 0.05, 0.02, øyeMat, -0.08, 0.24, 0.205, hode);
  del(0.07, 0.05, 0.02, øyeMat, 0.08, 0.24, 0.205, hode);
  if (boss) for (let i = -1; i <= 1; i++) del(0.06, 0.18, 0.06, øyeMat, i * 0.12, 0.45, 0, hode);

  const arm = (side) => {
    const skulder = ledd(side * 0.36, 0.68, 0, torso);
    del(0.15, 0.15, 0.42, klær, 0, 0, 0.2, skulder);
    const albue = ledd(0, 0, 0.4, skulder);
    del(0.13, 0.13, 0.36, hud, 0, -0.02, 0.18, albue);
    del(0.12, 0.06, 0.12, hud, 0, -0.03, 0.4, albue);
    return skulder;
  };
  const armV = arm(-1), armH = arm(1);
  const ben = (side) => {
    const hofte = ledd(side * 0.15, 0.78, 0);
    del(0.2, 0.42, 0.2, bukse, 0, -0.2, 0, hofte);
    const kne = ledd(0, -0.42, 0, hofte);
    del(0.18, 0.38, 0.18, bukse, 0, -0.18, 0, kne);
    del(0.2, 0.08, 0.28, bukse, 0, -0.36, 0.05, kne);
    return { hofte, kne };
  };
  const benV = ben(-1), benH = ben(1);

  const skala = boss ? 1.8 : 0.9 + Math.random() * 0.25;
  g.scale.setScalar(skala);
  g.userData = { torso, hode, armV, armH, benV, benH, mats, fase: Math.random() * 10, halt: Math.random() < 0.3, blink: 0 };
  return g;
}

export function animerZombie(z, t, dt) {
  const u = z.userData;
  const f = t * 4.5 + u.fase;
  const halt = u.halt ? 0.5 : 1;
  u.benV.hofte.rotation.x = Math.sin(f) * 0.55;
  u.benH.hofte.rotation.x = -Math.sin(f) * 0.55 * halt;
  u.benV.kne.rotation.x = Math.max(0, -Math.sin(f)) * 0.7;
  u.benH.kne.rotation.x = Math.max(0, Math.sin(f)) * 0.7 * halt;
  u.armV.rotation.x = -0.15 + Math.sin(f * 0.5) * 0.2;
  u.armH.rotation.x = -0.05 - Math.sin(f * 0.5 + 1) * 0.2;
  u.torso.rotation.z = Math.sin(f) * 0.06;
  u.hode.rotation.z = Math.sin(f * 0.3) * 0.25;
  u.hode.rotation.y = Math.sin(f * 0.21) * 0.3;
  // Rødt blink når den blir truffet
  if (u.blink > 0) {
    u.blink -= dt;
    const v = u.blink > 0 ? 0.9 : 0;
    u.mats.forEach((m) => m.emissive.setRGB(v, v * 0.1, 0));
  }
}

export const blinkZombie = (z) => { z.userData.blink = 0.08; };

// Dødsanimasjon: faller bakover og synker i gulvet. Returnerer true når ferdig.
export function animerDød(z, dt) {
  const u = z.userData;
  u.dødTid = (u.dødTid || 0) + dt;
  const k = u.dødTid;
  z.rotation.x = Math.max(z.rotation.x - dt * 4, -Math.PI / 2);
  if (k > 1.2) z.position.y -= dt * 0.8;
  return k > 2.5;
}
