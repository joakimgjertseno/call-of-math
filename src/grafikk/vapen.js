import * as THREE from 'three';

// Enkel våpenmodell som henger fast i kameraet
// valg: { lengde, farge, stripe, kikkert } gir ulike våpen (pistol → sniper)
export function lagVapen(kamera, valg = {}) {
  const { lengde = 1, farge = 0x2c2f35, stripe = 0x33ffcc, kikkert = false } = valg;
  const g = new THREE.Group();
  const metall = new THREE.MeshStandardMaterial({ color: farge, roughness: 0.4, metalness: 0.7 });
  const grep = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.9 });
  const lysstripe = new THREE.MeshStandardMaterial({ color: 0x1a8a70, emissive: stripe, emissiveIntensity: 0.5 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.BoxGeometry(0.09, 0.11, 0.6), metall, 0, 0, -0.2);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.35, 8).rotateX(Math.PI / 2), metall, 0, 0.02, -0.65);
  add(new THREE.BoxGeometry(0.07, 0.16, 0.08), grep, 0, -0.12, -0.02);
  add(new THREE.BoxGeometry(0.06, 0.14, 0.1), metall, 0, -0.1, -0.25);
  add(new THREE.BoxGeometry(0.02, 0.01, 0.35), lysstripe, 0, 0.058, -0.2);
  const munning = new THREE.PointLight(0xffcc66, 0, 6);
  munning.position.set(0, 0.02, -0.9);
  g.add(munning);
  const blink = add(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffdd88 }), 0, 0.02, -0.85);
  blink.visible = false;
  if (kikkert) add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10).rotateX(Math.PI / 2), metall, 0, 0.1, -0.2);
  g.scale.z = lengde;
  g.position.set(0.28, -0.25, -0.45);
  kamera.add(g);

  // Kniv (vises bare under et stikk)
  const kniv = new THREE.Group();
  const blad = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.28), new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.9, roughness: 0.25 }));
  blad.position.z = -0.18;
  const skaft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.12), grep);
  kniv.add(blad, skaft);
  kniv.visible = false;
  kamera.add(kniv);
  let stikkTid = 0, synlig = true;

  let rekyl = 0, blinkTid = 0;
  return {
    skyt() { rekyl = 1; blinkTid = 0.05; },
    stikk() { stikkTid = 0.35; },
    vis(på) { synlig = på; },
    fjern() { kamera.remove(g); kamera.remove(kniv); },
    oppdater(dt, t, beveger) {
      rekyl = Math.max(0, rekyl - dt * 8);
      blinkTid -= dt;
      blink.visible = blinkTid > 0;
      munning.intensity = blinkTid > 0 ? 8 : 0;
      const sving = beveger ? Math.sin(t * 9) * 0.015 : 0;
      g.position.set(0.28 + sving, -0.25 + Math.abs(sving) * 0.6, -0.45 + rekyl * 0.08);
      g.rotation.x = rekyl * 0.15;
      stikkTid -= dt;
      kniv.visible = stikkTid > 0;
      g.visible = synlig && stikkTid <= 0;
      if (stikkTid > 0) {
        const k = 1 - stikkTid / 0.35; // 0 → 1
        const ut = Math.sin(k * Math.PI);
        kniv.position.set(0.18 - ut * 0.12, -0.2 + ut * 0.05, -0.35 - ut * 0.35);
        kniv.rotation.set(-0.2, 0.3 - ut * 0.3, -0.4);
      }
    },
  };
}
