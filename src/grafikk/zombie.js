import * as THREE from 'three';

const hud = new THREE.MeshStandardMaterial({ color: 0x4f5d45, roughness: 0.9 });
const klær = new THREE.MeshStandardMaterial({ color: 0x2b2a33, roughness: 1 });
const øyne = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff6600, emissiveIntensity: 3 });
const bossHud = new THREE.MeshStandardMaterial({ color: 0x6b2b2b, roughness: 0.8 });

// Low-poly «regnefeil»-vandrer. Boss er større og rødlig.
export function lagZombie(boss = false) {
  const g = new THREE.Group();
  const s = boss ? 1.8 : 1;
  const del = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const kropp = del(0.6, 0.8, 0.35, klær, 0, 1.1, 0);
  const hode = del(0.4, 0.4, 0.4, boss ? bossHud : hud, 0, 1.75, 0);
  del(0.08, 0.06, 0.02, øyne, -0.09, 1.78, 0.21);
  del(0.08, 0.06, 0.02, øyne, 0.09, 1.78, 0.21);
  const armV = del(0.16, 0.16, 0.7, boss ? bossHud : hud, -0.38, 1.35, 0.3);
  const armH = del(0.16, 0.16, 0.7, boss ? bossHud : hud, 0.38, 1.35, 0.3);
  const benV = del(0.22, 0.7, 0.22, klær, -0.15, 0.35, 0);
  const benH = del(0.22, 0.7, 0.22, klær, 0.15, 0.35, 0);
  g.scale.setScalar(s);
  g.userData = { kropp, hode, armV, armH, benV, benH, fase: Math.random() * 10 };
  return g;
}

export function animerZombie(z, t) {
  const u = z.userData;
  const f = t * 4 + u.fase;
  u.benV.rotation.x = Math.sin(f) * 0.5;
  u.benH.rotation.x = -Math.sin(f) * 0.5;
  u.armV.rotation.x = -0.2 + Math.sin(f * 0.5) * 0.15;
  u.armH.rotation.x = -0.2 - Math.sin(f * 0.5) * 0.15;
  u.hode.rotation.z = Math.sin(f * 0.3) * 0.2;
}
