import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagGnister } from '../../grafikk/effekter.js';
import { lagreProfil } from '../../profil/profil.js';
import { byggKart, soneVed, prisForSone, SONER, SONE, HALV } from './kart.js';
import { lagDøgn } from './dognrytme.js';
import { lagSoldat, reisSoldat, animerSoldat, blinkSoldat, animerDød, BOSSER, TEMPELBOSS } from './soldat.js';
import { lagHud } from './hud.js';
import { VÅPEN, VEKT, sprengSkade, FORSTERK, forsterket } from './vapen.js';
import { lagModell, PLASS, lagSkjold } from './modeller.js';
import { lagHelikopter } from './helikopter.js';
import { lagMedspiller } from './medspiller.js';
import { settReis } from './soldat.js';
import { SIKTE } from '../../spill/sikte.js';
import { lagKiste, KISTE } from './kiste.js';
import { byggKrypt } from './krypt.js';
import { byggAutomater } from './automater.js';

// Zombies i Vietnam. Du starter med pistol og kniv og tjener penger på drap.
// Penger brukes på våpen som henger på veggene, ammo, UAV/helikopter (radio og nødbluss) og nye soner.
// Bølgene er uendelige. Hver 10. bølge kommer en boss som gir ekstra penger og en fordel.
// Du bærer opptil 3 våpen (1–3). Kista gir tilfeldige våpen. I krypta under Tempelet venter
// Tempelvokteren (krever 100 drap), som gir skjoldet (4). Fordelsautomater står ved de første dørene.
const PENGER_DRAP = 20, PENGER_HODESKUDD = 40; // hodeskudd-drap gir 40 totalt
const AMMO_PRIS = 250, UAV_PRIS = 100, HELI_PRIS = 500, UAV_TID = 30, HELI_TID = 30;
const XP_DRAP = 10, XP_BØLGE = 25;
const MAKS_LEVENDE = 24;
const KNIV = { rekkevidde: 2.1, lett: { skade: 45, tid: 0.45 }, tung: { skade: 95, tid: 0.85 } };
const HELSE_IGJEN = { vent: 5, perSek: 10 }; // helsa kommer tilbake 5 s etter siste skade
const BOWIE = { pris: 1500, skala: 1.5, kutt: 4 }; // ett stikk dreper til bølge 30, to stikk til bølge 50, så tre. 4 stikk kutter et hull i et gjerde
const SKJOLD = { slag: 80, tid: 0.6, dytt: 1.5 }; // slag med skjoldet: skade, tid mellom slag, hvor langt de dyttes
const TEMPEL = { krav: 100, småHvert: 3, maksSmå: 6, pause: 30 }; // drap som trengs, små zombier i krypta, pause etter seieren
const OPPDRAG = { fraBølge: 25, drap: 30 }; // fra bølge 25: drep 30 i en tilfeldig sone (hver) → forsterkningsmaskinen i krypta
const REVIVE = { tid: 3, blør: 60, avstand: 1.8 }; // co-op: hold E i 3 s ved medspilleren; etter 60 s mister den alt
const NÆRMERE = { avstand: 40, min: 12, maks: 25 }; // når alt er åpent: zombier lenger unna enn 40 m kommer opp igjen 12–25 m unna

const antallFor = (n) => Math.min(6 + 3 * n, 60);
const fartFor = (n) => Math.min(1.3 + 0.1 * (n - 1), 4.2);
const hpFor = (n) => Math.min(1000, 100 + 900 * (n - 1) / 49); // 100 på bølge 1, stopper på 1000 fra bølge 50
const erBoss = (n) => n % 10 === 0;
// Fordeler fra bossene, i rekkefølge (etter det: bare penger)
const BELØNNINGER = [
  { id: 'dobbelthopp', navn: 'Dobbelthopp' },
  { id: 'lading', navn: 'Rask lading' },
  { id: 'helse', navn: '+50 helse' },
  { id: 'fart', navn: 'Rask løping' },
];

export const zombiesModus = {
  id: 'zombies',
  navn: 'Zombies',
  beskrivelse: 'Vietnam-jungelen. Tjen penger, kjøp våpen på veggene og lås opp kartet.',
  start,
  harTest: true, // Test-knapp i menyen
  testTekst: 'Uendelig penger og ammo, skjold og alle fordeler åpne. Fly med 2× Mellomrom, 2×W = superfart.',
};

