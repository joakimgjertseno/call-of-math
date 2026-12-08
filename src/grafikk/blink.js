import * as THREE from 'three';
import { tekstur } from './teksturer.js';

// Skyteskive på stativ. Beveger seg sidelengs: oppdater(t, { fart, utslag }).
export function lagBlink(scene, radius = 0.6) {
  const g = new THREE.Group();
  const skive = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.MeshStandardMaterial({ map: blinkTekstur(), roughness: 0.8 }));
  skive.position.y = 1.6;
  const stativ = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.08), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  stativ.position.y = 0.65;
  const bak = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.3, radius * 2.3, 0.05), new THREE.MeshStandardMaterial({ map: tekstur('kasse') }));
  bak.position.set(0, 1.6, -0.04);
  g.add(stativ, bak, skive);
  g.traverse((m) => (m.castShadow = true));
  const lys = new THREE.SpotLight(0xfff0d0, 25, 20, 0.35, 0.5, 1);
  scene.add(g, lys, lys.target);
  const hull = [];
  const basis = new THREE.Vector3();
  const side = new THREE.Vector3(1, 0, 0); // retningen blinken svinger i

  return {
    gruppe: g,
    plasser(avstand, x = 0, y = 0, zStart = 0) { this.plasserVed(new THREE.Vector3(x, y, zStart - avstand), 0); },
    // Fri plassering: rotY = 0 betyr at skiva vender mot +z
    plasserVed(p, rotY = 0) {
      basis.copy(p);
      g.position.copy(basis);
      g.rotation.y = rotY;
      side.set(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      hull.forEach((h) => skive.remove(h));
      hull.length = 0;
      const foran = new THREE.Vector3(0, 0, 6).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      lys.position.set(basis.x + foran.x, basis.y + 6, basis.z + foran.z);
      lys.target.position.set(basis.x, basis.y + 1.6, basis.z);
    },
    oppdater(t, { fart = 0, utslag = 0 } = {}) {
      g.position.copy(basis).addScaledVector(side, Math.sin(t * fart) * utslag);
      lys.target.position.set(g.position.x, g.position.y + 1.6, g.position.z);
    },
    // Returnerer poeng ved treff (10 innerst … 1 ytterst, 10 ringer), 0 ved bom, og setter et kulehull
    treff(ray) {
      g.updateMatrixWorld(true);
      const t = ray.intersectObject(skive)[0];
      if (!t) return 0;
      const h = new THREE.Mesh(new THREE.CircleGeometry(0.025, 10), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      h.position.copy(skive.worldToLocal(t.point.clone())).setZ(0.002);
      const poeng = Math.max(1, 10 - Math.floor((Math.hypot(h.position.x, h.position.y) / radius) * 10));
      skive.add(h);
      hull.push(h);
      return poeng;
    },
    fjern() { scene.remove(g, lys, lys.target); },
  };
}

function blinkTekstur() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const farger = ['#f4f1e8', '#f4f1e8', '#1b1b1b', '#1b1b1b', '#2b6fd6', '#2b6fd6', '#d63a2b', '#d63a2b', '#f2c230', '#f2c230'];
  for (let i = 0; i < 10; i++) {
    ctx.beginPath(); ctx.arc(128, 128, 128 - i * 12.8, 0, 7);
    ctx.fillStyle = farger[i]; ctx.fill();
    ctx.strokeStyle = i < 2 ? '#222' : '#ddd'; ctx.lineWidth = 1; ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
