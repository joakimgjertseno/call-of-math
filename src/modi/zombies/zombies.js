import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagGnister } from '../../grafikk/effekter.js';
import { lagreProfil } from '../../profil/profil.js';
import { byggKart, soneVed, prisForSone, SONER, SONE, HALV } from './kart.js';
import { lagDøgn } from './dognrytme.js';
import { lagSoldat, reisSoldat, animerSoldat, blinkSoldat, animerDød, BOSSER } from './soldat.js';
import { lagHud } from './hud.js';
import { VÅPEN, VEKT } from './vapen.js';
import { lagModell, PLASS } from './modeller.js';
import { lagHelikopter } from './helikopter.js';

// Zombies i Vietnam. Du starter med pistol og kniv og tjener penger på drap.
// Penger brukes på våpen som henger på veggene, ammo, UAV/helikopter (radio og nødbluss) og nye soner.
// Bølgene er uendelige. Hver 10. bølge kommer en boss som gir ekstra penger og en fordel.
const PENGER_DRAP = 20, PENGER_HODESKUDD = 40; // hodeskudd-drap gir 40 totalt
const AMMO_PRIS = 250, UAV_PRIS = 100, HELI_PRIS = 500, UAV_TID = 30, HELI_TID = 30;
const XP_DRAP = 10, XP_BØLGE = 25;
const MAKS_LEVENDE = 24;
const KNIV = { rekkevidde: 2.1, lett: { skade: 45, tid: 0.45 }, tung: { skade: 95, tid: 0.85 } };
const HELSE_IGJEN = { vent: 5, perSek: 10 }; // helsa kommer tilbake 5 s etter siste skade

const antallFor = (n) => Math.min(6 + 3 * n, 60);
const fartFor = (n) => Math.min(1.3 + 0.1 * (n - 1), 4.2);
const hpFor = (n) => 100 * (1 + 0.12 * (n - 1));
const erBoss = (n) => n % 10 === 0;
// Fordeler fra bossene, i rekkefølge (etter det: bare penger)
const BELØNNINGER = [
  { id: 'dobbelthopp', navn: 'Dobbelthopp' },
  { id: 'lading', navn: 'Rask lading' },
  { id: 'helse', navn: '150 helse' },
  { id: 'fart', navn: 'Rask løping' },
];

export const zombiesModus = {
  id: 'zombies',
  navn: 'Zombies',
  beskrivelse: 'Vietnam-jungelen. Tjen penger, kjøp våpen på veggene og lås opp kartet.',
  start,
  harTest: true, // Test-knapp i menyen
  testTekst: 'Uendelig penger og ammo, fly med dobbelthopp.',
};

