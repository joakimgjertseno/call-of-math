import * as THREE from 'three';
import { VÅPEN, VEKT } from '../zombies/vapen.js';
import { STIGE, KNIVTRINN, KNIV, REKKEVIDDE } from './regler.js';
import { ARENA } from './arena.js';

// Bot-hjernen. Hver bot er en vanlig deltaker (samme felt som spillerne) med et ekstra b.ai-objekt.
// Den går mellom punkter i arenaen, ser bare det som ikke er skjult bak dekning, snur seg mot den
// nærmeste fienden, venter litt (reaksjonstid) og skyter med en unøyaktighet som avhenger av vanskelighetsgraden.
// På kniv-trinnet løper den rett mot nærmeste fiende.
// verden = { deltakere, arena, t, skyt(b, retning), stikk(b), øye(d) }
const GÅ = 4.6, R = 0.4, STEG = 0.45;
const tmp = new THREE.Vector3(), retning = new THREE.Vector3();

export function nyAi() {
  return {
    mål: null, reagerTil: 0, mot: null, nesteVei: 0, sjekk: 0, sjekkPos: new THREE.Vector2(),
    side: 1, sideTil: 0, kneTil: 0, salveTil: 0, pauseTil: 0, nesteSkudd: 0, ladesTil: 0, mag: 0, nesteStikk: 0, fy: 0,
  };
}

