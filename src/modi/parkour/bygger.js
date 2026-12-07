import * as THREE from 'three';
import { tekstur } from '../../grafikk/teksturer.js';

// Byggeklosser for parkourbanen. Banen bygges langs −z med en «markør» (z, y).
// Alt som er fast å stå på, blir hindringer { x, z, hx, hz, bunn, topp } for spiller.js.
export function lagBygger(scene) {
  const hindringer = [], vann = [], bevegelige = [], lava = [], terminaler = [], porter = [];
  const mat = {
    metall: new THREE.MeshStandardMaterial({ map: tekstur('metall', 2), roughness: 0.55, metalness: 0.4 }),
    betong: new THREE.MeshStandardMaterial({ map: tekstur('betong', 2), roughness: 0.9 }),
    kasse: new THREE.MeshStandardMaterial({ map: tekstur('kasse', 1), roughness: 0.8 }),
    kant: new THREE.MeshStandardMaterial({ color: 0x0b2b24, emissive: 0x33ffcc, emissiveIntensity: 0.9 }),
    lava: new THREE.MeshStandardMaterial({ color: 0xff5a10, emissive: 0xff3a00, emissiveIntensity: 2.2, roughness: 0.6 }),
    vann: new THREE.MeshStandardMaterial({ color: 0x1a5a8a, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.2, depthWrite: false }),
    port: new THREE.MeshStandardMaterial({ color: 0x2a1010, emissive: 0xff2a2a, emissiveIntensity: 0.6, transparent: true, opacity: 0.8 }),
  };
  const b = { z: 0, y: 0 };

  function boks(x, y, z, w, h, d, m, kollisjon = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    const hind = { x, z, hx: w / 2, hz: d / 2, bunn: y - h / 2, topp: y + h / 2, mesh };
    if (kollisjon) hindringer.push(hind);
    return hind;
  }
  // Lysende kant langs plattformen så man ser den i mørket
  function kant(x, y, z, w, d) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.06, d + 0.02), mat.kant);
    k.position.set(x, y - 0.03, z);
    scene.add(k);
    return k;
  }

  return {
    hindringer, vannSoner: vann, bevegelige, lavaFelt: lava, terminaler, porter, markør: b,
    // Vanlig plattform fra markøren og lengde meter framover
    plattform(lengde, { y = b.y, x = 0, bredde = 4, stoff = 'metall' } = {}) {
      const z = b.z - lengde / 2;
      const h = boks(x, y - 0.25, z, bredde, 0.5, lengde, mat[stoff]);
      kant(x, y, z, bredde, lengde);
      b.z -= lengde; b.y = y;
      return h;
    },
    hull(lengde) { b.z -= lengde; },
    // Plattform som glir fram og tilbake (akse 'x' eller 'z')
    bevegelig(lengde, { y = b.y, akse = 'x', utslag = 2, fart = 1, bredde = 3 } = {}) {
      const z = b.z - lengde / 2;
      const h = boks(0, y - 0.25, z, bredde, 0.5, lengde, mat.kasse);
      const k = kant(0, y, z, bredde, lengde);
      bevegelige.push({ h, k, basis: new THREE.Vector3(0, y - 0.25, z), akse, utslag, fart, fase: Math.random() * 6 });
      b.z -= lengde; b.y = y;
      return h;
    },
    // Lavagulv: farlig å stå på uten flammeresistens
    lava(lengde, { y = b.y, bredde = 4 } = {}) {
      const z = b.z - lengde / 2;
      const h = boks(0, y - 0.25, z, bredde, 0.5, lengde, mat.lava);
      h.lava = true;
      lava.push(h);
      const lys = new THREE.PointLight(0xff5a10, 25, 14, 1.5);
      lys.position.set(0, y + 2, z);
      scene.add(lys);
      b.z -= lengde; b.y = y;
      return h;
    },
    // Lavt tak: må gå på kne (Shift)
    kryp(lengde, { y = b.y, bredde = 4 } = {}) {
      this.plattform(lengde, { y, bredde, stoff: 'betong' });
      const z = b.z + lengde / 2;
      boks(0, y + 1.25 + 1.5, z, bredde + 1, 3, lengde, mat.betong);
      [-1, 1].forEach((side) => boks(side * (bredde / 2 + 0.5), y + 1.5, z, 1, 3, lengde, mat.betong));
    },
    // Høy vegg man må over (krever dobbelthopp hvis høyden > 2)
    // Massiv kloss (ikke svevende), så man kan hoppe mot veggen og ikke gå under den
    trinn(høyde, lengde = 4, { x = 0, bredde = 4 } = {}) {
      const bunn = b.y - 0.5, y = b.y + høyde, z = b.z - lengde / 2;
      const h = boks(x, (bunn + y) / 2, z, bredde, y - bunn, lengde, mat.metall);
      kant(x, y, z, bredde, lengde);
      b.z -= lengde; b.y = y;
      return h;
    },
    // Vannbasseng med en vegg man må dykke under. Krever gjeller for lange tunneler.
    // Endeveggene hindrer at man svømmer ut under plattformene. Opp av vannet: svøm opp (Mellomrom) og hopp.
    vann(tunnel, { bredde = 4 } = {}) {
      const y = b.y, inn = 3, ut = 4, lengde = inn + tunnel + ut, dybde = 4.5;
      const z0 = b.z, z = z0 - lengde / 2, z1 = z0 - lengde;
      boks(0, y - dybde - 0.25, z, bredde, 0.5, lengde, mat.betong); // bunn
      [-1, 1].forEach((s) => boks(s * (bredde / 2 + 0.25), y - dybde / 2, z, 0.5, dybde + 1, lengde, mat.betong));
      boks(0, y - 0.5 - (dybde - 0.5) / 2, z0 + 0.25, bredde, dybde - 0.5, 0.5, mat.betong); // vegg under forrige plattform
      boks(0, y - dybde / 2, z1 - 0.25, bredde, dybde, 0.5, mat.betong); // kant man klatrer opp på
      const flate = y - 0.4;
      const v = { x: 0, z, hx: bredde / 2, hz: lengde / 2, bunn: y - dybde, topp: flate };
      vann.push(v);
      const vannMesh = new THREE.Mesh(new THREE.BoxGeometry(bredde, dybde - 0.4, lengde), mat.vann);
      vannMesh.position.set(0, (v.bunn + v.topp) / 2, z);
      scene.add(vannMesh);
      // Veggen over tunnelen går ned under vannflaten
      boks(0, y + 1.2, z0 - inn - tunnel / 2, bredde + 1, 5.6, tunnel, mat.betong);
      b.z = z1 - 0.5;
    },
    // Terminal med matteoppgave. type: 'start' | 'slutt' | 'fordel' | 'bonus'
    terminal(type, data = {}, { x = 1.4 } = {}) {
      const p = new THREE.Vector3(x, b.y, b.z + 1.2);
      const g = new THREE.Group();
      const stolpe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.2, 0.35), mat.metall);
      stolpe.position.y = 0.6;
      const farge = { start: 0x33ffcc, slutt: 0xffcc33, fordel: 0xb066ff, bonus: 0xff6a3a }[type];
      const skjerm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.06), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: farge, emissiveIntensity: 1.6 }));
      skjerm.position.set(0, 1.35, 0);
      skjerm.rotation.x = -0.4;
      g.add(stolpe, skjerm);
      g.position.copy(p);
      scene.add(g);
      const lys = new THREE.PointLight(farge, 4, 4, 1.5);
      lys.position.set(p.x, p.y + 1.8, p.z);
      scene.add(lys);
      const t = { type, pos: p, mesh: g, skjerm, lys, ferdig: false, ...data };
      terminaler.push(t);
      return t;
    },
    // Rød energiport som sperrer veien til den åpnes
    port(nivå, type) {
      const h = boks(0, b.y + 2, b.z - 0.2, 4.2, 4, 0.3, mat.port);
      const p = { h, nivå, type, åpen: false };
      porter.push(p);
      b.z -= 0.4;
      return p;
    },
    vegg(x, y, z, w, h, d, stoff = 'betong') { return boks(x, y, z, w, h, d, mat[stoff]); },
    boks,
    åpne(port) {
      port.åpen = true;
      port.h.mesh.visible = false;
      const i = hindringer.indexOf(port.h);
      if (i >= 0) hindringer.splice(i, 1);
    },
    oppdaterBevegelige(t) {
      for (const m of bevegelige) {
        const forskyv = Math.sin(t * m.fart + m.fase) * m.utslag;
        const nx = m.basis.x + (m.akse === 'x' ? forskyv : 0);
        const nz = m.basis.z + (m.akse === 'z' ? forskyv : 0);
        m.h.dx = nx - m.h.x; m.h.dz = nz - m.h.z;
        m.h.x = nx; m.h.z = nz;
        m.h.mesh.position.set(nx, m.basis.y, nz);
        m.k.position.set(nx, m.basis.y + 0.22, nz);
      }
    },
  };
}
