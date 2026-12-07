import * as THREE from 'three';

// Mørk, forlatt fabrikkhall. Alt er laget i koden (ingen modeller lastes ned).
export const KART_STR = 30; // halv bredde
export const SPAWNPUNKTER = [
  [-27, -27], [0, -28], [27, -27], [28, 0], [27, 27], [0, 28], [-27, 27], [-28, 0],
];

export function byggKart(scene) {
  scene.background = new THREE.Color(0x050608);
  scene.fog = new THREE.FogExp2(0x050608, 0.045);
  scene.add(new THREE.AmbientLight(0x404858, 1.0));
  scene.add(new THREE.HemisphereLight(0x334455, 0x0a0505, 0.9));

  const gulvMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.95 });
  const gulv = new THREE.Mesh(new THREE.PlaneGeometry(KART_STR * 2, KART_STR * 2), gulvMat);
  gulv.rotation.x = -Math.PI / 2;
  scene.add(gulv);

  // Rutenett i gulvet for dybdefølelse
  const grid = new THREE.GridHelper(KART_STR * 2, 30, 0x2a2d33, 0x202328);
  grid.position.y = 0.01;
  scene.add(grid);

  const hindringer = []; // {x, z, hx, hz} for kollisjon
  const veggMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.9 });
  const boks = (x, z, w, h, d, mat = veggMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, h / 2, z);
    scene.add(m);
    hindringer.push({ x, z, hx: w / 2, hz: d / 2 });
    return m;
  };

  // Yttervegger
  const L = KART_STR * 2;
  boks(0, -KART_STR - 0.5, L + 2, 5, 1);
  boks(0, KART_STR + 0.5, L + 2, 5, 1);
  boks(-KART_STR - 0.5, 0, 1, 5, L + 2);
  boks(KART_STR + 0.5, 0, 1, 5, L + 2);

  // Kasser og søyler
  const kasseMat = new THREE.MeshStandardMaterial({ color: 0x3b2f22, roughness: 0.8 });
  const søyleMat = new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.7, metalness: 0.3 });
  [[-10, -8], [10, -8], [-10, 8], [10, 8]].forEach(([x, z]) => boks(x, z, 1.4, 6, 1.4, søyleMat));
  [[-18, -3, 2.5, 1.6, 2.5], [17, 4, 3, 1.2, 2], [4, -18, 2, 2, 2], [-5, 17, 4, 1.4, 1.5],
   [-20, 15, 2, 1, 2], [20, -16, 2.2, 2.2, 2.2], [-15, -18, 3, 1.3, 1.6]]
    .forEach(([x, z, w, h, d]) => boks(x, z, w, h, d, kasseMat));

  // Basen i midten: en generator spillerne forsvarer
  const base = new THREE.Group();
  const sokkel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.4, 12), søyleMat);
  sokkel.position.y = 0.2;
  const kjerne = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.4),
    new THREE.MeshStandardMaterial({ color: 0x1a8a70, emissive: 0x11aa88, emissiveIntensity: 0.8 })
  );
  kjerne.position.y = 1.4;
  base.add(sokkel, kjerne);
  base.userData.kjerne = kjerne;
  scene.add(base);
  hindringer.push({ x: 0, z: 0, hx: 1.4, hz: 1.4 });
  const baseLys = new THREE.PointLight(0x33ffcc, 6, 14, 1.6);
  baseLys.position.set(0, 2, 0);
  scene.add(baseLys);

  // Flimrende varsellys
  const lys = [];
  [[-22, -22, 0xff3311], [22, 22, 0xff5522], [22, -22, 0xaa2200], [-22, 22, 0xff4411]].forEach(([x, z, c]) => {
    const l = new THREE.PointLight(c, 10, 22, 1.5);
    l.position.set(x, 4, z);
    scene.add(l);
    lys.push(l);
  });

  return {
    hindringer,
    oppdater(t) {
      kjerne.rotation.y = t * 0.8;
      kjerne.position.y = 1.4 + Math.sin(t * 2) * 0.1;
      lys.forEach((l, i) => (l.intensity = Math.random() < 0.03 ? 1 : 8 + Math.sin(t * 3 + i) * 2));
    },
  };
}

// Skyv en posisjon ut av hindringer (enkel sirkel-mot-boks-kollisjon)
export function kollider(pos, r, hindringer) {
  for (const h of hindringer) {
    const dx = pos.x - h.x, dz = pos.z - h.z;
    const px = h.hx + r - Math.abs(dx), pz = h.hz + r - Math.abs(dz);
    if (px > 0 && pz > 0) {
      if (px < pz) pos.x += Math.sign(dx) * px;
      else pos.z += Math.sign(dz) * pz;
    }
  }
}
