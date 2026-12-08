import * as THREE from 'three';

// Egne 3D-modeller av våpnene (bygget av enkle former) i realistisk stil, med hender og ermer.
// Løpet peker langs −z. userData { blink, munning } brukes av grafikk/vapen.js til munningsglimt.
const M = {
  svart: new THREE.MeshStandardMaterial({ color: 0x55595f, roughness: 0.4, metalness: 0.3 }),
  grå: new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: 0.45, metalness: 0.3 }),
  polymer: new THREE.MeshStandardMaterial({ color: 0x47473f, roughness: 0.7, metalness: 0.05 }),
  tre: new THREE.MeshStandardMaterial({ color: 0x7a4422, roughness: 0.6, metalness: 0.05 }),
  oliven: new THREE.MeshStandardMaterial({ color: 0x4b5233, roughness: 0.9 }),
  hanske: new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.85 }),
  hud: new THREE.MeshStandardMaterial({ color: 0xc08a68, roughness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x0a1a22, roughness: 0.1, metalness: 0.9 }),
};

function bygger() {
  const g = new THREE.Group();
  const boks = (w, h, d, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
  const rør = (r, l, mat, x, y, z, seg = 12) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, seg).rotateX(Math.PI / 2), mat); m.position.set(x, y, z); g.add(m); return m; };
  return { g, boks, rør };
}

// Hender og ermer: høyre hånd på grepet, venstre under løpet
function hender(b, grepZ, frontZ, frontY = -0.03) {
  const { boks } = b;
  boks(0.075, 0.09, 0.11, M.hanske, 0.0, -0.08, grepZ + 0.01);
  boks(0.1, 0.1, 0.34, M.oliven, 0.03, -0.2, grepZ + 0.12, 0.8); // høyre erme, skrått ned mot skjermkanten
  boks(0.07, 0.07, 0.12, M.hanske, -0.015, frontY - 0.04, frontZ);
  const v = boks(0.1, 0.1, 0.4, M.oliven, -0.09, frontY - 0.16, frontZ + 0.17, 0.65); // venstre erme
  v.rotation.y = 0.45;
}

function munning(b, z, y = 0.02) {
  const lys = new THREE.PointLight(0xffc070, 0, 7);
  lys.position.set(0, y, z - 0.05);
  b.g.add(lys);
  const blink = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffd890 }));
  blink.scale.set(1, 1, 2.2);
  blink.position.set(0, y, z - 0.06);
  blink.visible = false;
  b.g.add(blink);
  b.g.userData = { blink, munning: lys };
}

