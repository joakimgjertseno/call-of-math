import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { lagVapen, lagBakkeVåpen } from '../grafikk/vapen.js';

// Felles spillerkontroll for alle moduser.
// Taster: WASD gå · dobbeltrykk W sprint · Shift kne · Mellomrom hopp · 1 våpen · 2 kniv · Q kast våpen · E plukk opp
//
// Hindringer er bokser: { x, z, hx, hz, bunn, topp } (+ valgfri dx, dz = flytting denne framen for bevegelige plattformer).
// Vann er bokser i samme format; i vann svømmer man (Mellomrom = opp).
export const HØYDE = { står: 1.7, kne: 1.0 };
export const FART = { gå: 4.6, sprint: 8.2, kne: 2.2, svøm: 3.0 };
const HOPP = 8.6, TYNGDE = 18, RADIUS = 0.4;

export function lagSpiller(motor, valg = {}) {
  const { kamera, scene } = motor;
  const {
    hindringer = [], vann = [], start = new THREE.Vector3(0, 0, 0), grenser = null,
    harVåpen = true, våpenValg = {}, kanKaste = true,
  } = valg;

  const kontroll = new PointerLockControls(kamera, motor.renderer.domElement);
  const vapen = lagVapen(kamera, våpenValg);
  const pos = start.clone(); // føttene
  const s = {
    fartY: 0, påBakken: true, sprint: false, kne: false, iVann: false, underVann: false,
    harVåpen, dobbelthopp: false, hoppIgjen: 0, støtte: null, sistW: 0, beveger: false, låst: false,
  };
  vapen.settAktiv(harVåpen ? 'våpen' : 'kniv');
  const taster = {};
  let kastet = null; // { mesh, fart }

  const fremover = new THREE.Vector3(), høyre = new THREE.Vector3();
  const øye = () => (s.kne ? HØYDE.kne : HØYDE.står);

  // ---------- Kollisjon ----------
  const overlapper = (h, p, r) => Math.abs(p.x - h.x) < h.hx + r && Math.abs(p.z - h.z) < h.hz + r;
  function skyvUt() {
    const føtter = pos.y, hode = pos.y + øye();
    for (const h of hindringer) {
      if (føtter >= h.topp - 0.05 || hode <= h.bunn) continue;
      const dx = pos.x - h.x, dz = pos.z - h.z;
      const px = h.hx + RADIUS - Math.abs(dx), pz = h.hz + RADIUS - Math.abs(dz);
      if (px > 0 && pz > 0) { if (px < pz) pos.x += Math.sign(dx) * px; else pos.z += Math.sign(dz) * pz; }
    }
  }
  function bakke() {
    let y = -Infinity, støtte = null;
    for (const h of hindringer) {
      if (overlapper(h, pos, RADIUS * 0.6) && pos.y >= h.topp - 0.35 && h.topp > y) { y = h.topp; støtte = h; }
    }
    if (!valg.ingenGulv && y < 0) { y = 0; støtte = null; }
    return { y, støtte };
  }
  function tak() {
    let y = Infinity;
    const hode = pos.y + øye();
    for (const h of hindringer) if (overlapper(h, pos, RADIUS * 0.6) && h.bunn >= hode - 0.3 && h.bunn < y) y = h.bunn;
    return y;
  }
  // Kan vi reise oss? (ikke hvis det er tak rett over, f.eks. i en krypetunnel)
  const plassÅStå = () => {
    for (const h of hindringer) if (overlapper(h, pos, RADIUS * 0.6) && h.bunn > pos.y + 0.1 && h.bunn < pos.y + HØYDE.står) return false;
    return true;
  };

  // ---------- Input ----------
  motor.lytt(window, 'keydown', (e) => {
    if (taster[e.code] || !s.låst) { taster[e.code] = true; return; }
    taster[e.code] = true;
    if (e.code === 'KeyW') {
      const nå = performance.now();
      if (nå - s.sistW < 300) s.sprint = true;
      s.sistW = nå;
    }
    if (e.code === 'Space') hopp();
    if (e.code === 'Digit1' && s.harVåpen) vapen.settAktiv('våpen');
    if (e.code === 'Digit2') vapen.settAktiv('kniv');
    if (e.code === 'KeyQ' && kanKaste) kast();
  });
  motor.lytt(window, 'keyup', (e) => {
    taster[e.code] = false;
    if (e.code === 'KeyW') s.sprint = false;
  });
  kontroll.addEventListener('lock', () => (s.låst = true));
  kontroll.addEventListener('unlock', () => { s.låst = false; Object.keys(taster).forEach((k) => (taster[k] = false)); s.sprint = false; });
  motor.vedRydd(() => kontroll.dispose());

  function hopp() {
    if (s.iVann) { if (!s.underVann) s.fartY = 6; return; } // hopp opp fra vannflaten
    if (s.påBakken) { s.fartY = HOPP; s.påBakken = false; }
    else if (s.hoppIgjen > 0) { s.fartY = HOPP * 0.9; s.hoppIgjen--; }
  }

  // ---------- Kaste og plukke opp våpen ----------
  function kast() {
    if (!s.harVåpen || kastet) return;
    s.harVåpen = false;
    vapen.settAktiv('kniv');
    const mesh = lagBakkeVåpen();
    kamera.getWorldDirection(fremover);
    mesh.position.copy(kamera.position).addScaledVector(fremover, 0.6);
    scene.add(mesh);
    kastet = { mesh, fart: fremover.clone().multiplyScalar(9).add(new THREE.Vector3(0, 3, 0)), spinn: Math.random() * 10 + 6 };
  }
  function nærKastet() {
    return kastet && Math.hypot(kastet.mesh.position.x - pos.x, kastet.mesh.position.z - pos.z) < 2 && Math.abs(kastet.mesh.position.y - pos.y) < 2.5;
  }
  function plukkOpp() {
    if (!nærKastet()) return false;
    scene.remove(kastet.mesh);
    kastet = null;
    s.harVåpen = true;
    vapen.settAktiv('våpen');
    return true;
  }
  function oppdaterKastet(dt) {
    if (!kastet || !kastet.fart) return;
    const k = kastet;
    k.fart.y -= TYNGDE * dt;
    k.mesh.position.addScaledVector(k.fart, dt);
    k.mesh.rotation.x += k.spinn * dt;
    let gulv = valg.ingenGulv ? -50 : 0.06;
    for (const h of hindringer) if (Math.abs(k.mesh.position.x - h.x) < h.hx && Math.abs(k.mesh.position.z - h.z) < h.hz && k.mesh.position.y >= h.topp - 0.3) gulv = Math.max(gulv, h.topp + 0.06);
    if (k.mesh.position.y <= gulv) { k.mesh.position.y = gulv; k.fart = null; k.mesh.rotation.set(0, k.mesh.rotation.y, 0); }
  }

  // ---------- Oppdatering hver frame ----------
  function oppdater(dt, t, kanBevege = true) {
    // Bevegelige plattformer drar spilleren med seg
    if (s.støtte && (s.støtte.dx || s.støtte.dz)) { pos.x += s.støtte.dx || 0; pos.z += s.støtte.dz || 0; }

    s.iVann = vann.some((v) => overlapper(v, pos, 0) && pos.y < v.topp && pos.y + 0.3 > v.bunn);
    s.underVann = vann.some((v) => overlapper(v, pos, 0) && pos.y + øye() < v.topp - 0.1 && pos.y + øye() > v.bunn);

    const vilKne = kanBevege && s.låst && (taster.ShiftLeft || taster.ShiftRight);
    s.kne = vilKne || (s.kne && !plassÅStå());

    s.beveger = false;
    if (kanBevege && s.låst) {
      const fart = (s.iVann ? FART.svøm : s.kne ? FART.kne : s.sprint && taster.KeyW ? FART.sprint : FART.gå) * dt;
      kamera.getWorldDirection(fremover); fremover.y = 0; fremover.normalize();
      høyre.crossVectors(fremover, kamera.up);
      if (taster.KeyW) { pos.addScaledVector(fremover, fart); s.beveger = true; }
      if (taster.KeyS) { pos.addScaledVector(fremover, -fart); s.beveger = true; }
      if (taster.KeyD) { pos.addScaledVector(høyre, fart); s.beveger = true; }
      if (taster.KeyA) { pos.addScaledVector(høyre, -fart); s.beveger = true; }
    }
    skyvUt();
    if (grenser) {
      pos.x = THREE.MathUtils.clamp(pos.x, grenser.minX, grenser.maxX);
      pos.z = THREE.MathUtils.clamp(pos.z, grenser.minZ, grenser.maxZ);
    }

    // Tyngdekraft, hopp og svømming
    const { y: bakkeY, støtte } = bakke();
    if (s.iVann) {
      s.fartY += (taster.Space && kanBevege ? 6 : -3) * dt;
      s.fartY = Math.max(-2.5, s.underVann ? Math.min(s.fartY, 3) : s.fartY);
    } else s.fartY -= TYNGDE * dt;
    pos.y += s.fartY * dt;
    const takY = tak();
    if (pos.y + øye() > takY) { pos.y = takY - øye(); s.fartY = Math.min(0, s.fartY); }
    if (pos.y <= bakkeY) { pos.y = bakkeY; s.fartY = 0; s.påBakken = true; s.støtte = støtte; s.hoppIgjen = s.dobbelthopp ? 1 : 0; }
    else { s.påBakken = false; s.støtte = null; }

    kamera.position.set(pos.x, pos.y + øye(), pos.z);
    oppdaterKastet(dt);
    vapen.oppdater(dt, t, s.beveger && s.påBakken);
  }

  return {
    pos, kontroll, vapen, tilstand: s,
    get låst() { return s.låst; },
    get aktiv() { return vapen.aktiv; },
    lås: () => kontroll.lock(),
    lås_opp: () => kontroll.unlock(),
    oppdater,
    plukkOpp,
    nærKastet,
    gi(fordel) { if (fordel === 'dobbelthopp') s.dobbelthopp = true; },
    giVåpen(nyeValg) {
      if (nyeValg) vapen.byttModell(nyeValg);
      if (kastet) { scene.remove(kastet.mesh); kastet = null; }
      s.harVåpen = true; vapen.settAktiv('våpen');
    },
    taVåpen() {
      if (kastet) { scene.remove(kastet.mesh); kastet = null; }
      s.harVåpen = false; vapen.settAktiv('kniv');
    },
    teleporter(p, retning = null) {
      pos.copy(p); s.fartY = 0; s.støtte = null;
      kamera.position.set(pos.x, pos.y + øye(), pos.z);
      if (retning !== null) kamera.rotation.set(0, retning, 0, 'YXZ');
    },
    fremover() { const d = new THREE.Vector3(); kamera.getWorldDirection(d); return d; },
  };
}
