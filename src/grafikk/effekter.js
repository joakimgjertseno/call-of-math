import * as THREE from 'three';

// Gnister/sprut når kuler treffer
export function lagGnister(scene) {
  const N = 200;
  const pos = new Float32Array(N * 3), fart = new Float32Array(N * 3), liv = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffcc66, size: 0.07, transparent: true, depthWrite: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  let neste = 0;
  return {
    utløs(p, farge) {
      mat.color.setHex(farge);
      for (let k = 0; k < 14; k++) {
        const i = neste++ % N;
        pos.set([p.x, p.y, p.z], i * 3);
        fart.set([(Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4], i * 3);
        liv[i] = 0.4;
      }
    },
    oppdater(dt) {
      for (let i = 0; i < N; i++) {
        if (liv[i] <= 0) { pos[i * 3 + 1] = -99; continue; }
        liv[i] -= dt;
        fart[i * 3 + 1] -= 9 * dt;
        pos[i * 3] += fart[i * 3] * dt; pos[i * 3 + 1] += fart[i * 3 + 1] * dt; pos[i * 3 + 2] += fart[i * 3 + 2] * dt;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