function start(rot, { profil, vedSlutt, test = false }) {
  // ---------- Oppsett ----------
  const motor = lagMotor(rot, { eksponering: 1.0, glød: [0.15, 0.3, 1.0], fov: 74 });
  const { scene, kamera } = motor;
  kamera.rotation.order = 'YXZ';
  const kart = byggKart(scene);
  const døgn = lagDøgn(scene, kamera, motor.renderer);
  motor.vedRydd(() => døgn.rydd());
  const gnister = lagGnister(scene);
  const jord = lagGnister(scene);
  const spiller = lagSpiller(motor, {
    start: new THREE.Vector3(0, 0, 10),
    omgivelser: () => ({ hindringer: kart.hindringer, vann: [], stiger: kart.stiger }),
    grenser: { minX: -HALV + 0.5, maxX: HALV - 0.5, minZ: -HALV + 0.5, maxZ: HALV - 0.5 },
    våpenValg: { lag: () => lagModell('pistol'), plass: PLASS.pistol },
    egneVåpentaster: true, kanKaste: false, kanFly: test,
  });
  const vapen = spiller.vapen;
  const hud = lagHud(rot, { test });
  const heli = lagHelikopter(scene);

  // ---------- Tilstand ----------
  const s = {
    hp: 100, maksHp: 100, sistSkadet: -99, penger: 0, tjent: 0, bølge: 0, drap: 0, hodeskudd: 0, xp: 0,
    zombier: [], døende: [], igjenÅSpawne: 0, nesteSpawn: 0, pauseTil: 0, fart: 1.3, over: false,
    slot: 'pistol', primær: null, ammo: { pistol: { mag: VÅPEN.pistol.mag, reserve: VÅPEN.pistol.reserve } },
    nesteSkudd: 0, nesteStikk: 0, holder: false, spray: 0, sistSkudd: -9, ladesTil: 0, kikkert: false,
    punch: new THREE.Vector2(), // hvor mye rekylen har dratt kameraet (grader)
    uavTil: 0, heliTil: 0, fordeler: [], ladeFaktor: 1, fartBonus: 1, sone: '0,0', kjøpteSoner: 0, bossNr: 0,
  };
  let t = 0;
  if (test) s.penger = 999999; // testmodus: kjøp alt (betal() trekker ingenting)
  if (location.search.includes('debug')) {
    window.__com = {
      s, kamera, spiller, kart, døgn, heli, spawn: (boss) => spawn(boss ? BOSSER[0] : null), gi: (p) => gi(p), tid: () => t,
      giVåpen: (id) => { s.primær = id; s.ammo[id] = { mag: VÅPEN[id].mag, reserve: VÅPEN[id].reserve }; s.slot = ''; velg('primær'); },
    };
  }

  // ---------- Våpen og bytte ----------
  const aktivId = () => (s.slot === 'kniv' ? null : s.slot === 'pistol' ? 'pistol' : s.primær);
  function velg(slot) {
    if (s.over || (slot === 'primær' && !s.primær) || slot === s.slot) return;
    s.slot = slot;
    s.ladesTil = 0; vapen.lad(false);
    sikt(false);
    s.spray = 0;
    if (slot === 'kniv') vapen.settAktiv('kniv');
    else {
      const id = aktivId();
      vapen.byttModell({ lag: () => lagModell(VÅPEN[id].modell), plass: PLASS[id] });
      vapen.settAktiv('våpen');
      s.nesteSkudd = t + 0.35; // tar fram våpenet
    }
  }
  const slots = () => ['primær', 'pistol', 'kniv'].filter((x) => x !== 'primær' || s.primær);
  function sikt(på) {
    if (på === s.kikkert) return;
    s.kikkert = på;
    kamera.fov = på ? 22 : 74;
    kamera.updateProjectionMatrix();
    vapen.vis(!på);
    spiller.kontroll.pointerSpeed = på ? 0.35 : 1;
    hud.kikkert(på);
  }

  // Unøyaktighet (grader) akkurat nå: mer når du går, mye mer i lufta, mindre på kne
  function spredning(v) {
    const st = spiller.tilstand;
    const fart = st.fart.length();
    let g = v.spredning;
    g += (fart / 4.6) * (v.id === 'pistol' ? 1.2 : v.id === 'mp' ? 1.4 : 3.2);
    if (!st.påBakken) g += 5;
    if (st.kne) g *= 0.65;
    if (v.kikkert && !s.kikkert) g += 4;
    return g;
  }

  // ---------- Skyting ----------
  const ray = new THREE.Raycaster();
  ray.far = 220;
  const retning = new THREE.Vector3(), munning = new THREE.Vector3();
  const grad = Math.PI / 180;
  function skyt() {
    const id = aktivId();
    if (!id || s.over || !spiller.låst || t < s.nesteSkudd || s.ladesTil) return;
    const v = VÅPEN[id], a = s.ammo[id];
    if (a.mag <= 0) {
      s.holder = false;
      if (a.reserve > 0) lad(); else hud.melding('TOMT FOR AMMO', 'Kjøp ammo ved en ammostasjon eller på veggen', 1.5);
      return;
    }
    if (!test) a.mag--; // testmodus: uendelig ammo
    const intervall = 60 / v.rpm;
    s.nesteSkudd = t + intervall;
    if (t - s.sistSkudd > Math.max(0.3, intervall * 1.8)) s.spray = 0; // slapp avtrekkeren: mønsteret starter på nytt
    const [mx, my] = v.rekyl[Math.min(s.spray, v.rekyl.length - 1)];
    s.spray++; s.sistSkudd = t;
    const spr = spredning(v);
    kamera.localToWorld(munning.set(0.18, -0.16, -0.7));
    for (let k = 0; k < (v.hagl || 1); k++) {
      // Kula går dit mønsteret sier, minus det kameraet allerede er dratt opp, pluss tilfeldig spredning
      const r = spr * Math.sqrt(Math.random()), θ = Math.random() * Math.PI * 2;
      const ox = mx - s.punch.x + Math.cos(θ) * r, oy = my - s.punch.y + Math.sin(θ) * r;
      retning.set(Math.tan(ox * grad), Math.tan(oy * grad), -1).normalize().applyQuaternion(kamera.quaternion);
      kule(v, retning);
    }
    // Kameraet dras ca. halvparten av mønsteret (resten må du trekke ned selv)
    s.punch.set(mx * 0.45, my * 0.45);
    vapen.skyt(v.hagl ? 2 : v.kikkert ? 2.5 : 1);
    if (!v.auto) s.holder = false;
    if (a.mag <= 0 && a.reserve > 0) lad();
  }
  function kule(v, dir) {
    ray.set(kamera.position, dir);
    const vegg = ray.intersectObjects(kart.treffbare, false)[0];
    const veggAvstand = vegg ? vegg.distance : Infinity;
    const treff = ray.intersectObjects(s.zombier, true);
    let igjen = v.gjennomskudd || 1, slutt = null;
    const truffet = new Set();
    for (const h of treff) {
      if (h.distance > veggAvstand) break;
      const z = zombieFor(h.object);
      if (!z || truffet.has(z)) continue;
      truffet.add(z);
      const hode = erHode(h.object, z);
      const fall = h.distance > 40 && !v.kikkert ? 0.8 : 1; // litt svakere på lang avstand
      skad(z, v.skade * (hode ? v.hode : 1) * fall, hode);
      gnister.utløs(h.point, 0x8a1a10);
      if (--igjen <= 0) { slutt = h.point; break; }
    }
    if (!slutt) {
      if (vegg) { slutt = vegg.point; gnister.utløs(vegg.point, 0xd8c49a); }
      else slutt = ray.ray.at(120, new THREE.Vector3());
    }
    spor(munning, slutt);
  }
  const zombieFor = (o) => { while (o && !s.zombier.includes(o)) o = o.parent; return o; };
  const erHode = (o, z) => { while (o && o !== z) { if (o === z.userData.hode) return true; o = o.parent; } return false; };

  // Lysspor fra munningen
  const spormat = new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.85 });
  const spor_ = [];
  function spor(fra, til, farge = null) {
    const g = new THREE.BufferGeometry().setFromPoints([fra.clone(), til.clone()]);
    const l = new THREE.Line(g, farge ? new THREE.LineBasicMaterial({ color: farge, transparent: true }) : spormat);
    scene.add(l);
    spor_.push({ l, til: t + 0.05 });
  }

  function lad() {
    const id = aktivId();
    if (!id || s.ladesTil) return;
    const v = VÅPEN[id], a = s.ammo[id];
    if (a.mag >= v.mag || a.reserve <= 0) return;
    sikt(false);
    s.ladesTil = t + v.ladetid * s.ladeFaktor;
    vapen.lad(true);
  }
  function ferdigLadet() {
    const id = aktivId();
    s.ladesTil = 0; vapen.lad(false);
    if (!id) return;
    const v = VÅPEN[id], a = s.ammo[id];
    const flytt = Math.min(v.mag - a.mag, a.reserve);
    a.mag += flytt; a.reserve -= flytt;
  }

  // ---------- Kniv ----------
  function stikk(tung) {
    if (s.over || !spiller.låst || t < s.nesteStikk) return;
    const k = tung ? KNIV.tung : KNIV.lett;
    s.nesteStikk = t + k.tid;
    vapen.stikk();
    const dir = spiller.fremover(); dir.y = 0; dir.normalize();
    let best = null, bestD = KNIV.rekkevidde;
    for (const z of s.zombier) {
      const dx = z.position.x - kamera.position.x, dz = z.position.z - kamera.position.z;
      const d = Math.hypot(dx, dz) - (z.userData.boss ? 0.6 : 0);
      if (d < bestD && (dx * dir.x + dz * dir.z) / (Math.hypot(dx, dz) || 1) > 0.55 && Math.abs(z.userData.y - spiller.pos.y) < 1.8) { best = z; bestD = d; }
    }
    if (best) {
      skad(best, k.skade, false);
      gnister.utløs(best.position.clone().setY(best.userData.y + 1.2 * best.scale.y), 0x8a1a10);
    }
  }

  // ---------- Penger, skade og drap ----------
  function gi(beløp) { s.penger += beløp; if (beløp > 0) s.tjent += beløp; hud.penger(beløp); }
  // XP teller ikke i testmodus
  function xp(mengde) { s.xp += mengde; if (!test) profil.xp += mengde; }
  function betal(pris) {
    if (test) return true; // testmodus: alt er gratis
    if (s.penger < pris) { hud.melding('IKKE NOK PENGER', `Du trenger $${pris - s.penger} til`, 1.2); return false; }
    gi(-pris);
    return true;
  }
  function skad(z, mengde, hode) {
    if (!s.zombier.includes(z)) return;
    z.userData.hp -= mengde;
    blinkSoldat(z);
    hud.treff(hode);
    if (z.userData.hp <= 0) drep(z, hode);
  }
  function drep(z, hode) {
    s.zombier = s.zombier.filter((q) => q !== z);
    s.døende.push(z);
    s.drap++;
    if (hode) s.hodeskudd++;
    xp(XP_DRAP);
    const våpen = aktivId() ? VÅPEN[aktivId()].navn : 'Kniv';
    if (z.userData.boss) bossDrept(z);
    else { gi(hode ? PENGER_HODESKUDD : PENGER_DRAP); hud.drap(`${våpen} ▸ Zombie`, hode); }
  }
  function bossDrept(z) {
    const nr = z.userData.bossNr;
    const b = BELØNNINGER[nr - 1];
    gi(500 * nr);
    hud.drap(`${BOSSER[(nr - 1) % BOSSER.length].navn} er nedkjempet`, false);
    if (b) {
      s.fordeler.push(b.navn);
      if (b.id === 'dobbelthopp') spiller.gi('dobbelthopp');
      if (b.id === 'lading') s.ladeFaktor = 0.7;
      if (b.id === 'helse') { s.maksHp = 150; s.hp = 150; }
      if (b.id === 'fart') s.fartBonus = 1.12;
      hud.melding('BOSSEN ER DREPT', `+$${500 * nr} og ny fordel: ${b.navn}`, 4);
    } else hud.melding('BOSSEN ER DREPT', `+$${500 * nr}`, 3);
  }

  // ---------- Bølger og spawning ----------
  function nyBølge() {
    if (s.bølge > 0) xp(XP_BØLGE);
    s.bølge++;
    s.igjenÅSpawne = antallFor(s.bølge);
    s.nesteSpawn = t + 1.5;
    s.fart = fartFor(s.bølge);
    if (erBoss(s.bølge)) {
      s.bossNr = s.bølge / 10;
      const b = BOSSER[(s.bossNr - 1) % BOSSER.length];
      hud.melding(`BOSS: ${b.navn.toUpperCase()}`, `Bølge ${s.bølge} – drep den for penger og en fordel`, 4);
      spawn(b);
    } else hud.melding(`BØLGE ${s.bølge}`, døgn.erNatt ? 'Natta gjør dem raskere' : '', 3);
  }

  function spawnPunkt() {
    const sp = spiller.pos;
    for (let forsøk = 0; forsøk < 40; forsøk++) {
      let x, z, fraKanten = false;
      if (Math.random() < 0.6) { // opp av bakken et stykke unna deg
        const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 18;
        x = sp.x + Math.cos(a) * r; z = sp.z + Math.sin(a) * r;
      } else { // ut av jungelen i kanten av kartet
        const kant = [...kart.åpne].map((id) => id.split(',').map(Number)).filter(([i, j]) => Math.abs(i) === 1 || Math.abs(j) === 1);
        if (!kant.length) continue;
        const [i, j] = kant[Math.floor(Math.random() * kant.length)];
        const u = (Math.random() - 0.5) * (SONE - 6);
        const valg = [];
        if (i !== 0) valg.push([i * (HALV - 1.5), j * SONE + u]);
        if (j !== 0) valg.push([i * SONE + u, j * (HALV - 1.5)]);
        [x, z] = valg[Math.floor(Math.random() * valg.length)];
        fraKanten = true;
      }
      if (kart.ledigPunkt(x, z) && Math.hypot(x - sp.x, z - sp.z) > 10) return { x, z, fraKanten };
    }
    return null;
  }
  function spawn(boss = null) {
    const p = spawnPunkt();
    if (!p) return false;
    const z = lagSoldat(boss);
    z.position.set(p.x, 0, p.z);
    const u = z.userData;
    const hp = boss ? hpFor(s.bølge) * 25 * (1 + 0.5 * (s.bossNr - 1)) : hpFor(s.bølge);
    Object.assign(u, { hp, maxHp: hp, boss: !!boss, bossNr: s.bossNr, fartMod: boss ? 0.85 + 0.05 * s.bossNr : 0.9 + Math.random() * 0.2, sjekk: t + 1, sjekkPos: new THREE.Vector2(p.x, p.z), omvei: 0, side: 1 });
    if (p.fraKanten) reisSoldat(z, 99); // fra kanten går de rett inn
    scene.add(z);
    s.zombier.push(z);
    return true;
  }

  // ---------- Zombienes bevegelse ----------
  // Lave ting (≤1,3 m) går de rett opp på. Står du høyere, klatrer de etter deg.
  // Står du på et tårn, går de til stigen først.
  function bakkeUnder(x, z, y) {
    let b = 0;
    for (const h of kart.hindringer) if (Math.abs(x - h.x) < h.hx && Math.abs(z - h.z) < h.hz && h.topp <= y + 0.1 && h.topp > b) b = h.topp;
    return b;
  }
  function flyttZombie(z, dt) {
    const u = z.userData, p = z.position, sp = spiller.pos;
    const r = 0.35 * z.scale.x;
    let klatrer = false;
    // Mål: spilleren, eller stigen opp til der spilleren står
    let mx = sp.x, mz = sp.z;
    const støtte = spiller.tilstand.støtte;
    if (støtte?.adkomst && sp.y - u.y > 1.5) { mx = støtte.adkomst.x; mz = støtte.adkomst.z; }
    let dx = mx - p.x, dz = mz - p.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    if (u.omvei > t) { const ox = dx; dx = -dz * u.side * 0.8 + dx * 0.6; dz = ox * u.side * 0.8 + dz * 0.6; }
    const fart = s.fart * u.fartMod * (døgn.erNatt ? 1.15 : 1);
    if (d > 0.4) { p.x += dx * fart * dt; p.z += dz * fart * dt; }

    const over = sp.y - u.y > 1.0;
    for (const h of kart.hindringer) {
      if (h.bunn >= u.y + 1.7 || h.topp <= u.y + 0.05) continue;
      const ex = p.x - h.x, ez = p.z - h.z;
      const px = h.hx + r - Math.abs(ex), pz = h.hz + r - Math.abs(ez);
      if (px <= 0 || pz <= 0) continue;
      if (h.topp <= u.y + 1.3) { u.y = h.topp; u.vy = 0; continue; } // går opp på
      if (over && h.topp <= sp.y + 0.3 && h.topp - u.y <= 4.5) { u.y = Math.min(h.topp, u.y + 2.2 * dt); klatrer = true; }
      if (px < pz) p.x += Math.sign(ex) * px; else p.z += Math.sign(ez) * pz;
    }
    // Stiger
    for (const st of kart.stiger) {
      if (Math.abs(p.x - st.x) < st.hx + 0.5 && Math.abs(p.z - st.z) < st.hz + 0.5 && over && u.y < st.topp) { u.y = Math.min(st.topp, u.y + 2.2 * dt); klatrer = true; }
    }
    // Tyngdekraft
    const b = bakkeUnder(p.x, p.z, u.y);
    if (!klatrer && u.y > b) { u.vy -= 18 * dt; u.y = Math.max(b, u.y + u.vy * dt); } else u.vy = 0;
    if (u.y < b) u.y = b;
    p.x = THREE.MathUtils.clamp(p.x, -HALV + 0.5, HALV - 0.5);
    p.z = THREE.MathUtils.clamp(p.z, -HALV + 0.5, HALV - 0.5);
    p.y = u.y;
    z.rotation.y = Math.atan2(dx, dz);
    // Står den fast? Gå litt til siden en stund.
    if (t > u.sjekk) {
      const flyttet = Math.hypot(p.x - u.sjekkPos.x, p.z - u.sjekkPos.y);
      if (flyttet < fart * 0.3 && !klatrer && d > 2) { u.omvei = t + 1.5; u.side = Math.random() < 0.5 ? -1 : 1; }
      u.sjekk = t + 1; u.sjekkPos.set(p.x, p.z);
    }
    return fart;
  }

  // ---------- Kjøp (E) ----------
  // Finner det nærmeste du kan kjøpe/bruke, med tekst til HUD-en
  function kjøpHer() {
    const sp = spiller.pos;
    const nær = (q, r) => Math.hypot(q.x - sp.x, q.z - sp.z) < r;
    for (const v of kart.veggKjøp) {
      if (!nær(v.pos, 2.4) || Math.abs(sp.y + 1.5 - v.pos.y) > 2.2) continue;
      const w = VÅPEN[v.id];
      if (s.primær === v.id) {
        const pris = Math.round(w.pris / 2);
        return { tekst: `E – Ammo til ${w.navn}`, pris, gjør: () => { s.ammo[v.id] = { mag: w.mag, reserve: w.reserve }; hud.melding('AMMO', `${w.navn} er fylt opp`, 1.2); } };
      }
      return {
        tekst: `E – Kjøp ${w.navn}`, pris: w.pris, under: s.primær ? `Bytter ut ${VÅPEN[s.primær].navn}` : '',
        gjør: () => { s.primær = v.id; s.ammo[v.id] = { mag: w.mag, reserve: w.reserve }; s.slot = ''; velg('primær'); },
      };
    }
    for (const a of kart.ammo) if (nær(a, 2.6)) return {
      tekst: 'E – Fyll all ammo', pris: AMMO_PRIS,
      gjør: () => { for (const id of Object.keys(s.ammo)) s.ammo[id] = { mag: VÅPEN[id].mag, reserve: VÅPEN[id].reserve }; hud.melding('AMMO', 'Alle våpen er fylt opp', 1.2); },
    };
    if (kart.radio && nær(kart.radio, 2.6)) return {
      tekst: 'E – Bestill UAV (30 s)', pris: UAV_PRIS, under: 'Alle zombier vises på radaren',
      gjør: () => { s.uavTil = Math.max(s.uavTil, t) + UAV_TID; hud.melding('UAV I LUFTA', 'Alle zombier vises på radaren', 2); },
    };
    if (kart.signal && nær(kart.signal, 2.6)) {
      if (s.heliTil > t) return { tekst: 'Helikopteret er allerede i lufta', pris: 0, gjør: null };
      return {
        tekst: 'E – Tilkall helikopter (30 s)', pris: HELI_PRIS, under: 'Sirkler over deg og skyter zombiene',
        gjør: () => { s.heliTil = t + HELI_TID; heli.start(spiller.pos); hud.melding('HELIKOPTER PÅ VEI', 'Dørskytteren tar dem ovenfra', 2); },
      };
    }
    const sp_ = kart.sperringVed(sp);
    if (sp_) {
      const pris = prisForSone(s.kjøpteSoner);
      return {
        tekst: `E – Åpne ${SONER[sp_.sone].navn}`, pris,
        gjør: () => { s.kjøpteSoner++; kart.åpneSone(sp_.sone, prisForSone(s.kjøpteSoner)); hud.melding(SONER[sp_.sone].navn.toUpperCase(), 'Nytt område er åpnet', 2.5); },
      };
    }
    return null;
  }
  kart.oppdaterSkilt(prisForSone(0));

  // ---------- Input ----------
  const pause = lagPause(motor, spiller, { vis: (på) => hud.pause(på), erOver: () => s.over });
  motor.lytt(window, 'keydown', (e) => {
    if (pause.på || e.repeat || !spiller.låst) return;
    if (e.code === 'KeyR') lad();
    if (e.code === 'Digit1') velg('primær');
    if (e.code === 'Digit2') velg('pistol');
    if (e.code === 'Digit3') velg('kniv');
    if (e.code === 'KeyF' || e.code === 'KeyV') stikk(true);
    if (e.code === 'KeyE') {
      const k = kjøpHer();
      if (k?.gjør && betal(k.pris)) k.gjør();
    }
  });
  motor.lytt(window, 'wheel', (e) => {
    if (pause.på || !spiller.låst) return;
    const l = slots(), i = l.indexOf(s.slot);
    velg(l[(i + (e.deltaY > 0 ? 1 : l.length - 1)) % l.length]);
  });
  motor.lytt(window, 'mousedown', (e) => {
    if (!spiller.låst) return;
    if (e.button === 2) { const id = aktivId(); return id && VÅPEN[id].kikkert && !s.ladesTil ? sikt(!s.kikkert) : stikk(true); }
    if (e.button !== 0) return;
    if (s.slot === 'kniv') return stikk(false);
    s.holder = true; skyt();
  });
  motor.lytt(window, 'mouseup', (e) => { if (e.button === 0) s.holder = false; });
  hud.pauseKnapp(() => pause.sett(false), slutt);

  // ---------- Løkke ----------
  let sistPunch = new THREE.Vector2();
  motor.start((dt) => {
    if (pause.på || s.over) return;
    t += dt;
    const id = aktivId();
    const sp = spiller.pos;
    spiller.tilstand.fartFaktor = (VEKT[id] || 1.05) * kart.fartFaktor(sp) * s.fartBonus * (s.kikkert ? 0.5 : 1);
    spiller.oppdater(dt, t);
    s.sone = soneVed(sp.x, sp.z);
    if (s.ladesTil && t >= s.ladesTil) ferdigLadet();
    if (s.holder && id && VÅPEN[id].auto) skyt();

    // Rekylen slipper taket når du ikke skyter, og kameraet glir tilbake
    if (id && t - s.sistSkudd > Math.max(0.12, 60 / VÅPEN[id].rpm * 1.5)) s.punch.multiplyScalar(Math.max(0, 1 - dt * 7));
    const dx = s.punch.x - sistPunch.x, dy = s.punch.y - sistPunch.y;
    kamera.rotation.x = THREE.MathUtils.clamp(kamera.rotation.x + dy * grad, -1.55, 1.55);
    kamera.rotation.y -= dx * grad;
    sistPunch.copy(s.punch);

    // Helse kommer sakte tilbake
    if (t - s.sistSkadet > HELSE_IGJEN.vent) s.hp = Math.min(s.maksHp, s.hp + HELSE_IGJEN.perSek * dt);

    // Bølger
    if (s.bølge === 0 && t > 3) nyBølge();
    if (s.igjenÅSpawne > 0 && t >= s.nesteSpawn && s.zombier.length < MAKS_LEVENDE) {
      if (spawn()) s.igjenÅSpawne--;
      s.nesteSpawn = t + Math.max(0.5, 2.4 - s.bølge * 0.08);
    }
    if (s.bølge > 0 && s.igjenÅSpawne === 0 && s.zombier.length === 0 && !s.pauseTil) {
      s.pauseTil = t + 8;
      hud.melding(`BØLGE ${s.bølge} RYDDET`, 'Neste bølge om 8 sekunder', 3);
    }
    if (s.pauseTil && t >= s.pauseTil) { s.pauseTil = 0; nyBølge(); }

    // Zombiene
    for (const z of s.zombier) {
      const u = z.userData;
      if (u.reis < 1) {
        reisSoldat(z, dt);
        if (Math.random() < dt * 6) jord.utløs(new THREE.Vector3(z.position.x, 0.1, z.position.z), 0x5a4630);
        continue;
      }
      const fart = flyttZombie(z, dt);
      const avstand = Math.hypot(sp.x - z.position.x, sp.z - z.position.z);
      if (avstand < (u.boss ? 1.9 : 1.15) && Math.abs(sp.y - u.y) < 1.7) {
        s.hp -= (u.boss ? 35 : 14) * dt;
        s.sistSkadet = t;
        hud.skadet();
      }
      animerSoldat(z, t, dt, fart / 2);
    }
    // Zombier skyver hverandre litt fra hverandre
    for (let i = 0; i < s.zombier.length; i++) for (let j = i + 1; j < s.zombier.length; j++) {
      const a = s.zombier[i].position, b = s.zombier[j].position;
      const ddx = a.x - b.x, ddz = a.z - b.z, d = Math.hypot(ddx, ddz);
      if (d < 0.8 && d > 0.001) { const k = (0.8 - d) / 2 / d; a.x += ddx * k; a.z += ddz * k; b.x -= ddx * k; b.z -= ddz * k; }
    }
    for (let i = s.døende.length - 1; i >= 0; i--) if (animerDød(s.døende[i], dt)) { scene.remove(s.døende[i]); s.døende.splice(i, 1); }
    if (s.hp <= 0) return slutt();

    // Helikopteret
    if (s.heliTil > t || heli.aktiv) {
      heli.oppdater(dt, t, sp, s.heliTil > t, s.zombier, (z, fra) => {
        const mål = z.position.clone().setY(z.userData.y + 1.2 * z.scale.y);
        spor(fra, mål, 0xfff0b0);
        skad(z, 45, false);
      });
    }

    for (let i = spor_.length - 1; i >= 0; i--) if (t > spor_[i].til) { scene.remove(spor_[i].l); spor_[i].l.geometry.dispose(); spor_.splice(i, 1); }
    gnister.oppdater(dt); jord.oppdater(dt);
    døgn.oppdater(dt, sp);
    kart.oppdater(t);

    const k = kjøpHer();
    hud.kjøp(k && (k.pris ? `${k.tekst}  <b>$${k.pris}</b>` : k.tekst) + (k?.under ? `<small>${k.under}</small>` : ''), !k || s.penger >= k.pris);
    const w = id ? VÅPEN[id] : null;
    hud.oppdater({
      s, kamera, kart, døgn, zombier: s.zombier,
      våpen: w && { navn: w.navn, mag: s.ammo[id].mag, reserve: s.ammo[id].reserve, maks: w.mag },
      slots: [
        { tast: 1, navn: s.primær ? VÅPEN[s.primær].navn : 'Tomt', aktiv: s.slot === 'primær', tom: !s.primær },
        { tast: 2, navn: 'Pistol', aktiv: s.slot === 'pistol' },
        { tast: 3, navn: 'Kniv', aktiv: s.slot === 'kniv' },
      ],
      spredning: w ? spredning(w) + Math.hypot(s.punch.x, s.punch.y) * 0.3 : 1,
      uav: s.uavTil > t ? s.uavTil - t : 0,
      heli: s.heliTil > t ? { igjen: s.heliTil - t, pos: heli.posisjon } : null,
    });
  });
  spiller.lås();

  // ---------- Slutt ----------
  function slutt() {
    if (s.over) return;
    s.over = true;
    sikt(false);
    if (!test) profil.beste = Math.max(profil.beste || 0, s.bølge);
    if (!test) lagreProfil(profil); // testrunder gir ingen rekorder
    spiller.lås_opp();
    hud.pause(false);
    hud.slutt(s, () => { motor.rydd(); vedSlutt(); });
  }
}