// nett (co-op): { rolle: 'vert' | 'gjest', send, på, vedLukket, lukk, medNavn }.
// Verten styrer zombiene, bølgene og sonene og sender tilstanden ~15 ganger i sekundet.
// Gjesten viser zombiene, sender sine treff til verten og får penger for egne drap tilbake.
function start(rot, { profil, vedSlutt, test = false, nett = null }) {
  const vert = nett?.rolle === 'vert', gjest = nett?.rolle === 'gjest';
  // ---------- Oppsett ----------
  const motor = lagMotor(rot, { eksponering: 1.0, glød: [0.15, 0.3, 1.0], fov: 74 });
  const { scene, kamera } = motor;
  kamera.rotation.order = 'YXZ';
  const kart = byggKart(scene);
  const krypt = byggKrypt(scene, kart);
  const automater = byggAutomater(scene, kart);
  const kiste = lagKiste(scene, kart); // etter automatene, så den ikke havner oppå dem
  const kartGrenser = { minX: -HALV + 0.5, maxX: HALV - 0.5, minZ: -HALV + 0.5, maxZ: HALV - 0.5 };
  const grenser = { ...kartGrenser }; // kryptas grenser når du er nede (settes hver frame)
  const døgn = lagDøgn(scene, kamera, motor.renderer);
  motor.vedRydd(() => døgn.rydd());
  const gnister = lagGnister(scene);
  const jord = lagGnister(scene);
  const spiller = lagSpiller(motor, {
    start: new THREE.Vector3(0, 0, 10),
    omgivelser: () => ({ hindringer: kart.hindringer, vann: [], stiger: kart.stiger }),
    grenser,
    våpenValg: { lag: () => lagModell('pistol'), plass: PLASS.pistol },
    egneVåpentaster: true, kanKaste: false, kanFly: test,
  });
  const vapen = spiller.vapen;
  const hud = lagHud(rot, { test });
  const heli = lagHelikopter(scene);
  // Skjoldet i hånda (tast 4)
  const skjoldHånd = lagSkjold();
  skjoldHånd.position.set(0.34, -0.4, -0.7); skjoldHånd.rotation.y = -0.4; skjoldHånd.scale.setScalar(0.65); skjoldHånd.visible = false;
  kamera.add(skjoldHånd);
  motor.vedRydd(() => kamera.remove(skjoldHånd));

  // ---------- Tilstand ----------
  const s = {
    hp: 100, maksHp: 100, sistSkadet: -99, penger: 0, tjent: 0, bølge: 0, drap: 0, hodeskudd: 0, xp: 0,
    zombier: [], døende: [], igjenÅSpawne: 0, nesteSpawn: 0, pauseTil: 0, fart: 1.3, over: false,
    våpen: ['pistol', null, null], slot: 0, // slot: 0–2 (våpenplass) eller 'skjold'
    ammo: { pistol: { mag: VÅPEN.pistol.mag, reserve: VÅPEN.pistol.reserve } },
    skjold: false, nesteSlag: 0, bowie: false, kjøpt: new Set(), tapp: false, bosser20: false,
    kisteBruk: 0, kisteGrense: 0, kisteMin: false, kisteSted: null,
    lagDrap: 0, tempel: { aktiv: false, slått: false, boss: null, nesteSmå: 0 }, spawnPauseTil: 0, nesteNærmere: 0,
    nesteSkudd: 0, nesteStikk: 0, holder: false, spray: 0, sistSkudd: -9, ladesTil: 0, kikkert: false,
    punch: new THREE.Vector2(), // hvor mye rekylen har dratt kameraet (grader)
    uavTil: 0, heliTil: 0, fordeler: [], ladeFaktor: 1, fartBonus: 1, sone: '0,0', kjøpteSoner: 0, bossNr: 0,
    nede: false, // co-op: død spiller ligger nede til neste bølge
    kutt: null, // Bowie-stikk i et gjerde: { nr, u, n }
    forsterket: new Set(), // våpen-id-er, 'kniv' og 'skjold' som er forsterket i maskinen
    oppdrag: { sone: null, drap: 0, ferdig: test }, // GOD MODE: maskinen kommer så fort Tempelvokteren er slått
    nedeTil: 0, blødd: false, reviveTid: 0, holderE: false,
  };
  let t = 0;
  if (test) { s.penger = 999999; s.skjold = true; s.bosser20 = true; } // GOD MODE: alt er gratis og åpent fra start
  if (location.search.includes('debug')) {
    window.__com = {
      s, kamera, spiller, kart, døgn, heli, skad: (z, n, h) => skad(z, n, h), spawn: (boss) => spawn(boss ? BOSSER[0] : null), gi: (p) => gi(p), tid: () => t,
      giVåpen: (id) => taVåpen(id), nyBølge: () => nyBølge(), kiste, krypt, automater, gåNed: () => gåNed(), gåOpp: () => gåOpp(), vekk: () => vekk(),
    };
  }

  // ---------- Våpen og bytte ----------
  // Tallene for et våpen (forsterket hvis det er forsterket i maskinen)
  const forsterkede = new Map();
  const våpenData = (id) => (s.forsterket.has(id) ? (forsterkede.get(id) ?? forsterkede.set(id, forsterket(VÅPEN[id])).get(id)) : VÅPEN[id]);
  const aktivId = () => (s.slot === 'skjold' ? null : s.våpen[s.slot]);
  function velg(slot) {
    if (s.over || slot === s.slot || (slot === 'skjold' ? !s.skjold : !s.våpen[slot])) return;
    sikt(false);
    s.slot = slot;
    s.ladesTil = 0; vapen.lad(false);
    s.spray = 0;
    skjoldHånd.visible = slot === 'skjold';
    if (slot === 'skjold') return vapen.settAktiv('skjold');
    const id = aktivId();
    vapen.byttModell({ lag: () => (s.forsterket.has(id) ? lilla(lagModell(VÅPEN[id].modell)) : lagModell(VÅPEN[id].modell)), plass: PLASS[id] });
    vapen.settAktiv('våpen');
    s.nesteSkudd = t + 0.35; // tar fram våpenet
  }
  // Forsterkede våpen gløder lilla
  function lilla(modell) {
    modell.traverse((o) => { if (o.material?.emissive) { o.material = o.material.clone(); o.material.emissive.setHex(0x7a2cff); o.material.emissiveIntensity = 0.45; } });
    return modell;
  }
  const slots = () => [0, 1, 2].filter((i) => s.våpen[i]).concat(s.skjold ? ['skjold'] : []);
  // Hvor et nytt våpen havner: første ledige plass, ellers byttes våpenet du holder (-1: du holder skjoldet)
  const nyPlass = () => { const i = s.våpen.indexOf(null); return i >= 0 ? i : s.slot === 'skjold' ? -1 : s.slot; };
  function taVåpen(id) {
    const i = nyPlass();
    if (i < 0) return;
    if (s.våpen[i]) delete s.ammo[s.våpen[i]];
    s.våpen[i] = id;
    s.ammo[id] = { mag: våpenData(id).mag, reserve: våpenData(id).reserve };
    s.slot = null; velg(i);
  }
  // Sikte inn (hold høyreklikk): alle våpen zoomer og blir mer presise. Sniper får kikkert.
  function sikt(på) {
    const id = aktivId();
    if (på && (!id || s.ladesTil || s.nede)) return;
    if (på === s.kikkert) return;
    s.kikkert = på;
    const kikkert = på && våpenData(id).kikkert;
    kamera.fov = !på ? 74 : kikkert ? 22 : SIKTE.fov;
    kamera.updateProjectionMatrix();
    vapen.vis(!kikkert);
    vapen.sikt(på && !kikkert);
    spiller.kontroll.pointerSpeed = !på ? 1 : kikkert ? SIKTE.kikkertMus : SIKTE.mus;
    hud.kikkert(kikkert, på);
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
    if (s.kikkert && !v.kikkert) g *= SIKTE.presisjon; // siktet inn: mye mer presist
    return g;
  }

  // ---------- Skyting ----------
  const ray = new THREE.Raycaster();
  ray.far = 220;
  const retning = new THREE.Vector3(), munning = new THREE.Vector3();
  const grad = Math.PI / 180;
  function skyt() {
    const id = aktivId();
    if (!id || s.over || s.nede || !spiller.låst || t < s.nesteSkudd || s.ladesTil) return;
    const v = våpenData(id), a = s.ammo[id];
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
    const kuler = (v.hagl || 1) * (s.tapp ? 2 : 1); // Dobbeltskudd: to kuler for én
    for (let k = 0; k < kuler; k++) {
      // Kula går dit mønsteret sier, minus det kameraet allerede er dratt opp, pluss tilfeldig spredning
      // Gjennom sniperkikkerten går kula nøyaktig der trådkorset er
      const iKikkert = s.kikkert && v.kikkert;
      const r = iKikkert ? 0 : spr * Math.sqrt(Math.random()), θ = Math.random() * Math.PI * 2;
      const ox = iKikkert ? 0 : mx - s.punch.x + Math.cos(θ) * r, oy = iKikkert ? 0 : my - s.punch.y + Math.sin(θ) * r;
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
    if (v.eksplosjon && slutt.distanceTo(kamera.position) < 119) eksplosjon(slutt, v.eksplosjon, truffet, v.spor);
    spor(munning, slutt, v.spor);
    if (nett && Math.random() < 0.6) nett.send('skudd', [munning.x, munning.y, munning.z, slutt.x, slutt.y, slutt.z].map((v) => +v.toFixed(2)).concat(v.spor || []));
  }
  // Skade rundt treffpunktet (Ray gun, bazooka), også på deg selv. Zombier som ble truffet direkte får ikke skade to ganger.
  function eksplosjon(punkt, e, unntatt, farge = 0xffa040) {
    gnister.utløs(punkt, farge); gnister.utløs(punkt, farge);
    for (const z of [...s.zombier]) {
      if (unntatt.has(z)) continue;
      // nærmeste punkt på zombien (fra føttene til hodet)
      const y = THREE.MathUtils.clamp(punkt.y, z.userData.y, z.userData.y + 1.8 * z.scale.y);
      const skade = sprengSkade(e, Math.hypot(z.position.x - punkt.x, y - punkt.y, z.position.z - punkt.z));
      if (skade > 0) skad(z, skade, false);
    }
    const sp = spiller.pos, y = THREE.MathUtils.clamp(punkt.y, sp.y, sp.y + 1.8);
    const selv = sprengSkade(e, Math.hypot(sp.x - punkt.x, y - punkt.y, sp.z - punkt.z));
    if (selv > 0 && !s.nede) { s.hp -= selv; s.sistSkadet = t; hud.skadet(); }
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
    const v = våpenData(id), a = s.ammo[id];
    if (a.mag >= v.mag || a.reserve <= 0) return;
    sikt(false);
    s.ladesTil = t + v.ladetid * s.ladeFaktor;
    vapen.lad(true);
  }
  function ferdigLadet() {
    const id = aktivId();
    s.ladesTil = 0; vapen.lad(false);
    if (!id) return;
    const v = våpenData(id), a = s.ammo[id];
    const flytt = Math.min(v.mag - a.mag, a.reserve);
    a.mag += flytt; a.reserve -= flytt;
  }

  // ---------- Kniv ----------
  function stikk(tung) {
    if (s.over || s.nede || !spiller.låst || t < s.nesteStikk) return;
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
      // Bowie-kniven: ett stikk dreper til bølge 30, to til bølge 50, så tre. Bosser tåler mer.
      const stikk = s.bølge < 30 ? 1 : s.bølge <= 50 ? 2 : 3;
      const skade = (!s.bowie ? k.skade : best.userData.boss ? 500 : hpFor(Math.max(1, s.bølge)) / stikk + 1) * (s.forsterket.has('kniv') ? FORSTERK.skade : 1);
      skad(best, skade, false);
      gnister.utløs(best.position.clone().setY(best.userData.y + 1.2 * best.scale.y), 0x8a1a10);
    } else if (s.bowie) kuttGjerde(dir);
  }
  // Bowie-kniven: 4 stikk på samme sted i et gjerde mellom åpne soner kutter et hull
  function kuttGjerde(dir) {
    let g = null;
    for (let a = 0.5; a <= KNIV.rekkevidde && !g; a += 0.3) g = kart.gjerdeVed(spiller.pos.x + dir.x * a, spiller.pos.z + dir.z * a);
    if (!g) return;
    const k = s.kutt;
    s.kutt = k && k.nr === g.nr && Math.abs(k.u - g.u) < 1 ? { ...k, n: k.n + 1 } : { ...g, n: 1 };
    gnister.utløs(new THREE.Vector3(spiller.pos.x + dir.x, 1.3, spiller.pos.z + dir.z), 0xb8a070);
    if (s.kutt.n < BOWIE.kutt) return hud.melding('GJERDET', `${s.kutt.n} / ${BOWIE.kutt}`, 0.8);
    kart.kutt(s.kutt.nr, s.kutt.u);
    if (nett) nett.send('kutt', [s.kutt.nr, s.kutt.u]);
    s.kutt = null;
  }

  // ---------- Skjold ----------
  // Slag med skjoldet (venstreklikk mens du holder det): skader og dytter alle foran deg
  function slag() {
    if (s.over || s.nede || !spiller.låst || t < s.nesteSlag) return;
    s.nesteSlag = t + SKJOLD.tid;
    const dir = spiller.fremover(); dir.y = 0; dir.normalize();
    for (const z of [...s.zombier]) {
      const dx = z.position.x - spiller.pos.x, dz = z.position.z - spiller.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d > 2.3 + (z.userData.boss ? 0.6 : 0) || (dx * dir.x + dz * dir.z) / d < 0.4 || Math.abs(z.userData.y - spiller.pos.y) > 1.8) continue;
      if (!gjest && !z.userData.boss) { z.position.x += dir.x * SKJOLD.dytt; z.position.z += dir.z * SKJOLD.dytt; }
      skad(z, SKJOLD.slag * (s.forsterket.has('skjold') ? FORSTERK.skade : 1), false);
    }
  }
  // Skjoldet tar alle angrep forfra når du holder det, og alle bakfra når det henger på ryggen
  function blokkerer(z) {
    if (!s.skjold) return false;
    const f = spiller.fremover(); f.y = 0; f.normalize();
    const dx = z.position.x - spiller.pos.x, dz = z.position.z - spiller.pos.z;
    const foran = (dx * f.x + dz * f.z) / (Math.hypot(dx, dz) || 1);
    return s.slot === 'skjold' ? foran > 0.3 : foran < -0.3;
  }
  function fåSkjold() {
    if (s.skjold) return;
    s.skjold = true;
    s.fordeler.push('Skjold');
    hud.melding('SKJOLDET ER DITT', 'Tast 4 holder det foran deg. På ryggen tar det alle angrep bakfra.', 5);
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
  // hvem: 'meg' eller 'gjest' (vert som får treff fra gjesten), 'heli'
  function skad(z, mengde, hode, hvem = 'meg') {
    if (!s.zombier.includes(z)) return;
    if (gjest) { nett.send('treff', { id: z.userData.id, skade: mengde, hode }); blinkSoldat(z); hud.treff(hode); return; }
    z.userData.hp -= mengde;
    blinkSoldat(z);
    if (hvem === 'meg') hud.treff(hode);
    if (z.userData.hp <= 0) drep(z, hode, hvem);
  }
  const fjernZombie = (z) => { s.zombier = s.zombier.filter((q) => q !== z); s.døende.push(z); };
  function drep(z, hode, hvem = 'meg') {
    const u = z.userData;
    fjernZombie(z);
    s.lagDrap++; // alle drap, også medspillerens (alteret krever 100)
    if (z === s.tempel.boss) tempelSeier();
    else if (u.boss) { if (vert) nett.send('boss', { nr: u.bossNr }); bossDrept(u.bossNr); }
    if (hvem === 'gjest') { nett.send('drap', { hode, boss: u.boss }); return; }
    egetDrap(hode, u.boss);
  }
  // Et drap jeg selv gjorde (hos gjesten kommer det fra verten)
  function egetDrap(hode, boss) {
    s.drap++;
    if (hode) s.hodeskudd++;
    xp(XP_DRAP);
    if (!boss) { gi(hode ? PENGER_HODESKUDD : PENGER_DRAP); hud.drap(`${våpenNavn()} ▸ Zombie`, hode); }
    const o = s.oppdrag; // oppdraget: drapet teller når du selv står i sonen
    if (o.sone && !o.ferdig && soneVed(spiller.pos.x, spiller.pos.z) === o.sone && ++o.drap >= OPPDRAG.drap) {
      o.ferdig = true;
      hud.melding('OPPDRAGET ER FULLFØRT', s.tempel.slått ? 'Forsterkningsmaskinen venter i krypta' : 'Drep Tempelvokteren, så kommer forsterkningsmaskinen i krypta', 5);
    }
  }
  function startOppdrag(sone) {
    if (s.oppdrag.sone) return;
    s.oppdrag.sone = sone;
    if (!s.oppdrag.ferdig) hud.melding('NYTT OPPDRAG', `Drep ${OPPDRAG.drap} zombier i ${SONER[sone].navn}`, 5);
  }
  const våpenNavn = () => (aktivId() ? våpenData(aktivId()).navn : s.slot === 'skjold' ? 'Skjold' : 'Kniv');
  function bossDrept(nr) { // i co-op får begge spillerne belønningen
    const b = BELØNNINGER[nr - 1];
    if (nr >= 2) s.bosser20 = true; // Dobbeltskudd kan kjøpes
    gi(500 * nr);
    hud.drap(`${BOSSER[(nr - 1) % BOSSER.length].navn} er nedkjempet`, false);
    if (b) {
      s.fordeler.push(b.navn);
      if (b.id === 'dobbelthopp') spiller.gi('dobbelthopp');
      if (b.id === 'lading') s.ladeFaktor = 0.7;
      if (b.id === 'helse') { s.maksHp += 50; s.hp = s.maksHp; }
      if (b.id === 'fart') s.fartBonus = 1.12;
      hud.melding('BOSSEN ER DREPT', `+$${500 * nr} og ny fordel: ${b.navn}`, 4);
    } else hud.melding('BOSSEN ER DREPT', `+$${500 * nr}`, 3);
  }

  // ---------- Bølger og spawning ----------
  function nyBølge() {
    if (s.bølge > 0) xp(XP_BØLGE);
    s.bølge++;
    gjenoppliv();
    s.igjenÅSpawne = antallFor(s.bølge);
    s.nesteSpawn = t + 1.5;
    s.fart = fartFor(s.bølge);
    if (s.bølge >= OPPDRAG.fraBølge) startOppdrag(Object.keys(SONER)[Math.floor(Math.random() * Object.keys(SONER).length)]); // tilfeldig, som kista
    if (erBoss(s.bølge)) {
      s.bossNr = s.bølge / 10;
      const b = BOSSER[(s.bossNr - 1) % BOSSER.length];
      hud.melding(`BOSS: ${b.navn.toUpperCase()}`, `Bølge ${s.bølge} – drep den for penger og en fordel`, 4);
      spawn(b);
    } else hud.melding(`BØLGE ${s.bølge}`, døgn.erNatt ? 'Natta gjør dem raskere' : '', 3);
  }

  // Står du i krypta, kommer zombiene rundt Tempelet
  const påKartet = (p) => (krypt.erI(p) ? kart.tempelDør : p);
  // Ledig punkt min–maks meter fra sp
  function ringPunkt(sp, min, maks) {
    for (let forsøk = 0; forsøk < 30; forsøk++) {
      const a = Math.random() * Math.PI * 2, r = min + Math.random() * (maks - min);
      const x = sp.x + Math.cos(a) * r, z = sp.z + Math.sin(a) * r;
      if (kart.ledigPunkt(x, z)) return { x, z };
    }
    return null;
  }
  function spawnPunkt() {
    const sp = påKartet(medspillerLever() && Math.random() < 0.5 ? medspiller.pos : spiller.pos); // co-op: rundt en av spillerne
    for (let forsøk = 0; forsøk < 40; forsøk++) {
      let x, z, fraKanten = false;
      if (Math.random() < 0.6) { // opp av bakken et stykke unna deg
        const p = ringPunkt(sp, 12, 30);
        if (!p) continue;
        ({ x, z } = p);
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
  let nesteId = 1;
  // punkt: fast sted (krypta), ellers et tilfeldig spawnpunkt. hp: egen helse (Tempelvokteren). Returnerer zombien.
  function spawn(boss = null, { punkt = spawnPunkt(), hp = null } = {}) {
    const p = punkt;
    if (!p) return null;
    const z = lagSoldat(boss);
    z.position.set(p.x, 0, p.z);
    const u = z.userData;
    hp ??= boss ? hpFor(s.bølge) * 25 * (1 + 0.5 * (s.bossNr - 1)) : hpFor(s.bølge);
    if (boss && test) hp /= 10; // GOD MODE: bossene er 10× svakere
    const bossIdx = boss === TEMPELBOSS ? 99 : boss ? BOSSER.indexOf(boss) : -1; // 99: Tempelvokteren (co-op)
    Object.assign(u, { id: nesteId++, bossIdx, hp, maxHp: hp, boss: !!boss, bossNr: s.bossNr, fartMod: boss ? 0.85 + 0.05 * s.bossNr : 0.9 + Math.random() * 0.2, sjekk: t + 1, sjekkPos: new THREE.Vector2(p.x, p.z), omvei: 0, side: 1 });
    if (p.fraKanten) reisSoldat(z, 99); // fra kanten går de rett inn
    scene.add(z);
    s.zombier.push(z);
    return z;
  }
  // Når alle soner er åpne: zombier langt unna synker og kommer opp igjen nær nærmeste spiller
  function hentNærmere() {
    if (kart.åpne.size < Object.keys(SONER).length) return;
    for (const z of s.zombier) {
      const u = z.userData;
      if (u.boss || u.reis < 1 || krypt.erI(z.position)) continue;
      const m = målFor(z).pos;
      if (Math.hypot(m.x - z.position.x, m.z - z.position.z) < NÆRMERE.avstand) continue;
      const p = ringPunkt(m, NÆRMERE.min, NÆRMERE.maks);
      if (!p) continue;
      z.position.set(p.x, 0, p.z); u.y = 0; u.vy = 0; u.reis = 0; u.sjekkPos.set(p.x, p.z);
      reisSoldat(z, 0);
    }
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
    const u = z.userData, p = z.position;
    const { pos: sp, støtte, port } = målFor(z);
    const r = 0.35 * z.scale.x;
    let klatrer = false;
    // Mål: spilleren, eller stigen opp til der spilleren står
    let mx = sp.x, mz = sp.z;
    if (støtte?.adkomst && sp.y - u.y > 1.5) { mx = støtte.adkomst.x; mz = støtte.adkomst.z; }
    // Er målet i en annen sone, går den gjennom nærmeste port eller hull i gjerdet
    const vei = kart.veiPunkt(p.x, p.z, mx, mz);
    if (vei) { mx = vei.x; mz = vei.z; }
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
    const gr = krypt.erI(p) ? krypt.grenser : kartGrenser;
    p.x = THREE.MathUtils.clamp(p.x, gr.minX, gr.maxX);
    p.z = THREE.MathUtils.clamp(p.z, gr.minZ, gr.maxZ);
    // Ved døra/trappa: gå ned i (eller opp av) krypta – ikke under bosskampen
    if (port && !vei && d < 1.5 && !krypt.låst) {
      const til = krypt.erI(p) ? kart.tempelDør : krypt.ned;
      p.set(til.x, til.y, til.z + (til === krypt.ned ? 0 : 0.6)); u.y = til.y; u.vy = 0;
    }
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

  // ---------- Krypta og Tempelvokteren ----------
  function gåNed() { spiller.teleporter(krypt.ned, 0); hud.melding('KRYPTA', 'Alteret vekker Tempelvokteren', 2.5); }
  function gåOpp() { spiller.teleporter(new THREE.Vector3(kart.tempelDør.x, kart.tempelDør.y, kart.tempelDør.z + 0.8), 0); }
  // Alteret: alle spillerne er nede, og laget har minst 100 drap (ikke i GOD MODE)
  function vekk() {
    if (s.tempel.aktiv || s.tempel.slått) return;
    s.tempel.aktiv = true; s.tempel.nesteSmå = t + TEMPEL.småHvert;
    krypt.sperr(true);
    s.tempel.boss = spawn(TEMPELBOSS, { punkt: krypt.boss, hp: Math.max(8000, hpFor(s.bølge) * 60) });
    hud.melding('TEMPELVOKTEREN VÅKNER', 'Krypta er sperret til den er drept', 4);
  }
  function tempelSeier() {
    s.tempel.aktiv = false; s.tempel.slått = true; s.tempel.boss = null;
    krypt.sperr(false);
    // De små i krypta faller. Zombiene på kartet kommer tilbake om 30 s, så dere rekker å komme dere ut.
    for (const z of [...s.zombier]) { if (!krypt.erI(z.position)) s.igjenÅSpawne++; fjernZombie(z); }
    s.spawnPauseTil = t + TEMPEL.pause;
    if (vert) nett.send('tempel', 1);
    hud.melding('TEMPELVOKTEREN ER BESEIRET', 'Zombiene kommer tilbake om 30 sekunder', 4);
    fåSkjold();
  }
  // Kista flyr til en annen sone etter 5–8 kjøp (verten/alene bestemmer hvor)
  const nyKisteGrense = () => KISTE.minKjøp + Math.floor(Math.random() * (KISTE.maksKjøp - KISTE.minKjøp + 1));
  if (!gjest) { s.kisteSted = kiste.flyttTil(kiste.tilfeldigSone()); s.kisteGrense = nyKisteGrense(); }
  function flyttKiste() {
    s.kisteBruk = 0; s.kisteGrense = nyKisteGrense();
    kiste.flyBort(() => { s.kisteSted = kiste.flyttTil(kiste.tilfeldigSone(kiste.sone)); });
    hud.melding('KISTA FLYR BORT', 'Se etter lysstrålen', 2.5);
  }
  // Forsterkningsmaskinen: våpen-id, 'kniv' eller 'skjold'
  function forsterk(ting) {
    s.forsterket.add(ting);
    if (VÅPEN[ting]) {
      const v = våpenData(ting);
      s.ammo[ting] = { mag: v.mag, reserve: v.reserve };
      const slot = s.slot; s.slot = null; velg(slot); // ny modell med lilla glød
    }
    hud.melding('FORSTERKET', ting === 'kniv' ? 'Kniven gjør dobbel skade' : ting === 'skjold' ? 'Skjoldet slår dobbelt så hardt' : `${våpenData(ting).navn}: dobbel skade`, 2.5);
  }
  // Fordelsautomatene
  function fordel(a) {
    s.kjøpt.add(a.id);
    s.fordeler.push(a.navn);
    if (a.id === 'sprint') spiller.gi('sprint');
    if (a.id === 'liv') { s.maksHp *= 2; s.hp = s.maksHp; }
    if (a.id === 'tapp') s.tapp = true;
    hud.melding(a.navn.toUpperCase(), a.tekst, 2.5);
  }

  // ---------- Co-op ----------
  const medspiller = nett ? lagMedspiller(scene, nett.medNavn) : null;
  const annen = { nede: false, støtte: null, tilkoblet: !!nett };
  const medspillerLever = () => !!(nett && annen.tilkoblet && medspiller.synlig && !annen.nede);
  // Zombien går mot nærmeste spiller som lever. Er spilleren i krypta og zombien ikke (eller omvendt),
  // går den til døra i Tempelet (eller trappa opp) først.
  function veiTil(z, mål) {
    const inne = krypt.erI(z.position);
    return inne === krypt.erI(mål.pos) ? mål : { pos: inne ? krypt.opp : kart.tempelDør, støtte: null, port: true };
  }
  function målFor(z) {
    const meg = veiTil(z, { pos: spiller.pos, støtte: spiller.tilstand.støtte });
    if (!medspillerLever()) return meg;
    const venn = veiTil(z, { pos: medspiller.pos, støtte: annen.støtte });
    if (s.nede) return venn;
    const p = z.position;
    return Math.hypot(venn.pos.x - p.x, venn.pos.z - p.z) < Math.hypot(meg.pos.x - p.x, meg.pos.z - p.z) ? venn : meg;
  }
  function skadMeg(z, dt) {
    if (s.nede) return;
    const u = z.userData, sp = spiller.pos;
    const tempelboss = u.bossIdx === 99;
    if (Math.hypot(sp.x - z.position.x, sp.z - z.position.z) < (tempelboss ? 2.6 : u.boss ? 1.9 : 1.15) && Math.abs(sp.y - u.y) < 1.7) {
      if (blokkerer(z)) return;
      s.hp -= (tempelboss ? 50 : u.boss ? 35 : 14) * dt;
      s.sistSkadet = t;
      hud.skadet();
    }
  }
  function gjenoppliv() {
    if (!s.nede) return;
    s.nede = false; s.hp = s.maksHp;
    hud.melding('DU ER TILBAKE', s.blødd ? 'Ny bølge – bare med pistol' : 'Ny bølge – full helse', 2.5);
    s.blødd = false;
  }
  // Ingen rakk å redde deg innen 1 min: alt du har kjøpt er borte (bossenes fordeler beholder du)
  function mistAlt() {
    s.blødd = true;
    s.våpen = ['pistol', null, null];
    s.ammo = { pistol: { mag: VÅPEN.pistol.mag, reserve: VÅPEN.pistol.reserve } };
    s.forsterket.clear(); forsterkede.clear();
    s.skjold = false; s.bowie = false; vapen.knivSkala(1);
    if (s.kjøpt.has('sprint')) spiller.ta('sprint');
    if (s.kjøpt.has('liv')) s.maksHp /= 2;
    s.tapp = false; s.kjøpt.clear();
    s.fordeler = s.fordeler.filter((f) => BELØNNINGER.some((b) => b.navn === f));
    s.slot = null; velg(0);
    hud.melding('DU BLØDDE UT', 'Du er tilbake neste bølge med bare pistol', 4);
  }
  // Hold E ved medspilleren i 3 s; selv ute av tid etter 1 min
  function revive(dt) {
    if (s.nede && !s.blødd && t > s.nedeTil) mistAlt();
    const kan = annen.nede && annen.blørTil > 0 && !s.nede && s.holderE && Math.hypot(medspiller.pos.x - spiller.pos.x, medspiller.pos.z - spiller.pos.z) < REVIVE.avstand;
    s.reviveTid = kan ? s.reviveTid + dt : 0;
    if (s.reviveTid >= REVIVE.tid) { s.reviveTid = 0; annen.nede = false; nett.send('reviv', 1); hud.melding('REDDET', `${nett.medNavn} er oppe igjen`, 2); }
  }
  let sendTil = 0;
  function coopFrame(dt) {
    medspiller.oppdater(dt);
    if (t < sendTil) return;
    sendTil = t + 1 / 15;
    const p = spiller.pos, a = spiller.tilstand.støtte?.adkomst;
    nett.send('pos', { p: [p.x, p.y, p.z, kamera.rotation.y, kamera.rotation.x].map((v) => +v.toFixed(3)), v: aktivId() || (s.slot === 'skjold' ? 'skjold' : null), nede: s.nede, nt: s.nede && !s.blødd ? Math.ceil(s.nedeTil - t) : 0, a: a ? { x: a.x, z: a.z } : null });
    if (vert) {
      const r = (v) => +v.toFixed(2);
      nett.send('tilstand', {
        z: s.zombier.map((z) => [z.userData.id, r(z.position.x), r(z.position.y), r(z.position.z), r(z.rotation.y), r(z.userData.reis), z.userData.bossIdx]),
        b: s.bølge, i: s.igjenÅSpawne, d: +døgn.tid.toFixed(1), k: s.kjøpteSoner, å: [...kart.åpne],
        h: heli.aktiv ? [r(heli.posisjon.x), r(heli.posisjon.y), r(heli.posisjon.z), r(heli.rotY), heli.skyter ? 1 : 0, r(Math.max(0, s.heliTil - t))] : null,
        ki: s.kisteSted, kr: [krypt.låst ? 1 : 0, s.tempel.slått ? 1 : 0, s.lagDrap], q: s.oppdrag.sone,
      });
    }
  }
  if (nett) {
    nett.på('pos', (d) => { medspiller.sett(d.p, d.v, d.nede); annen.nede = d.nede; annen.blørTil = d.nt; annen.støtte = d.a ? { adkomst: d.a } : null; });
    nett.på('reviv', () => { // medspilleren fikk meg opp igjen: jeg beholder alt
      if (!s.nede || s.blødd) return;
      s.nede = false; s.hp = s.maksHp / 2;
      hud.melding('DU ER REDDET', `${nett.medNavn} fikk deg opp igjen`, 2.5);
    });
    nett.på('skudd', (d) => spor(new THREE.Vector3(d[0], d[1], d[2]), new THREE.Vector3(d[3], d[4], d[5]), d[6]));
    nett.på('boss', (d) => bossDrept(d.nr));
    // Kista: den andre kjøpte (vises rulle her også, men bare kjøperen kan ta våpenet)
    nett.på('kiste', (r) => { kiste.åpne([], r); s.kisteMin = false; if (vert) s.kisteBruk++; });
    nett.på('kisteTatt', () => kiste.lukk());
    nett.på('kutt', ([nr, u]) => kart.kutt(nr, u));
    nett.vedLukket(() => {
      annen.tilkoblet = false;
      medspiller.fjern();
      if (gjest) { hud.melding('MISTET KONTAKTEN MED VERTEN', 'Runden er slutt', 4); slutt(); }
      else hud.melding(`${nett.medNavn.toUpperCase()} KOBLET FRA`, 'Du spiller videre alene', 4);
    });
  }
  if (vert) {
    nett.på('treff', (d) => { const z = s.zombier.find((q) => q.userData.id === d.id); if (z) skad(z, d.skade, d.hode, 'gjest'); });
    nett.på('sone', (id) => {
      if (kart.åpne.has(id)) return;
      s.kjøpteSoner++; kart.åpneSone(id, prisForSone(s.kjøpteSoner));
      hud.melding(SONER[id].navn.toUpperCase(), `${nett.medNavn} åpnet et nytt område`, 2.5);
    });
    nett.på('alter', () => { if (s.tempel.slått || s.tempel.aktiv || (!test && s.lagDrap < TEMPEL.krav) || !krypt.erI(spiller.pos)) return; vekk(); });
    nett.på('heli', () => { if (s.heliTil <= t) { s.heliTil = t + HELI_TID; heli.start(spiller.pos); hud.melding('HELIKOPTER PÅ VEI', `${nett.medNavn} tilkalte det`, 2); } });
  }
  if (gjest) {
    const gjestZ = new Map();
    nett.på('tilstand', (d) => {
      const finnes = new Set();
      for (const [id, x, y, zz, ry, reis, bi] of d.z) {
        finnes.add(id);
        let z = gjestZ.get(id);
        if (!z) {
          z = lagSoldat(bi === 99 ? TEMPELBOSS : bi >= 0 ? BOSSER[bi] : null);
          z.userData.bossIdx = bi;
          Object.assign(z.userData, { id, boss: bi >= 0, mål: new THREE.Vector3(x, y, zz) });
          z.position.set(x, y, zz);
          scene.add(z); s.zombier.push(z); gjestZ.set(id, z);
        }
        z.userData.mål.set(x, y, zz);
        z.rotation.y = ry;
        settReis(z, reis);
      }
      for (const [id, z] of gjestZ) if (!finnes.has(id)) { gjestZ.delete(id); s.zombier = s.zombier.filter((q) => q !== z); s.døende.push(z); }
      if (d.b > s.bølge) {
        if (s.bølge > 0) xp(XP_BØLGE);
        s.bølge = d.b; s.fart = fartFor(d.b);
        gjenoppliv();
        hud.melding(erBoss(d.b) ? `BOSS: ${BOSSER[(d.b / 10 - 1) % BOSSER.length].navn.toUpperCase()}` : `BØLGE ${d.b}`, '', 3);
      }
      s.igjenÅSpawne = d.i;
      if (Math.abs(døgn.tid - d.d) > 2) døgn.tid = d.d;
      s.kjøpteSoner = d.k;
      for (const id of d.å) if (!kart.åpne.has(id)) kart.åpneSone(id, prisForSone(d.k));
      heli.vis(d.h);
      s.heliTil = d.h ? t + d.h[5] : 0;
      if (d.ki && d.ki.join() !== s.kisteSted?.join()) { // kista er flyttet
        const [x, z, v] = s.kisteSted = d.ki;
        if (kiste.tilstand === 'borte') kiste.sett(x, z, v);
        else { kiste.flyBort(() => kiste.sett(x, z, v)); hud.melding('KISTA FLYR BORT', 'Se etter lysstrålen', 2.5); }
      }
      if (!!d.kr[0] !== krypt.låst) krypt.sperr(!!d.kr[0]);
      s.tempel.slått = !!d.kr[1]; s.lagDrap = d.kr[2];
      if (d.q) startOppdrag(d.q);
    });
    nett.på('tempel', () => fåSkjold());
    nett.på('drap', (d) => egetDrap(d.hode, d.boss));
    nett.på('slutt', () => slutt());
  }

  // ---------- Kjøp (E) ----------
  // Finner det nærmeste du kan kjøpe/bruke, med tekst til HUD-en
  function kjøpHer() {
    const sp = spiller.pos;
    const nær = (q, r) => Math.hypot(q.x - sp.x, q.z - sp.z) < r;
    const ingen = (tekst, under = '') => ({ tekst, under, pris: 0, gjør: null });
    // Nytt våpen: hvilken plass det havner på
    const bytte = () => { const i = nyPlass(); return i < 0 ? 'Ta fram våpenet du vil bytte ut (1–3)' : s.våpen[i] ? `Bytter ut ${våpenData(s.våpen[i]).navn} – bytt våpen for å velge` : ''; };
    // Co-op: medspilleren ligger nede – hold E
    if (annen.nede && medspiller.synlig && !s.nede && nær(medspiller.pos, REVIVE.avstand)) {
      return annen.blørTil > 0 ? ingen(`Hold E – redd ${nett.medNavn} (${Math.round(s.reviveTid / REVIVE.tid * 100)} %)`, `${annen.blørTil} s igjen`) : ingen(`${nett.medNavn} er tilbake neste bølge`);
    }
    // Krypta
    if (krypt.erI(sp)) {
      if (krypt.maskinOppe && nær(krypt.maskin, 1.6)) {
        const id = aktivId(), ting = id || 'skjold', navn = id ? VÅPEN[id].navn : 'Skjold';
        if (s.forsterket.has(ting)) return ingen(`${navn} er forsterket`, 'Ta fram et annet våpen');
        return { tekst: `E – Forsterk ${navn}`, pris: id ? FORSTERK.pris : FORSTERK.nærkamp, under: 'Dobbel skade' + (id ? ', større magasin og full ammo' : ''), gjør: () => forsterk(ting) };
      }
      if (krypt.maskinOppe && nær(krypt.slipestein, 1.4)) {
        if (s.forsterket.has('kniv')) return ingen('Kniven er forsterket');
        return { tekst: 'E – Forsterk kniven', pris: FORSTERK.nærkamp, under: 'Dobbel skade (F)', gjør: () => forsterk('kniv') };
      }
      if (nær(krypt.opp, 2)) return krypt.låst ? ingen('Trappa er sperret', 'Drep Tempelvokteren først') : { tekst: 'E – Gå opp', pris: 0, gjør: gåOpp };
      if (nær(krypt.alter, 2.6)) {
        if (s.tempel.slått) return ingen('Tempelvokteren er beseiret');
        if (s.tempel.aktiv || krypt.låst) return ingen('Tempelvokteren er våken');
        if (!test && s.lagDrap < TEMPEL.krav) return ingen(`Alteret krever ${TEMPEL.krav} drap`, `Dere har ${s.lagDrap}`);
        if (medspillerLever() && !krypt.erI(medspiller.pos)) return ingen('Alle spillerne må være i krypta');
        return { tekst: 'E – Vekk Tempelvokteren', pris: 0, under: 'Krypta sperres til den er drept', gjør: () => (gjest ? nett.send('alter', 1) : vekk()) };
      }
      if (nær(krypt.bowie, 2.2)) {
        if (s.bowie) return ingen('Du har Bowie-kniven');
        return { tekst: 'E – Kjøp Bowie-kniv', pris: BOWIE.pris, under: 'Ett stikk dreper til bølge 30, to til bølge 50 (F)', gjør: () => { s.bowie = true; vapen.knivSkala(BOWIE.skala); s.fordeler.push('Bowie-kniv'); hud.melding('BOWIE-KNIV', 'Stikk med F', 2); } };
      }
      return null;
    }
    if (kart.tempelDør && nær(kart.tempelDør, 1.8) && Math.abs(sp.y - kart.tempelDør.y) < 1.2) {
      return krypt.låst ? ingen('Krypta er sperret', 'Bosskampen pågår') : { tekst: 'E – Gå ned i krypta', pris: 0, gjør: gåNed };
    }
    // Kista
    if (kiste.tilstand !== 'borte' && nær(kiste.pos, 2.4)) {
      if (kiste.tilstand === 'klar') return {
        tekst: 'E – Åpne kista', pris: KISTE.pris, under: 'Et tilfeldig våpen',
        gjør: () => { const r = kiste.åpne(s.våpen.filter(Boolean)); s.kisteMin = true; if (nett) nett.send('kiste', r); if (!gjest) s.kisteBruk++; },
      };
      if (kiste.tilstand === 'ferdig' && s.kisteMin) {
        const id = kiste.resultat;
        return { tekst: `E – Ta ${våpenData(id).navn}`, pris: 0, under: bytte(), gjør: nyPlass() < 0 ? null : () => { taVåpen(id); kiste.lukk(); if (nett) nett.send('kisteTatt', 1); } };
      }
      return ingen(kiste.tilstand === 'flyr' ? 'Kista flyr bort …' : kiste.tilstand === 'ruller' ? 'Kista ruller …' : `Våpenet er til ${nett?.medNavn}`);
    }
    // Fordelsautomater
    for (const a of automater) {
      if (!nær(a.pos, 2.2)) continue;
      if (s.kjøpt.has(a.id)) return ingen(`${a.navn} er kjøpt`);
      if (a.krav && !s.bosser20) return ingen(`${a.navn} er låst`, a.krav);
      return { tekst: `E – Kjøp ${a.navn}`, pris: a.pris, under: a.tekst, gjør: () => fordel(a) };
    }
    for (const v of kart.veggKjøp) {
      if (!nær(v.pos, 2.4) || Math.abs(sp.y + 1.5 - v.pos.y) > 2.2) continue;
      const w = våpenData(v.id);
      if (s.våpen.includes(v.id)) {
        const pris = Math.round(w.pris / 2);
        return { tekst: `E – Ammo til ${w.navn}`, pris, gjør: () => { s.ammo[v.id] = { mag: w.mag, reserve: w.reserve }; hud.melding('AMMO', `${w.navn} er fylt opp`, 1.2); } };
      }
      return { tekst: `E – Kjøp ${w.navn}`, pris: w.pris, under: bytte(), gjør: nyPlass() < 0 ? null : () => taVåpen(v.id) };
    }
    for (const a of kart.ammo) if (nær(a, 2.6)) return {
      tekst: 'E – Fyll all ammo', pris: AMMO_PRIS,
      gjør: () => { for (const id of Object.keys(s.ammo)) s.ammo[id] = { mag: våpenData(id).mag, reserve: våpenData(id).reserve }; hud.melding('AMMO', 'Alle våpen er fylt opp', 1.2); },
    };
    if (kart.radio && nær(kart.radio, 2.6)) return {
      tekst: 'E – Bestill UAV (30 s)', pris: UAV_PRIS, under: 'Alle zombier vises på radaren',
      gjør: () => { s.uavTil = Math.max(s.uavTil, t) + UAV_TID; hud.melding('UAV I LUFTA', 'Alle zombier vises på radaren', 2); },
    };
    if (kart.signal && nær(kart.signal, 2.6)) {
      if (s.heliTil > t) return { tekst: 'Helikopteret er allerede i lufta', pris: 0, gjør: null };
      return {
        tekst: 'E – Tilkall helikopter (30 s)', pris: HELI_PRIS, under: 'Sirkler over deg og skyter zombiene',
        gjør: () => { if (gjest) return nett.send('heli', 1), hud.melding('HELIKOPTER PÅ VEI', 'Dørskytteren tar dem ovenfra', 2); s.heliTil = t + HELI_TID; heli.start(spiller.pos); hud.melding('HELIKOPTER PÅ VEI', 'Dørskytteren tar dem ovenfra', 2); },
      };
    }
    const sp_ = kart.sperringVed(sp);
    if (sp_) {
      const pris = prisForSone(s.kjøpteSoner);
      return {
        tekst: `E – Åpne ${SONER[sp_.sone].navn}`, pris,
        gjør: () => { s.kjøpteSoner++; kart.åpneSone(sp_.sone, prisForSone(s.kjøpteSoner)); if (gjest) nett.send('sone', sp_.sone); hud.melding(SONER[sp_.sone].navn.toUpperCase(), 'Nytt område er åpnet', 2.5); },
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
    if (e.code === 'Digit1') velg(0);
    if (e.code === 'Digit2') velg(1);
    if (e.code === 'Digit3') velg(2);
    if (e.code === 'Digit4') velg('skjold');
    if (e.code === 'KeyF' || e.code === 'KeyV') stikk(true);
    if (e.code === 'KeyE') {
      s.holderE = true;
      const k = kjøpHer();
      if (k?.gjør && betal(k.pris)) k.gjør();
    }
  });
  motor.lytt(window, 'keyup', (e) => { if (e.code === 'KeyE') s.holderE = false; });
  motor.lytt(window, 'wheel', (e) => {
    if (pause.på || !spiller.låst) return;
    const l = slots(), i = l.indexOf(s.slot);
    velg(l[(i + (e.deltaY > 0 ? 1 : l.length - 1)) % l.length]);
  });
  motor.lytt(window, 'mousedown', (e) => {
    if (!spiller.låst) return;
    if (e.button === 2) return sikt(true);
    if (e.button !== 0) return;
    if (s.slot === 'skjold') return slag();
    s.holder = true; skyt();
  });
  motor.lytt(window, 'mouseup', (e) => { if (e.button === 0) s.holder = false; if (e.button === 2) sikt(false); });
  hud.pauseKnapp(() => pause.sett(false), slutt);

  // ---------- Løkke ----------
  let sistPunch = new THREE.Vector2();
  motor.start((dt) => {
    if (s.over || (pause.på && !nett)) return; // co-op: verden går videre selv om du pauser
    t += dt;
    if (nett) revive(dt); // før våpenet leses: å blø ut tar fra deg våpnene
    const id = aktivId();
    const sp = spiller.pos;
    spiller.tilstand.fartFaktor = (VEKT[id] || 1.05) * kart.fartFaktor(sp) * s.fartBonus * (s.kikkert ? 0.6 : 1);
    Object.assign(grenser, krypt.erI(sp) ? krypt.grenser : kartGrenser);
    spiller.oppdater(dt, t, !s.nede);
    s.sone = soneVed(sp.x, sp.z);
    if (s.ladesTil && t >= s.ladesTil) ferdigLadet();
    if (s.holder && id && våpenData(id).auto) skyt();

    // Rekylen slipper taket når du ikke skyter, og kameraet glir tilbake
    if (id && t - s.sistSkudd > Math.max(0.12, 60 / våpenData(id).rpm * 1.5)) s.punch.multiplyScalar(Math.max(0, 1 - dt * 7));
    const dx = s.punch.x - sistPunch.x, dy = s.punch.y - sistPunch.y;
    kamera.rotation.x = THREE.MathUtils.clamp(kamera.rotation.x + dy * grad, -1.55, 1.55);
    kamera.rotation.y -= dx * grad;
    sistPunch.copy(s.punch);

    // Helse kommer sakte tilbake
    if (!s.nede && t - s.sistSkadet > HELSE_IGJEN.vent) s.hp = Math.min(s.maksHp, s.hp + HELSE_IGJEN.perSek * dt);

    if (nett) coopFrame(dt);
    // Bølger (bare verten/alene – gjesten får dem fra verten)
    if (!gjest) {
    if (s.bølge === 0 && t > 3) nyBølge();
    if (s.igjenÅSpawne > 0 && t >= s.nesteSpawn && t >= s.spawnPauseTil && s.zombier.length < MAKS_LEVENDE) {
      if (spawn()) s.igjenÅSpawne--;
      s.nesteSpawn = t + Math.max(0.5, 2.4 - s.bølge * 0.08);
    }
    if (s.bølge > 0 && s.igjenÅSpawne === 0 && s.zombier.length === 0 && !s.pauseTil) {
      s.pauseTil = t + 8;
      hud.melding(`BØLGE ${s.bølge} RYDDET`, 'Neste bølge om 8 sekunder', 3);
    }
    if (s.pauseTil && t >= s.pauseTil) { s.pauseTil = 0; nyBølge(); }
    if (t >= s.nesteNærmere) { s.nesteNærmere = t + 1; hentNærmere(); }
    // Bosskampen i krypta: små zombier kryper fram hele tiden
    if (s.tempel.aktiv && t >= s.tempel.nesteSmå) {
      s.tempel.nesteSmå = t + TEMPEL.småHvert;
      if (s.zombier.filter((z) => krypt.erI(z.position)).length <= TEMPEL.maksSmå) spawn(null, { punkt: krypt.spawnPunkt() });
    }
    if (kiste.tilstand === 'klar' && s.kisteBruk >= s.kisteGrense) flyttKiste();
    }
    kiste.oppdater(dt, t);
    if (s.oppdrag.ferdig && s.tempel.slått) krypt.løftMaskin();
    krypt.oppdater(dt);
    // Skjoldslag: skjoldet støtes fram
    skjoldHånd.position.z = -0.7 - Math.sin(Math.max(0, s.nesteSlag - t) / SKJOLD.tid * Math.PI) * 0.3;

    // Zombiene
    for (const z of s.zombier) {
      const u = z.userData;
      if (gjest) { // posisjonen kommer fra verten; skade på meg regnes ut her
        z.position.lerp(u.mål, Math.min(1, dt * 10));
        u.y = z.position.y;
        if (u.reis >= 1) { skadMeg(z, dt); animerSoldat(z, t, dt, s.fart / 2); }
        else if (Math.random() < dt * 6) jord.utløs(new THREE.Vector3(z.position.x, 0.1, z.position.z), 0x5a4630);
        continue;
      }
      if (u.reis < 1) {
        reisSoldat(z, dt);
        if (Math.random() < dt * 6) jord.utløs(new THREE.Vector3(z.position.x, 0.1, z.position.z), 0x5a4630);
        continue;
      }
      const fart = flyttZombie(z, dt);
      skadMeg(z, dt);
      animerSoldat(z, t, dt, fart / 2);
    }
    // Zombier skyver hverandre litt fra hverandre
    if (!gjest) for (let i = 0; i < s.zombier.length; i++) for (let j = i + 1; j < s.zombier.length; j++) {
      const a = s.zombier[i].position, b = s.zombier[j].position;
      const ddx = a.x - b.x, ddz = a.z - b.z, d = Math.hypot(ddx, ddz);
      if (d < 0.8 && d > 0.001) { const k = (0.8 - d) / 2 / d; a.x += ddx * k; a.z += ddz * k; b.x -= ddx * k; b.z -= ddz * k; }
    }
    for (let i = s.døende.length - 1; i >= 0; i--) if (animerDød(s.døende[i], dt)) { scene.remove(s.døende[i]); s.døende.splice(i, 1); }
    if (s.hp <= 0 && !s.nede) {
      if (!nett || !medspillerLever()) return slutt(); // alene, eller begge er nede
      s.nede = true; s.hp = 0; s.holder = false; sikt(false); s.nedeTil = t + REVIVE.blør;
      hud.melding('DU ER NEDE', `${nett.medNavn} kan redde deg innen ${REVIVE.blør} s (hold E)`, 4);
    }
    if (vert && s.nede && !medspillerLever()) { nett.send('slutt', s.bølge); return slutt(); }

    // Helikopteret
    if (!gjest && (s.heliTil > t || heli.aktiv)) {
      heli.oppdater(dt, t, sp, s.heliTil > t, s.zombier, (z, fra) => {
        const mål = z.position.clone().setY(z.userData.y + 1.2 * z.scale.y);
        spor(fra, mål, 0xfff0b0);
        skad(z, 45, false, 'heli');
      });
    }

    for (let i = spor_.length - 1; i >= 0; i--) if (t > spor_[i].til) { scene.remove(spor_[i].l); spor_[i].l.geometry.dispose(); spor_.splice(i, 1); }
    gnister.oppdater(dt); jord.oppdater(dt);
    døgn.oppdater(dt, sp);
    kart.oppdater(t);

    const k = kjøpHer();
    hud.kjøp(k && (k.pris ? `${k.tekst}  <b>$${k.pris}</b>` : k.tekst) + (k?.under ? `<small>${k.under}</small>` : ''), !k || s.penger >= k.pris);
    const w = id ? våpenData(id) : null;
    hud.oppdater({
      s, kamera, kart, døgn, zombier: s.zombier,
      våpen: w && { navn: w.navn, mag: s.ammo[id].mag, reserve: s.ammo[id].reserve, maks: w.mag },
      slots: s.våpen.map((v, i) => ({ tast: i + 1, navn: v ? våpenData(v).navn : 'Tomt', aktiv: s.slot === i, tom: !v }))
        .concat(s.skjold ? [{ tast: 4, navn: 'Skjold', aktiv: s.slot === 'skjold' }] : []),
      kiste: kiste.tilstand !== 'borte' ? kiste.pos : null, iKrypt: krypt.erI(sp),
      oppdrag: s.nede && !s.blødd && nett ? `Nede – ${nett.medNavn} har ${Math.ceil(s.nedeTil - t)} s på å redde deg`
        : s.oppdrag.sone && !s.oppdrag.ferdig ? `Oppdrag: drep ${OPPDRAG.drap} i ${SONER[s.oppdrag.sone].navn} – ${s.oppdrag.drap}/${OPPDRAG.drap}` : '',
      spredning: w ? spredning(w) + Math.hypot(s.punch.x, s.punch.y) * 0.3 : 1,
      uav: s.uavTil > t ? s.uavTil - t : 0,
      heli: s.heliTil > t ? { igjen: s.heliTil - t, pos: heli.posisjon } : null,
      venn: medspiller?.synlig ? medspiller.pos : null,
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
    hud.slutt(s, () => { nett?.lukk(); motor.rydd(); vedSlutt(); });
  }
}
