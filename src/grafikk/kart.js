import * as THREE from 'three';
import { tekstur } from './teksturer.js';

// Forlatt fabrikkhall. Alt er laget i koden (ingen modeller eller bilder lastes ned).
export const KART_STR = 30; // halv bredde
export const SPAWNPUNKTER = [
  [-27, -27], [0, -28], [27, -27], [28, 0], [27, 27], [0, 28], [-27, 27], [-28, 0],
];

export function byggKart(scene) {
  scene.background = new THREE.Color(0x0b0e12);
  scene.fog = new THREE.FogExp2(0x0b0e12, 0.022);
  scene.add(new THREE.AmbientLight(0x6a7488, 1.1));
  scene.add(new THREE.HemisphereLight(0x8098b8, 0x1a1008, 1.0));

  // Måneskinn gjennom takvinduer – gir skygger
  const måne = new THREE.DirectionalLight(0x9fb4ff, 1.4);
  måne.position.set(-18, 30, 12);
  måne.castShadow = true;
  måne.shadow.mapSize.set(2048, 2048);
  Object.assign(måne.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 80 });
  måne.shadow.bias = -0.0005;
  scene.add(måne);

  const L = KART_STR * 2;
  const gulv = new THREE.Mesh(
    new THREE.PlaneGeometry(L, L),
    new THREE.MeshStandardMaterial({ map: tekstur('betong', 12), roughness: 0.9, metalness: 0.05 })
  );
  gulv.rotation.x = -Math.PI / 2;
  gulv.receiveShadow = true;
  scene.add(gulv);

  // Tak med takvinduer (mørke plater)
  const tak = new THREE.Mesh(new THREE.PlaneGeometry(L, L), new THREE.MeshStandardMaterial({ map: tekstur('metall', 10), color: 0x555a60, roughness: 0.8, side: THREE.DoubleSide }));
  tak.rotation.x = Math.PI / 2;
  tak.position.y = 9;
  scene.add(tak);

  const hindringer = []; // {x, z, hx, hz} for kollisjon
  const matFor = (navn, w, h) => new THREE.MeshStandardMaterial({ map: tekstur(navn, Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 4))), roughness: navn === 'metall' ? 0.5 : 0.85, metalness: navn === 'metall' ? 0.5 : 0 });
  const boks = (x, z, w, h, d, navn = 'vegg', kollisjon = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matFor(navn, Math.max(w, d), h));
    m.position.set(x, h / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    if (kollisjon) hindringer.push({ x, z, hx: w / 2, hz: d / 2, h });
    return m;
  };

  // Yttervegger
  boks(0, -KART_STR - 0.5, L + 2, 7, 1);
  boks(0, KART_STR + 0.5, L + 2, 7, 1);
  boks(-KART_STR - 0.5, 0, 1, 7, L + 2);
  boks(KART_STR + 0.5, 0, 1, 7, L + 2);

  // Søyler og takbjelker
  [[-10, -8], [10, -8], [-10, 8], [10, 8], [-20, 0], [20, 0]].forEach(([x, z]) => boks(x, z, 1.2, 9, 1.2, 'metall'));
  for (let z = -24; z <= 24; z += 12) {
    const bjelke = boks(0, z, L, 0.5, 0.5, 'metall', false);
    bjelke.position.y = 8.5;
  }

  // Kasser
  [[-18, -5, 2.5, 1.6, 2.5], [17, 5, 3, 1.2, 2], [4, -18, 2, 2, 2], [-5, 17, 4, 1.4, 1.5],
   [-20, 15, 2, 1, 2], [20, -16, 2.2, 2.2, 2.2], [-15, -18, 3, 1.3, 1.6], [6, 20, 1.5, 1.5, 1.5], [-24, -12, 1.6, 3, 1.6]]
    .forEach(([x, z, w, h, d]) => boks(x, z, w, h, d, 'kasse'));
  // Stablet kasse
  boks(20, -16, 1.2, 1.2, 1.2, 'kasse', false).position.y = 2.8;

  // Tønner
  const tønneMat = new THREE.MeshStandardMaterial({ color: 0x6e2a1a, roughness: 0.6, metalness: 0.4 });
  [[-8, -20], [-7, -21], [22, 12], [13, 22], [-22, 6]].forEach(([x, z]) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 14), tønneMat);
    t.position.set(x, 0.6, z);
    t.castShadow = t.receiveShadow = true;
    scene.add(t);
    hindringer.push({ x, z, hx: 0.45, hz: 0.45, h: 1.2 });
  });

  // Basen i midten: en generator spillerne forsvarer
  const base = new THREE.Group();
  const sokkel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.4, 16), matFor('metall', 3, 1));
  sokkel.position.y = 0.2;
  sokkel.receiveShadow = true;
  const kjerne = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.4),
    new THREE.MeshStandardMaterial({ color: 0x1a8a70, emissive: 0x33ffcc, emissiveIntensity: 2 })
  );
  kjerne.position.y = 1.4;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 8, 32), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x33ffcc, emissiveIntensity: 1.5 }));
  ring.position.y = 1.4;
  base.add(sokkel, kjerne, ring);
  scene.add(base);
  hindringer.push({ x: 0, z: 0, hx: 1.4, hz: 1.4, h: 9 });
  const baseLys = new THREE.PointLight(0x33ffcc, 12, 16, 1.4);
  baseLys.position.set(0, 2, 0);
  scene.add(baseLys);

  // Hengende taklamper (glødende pærer + lyskjegle)
  const lamper = [];
  const pæreMat = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc070, emissiveIntensity: 4 });
  const skjermMat = new THREE.MeshStandardMaterial({ color: 0x22262a, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide });
  [[-16, -14], [16, -14], [-16, 14], [16, 14], [0, -22], [0, 22], [-25, 0], [25, 0]].forEach(([x, z], i) => {
    const skjerm = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.5, 14, 1, true), skjermMat);
    skjerm.position.set(x, 6.2, z);
    const pære = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), pæreMat.clone());
    pære.position.set(x, 5.95, z);
    const kabel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.3), skjermMat);
    kabel.position.set(x, 7.6, z);
    const spot = new THREE.SpotLight(0xffd8a0, 60, 18, 0.75, 0.6, 1.3);
    spot.position.set(x, 5.9, z);
    spot.target.position.set(x, 0, z);
    scene.add(skjerm, pære, kabel, spot, spot.target);
    lamper.push({ spot, pære, flimrer: i % 3 === 0 });
  });

  // Røde varsellys i hjørnene
  const varsel = [];
  [[-27, -27], [27, 27], [27, -27], [-27, 27]].forEach(([x, z]) => {
    const l = new THREE.PointLight(0xff3311, 14, 16, 1.5);
    l.position.set(x, 4, z);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshStandardMaterial({ color: 0x400, emissive: 0xff2200, emissiveIntensity: 4 }));
    b.position.copy(l.position);
    scene.add(l, b);
    varsel.push(l);
  });

  // Støv som svever i lufta
  const n = 600, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * L; pos[i * 3 + 1] = Math.random() * 7; pos[i * 3 + 2] = (Math.random() - 0.5) * L; }
  const støvGeo = new THREE.BufferGeometry();
  støvGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const støv = new THREE.Points(støvGeo, new THREE.PointsMaterial({ color: 0xbfc8d0, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false }));
  scene.add(støv);

  return {
    hindringer,
    oppdater(t) {
      kjerne.rotation.y = t * 0.8;
      kjerne.position.y = 1.4 + Math.sin(t * 2) * 0.1;
      ring.rotation.x = t * 0.6; ring.rotation.y = t * 0.4;
      baseLys.intensity = 10 + Math.sin(t * 2) * 2;
      lamper.forEach((l) => {
        if (!l.flimrer) return;
        const av = Math.random() < 0.04;
        l.spot.intensity = av ? 5 : 60;
        l.pære.material.emissiveIntensity = av ? 0.3 : 4;
      });
      varsel.forEach((l, i) => (l.intensity = 8 + Math.sin(t * 4 + i * 1.7) * 6));
      støv.rotation.y = t * 0.01;
      støv.position.y = Math.sin(t * 0.2) * 0.3;
    },
  };
}

