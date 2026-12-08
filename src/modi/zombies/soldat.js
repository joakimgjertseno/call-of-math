import * as THREE from 'three';

// Zombiesoldater i slitte uniformer (egne low-poly-modeller).
// De kryper sakte opp av bakken (reis 0 → 1) før de kan gå. Bosser er store og har egne farger.
const HUD = [0x6d7a55, 0x7d8060, 0x5f6e58, 0x8a8468];
const UNIFORM = [0x4b5233, 0x555a3a, 0x454a32, 0x5a5640];
const velg = (a) => a[Math.floor(Math.random() * a.length)];
const øyeMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff7700, emissiveIntensity: 5 });
const blodMat = new THREE.MeshStandardMaterial({ color: 0x3a0a08, roughness: 0.6 });
const lærMat = new THREE.MeshStandardMaterial({ color: 0x2a2218, roughness: 0.9 });
const metallMat = new THREE.MeshStandardMaterial({ color: 0x46503a, roughness: 0.6, metalness: 0.3 });

// Bosser: hver 10. bølge, hardere for hver gang
export const BOSSER = [
  { navn: 'Sersjanten', farge: 0x7a3030, skala: 1.8 },
  { navn: 'Flammekasteren', farge: 0x8a4a1a, skala: 2.0 },
  { navn: 'Obersten', farge: 0x3a2a4a, skala: 2.2 },
  { navn: 'Kjempen', farge: 0x2a2a2a, skala: 2.5 },
];
// Bossen i krypta under Tempelet (vekkes ved alteret)
export const TEMPELBOSS = { navn: 'Tempelvokteren', farge: 0x1a1a1a, skala: 3.2 };

export function lagSoldat(boss = null) {
  const g = new THREE.Group();
  const kropp = new THREE.Group(); // alt unntatt jordskyen; senkes mens zombien reiser seg
  g.add(kropp);
  const hud = new THREE.MeshStandardMaterial({ color: boss ? boss.farge : velg(HUD), roughness: 0.85 });
  const uniform = new THREE.MeshStandardMaterial({ color: velg(UNIFORM), roughness: 1 });
  const bukse = new THREE.MeshStandardMaterial({ color: uniform.color.clone().multiplyScalar(0.85), roughness: 1 });
  const mats = [hud, uniform, bukse];
  const del = (w, h, d, mat, x, y, z, forelder) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    forelder.add(m);
    return m;
  };
  const ledd = (x, y, z, forelder) => { const p = new THREE.Group(); p.position.set(x, y, z); forelder.add(p); return p; };

  // Overkropp med feltjakke, belte og revne flekker
  const torso = ledd(0, 0.95, 0, kropp);
  torso.rotation.x = 0.25;
  del(0.56, 0.75, 0.32, uniform, 0, 0.38, 0, torso);
  del(0.6, 0.08, 0.36, lærMat, 0, 0.04, 0, torso); // belte
  del(0.1, 0.12, 0.08, lærMat, 0.18, 0.1, 0.18, torso); // patronveske
  del(0.18, 0.16, 0.02, hud, -0.12, 0.3, 0.165, torso); // revne i jakka
  del(0.14, 0.18, 0.02, blodMat, 0.12, 0.48, 0.165, torso);
  del(0.06, 0.6, 0.02, lærMat, -0.16, 0.4, 0.165, torso); // seletøy
  del(0.06, 0.6, 0.02, lærMat, 0.16, 0.4, 0.165, torso);
  const nakke = ledd(0, 0.8, 0.02, torso);
  const hode = new THREE.Group();
  nakke.add(hode);
  del(0.34, 0.34, 0.34, hud, 0, 0.19, 0.02, hode);
  del(0.28, 0.08, 0.2, hud, 0, -0.02, 0.1, hode).rotation.x = 0.35; // hengende kjeve
  del(0.07, 0.05, 0.02, øyeMat, -0.08, 0.22, 0.195, hode);
  del(0.07, 0.05, 0.02, øyeMat, 0.08, 0.22, 0.195, hode);
  // Hjelm eller jungelhatt
  if (boss || Math.random() < 0.6) {
    const hjelm = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), metallMat);
    hjelm.position.set(0, 0.3, 0.02); hjelm.scale.set(1, 0.85, 1.1); hjelm.rotation.x = -0.15 + Math.random() * 0.3;
    hjelm.castShadow = true;
    hode.add(hjelm);
  } else {
    const hatt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.14, 10), uniform);
    hatt.position.set(0, 0.42, 0.02);
    const brem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 12), uniform);
    brem.position.y = -0.06; brem.rotation.z = 0.1;
    hatt.add(brem);
    hode.add(hatt);
  }
  if (boss) for (let i = -1; i <= 1; i++) del(0.06, 0.06, 0.06, øyeMat, i * 0.12, 0.08, 0.2, hode);

  const arm = (side) => {
    const skulder = ledd(side * 0.36, 0.68, 0, torso);
    del(0.15, 0.15, 0.42, uniform, 0, 0, 0.2, skulder);
    const albue = ledd(0, 0, 0.4, skulder);
    // Oppbrettede ermer: hud på underarmen
    del(0.13, 0.13, 0.36, Math.random() < 0.5 ? hud : uniform, 0, -0.02, 0.18, albue);
    del(0.12, 0.06, 0.12, hud, 0, -0.03, 0.4, albue);
    return skulder;
  };
  const armV = arm(-1), armH = arm(1);
  const ben = (side) => {
    const hofte = ledd(side * 0.15, 0.78, 0, kropp);
    del(0.2, 0.42, 0.2, bukse, 0, -0.2, 0, hofte);
    const kne = ledd(0, -0.42, 0, hofte);
    del(0.18, 0.38, 0.18, bukse, 0, -0.18, 0, kne);
    del(0.21, 0.12, 0.3, lærMat, 0, -0.34, 0.05, kne); // støvler
    return { hofte, kne };
  };
  const benV = ben(-1), benH = ben(1);

  const skala = boss ? boss.skala : 0.9 + Math.random() * 0.22;
  g.scale.setScalar(skala);
  g.userData = { kropp, torso, hode, armV, armH, benV, benH, mats, fase: Math.random() * 10, halt: Math.random() < 0.3, blink: 0, reis: 0, y: 0, vy: 0 };
  return g;
}