const MODELLER = {
  pistol(b, medHender) {
    const { boks, rør } = b;
    boks(0.035, 0.045, 0.2, M.svart, 0, 0.03, -0.1); // sleide
    boks(0.032, 0.03, 0.17, M.polymer, 0, -0.005, -0.09);
    boks(0.032, 0.11, 0.05, M.polymer, 0, -0.06, -0.01, -0.25); // grep
    boks(0.006, 0.012, 0.01, M.svart, 0, 0.058, -0.19); // sikte
    rør(0.008, 0.02, M.grå, 0, 0.03, -0.205);
    if (medHender) { b.boks(0.06, 0.08, 0.08, M.hanske, 0, -0.06, 0.0); b.boks(0.09, 0.09, 0.3, M.oliven, 0.02, -0.17, 0.1, 0.8); }
    munning(b, -0.21, 0.03);
  },
  mp(b, medHender) {
    const { boks, rør } = b;
    boks(0.05, 0.07, 0.32, M.svart, 0, 0.0, -0.12);
    boks(0.035, 0.16, 0.04, M.svart, 0, -0.1, -0.16); // magasin
    boks(0.04, 0.1, 0.05, M.polymer, 0, -0.07, 0.0, -0.2);
    boks(0.03, 0.03, 0.18, M.svart, 0, 0.0, 0.12); // kolbe
    boks(0.02, 0.025, 0.05, M.svart, 0, 0.05, -0.05);
    rør(0.014, 0.12, M.grå, 0, 0.01, -0.33);
    if (medHender) hender(b, 0.0, -0.24);
    munning(b, -0.4, 0.01);
  },
  hagle(b, medHender) {
    const { boks, rør } = b;
    rør(0.018, 0.62, M.svart, 0, 0.02, -0.38);
    rør(0.016, 0.5, M.grå, 0, -0.02, -0.33); // rørmagasin
    boks(0.05, 0.06, 0.2, M.svart, 0, 0.0, -0.02);
    boks(0.055, 0.05, 0.16, M.tre, 0, -0.03, -0.3); // pumpe
    boks(0.045, 0.08, 0.3, M.tre, 0, -0.04, 0.2, 0.12); // kolbe
    if (medHender) hender(b, 0.05, -0.3);
    munning(b, -0.69, 0.02);
  },
  m16(b, medHender) {
    const { boks, rør } = b;
    boks(0.05, 0.08, 0.34, M.svart, 0, 0.0, -0.08);
    boks(0.02, 0.07, 0.08, M.svart, 0, 0.08, -0.02); // bærehåndtak
    boks(0.02, 0.015, 0.2, M.svart, 0, 0.115, -0.05);
    rør(0.032, 0.3, M.polymer, 0, 0.01, -0.39, 10); // håndvern
    rør(0.01, 0.26, M.svart, 0, 0.01, -0.62);
    boks(0.008, 0.07, 0.015, M.svart, 0, 0.06, -0.56); // frontsikte
    boks(0.035, 0.17, 0.06, M.svart, 0, -0.11, -0.1, 0.12); // magasin
    boks(0.035, 0.1, 0.05, M.polymer, 0, -0.07, 0.06, -0.3);
    boks(0.045, 0.08, 0.26, M.polymer, 0, -0.02, 0.24);
    if (medHender) hender(b, 0.06, -0.36);
    munning(b, -0.76, 0.01);
  },
  ak(b, medHender) {
    const { boks, rør } = b;
    boks(0.05, 0.075, 0.36, M.svart, 0, 0.0, -0.08);
    boks(0.054, 0.05, 0.22, M.tre, 0, -0.005, -0.37); // håndvern i tre
    boks(0.04, 0.03, 0.18, M.tre, 0, 0.045, -0.34);
    rør(0.011, 0.3, M.svart, 0, 0.02, -0.6);
    boks(0.008, 0.05, 0.015, M.svart, 0, 0.06, -0.69);
    // Buet magasin
    const mag = new THREE.Group();
    [0, 1, 2].forEach((i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.06), M.svart); m.position.set(0, -0.04 - i * 0.07, -i * 0.025); m.rotation.x = -0.25 * i; mag.add(m); });
    mag.position.set(0, -0.05, -0.14);
    b.g.add(mag);
    boks(0.035, 0.1, 0.05, M.tre, 0, -0.07, 0.05, -0.3);
    boks(0.045, 0.075, 0.28, M.tre, 0, -0.03, 0.24, 0.12);
    if (medHender) hender(b, 0.05, -0.36);
    munning(b, -0.76, 0.02);
  },
  sniper(b, medHender) {
    const { boks, rør } = b;
    boks(0.05, 0.07, 0.4, M.oliven, 0, 0.0, -0.05);
    rør(0.013, 0.55, M.svart, 0, 0.02, -0.5);
    rør(0.03, 0.32, M.svart, 0, 0.1, -0.05); // kikkert
    rør(0.034, 0.03, M.glass, 0, 0.1, -0.22);
    boks(0.02, 0.04, 0.03, M.svart, 0, 0.06, -0.12); boks(0.02, 0.04, 0.03, M.svart, 0, 0.06, 0.04);
    boks(0.03, 0.07, 0.04, M.svart, 0, -0.07, -0.08);
    boks(0.05, 0.09, 0.32, M.oliven, 0, -0.03, 0.25, 0.1);
    if (medHender) hender(b, 0.06, -0.28);
    munning(b, -0.79, 0.02);
  },
  bazooka(b, medHender) {
    const { boks, rør } = b;
    rør(0.06, 1.0, M.oliven, 0, 0.03, -0.2, 16); // røret ligger på skulderen
    rør(0.068, 0.08, M.svart, 0, 0.03, -0.68, 16); // munning
    rør(0.068, 0.08, M.svart, 0, 0.03, 0.28, 16); // bakre åpning
    boks(0.03, 0.1, 0.05, M.svart, 0, -0.07, -0.05, -0.2); // grep
    boks(0.03, 0.08, 0.04, M.svart, 0, -0.06, -0.3); // fremre grep
    boks(0.02, 0.05, 0.08, M.svart, -0.07, 0.07, -0.25); // sikte på venstre side
    if (medHender) hender(b, -0.05, -0.3, -0.06);
    munning(b, -0.73, 0.03);
  },
  armbrost(b, medHender) {
    const { boks } = b;
    boks(0.045, 0.05, 0.62, M.tre, 0, 0.0, -0.08); // skaft
    boks(0.04, 0.08, 0.24, M.tre, 0, -0.03, 0.3, 0.12); // kolbe
    boks(0.5, 0.025, 0.04, M.svart, 0, 0.01, -0.36); // buen
    for (const s of [-1, 1]) { const st = boks(0.004, 0.004, 0.27, M.grå, s * 0.12, 0.03, -0.24); st.rotation.y = s * 1.05; } // strengen
    boks(0.01, 0.01, 0.4, M.grå, 0, 0.035, -0.22); // pila
    boks(0.02, 0.03, 0.02, M.svart, 0, 0.045, -0.05); // sikte
    boks(0.03, 0.06, 0.04, M.svart, 0, -0.05, -0.02); // avtrekker
    if (medHender) hender(b, 0.03, -0.3);
    munning(b, -0.42, 0.035);
  },
  // Egen strålepistol i sci-fi-stil: rund kropp med kjøleringer og grønt lys
  raygun(b, medHender) {
    const { boks, rør } = b;
    const glød = new THREE.MeshStandardMaterial({ color: 0x2a6a2a, emissive: 0x55ff66, emissiveIntensity: 1.2 });
    rør(0.045, 0.22, M.grå, 0, 0.03, -0.1, 16); // kropp
    for (const z of [-0.16, -0.12, -0.08]) rør(0.058, 0.012, M.svart, 0, 0.03, z, 16); // kjøleringer
    rør(0.02, 0.12, glød, 0, 0.03, -0.26, 12); // løp som lyser
    rør(0.032, 0.03, M.svart, 0, 0.03, -0.33, 12);
    boks(0.03, 0.12, 0.05, M.polymer, 0, -0.06, -0.01, -0.25); // grep
    boks(0.012, 0.02, 0.1, glød, 0, 0.08, -0.1); // lysende sikte
    if (medHender) { boks(0.06, 0.08, 0.08, M.hanske, 0, -0.06, 0.0); boks(0.09, 0.09, 0.3, M.oliven, 0.02, -0.17, 0.1, 0.8); }
    munning(b, -0.35, 0.03);
    b.g.userData.blink.material.color.set(0x77ff88);
    b.g.userData.munning.color.set(0x55ff66);
  },
  lmg(b, medHender) {
    const { boks, rør } = b;
    boks(0.07, 0.1, 0.42, M.svart, 0, 0.0, -0.08);
    rør(0.035, 0.32, M.grå, 0, 0.02, -0.42, 10);
    rør(0.014, 0.25, M.svart, 0, 0.02, -0.68);
    boks(0.09, 0.12, 0.14, M.oliven, 0.02, -0.1, -0.12); // boks med belte
    boks(0.02, 0.18, 0.02, M.svart, -0.02, -0.15, -0.5, 0.4); // tobeinsstøtte
    boks(0.02, 0.18, 0.02, M.svart, 0.02, -0.15, -0.5, 0.4);
    boks(0.04, 0.1, 0.05, M.polymer, 0, -0.08, 0.06, -0.3);
    boks(0.05, 0.08, 0.26, M.polymer, 0, -0.02, 0.26);
    if (medHender) hender(b, 0.06, -0.36);
    munning(b, -0.82, 0.02);
  },
};

