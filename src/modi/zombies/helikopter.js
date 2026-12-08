import * as THREE from 'three';

// Støttehelikopter (kjøpes for $500 ved nødblusset). Sirkler over spilleren i 30 s,
// og dørskytteren skyter den nærmeste zombien. Flyr opp og bort når tida er ute.
const RADIUS = 24, HØYDE = 16, OMLØP = 0.32, SKUDD_HVER = 0.18, REKKEVIDDE = 50;

export function lagHelikopter(scene) {
  const g = new THREE.Group();
  const oliven = new THREE.MeshStandardMaterial({ color: 0x4b5233, roughness: 0.7 });
  const mørk = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2a3a44, roughness: 0.1, metalness: 0.8 });
  const boks = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  boks(2.2, 2.0, 4.2, oliven, 0, 0, 0); // kabin
  boks(2.0, 1.2, 1.2, glass, 0, 0.2, 2.5); // nese
  boks(0.6, 0.6, 6, oliven, 0, 0.5, -5); // halebom
  boks(0.15, 1.4, 0.8, oliven, 0, 1.1, -7.8); // halefinne
  boks(0.1, 0.1, 5, mørk, -1.1, -1.4, 0); boks(0.1, 0.1, 5, mørk, 1.1, -1.4, 0); // meier
  boks(1.0, 0.5, 1.4, mørk, 0, 1.25, 0); // motor
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.6, 0);
  rotor.add(new THREE.Mesh(new THREE.BoxGeometry(14, 0.06, 0.4), mørk), new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 14), mørk));
  g.add(rotor);
  const halerotor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.2), mørk);
  halerotor.position.set(0.25, 1.1, -7.8);
  g.add(halerotor);
  const glimt = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffdd88 }));
  glimt.position.set(-1.2, -0.2, 0.6); // døra vender inn mot sirkelen
  g.add(glimt);
  g.visible = false;
  scene.add(g);

  let vinkel = 0, nesteSkudd = 0, aktiv = false, borte = 0;
  const senter = new THREE.Vector3(), dør = new THREE.Vector3();

  return {
    get aktiv() { return aktiv; },
    get posisjon() { return g.position; },
    start(spillerPos) {
      aktiv = true; borte = 0; g.visible = true;
      vinkel = Math.random() * Math.PI * 2;
      senter.copy(spillerPos);
      g.position.set(senter.x + Math.cos(vinkel) * 120, HØYDE + 10, senter.z + Math.sin(vinkel) * 120);
    },
    // Co-op-gjest: vis helikopteret der verten sier det er (null = skjul)
    vis(pos) {
      g.visible = !!pos;
      if (!pos) return;
      g.position.lerp(new THREE.Vector3(pos[0], pos[1], pos[2]), 0.5);
      g.rotation.set(0, pos[3], -0.15);
      rotor.rotation.y += 0.9; halerotor.rotation.x += 1.1;
      glimt.visible = pos[4] === 1;
    },
    get rotY() { return g.rotation.y; },
    get skyter() { return glimt.visible; },
    // iTjeneste = false: flyr bort. skyt(zombie, fra) kalles for hvert skudd.
    oppdater(dt, t, spillerPos, iTjeneste, zombier, skyt) {
      if (!aktiv) return;
      rotor.rotation.y += dt * 25;
      halerotor.rotation.x += dt * 30;
      glimt.visible = false;
      senter.lerp(spillerPos, Math.min(1, dt * 0.8));
      if (iTjeneste) {
        vinkel += OMLØP * dt;
        const mål = new THREE.Vector3(senter.x + Math.cos(vinkel) * RADIUS, HØYDE, senter.z + Math.sin(vinkel) * RADIUS);
        g.position.lerp(mål, Math.min(1, dt * 0.9));
        g.rotation.y = -vinkel; // nesa fremover i sirkelen, døra mot midten
        g.rotation.z = -0.15;
        if (t > nesteSkudd && g.position.distanceTo(mål) < 8) {
          let best = null, bestD = REKKEVIDDE;
          for (const z of zombier) {
            if (z.userData.reis < 1) continue;
            const d = g.position.distanceTo(z.position);
            if (d < bestD) { best = z; bestD = d; }
          }
          if (best) {
            nesteSkudd = t + SKUDD_HVER;
            glimt.visible = true;
            skyt(best, glimt.getWorldPosition(dør));
          }
        }
      } else {
        borte += dt;
        g.position.y += dt * 8;
        g.position.x += Math.cos(vinkel + 1.57) * dt * 20;
        g.position.z += Math.sin(vinkel + 1.57) * dt * 20;
        if (borte > 6) { aktiv = false; g.visible = false; }
      }
    },
  };
}
