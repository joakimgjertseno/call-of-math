import * as THREE from 'three';
import { tekstur } from '../../grafikk/teksturer.js';
import { HALV } from './kart.js';

// Krypta under Tempelet. Den ligger egentlig et stykke utenfor kartet, og døra i tempelet
// (og trappa opp) flytter deg mellom dem. Nede står alteret som tilkaller tempelbossen,
// og Bowie-kniven henger på veggen. Under bosskampen er trappa sperret begge veier.
export const KRYPT_X = 0, KRYPT_Z = -(HALV + 150);
const B = 13, L = 16, H = 6; // halv bredde (x), halv lengde (z), høyde

export function byggKrypt(scene, kart) {
  const cx = KRYPT_X, cz = KRYPT_Z;
  const stein = new THREE.MeshStandardMaterial({ map: tekstur('betong', 4, 2), color: 0x5a564c, roughness: 0.95 });
  const mørk = new THREE.MeshStandardMaterial({ color: 0x1c1a16, roughness: 0.9 });
  function boks(x, y, z, w, h, d, mat = stein, kollisjon = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx + x, y + h / 2, cz + z); m.castShadow = m.receiveShadow = true;
    scene.add(m); kart.treffbare.push(m);
    if (kollisjon) kart.hindringer.push({ x: cx + x, z: cz + z, hx: w / 2, hz: d / 2, bunn: y, topp: y + h });
    return m;
  }
  // Gulv, vegger og tak
  const gulv = new THREE.Mesh(new THREE.PlaneGeometry(B * 2, L * 2), new THREE.MeshStandardMaterial({ map: tekstur('betong', 6, 6), color: 0x4a463e, roughness: 1 }));
  gulv.rotation.x = -Math.PI / 2; gulv.position.set(cx, 0.01, cz); gulv.receiveShadow = true;
  scene.add(gulv); kart.treffbare.push(gulv);
  boks(0, 0, -L, B * 2 + 1, H, 1); boks(0, 0, L, B * 2 + 1, H, 1);
  boks(-B, 0, 0, 1, H, L * 2); boks(B, 0, 0, 1, H, L * 2);
  boks(0, H, 0, B * 2 + 1, 1, L * 2 + 1, stein, false);
  // Søyler
  for (const x of [-7, 7]) for (const z of [-8, 0, 8]) boks(x, 0, z, 1.4, H, 1.4);
  // Trappa opp (sør) og sperringen foran den
  for (let i = 0; i < 4; i++) boks(0, 0, L - 1 - i * 0.6, 3, 0.3 * (i + 1), 0.6, stein, false);
  const sperre = boks(0, 0, L - 3.4, 4, 3.2, 0.2, new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.8, roughness: 0.4, wireframe: true }), false);
  const sperreHindring = { x: cx, z: cz + L - 3.4, hx: 2, hz: 0.1, bunn: 0, topp: 50 };
  // Alteret (nord) med glødende runer
  boks(0, 0, -L + 4, 3, 1.1, 1.4);
  const rune = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.9), new THREE.MeshStandardMaterial({ color: 0x3a0a0a, emissive: 0xff3322, emissiveIntensity: 1.5 }));
  rune.position.set(cx, 1.13, cz - L + 4); scene.add(rune);
  // Bowie-kniven på østveggen
  boks(B - 0.55, 1.2, -4, 0.1, 0.9, 1.6, new THREE.MeshStandardMaterial({ map: tekstur('planker'), color: 0xc8b48c }), false);
  const blad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.75), new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.9, roughness: 0.25 }));
  blad.position.set(cx + B - 0.6, 1.7, cz - 4.1); scene.add(blad);
  const skaft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.3), mørk);
  skaft.position.set(cx + B - 0.6, 1.7, cz - 3.55); scene.add(skaft);
  const skilt = kart.skilt('Bowie-kniv  $1500', '#ffd24a', 1.6, 0.26);
  skilt.position.set(cx + B - 0.62, 1.35, cz - 4); skilt.rotation.y = -Math.PI / 2; scene.add(skilt);
  // Svakt lys i taket, så rommet synes
  for (const z of [-8, 8]) { const l = new THREE.PointLight(0xffc890, 40, 30, 1.2); l.position.set(cx, H - 0.6, cz + z); scene.add(l); }
  // Fakler
  for (const [x, z] of [[-B + 1, -10], [B - 1, -10], [-B + 1, 8], [B - 1, 8], [0, -L + 1.2]]) {
    const l = new THREE.PointLight(0xff9a40, 14, 16, 1.6);
    l.position.set(cx + x, 3.2, cz + z); scene.add(l);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 8), new THREE.MeshBasicMaterial({ color: 0xffb060 }));
    f.position.copy(l.position); scene.add(f);
  }

  // Forsterkningsmaskinen (der bossen sto) og slipesteinen for kniven. Ligger under gulvet til de løftes opp.
  const lilla = new THREE.MeshStandardMaterial({ color: 0x2a1040, emissive: 0x9a40ff, emissiveIntensity: 1.2 });
  const maskin = new THREE.Group();
  const kropp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 1.2), new THREE.MeshStandardMaterial({ color: 0x24222a, roughness: 0.4, metalness: 0.7 }));
  kropp.position.y = 1.1; kropp.castShadow = true;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.05), lilla);
  panel.position.set(0, 1.4, 0.62);
  const slipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x777066, roughness: 0.9 }));
  slipe.position.set(2.6, 0.9, 0);
  const fot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.6), lilla);
  fot.position.set(2.6, 0.35, 0);
  const glød = new THREE.PointLight(0xa050ff, 10, 8);
  glød.position.set(0, 2.6, 0.8);
  maskin.add(kropp, panel, slipe, fot, glød);
  maskin.position.set(cx, -2.6, cz - L + 8);
  maskin.visible = false;
  scene.add(maskin);
  const maskinHindring = { x: cx + 1.1, z: cz - L + 8, hx: 2, hz: 0.6, bunn: 0, topp: 2.2 };

  const v = (x, z, y = 0) => new THREE.Vector3(cx + x, y, cz + z);
  const api = {
    ned: v(0, L - 5), // der du kommer ned
    opp: v(0, L - 2), // trappa opp
    alter: v(0, -L + 4),
    boss: v(0, -L + 8),
    bowie: v(B - 1, -4, 1.7),
    grenser: { minX: cx - B + 0.9, maxX: cx + B - 0.9, minZ: cz - L + 0.9, maxZ: cz + L - 0.9 },
    erI: (p) => Math.abs(p.x - cx) < B + 2 && Math.abs(p.z - cz) < L + 2,
    // Små zombier kryper ut av hjørnene
    spawnPunkt() { const [x, z] = [[-B + 2, -L + 2], [B - 2, -L + 2], [-B + 2, 2], [B - 2, 2]][Math.floor(Math.random() * 4)]; return v(x, z); },
    maskin: v(0, -L + 9.4), // stå foran panelet
    slipestein: v(2.6, -L + 9.4),
    get maskinOppe() { return maskin.visible; },
    // Maskinen kommer opp av gulvet (oppdater flytter den)
    løftMaskin() { if (maskin.visible) return; maskin.visible = true; kart.hindringer.push(maskinHindring); },
    oppdater(dt) { if (maskin.visible && maskin.position.y < 0) maskin.position.y = Math.min(0, maskin.position.y + dt * 1.2); slipe.rotation.x += dt * 6; },
    låst: false,
    sperr(på) {
      this.låst = på;
      sperre.visible = på;
      const i = kart.hindringer.indexOf(sperreHindring);
      if (på && i < 0) kart.hindringer.push(sperreHindring);
      if (!på && i >= 0) kart.hindringer.splice(i, 1);
    },
  };
  api.sperr(false);
  return api;
}
