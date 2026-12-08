import * as THREE from 'three';

// Fordelsautomater på Landingsplassen, ved de første dørene. Hver fordel kjøpes én gang.
//   sprint – raskere sprint · liv – dobbelt så mye helse · tapp – hvert skudd skyter to kuler (bruker én)
// tapp kan bare kjøpes etter at bossen på bølge 20 er drept (alt er åpent i GOD MODE).
export const AUTOMATER = [
  { id: 'sprint', navn: 'Rask sprint', pris: 2000, farge: 0x33ccff, tekst: 'Sprinter 1,5× så fort', x: 31, z: -6 },
  { id: 'liv', navn: 'Dobbelt liv', pris: 2500, farge: 0xff4455, tekst: 'Dobbelt så mye helse', x: -6, z: -31 },
  { id: 'tapp', navn: 'Dobbeltskudd', pris: 3000, farge: 0xffcc33, tekst: 'To kuler per skudd', krav: 'Drep bossen på bølge 20 først', x: -31, z: 6 },
];

export function byggAutomater(scene, kart) {
  return AUTOMATER.map((a) => {
    // Nærmeste ledige plass ved ønsket sted (samme hos begge i co-op)
    let x = a.x, z = a.z;
    søk: for (let r = 1; r <= 8 && !kart.fritt(x, z, 1.2); r++) for (let k = 0; k < 8; k++) {
      x = a.x + Math.cos(k * Math.PI / 4) * r; z = a.z + Math.sin(k * Math.PI / 4) * r;
      if (kart.fritt(x, z, 1.2)) break søk;
    }
    const g = new THREE.Group();
    const kropp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.8), new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5, metalness: 0.5 }));
    kropp.position.y = 1.05; kropp.castShadow = true;
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.05), new THREE.MeshStandardMaterial({ color: a.farge, emissive: a.farge, emissiveIntensity: 0.8 }));
    front.position.set(0, 1.25, 0.41);
    const skilt = kart.skilt(`${a.navn}  $${a.pris}`, '#' + a.farge.toString(16).padStart(6, '0'), 1.4, 0.24);
    skilt.position.set(0, 2.3, 0.2);
    g.add(kropp, front, skilt);
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-x, -z); // fronten mot midten av sonen
    scene.add(g);
    kart.treffbare.push(kropp);
    kart.hindringer.push({ x, z, hx: 0.6, hz: 0.6, bunn: 0, topp: 2.1 });
    return { ...a, pos: new THREE.Vector3(x, 0, z) };
  });
}
