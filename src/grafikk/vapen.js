import * as THREE from 'three';

// Våpen og kniv som henger i kameraet. aktiv = 'våpen' | 'kniv' | 'ingen'.
// valg: { lengde, farge, stripe, kikkert } gir enkle våpen (pistol → sniper),
// eller valg.lag = () => Group (egen modell med userData { blink, munning }) og valg.plass = [x, y, z].
export function lagVapen(kamera, valg = {}) {
  const grep = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.9 });
  let g = lagVåpenModell(valg, grep);
  // Våpenet henger i et ledd i øyet, så det kan svaie rundt øyet: siktet følger da nøyaktig et punkt på skjermen
  const ledd = new THREE.Group();
  ledd.rotation.order = 'YXZ';
  kamera.add(ledd);
  ledd.add(g);

  const kniv = new THREE.Group();
  const blad = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.28), new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.9, roughness: 0.25 }));
  blad.position.z = -0.18;
  kniv.add(blad, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.12), grep));
  kamera.add(kniv);

  let aktiv = 'våpen', rekyl = 0, blinkTid = 0, stikkTid = 0, synlig = true, lading = 0, styrke = 1;
  let plass = valg.plass || [0.28, -0.25, -0.45], basisY = g.rotation.y;
  let sikteMål = 0, sikte = 0; // 0 = fra hofta, 1 = siktet inn (våpenet midt foran øyet)
  return {
    get aktiv() { return aktiv; },
    settAktiv(a) { aktiv = a; },
    byttModell(nyeValg) { ledd.remove(g); g = lagVåpenModell(nyeValg, grep); plass = nyeValg.plass || [0.28, -0.25, -0.45]; basisY = g.rotation.y; ledd.add(g); },
    // Svai: drei våpenet så siktet peker på skjermpunktet (x, y) i −1…1 (samme koordinater som Raycaster.setFromCamera)
    svai(x = 0, y = 0) {
      const ty = Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2));
      ledd.rotation.set(Math.atan(y * ty), -Math.atan(x * ty * kamera.aspect), 0);
    },
    sikt(på) { sikteMål = på ? 1 : 0; },
    get siktet() { return sikte > 0.8; },
    skyt(kraft = 1) { rekyl = 1; styrke = kraft; blinkTid = 0.05; },
    lad(på) { lading = på ? 1 : 0; }, // senker våpenet mens det lades
    stikk() { stikkTid = 0.35; },
    vis(på) { synlig = på; },
    knivSkala(x) { kniv.scale.setScalar(x); }, // større kniv (Bowie i Zombies)
    fjern() { kamera.remove(ledd); kamera.remove(kniv); },
    oppdater(dt, t, beveger) {
      rekyl = Math.max(0, rekyl - dt * 8);
      blinkTid -= dt;
      stikkTid -= dt;
      const { blink, munning } = g.userData;
      blink.visible = blinkTid > 0;
      munning.intensity = blinkTid > 0 ? 8 : 0;
      sikte += (sikteMål - sikte) * Math.min(1, dt * 14);
      const sving = (beveger ? Math.sin(t * 9) * 0.015 : 0) * (1 - sikte * 0.8);
      // Kniven vises når den er valgt, eller under et raskt stikk (F)
      const knivVises = synlig && (aktiv === 'kniv' || stikkTid > 0);
      g.visible = synlig && aktiv === 'våpen' && stikkTid <= 0;
      kniv.visible = knivVises;
      const ned = lading ? 0.12 : 0;
      const lerp = (a, b) => a + (b - a) * sikte;
      g.position.set(lerp(plass[0], 0) + sving, lerp(plass[1], -0.085) + Math.abs(sving) * 0.6 - ned, lerp(plass[2], plass[2] - 0.06) + rekyl * 0.08 * styrke * (1 - sikte * 0.5));
      g.rotation.x = (rekyl * 0.15 * styrke) * (1 - sikte * 0.6) - ned * 3;
      g.rotation.y = lerp(basisY, 0);
      const ut = stikkTid > 0 ? Math.sin((1 - stikkTid / 0.35) * Math.PI) : 0;
      kniv.position.set(0.22 - ut * 0.14 + sving, -0.24 + ut * 0.06 + Math.abs(sving) * 0.6, -0.38 - ut * 0.35);
      kniv.rotation.set(-0.2, 0.35 - ut * 0.35, -0.5);
    },
  };
}

function lagVåpenModell({ lengde = 1, farge = 0x2c2f35, stripe = 0x33ffcc, kikkert = false, lag = null } = {}, grep) {
  if (lag) return lag();
  const g = new THREE.Group();
  const metall = new THREE.MeshStandardMaterial({ color: farge, roughness: 0.4, metalness: 0.7 });
  const lys = new THREE.MeshStandardMaterial({ color: 0x1a8a70, emissive: stripe, emissiveIntensity: 0.5 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.BoxGeometry(0.09, 0.11, 0.6), metall, 0, 0, -0.2);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.35, 8).rotateX(Math.PI / 2), metall, 0, 0.02, -0.65);
  add(new THREE.BoxGeometry(0.07, 0.16, 0.08), grep, 0, -0.12, -0.02);
  add(new THREE.BoxGeometry(0.06, 0.14, 0.1), metall, 0, -0.1, -0.25);
  add(new THREE.BoxGeometry(0.02, 0.01, 0.35), lys, 0, 0.058, -0.2);
  if (kikkert) add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10).rotateX(Math.PI / 2), metall, 0, 0.1, -0.2);
  const munning = new THREE.PointLight(0xffcc66, 0, 6);
  munning.position.set(0, 0.02, -0.9);
  g.add(munning);
  const blink = add(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffdd88 }), 0, 0.02, -0.85);
  blink.visible = false;
  g.scale.z = lengde;
  g.userData = { blink, munning, metall };
  return g;
}

// Et våpen som ligger på bakken (kastet eller til å plukke opp)
export function lagBakkeVåpen() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.8), new THREE.MeshStandardMaterial({ color: 0x2c2f35, metalness: 0.7, roughness: 0.4, emissive: 0x0a3a30, emissiveIntensity: 0.6 }));
  m.castShadow = true;
  g.add(m);
  return g;
}