// Modell til å holde i hånda (med hender) eller henge på veggen (uten)
export function lagModell(navn, medHender = true) {
  const b = bygger();
  MODELLER[navn](b, medHender);
  if (medHender) b.g.rotation.y = 0.05; // pekes litt inn mot midten av skjermen
  return b.g;
}

// Plassering foran kameraet per våpen (pistol nærmere)
export const PLASS = {
  pistol: [0.17, -0.17, -0.45], mp: [0.2, -0.21, -0.4], hagle: [0.2, -0.21, -0.36], m16: [0.19, -0.2, -0.34],
  ak: [0.19, -0.2, -0.34], sniper: [0.19, -0.2, -0.38], lmg: [0.21, -0.21, -0.34],
  bazooka: [0.2, -0.2, -0.3], armbrost: [0.19, -0.19, -0.36], raygun: [0.17, -0.17, -0.42],
};

// Skjoldet (fra tempelbossen): metallplate med kant og emblem. Holdes foran deg (tast 4) eller bæres på ryggen.
export function lagSkjold() {
  const g = new THREE.Group();
  const stål = new THREE.MeshStandardMaterial({ color: 0x6a6f74, roughness: 0.35, metalness: 0.8 });
  const kant = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.4, metalness: 0.7 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.04), stål);
  g.add(plate);
  for (const [w, h, x, y] of [[0.6, 0.05, 0, 0.38], [0.6, 0.05, 0, -0.38], [0.05, 0.8, 0.29, 0], [0.05, 0.8, -0.29, 0]]) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), kant); k.position.set(x, y, 0); g.add(k);
  }
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 6).rotateX(Math.PI / 2), kant);
  emblem.position.z = 0.03; g.add(emblem);
  const vindu = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), M.glass); // titteluke
  vindu.position.set(0, 0.22, 0.02); g.add(vindu);
  return g;
}