// Skyv en posisjon ut av hindringer (enkel sirkel-mot-boks-kollisjon)
// føtter = høyden til føttene; hindringer man står over blokkerer ikke.
export function kollider(pos, r, hindringer, føtter = 0) {
  for (const h of hindringer) {
    if (føtter >= h.h - 0.05) continue;
    const dx = pos.x - h.x, dz = pos.z - h.z;
    const px = h.hx + r - Math.abs(dx), pz = h.hz + r - Math.abs(dz);
    if (px > 0 && pz > 0) {
      if (px < pz) pos.x += Math.sign(dx) * px;
      else pos.z += Math.sign(dz) * pz;
    }
  }
}

// Finn et ledig punkt på gulvet (for ammokasser)
export function ledigPunkt(hindringer, unngå, minAvstand = 6) {
  for (let i = 0; i < 50; i++) {
    const x = (Math.random() - 0.5) * (KART_STR * 2 - 6), z = (Math.random() - 0.5) * (KART_STR * 2 - 6);
    const fri = hindringer.every((h) => Math.abs(x - h.x) > h.hx + 1 || Math.abs(z - h.z) > h.hz + 1);
    if (fri && Math.hypot(x - unngå.x, z - unngå.z) > minAvstand) return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(5, 0, 5);
}

// Høyden på det man står på (gulv = 0, ellers toppen av en kasse/tønne)
export function bakkeHøyde(pos, r, hindringer, føtter) {
  let y = 0;
  for (const h of hindringer) {
    if (Math.abs(pos.x - h.x) < h.hx + r * 0.5 && Math.abs(pos.z - h.z) < h.hz + r * 0.5 && føtter >= h.h - 0.3) y = Math.max(y, h.h);
  }
  return y;
}