// Reiser seg opp av bakken. Returnerer true når den står.
export function reisSoldat(z, dt, varighet = 2.2) {
  const u = z.userData;
  if (u.reis >= 1) return true;
  u.reis = Math.min(1, u.reis + dt / varighet);
  const k = u.reis;
  u.kropp.position.y = (k - 1) * 1.9; // starter under bakken
  u.kropp.rotation.x = (1 - k) * 0.5;
  u.armV.rotation.x = -1.2 - Math.sin(k * 20) * 0.4 * (1 - k); // klorer seg opp
  u.armH.rotation.x = -1.2 + Math.sin(k * 20) * 0.4 * (1 - k);
  return u.reis >= 1;
}

export function animerSoldat(z, t, dt, fart = 1) {
  const u = z.userData;
  const f = t * 3.2 * fart + u.fase;
  const halt = u.halt ? 0.5 : 1;
  u.benV.hofte.rotation.x = Math.sin(f) * 0.55;
  u.benH.hofte.rotation.x = -Math.sin(f) * 0.55 * halt;
  u.benV.kne.rotation.x = Math.max(0, -Math.sin(f)) * 0.7;
  u.benH.kne.rotation.x = Math.max(0, Math.sin(f)) * 0.7 * halt;
  u.armV.rotation.x = -1.1 + Math.sin(f * 0.5) * 0.2; // armene strakt fram
  u.armH.rotation.x = -1.0 - Math.sin(f * 0.5 + 1) * 0.2;
  u.torso.rotation.z = Math.sin(f) * 0.06;
  u.hode.rotation.z = Math.sin(f * 0.3) * 0.25;
  u.hode.rotation.y = Math.sin(f * 0.21) * 0.3;
  if (u.blink > 0) {
    u.blink -= dt;
    const v = u.blink > 0 ? 0.9 : 0;
    u.mats.forEach((m) => m.emissive.setRGB(v, v * 0.1, 0));
  }
}

export const blinkSoldat = (z) => { z.userData.blink = 0.08; };

// Co-op-gjest: sett hvor langt zombien har kommet opp av bakken (fra verten)
export function settReis(z, r) {
  const u = z.userData;
  if (r >= 1) { if (u.reis < 1) { u.reis = 1; u.kropp.position.y = 0; u.kropp.rotation.x = 0; } return; }
  u.reis = Math.max(0, r - 0.001);
  reisSoldat(z, 0.0022);
}

// Faller bakover og synker i bakken. Returnerer true når ferdig.
export function animerDød(z, dt) {
  const u = z.userData;
  u.dødTid = (u.dødTid || 0) + dt;
  z.rotation.x = Math.max(z.rotation.x - dt * 4, -Math.PI / 2);
  if (u.dødTid > 1.2) z.position.y -= dt * 0.8;
  return u.dødTid > 2.5;
}