export function oppdaterBot(b, dt, verden) {
  const { t, arena } = verden, ai = b.ai, nivå = b.botNivå;
  const id = STIGE[b.nivå], v = id === 'kniv' ? null : VÅPEN[id];
  const øye = verden.øye(b);

  // ---------- Hvem ser jeg? ----------
  let mål = null, bestD = Infinity;
  for (const d of verden.deltakere) {
    if (d === b || d.død) continue;
    const dist = Math.hypot(d.pos.x - b.pos.x, d.pos.z - b.pos.z);
    if (dist > 75 || dist >= bestD) continue;
    // Synsfelt 150°, men nære fiender og den som nettopp skjøt meg merkes uansett
    const vinkel = Math.abs(vinkelDiff(Math.atan2(-(d.pos.x - b.pos.x), -(d.pos.z - b.pos.z)), b.yaw));
    if (vinkel > 1.3 && dist > 6 && b.sistSkadetAv !== d.id) continue;
    if (!arena.friSikt(b.pos, d.pos, d.kne ? 0.75 : 1.4)) continue;
    mål = d; bestD = dist;
  }
  if (mål !== ai.mål) { ai.mål = mål; ai.reagerTil = t + nivå.reaksjon * (0.8 + Math.random() * 0.5); }

  // ---------- Hvor skal jeg gå? ----------
  const knivtrinn = b.nivå === KNIVTRINN;
  let ønsket = null; // retning å gå i (x, z), eller null = stå
  let fart = GÅ * nivå.fart * (VEKT[id] || 1.05);
  if (mål && !knivtrinn && bestD < (REKKEVIDDE[id] || 30)) {
    // I kamp: gå sidelengs fram og tilbake, og dukk iblant
    if (t > ai.sideTil) { ai.side = Math.random() < 0.5 ? -1 : 1; ai.sideTil = t + 0.6 + Math.random() * 1.2; }
    const dx = mål.pos.x - b.pos.x, dz = mål.pos.z - b.pos.z, l = Math.hypot(dx, dz) || 1;
    ønsket = { x: (-dz / l) * ai.side, z: (dx / l) * ai.side };
    if (id === 'hagle' && bestD > 8) { ønsket.x += dx / l; ønsket.z += dz / l; } // hagla vil nærmere
    fart *= 0.55;
    if (t > ai.kneTil) { b.kne = Math.random() < nivå.hode; ai.kneTil = t + 1 + Math.random() * 2; } // flinkere bots dukker oftere
  } else {
    b.kne = false;
    // Mot nærmeste fiende (bots «hører» hvor folk er), via punkter med fri vei
    let jakt = mål;
    if (!jakt) { let d2 = Infinity; for (const d of verden.deltakere) { if (d === b || d.død) continue; const q = (d.pos.x - b.pos.x) ** 2 + (d.pos.z - b.pos.z) ** 2; if (q < d2) { d2 = q; jakt = d; } } }
    if (jakt && arena.friSikt(b.pos, jakt.pos, 0.5) && Math.hypot(jakt.pos.x - b.pos.x, jakt.pos.z - b.pos.z) < 25) ai.mot = jakt.pos.clone();
    else if (!ai.mot || t > ai.nesteVei || Math.hypot(ai.mot.x - b.pos.x, ai.mot.z - b.pos.z) < 1) {
      ai.mot = velgPunkt(b, jakt?.pos, arena);
      ai.nesteVei = t + 1.5;
    }
    if (ai.mot) {
      const dx = ai.mot.x - b.pos.x, dz = ai.mot.z - b.pos.z, l = Math.hypot(dx, dz);
      if (l > 0.3) ønsket = { x: dx / l, z: dz / l };
    }
    if (knivtrinn) fart *= 1.15;
  }
  if (b.kne) fart *= 0.5;

  // ---------- Bevegelse og kollisjon ----------
  if (ønsket) { b.pos.x += ønsket.x * fart * dt; b.pos.z += ønsket.z * fart * dt; }
  for (const h of arena.hindringer) {
    if (h.topp <= b.pos.y + STEG || h.bunn >= b.pos.y + 1.6) continue;
    const ex = b.pos.x - h.x, ez = b.pos.z - h.z;
    const px = h.hx + R - Math.abs(ex), pz = h.hz + R - Math.abs(ez);
    if (px > 0 && pz > 0) { if (px < pz) b.pos.x += Math.sign(ex) * px; else b.pos.z += Math.sign(ez) * pz; }
  }
  b.pos.x = THREE.MathUtils.clamp(b.pos.x, -ARENA + 0.8, ARENA - 0.8);
  b.pos.z = THREE.MathUtils.clamp(b.pos.z, -ARENA + 0.8, ARENA - 0.8);
  let bakke = 0;
  for (const h of arena.hindringer) if (Math.abs(b.pos.x - h.x) < h.hx + R * 0.6 && Math.abs(b.pos.z - h.z) < h.hz + R * 0.6 && h.topp <= b.pos.y + STEG && h.topp > bakke) bakke = h.topp;
  if (b.pos.y > bakke) { ai.fy -= 18 * dt; b.pos.y = Math.max(bakke, b.pos.y + ai.fy * dt); } else { b.pos.y = bakke; ai.fy = 0; }
  // Står fast? Velg et nytt punkt.
  if (t > ai.sjekk) {
    if (ønsket && Math.hypot(b.pos.x - ai.sjekkPos.x, b.pos.z - ai.sjekkPos.y) < 0.4) { ai.mot = velgPunkt(b, null, arena); ai.nesteVei = t + 2; }
    ai.sjekk = t + 1; ai.sjekkPos.set(b.pos.x, b.pos.z);
  }
  b.beveger = !!ønsket;

  // ---------- Sikte ----------
  let ønsketYaw = b.yaw, ønsketPitch = 0;
  const sikt = mål ? siktepunkt(b, mål, ai, nivå) : null;
  if (sikt) {
    tmp.copy(sikt).sub(øye);
    ønsketYaw = Math.atan2(-tmp.x, -tmp.z);
    ønsketPitch = Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z));
  } else if (ønsket) ønsketYaw = Math.atan2(-ønsket.x, -ønsket.z);
  const sving = (mål ? 6 : 4) * (0.6 + nivå.fart * 0.6) * dt;
  b.yaw += THREE.MathUtils.clamp(vinkelDiff(ønsketYaw, b.yaw), -sving, sving);
  b.pitch += THREE.MathUtils.clamp(ønsketPitch - b.pitch, -sving, sving);

  // ---------- Kniv ----------
  for (const d of verden.deltakere) {
    if (d === b || d.død || t < ai.nesteStikk) continue;
    if (Math.hypot(d.pos.x - b.pos.x, d.pos.z - b.pos.z) < (knivtrinn ? 1.7 : 1.4) && Math.abs(d.pos.y - b.pos.y) < 1.5) {
      ai.nesteStikk = t + KNIV.tid * (knivtrinn ? 1 : 1.6);
      b.yaw = Math.atan2(-(d.pos.x - b.pos.x), -(d.pos.z - b.pos.z));
      verden.stikk(b, d);
      return;
    }
  }

  // ---------- Skyting ----------
  if (!v) return;
  if (ai.ladesTil) { if (t >= ai.ladesTil) { ai.ladesTil = 0; ai.mag = v.mag; } return; }
  if (!mål || t < ai.reagerTil || bestD > (REKKEVIDDE[id] || 30)) return;
  if (v.eksplosjon && bestD < v.eksplosjon.radius + 0.5) return; // ikke spreng deg selv
  if (Math.abs(vinkelDiff(ønsketYaw, b.yaw)) > 0.12) return; // ikke ferdig snudd
  if (t < ai.pauseTil || t < ai.nesteSkudd) return;
  if (!ai.salveTil) ai.salveTil = t + nivå.salve * (v.auto ? 1 : 0.2) * (0.7 + Math.random() * 0.6);
  if (t > ai.salveTil) { ai.salveTil = 0; ai.pauseTil = t + 0.25 + Math.random() * 0.4; return; }
  ai.nesteSkudd = t + (60 / v.rpm) * (v.auto ? 1.15 : 1.6 + Math.random());
  // Retning: rett mot siktepunktet + bom + våpenets spredning (mer når boten går)
  const spr = (nivå.bom + v.spredning + (b.beveger ? 1.2 : 0)) * Math.PI / 180;
  for (let k = 0; k < (v.hagl || 1); k++) {
    retning.copy(sikt).sub(øye).normalize();
    const r = spr * Math.sqrt(Math.random()) * (v.hagl ? 1.6 : 1), θ = Math.random() * Math.PI * 2;
    retning.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.cos(θ) * r);
    retning.y += Math.sin(θ) * r;
    verden.skyt(b, retning.normalize(), v, k === 0);
  }
  if (--ai.mag <= 0) ai.ladesTil = t + v.ladetid;
}

// Hode eller bryst, valgt på nytt hver gang målet byttes
function siktepunkt(b, mål, ai, nivå) {
  if (ai.siktMål !== mål) { ai.siktMål = mål; ai.hode = Math.random() < nivå.hode; }
  const høyde = ai.hode ? (mål.kne ? 1.15 : 1.62) : (mål.kne ? 0.75 : 1.15);
  return tmp.set(mål.pos.x, mål.pos.y + høyde, mål.pos.z).clone();
}

// Et punkt innen 12 m med fri vei, helst nærmere målet
function velgPunkt(b, mot, arena) {
  let best = null, bestV = Infinity;
  for (const p of arena.punkter) {
    const d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z);
    if (d < 2 || d > 12) continue;
    if (!arena.friSikt(b.pos, p, 0.5)) continue;
    const verdi = (mot ? Math.hypot(p.x - mot.x, p.z - mot.z) : 0) + Math.random() * 8;
    if (verdi < bestV) { bestV = verdi; best = p; }
  }
  return best ? best.clone() : arena.punkter[Math.floor(Math.random() * arena.punkter.length)].clone();
}

export function vinkelDiff(a, b) { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); }
