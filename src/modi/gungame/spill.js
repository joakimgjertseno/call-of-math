import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagGnister } from '../../grafikk/effekter.js';
import { lagreProfil } from '../../profil/profil.js';
import { lagDøgn } from '../zombies/dognrytme.js';
import { VÅPEN, VEKT, sprengSkade } from '../zombies/vapen.js';
import { lagModell, PLASS } from '../zombies/modeller.js';
import { lagMedspiller } from '../zombies/medspiller.js';
import { byggArena, ARENA } from './arena.js';
import { STIGE, KNIVTRINN, KNIV, RESPAWN_SEK, HELSE_IGJEN, BOTNIVÅ, BOTNAVN, etterDrap } from './regler.js';
import { nyAi, oppdaterBot } from './bot.js';
import { lagHud, våpenNavn } from './hud.js';
import { SIKTE } from '../../spill/sikte.js';

// Selve GunGame-runden.
// oppsett = { bots: 0–10, vansk: 'lett' | 'middels' | 'vanskelig', hp: 1–100 }
// nett (co-op) = { rolle: 'vert' | 'gjest', send, på, vedLukket, lukk, medNavn } – eller null når du spiller alene.
//
// Verten (eller du alene) bestemmer alt: helse, drap, våpentrinn, bots og respawn.
// Gjesten styrer bare sin egen bevegelse, sender treffene sine til verten og får tilstanden tilbake ~15 ganger i sekundet.
// Alle deltakere har id: 'v' (verten / deg alene), 'g' (gjesten), 'b0'…'b9' (bots).
const XP_DRAP = 10, XP_SEIER = 100;
const UNIFORMER = [0x6b3a2a, 0x2f4a5c, 0x5c4a2f, 0x4a2f5c, 0x2f5c4a, 0x5c2f3a, 0x3a3a3a, 0x6a5a3a, 0x2a3f2a, 0x4f4f6a];

export function startSpill(rot, { profil, vedSlutt, oppsett, nett = null }) {
  const vert = !nett || nett.rolle === 'vert', gjest = nett?.rolle === 'gjest';
  const maksHp = oppsett.hp, botNivå = BOTNIVÅ[oppsett.vansk];

  // ---------- Oppsett ----------
  const motor = lagMotor(rot, { eksponering: 1.0, glød: [0.15, 0.3, 1.0], fov: 74 });
  const { scene, kamera } = motor;
  kamera.rotation.order = 'YXZ';
  const arena = byggArena(scene);
  const døgn = lagDøgn(scene, kamera, motor.renderer, { start: 95 }); // fast formiddagssol
  motor.vedRydd(() => døgn.rydd());
  const gnister = lagGnister(scene);
  const spiller = lagSpiller(motor, {
    start: new THREE.Vector3(0, 0, 20),
    hindringer: arena.hindringer,
    grenser: { minX: -ARENA + 0.6, maxX: ARENA - 0.6, minZ: -ARENA + 0.6, maxZ: ARENA - 0.6 },
    våpenValg: { lag: () => lagModell('pistol'), plass: PLASS.pistol },
    egneVåpentaster: true, kanKaste: false,
  });
  const vapen = spiller.vapen;
  const hud = lagHud(rot);

  // ---------- Deltakere ----------
  // styres: 'lokal' (deg), 'nett' (den andre spilleren), 'ai' (bot hos verten), 'fjern' (bot hos gjesten)
  function deltaker(id, navn, styres, farge) {
    const d = {
      id, navn, styres, type: styres === 'lokal' ? 'meg' : styres === 'nett' ? 'spiller' : 'bot',
      pos: new THREE.Vector3(), yaw: 0, pitch: 0, kne: false, hp: maksHp, maksHp, nivå: 0,
      død: false, respawnTil: 0, drap: 0, dødsfall: 0, sistSkadet: -99, sistSkadetAv: null,
      stikk: 0, sistStikk: -99, sistSkudd: -99, hørt: false, beveger: false,
    };
    if (styres !== 'lokal') {
      d.figur = lagMedspiller(scene, navn, { uniform: farge, navnFarge: '#ff9a8a', navnGjennomVegg: false });
      if (styres === 'nett' || styres === 'fjern') d.pos = d.figur.pos; // treffes der du ser figuren
    }
    if (styres === 'ai') { d.ai = nyAi(); d.botNivå = botNivå; }
    return d;
  }
  const deltakere = [];
  const navnV = gjest ? nett.medNavn : profil.navn, navnG = gjest ? profil.navn : nett?.medNavn;
  deltakere.push(deltaker('v', navnV, vert ? 'lokal' : 'nett', 0x2f4a6a));
  if (nett) deltakere.push(deltaker('g', navnG, gjest ? 'lokal' : 'nett', 0x2f4a6a));
  for (let i = 0; i < oppsett.bots; i++) deltakere.push(deltaker(`b${i}`, BOTNAVN[i], vert ? 'ai' : 'fjern', UNIFORMER[i]));
  const meg = deltakere.find((d) => d.styres === 'lokal');
  meg.pos = spiller.pos; // samme vektor: spillerkontrollen flytter deg
  const finn = (id) => deltakere.find((d) => d.id === id);
  const øye = (d) => new THREE.Vector3(d.pos.x, d.pos.y + (d.kne ? 0.9 : 1.6), d.pos.z);

  const s = {
    over: false, holder: false, nesteSkudd: 0, nesteStikk: 0, spray: 0, sistSkudd: -9, ladesTil: 0, mag: 0,
    kikkert: false, punch: new THREE.Vector2(), xp: 0, tavle: false,
  };
  let t = 0;
  if (location.search.includes('debug')) window.__com = { s, deltakere, meg, kamera, spiller, arena, tid: () => t, skad: (...a) => skad(...a), drep: (...a) => drep(...a) };

  // ---------- Treffbokser ----------
  // Kropp og hode som bokser rundt føttene (samme for spillere og bots)
  const kroppBoks = new THREE.Box3(), hodeBoks = new THREE.Box3(), treffPkt = new THREE.Vector3();
  function treffboks(d) {
    const p = d.pos, topp = d.kne ? 0.98 : 1.45, hode = d.kne ? 1.14 : 1.62;
    kroppBoks.min.set(p.x - 0.3, p.y, p.z - 0.3); kroppBoks.max.set(p.x + 0.3, p.y + topp, p.z + 0.3);
    hodeBoks.min.set(p.x - 0.17, p.y + hode - 0.17, p.z - 0.17); hodeBoks.max.set(p.x + 0.17, p.y + hode + 0.17, p.z + 0.17);
  }
  // Hva treffer et skudd først? Vegg/dekning eller en deltaker (hode før kropp)
  const ray = new THREE.Raycaster();
  ray.far = 200;
  function skudd(fra, dir, skytter) {
    ray.set(fra, dir);
    const vegg = ray.intersectObjects(arena.treffbare, false)[0];
    let best = { mål: null, hode: false, avstand: vegg ? vegg.distance : 200, punkt: vegg ? vegg.point.clone() : ray.ray.at(200, new THREE.Vector3()) };
    for (const d of deltakere) {
      if (d === skytter || d.død) continue;
      treffboks(d);
      for (const [boks, hode] of [[hodeBoks, true], [kroppBoks, false]]) {
        if (!ray.ray.intersectBox(boks, treffPkt)) continue;
        const a = treffPkt.distanceTo(fra);
        if (a < best.avstand) best = { mål: d, hode, avstand: a, punkt: treffPkt.clone() };
        break; // hodet treffes før kroppen
      }
    }
    return best;
  }

  // ---------- Lysspor ----------
  const spormat = new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.85 });
  const spor_ = [];
  let sporUt = []; // sendes til den andre spilleren
  function spor(fra, til, send = true) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([fra.clone(), til.clone()]), spormat);
    scene.add(l);
    spor_.push({ l, til: t + 0.05 });
    if (nett && send && sporUt.length < 30) sporUt.push([fra.x, fra.y, fra.z, til.x, til.y, til.z].map((v) => +v.toFixed(2)));
  }

  // ---------- Ditt våpen ----------
  const aktivId = () => STIGE[meg.nivå];
  const erKniv = () => meg.nivå === KNIVTRINN;
  function taFram() {
    sikt(false);
    s.ladesTil = 0; vapen.lad(false); s.spray = 0;
    if (erKniv()) { vapen.settAktiv('kniv'); return; }
    const id = aktivId();
    vapen.byttModell({ lag: () => lagModell(VÅPEN[id].modell), plass: PLASS[id] });
    vapen.settAktiv('våpen');
    s.mag = VÅPEN[id].mag;
    s.nesteSkudd = t + 0.35;
  }
  let visteNivå = 0;
  function sjekkNivå() { // nivået kan endres av drap, knivstikk eller (for gjesten) av verten
    if (meg.nivå === visteNivå) return;
    const opp = meg.nivå > visteNivå;
    visteNivå = meg.nivå;
    taFram();
    if (opp) hud.melding(erKniv() ? 'SISTE TRINN: KNIV' : `${meg.nivå + 1}. ${våpenNavn(aktivId()).toUpperCase()}`, erKniv() ? 'Drep noen med kniven for å vinne' : 'Neste våpen', 2);
    else hud.melding(`TILBAKE TIL ${våpenNavn(aktivId()).toUpperCase()}`, 'Du ble knivstukket – 3 våpen ned', 2.5);
  }
  function sikt(på) {
    const id = aktivId();
    if (på && (erKniv() || s.ladesTil || meg.død)) return;
    if (på === s.kikkert) return;
    s.kikkert = på;
    const kikkert = på && VÅPEN[id].kikkert;
    kamera.fov = !på ? 74 : kikkert ? 22 : SIKTE.fov;
    kamera.updateProjectionMatrix();
    vapen.vis(!kikkert);
    vapen.sikt(på && !kikkert);
    spiller.kontroll.pointerSpeed = !på ? 1 : kikkert ? SIKTE.kikkertMus : SIKTE.mus;
    hud.kikkert(kikkert, på);
  }
  function spredning(v) {
    const st = spiller.tilstand;
    let g = v.spredning + (st.fart.length() / 4.6) * (v.id === 'pistol' ? 1.2 : v.id === 'mp' ? 1.4 : 3.2);
    if (!st.påBakken) g += 5;
    if (st.kne) g *= 0.65;
    if (v.kikkert && !s.kikkert) g += 4;
    if (s.kikkert && !v.kikkert) g *= SIKTE.presisjon;
    return g;
  }

  // ---------- Skyting (spray og rekyl som i Zombies) ----------
  const retning = new THREE.Vector3(), munning = new THREE.Vector3(), grad = Math.PI / 180;
  function skyt() {
    if (erKniv() || s.over || meg.død || !spiller.låst || t < s.nesteSkudd || s.ladesTil) return;
    const v = VÅPEN[aktivId()];
    if (s.mag <= 0) { s.holder = false; return lad(); }
    s.mag--;
    const intervall = 60 / v.rpm;
    s.nesteSkudd = t + intervall;
    if (t - s.sistSkudd > Math.max(0.3, intervall * 1.8)) s.spray = 0;
    const [mx, my] = v.rekyl[Math.min(s.spray, v.rekyl.length - 1)];
    s.spray++; s.sistSkudd = t; meg.sistSkudd = t;
    const spr = spredning(v);
    kamera.localToWorld(munning.set(0.18, -0.16, -0.7));
    const skade = new Map(); // hagla: samle alle haglene per mål
    let h;
    for (let k = 0; k < (v.hagl || 1); k++) {
      // Gjennom sniperkikkerten går kula nøyaktig der trådkorset er
      const iKikkert = s.kikkert && v.kikkert;
      const r = iKikkert ? 0 : spr * Math.sqrt(Math.random()), θ = Math.random() * Math.PI * 2;
      const ox = iKikkert ? 0 : mx - s.punch.x + Math.cos(θ) * r, oy = iKikkert ? 0 : my - s.punch.y + Math.sin(θ) * r;
      retning.set(Math.tan(ox * grad), Math.tan(oy * grad), -1).normalize().applyQuaternion(kamera.quaternion);
      h = skudd(kamera.position, retning, meg);
      if (h.mål) {
        const fall = h.avstand > 40 && !v.kikkert ? 0.8 : 1;
        const før = skade.get(h.mål) || { mengde: 0, hode: false };
        skade.set(h.mål, { mengde: før.mengde + v.skade * (h.hode ? v.hode : 1) * fall, hode: før.hode || h.hode });
        gnister.utløs(h.punkt, 0x8a1a10);
      } else gnister.utløs(h.punkt, 0xd8c49a);
      if (k < 3) spor(munning, h.punkt);
    }
    for (const [mål, { mengde, hode }] of skade) skad(mål, mengde, hode, meg, false);
    if (v.eksplosjon) eksplosjon(h.punkt, meg, v, h.mål);
    s.punch.set(mx * 0.45, my * 0.45);
    vapen.skyt(v.hagl ? 2 : v.kikkert ? 2.5 : 1);
    if (!v.auto) s.holder = false;
    if (s.mag <= 0) lad();
  }
  // Bazooka: skade i en radius rundt treffpunktet, også på den som skyter (ikke en gang til på den som ble truffet direkte).
  // Skytteren tar skaden sist, så de andre rekker å bli truffet først.
  const sentrum = new THREE.Vector3();
  function eksplosjon(punkt, skytter, v, direkte) {
    for (let k = 0; k < 6; k++) gnister.utløs(punkt, k % 2 ? 0xff8a30 : 0xffd060);
    for (const d of [...deltakere.filter((q) => q !== skytter), skytter]) {
      if (d === direkte || d.død) continue;
      const y = THREE.MathUtils.clamp(punkt.y, d.pos.y, d.pos.y + 1.8); // nærmeste punkt på kroppen
      const skade = sprengSkade(v.eksplosjon, punkt.distanceTo(sentrum.set(d.pos.x, y, d.pos.z)));
      if (skade > 0) skad(d, skade, false, skytter, false);
    }
  }

  function lad() {
    if (erKniv() || s.ladesTil) return;
    const v = VÅPEN[aktivId()];
    if (s.mag >= v.mag) return;
    sikt(false);
    s.ladesTil = t + v.ladetid;
    vapen.lad(true);
  }

  // ---------- Kniv (F når som helst, klikk på siste trinn) ----------
  function stikk() {
    if (s.over || meg.død || !spiller.låst || t < s.nesteStikk) return;
    s.nesteStikk = t + KNIV.tid;
    vapen.stikk();
    const mål = nærmesteForan(meg, kamera.rotation.y);
    if (mål) {
      skad(mål, 0, false, meg, true);
      gnister.utløs(mål.pos.clone().setY(mål.pos.y + 1.1), 0x8a1a10);
    }
  }
  function nærmesteForan(fra, yaw) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = null, bestD = KNIV.rekkevidde;
    for (const d of deltakere) {
      if (d === fra || d.død) continue;
      const dx = d.pos.x - fra.pos.x, dz = d.pos.z - fra.pos.z, l = Math.hypot(dx, dz);
      if (l < bestD && (dx * fx + dz * fz) / (l || 1) > 0.5 && Math.abs(d.pos.y - fra.pos.y) < 1.6) { best = d; bestD = l; }
    }
    return best;
  }

  // ---------- Skade, drap og nivåer (bare verten bestemmer) ----------
  function skad(mål, mengde, hode, skytter, kniv) {
    if (s.over || mål.død || skytter.død) return;
    if (skytter === meg && mål !== meg) hud.treff(hode);
    if (gjest) { if (skytter === meg) nett.send('treff', { id: mål.id, skade: mengde, hode, kniv }); return; }
    mål.sistSkadet = t; mål.sistSkadetAv = skytter.id;
    if (mål === meg) hud.skadet();
    if (kniv) {
      // To stikk dreper alltid. Det første tar halve helsa (men aldri livet).
      if (mål.stikk >= 1 && t - mål.sistStikk < KNIV.glemmer) return drep(mål, skytter, true, false);
      mål.stikk = 1; mål.sistStikk = t;
      mål.hp = Math.max(Math.min(mål.hp, 0.5), mål.hp - mål.maksHp / 2);
      return;
    }
    mål.hp -= mengde;
    if (mål.hp <= 0) drep(mål, skytter, false, hode);
  }
  function drep(offer, drapsmann, kniv, hode) {
    if (offer.død || s.over) return;
    offer.død = true; offer.hp = 0; offer.dødsfall++; offer.respawnTil = t + RESPAWN_SEK; offer.stikk = 0;
    const selv = offer === drapsmann; // sprengte seg selv: ingen opprykk
    if (!selv) drapsmann.drap++;
    const våpen = kniv ? 'Kniv' : våpenNavn(STIGE[drapsmann.nivå]);
    const r = selv ? { drapsmann: drapsmann.nivå, offer: offer.nivå, vinner: false } : etterDrap(drapsmann.nivå, offer.nivå, kniv);
    drapsmann.nivå = r.drapsmann; offer.nivå = r.offer;
    const tekst = `${drapsmann.navn} <span>[${våpen}]</span> ${offer.navn}${hode ? ' <b>✸</b>' : ''}${kniv && !r.vinner ? ' <i>−3</i>' : ''}`;
    feed(tekst, drapsmann === meg || offer === meg);
    if (drapsmann === meg && !selv) xp(XP_DRAP);
    const dødTekst = selv ? `Du sprengte deg selv (${våpen})` : `Drept av ${drapsmann.navn} (${våpen})${kniv ? ' – 3 våpen tilbake' : ''}`;
    if (offer === meg) dø(dødTekst);
    if (vert && nett) {
      nett.send('feed', tekst);
      if (offer.id === 'g') nett.send('død', dødTekst);
      if (drapsmann.id === 'g' && !selv) nett.send('drap', 1);
    }
    if (r.vinner) slutt(drapsmann);
  }
  function feed(tekst, meg_) { hud.drap(tekst, meg_); }
  function xp(n) { s.xp += n; profil.xp += n; }
  function dø(tekst) {
    s.holder = false; sikt(false);
    vapen.vis(false);
    hud.død(true, tekst);
  }
  function levIgjen(p, yaw) { // du respawner
    spiller.teleporter(p, yaw);
    hud.død(false);
    vapen.vis(true);
    taFram();
  }

  // ---------- Respawn lengst unna andre ----------
  function spawnPunkt(d) {
    const andre = deltakere.filter((q) => q !== d && !q.død);
    const kandidater = arena.punkter.map((p) => ({ p, avstand: andre.length ? Math.min(...andre.map((q) => Math.hypot(q.pos.x - p.x, q.pos.z - p.z))) : Math.random() }));
    kandidater.sort((a, b) => b.avstand - a.avstand);
    return kandidater[Math.floor(Math.random() * Math.min(4, kandidater.length))].p; // litt tilfeldig blant de beste
  }
  function respawn(d) {
    const p = spawnPunkt(d);
    const yaw = Math.atan2(p.x, p.z); // se inn mot midten
    d.død = false; d.hp = d.maksHp; d.stikk = 0; d.sistSkadet = -99; d.kne = false; d.yaw = yaw;
    if (d === meg) {
      levIgjen(new THREE.Vector3(p.x, 0, p.z), yaw);
    } else if (d.styres === 'ai') {
      d.pos.set(p.x, 0, p.z); d.ai = nyAi();
      d.figur.sett([p.x, 0, p.z, yaw, 0], modellFor(d), false, { direkte: true });
    } else if (d.styres === 'nett') { // gjesten flytter seg selv
      d.figur.sett([p.x, 0, p.z, yaw, 0], modellFor(d), false, { direkte: true });
      d.ignorerPosTil = t + 0.5;
      nett.send('spawn', [p.x, 0, p.z, yaw]);
    }
  }
  const modellFor = (d) => (d.nivå === KNIVTRINN ? null : VÅPEN[STIGE[d.nivå]].modell);
  // Alle starter spredt utover
  // (gjesten venter til den sier «klar», ellers kan startposisjonen komme før den lytter)
  if (vert) for (const d of deltakere) { d.død = true; if (d.styres === 'nett') d.respawnTil = Infinity; else respawn(d); }

  // ---------- Bots (hos verten) ----------
  const verden = {
    deltakere, arena, t: 0, øye,
    skyt(b, dir, v, førsteHagl) {
      b.sistSkudd = t;
      const fra = øye(b);
      const h = skudd(fra, dir, b);
      if (h.mål) {
        const fall = h.avstand > 40 && !v.kikkert ? 0.8 : 1;
        skad(h.mål, v.skade * (h.hode ? v.hode : 1) * fall, h.hode, b, false);
        if (førsteHagl) gnister.utløs(h.punkt, 0x8a1a10);
      }
      if (førsteHagl) spor(b.figur.munning(munning), h.punkt);
      if (v.eksplosjon) eksplosjon(h.punkt, b, v, h.mål);
    },
    stikk(b, mål) { skad(mål, 0, false, b, true); },
  };

  // ---------- Co-op ----------
  let sendTil = 0;
  function coopFrame() {
    if (t < sendTil) return;
    sendTil = t + 1 / 15;
    const r = (v) => +v.toFixed(3);
    if (gjest) {
      const p = spiller.pos;
      nett.send('pos', { p: [p.x, p.y, p.z, kamera.rotation.y, kamera.rotation.x].map(r), kne: spiller.tilstand.kne, spor: sporUt, skjøt: t - meg.sistSkudd < 0.3 });
    } else {
      nett.send('tilstand', {
        d: deltakere.map((d) => [d.id, r(d.pos.x), r(d.pos.y), r(d.pos.z), r(d.styres === 'lokal' ? kamera.rotation.y : d.yaw), r(d.styres === 'lokal' ? kamera.rotation.x : d.pitch),
          (d.styres === 'lokal' ? spiller.tilstand.kne : d.kne) ? 1 : 0, Math.ceil(d.hp * 10) / 10, d.nivå, d.død ? 1 : 0, d.drap, d.dødsfall, t - d.sistSkudd < 1.5 ? 1 : 0]),
        spor: sporUt,
      });
    }
    sporUt = [];
  }
  if (nett) {
    nett.vedLukket(() => {
      if (s.over) return;
      if (gjest) return slutt(null, 'Mistet kontakten med verten');
      const g = finn('g');
      g.figur.fjern();
      deltakere.splice(deltakere.indexOf(g), 1);
      hud.melding(`${nett.medNavn.toUpperCase()} KOBLET FRA`, 'Du spiller videre mot botene', 4);
    });
    nett.på('feed', (tekst) => feed(tekst, false));
  }
  if (vert && nett) {
    nett.på('pos', (d) => {
      const g = finn('g');
      if (!g || g.død || t < (g.ignorerPosTil || 0)) return;
      g.figur.sett(d.p, modellFor(g), false, { kne: d.kne });
      g.yaw = d.p[3]; g.pitch = d.p[4]; g.kne = d.kne;
      if (d.skjøt) g.sistSkudd = t;
      for (const q of d.spor || []) spor(new THREE.Vector3(q[0], q[1], q[2]), new THREE.Vector3(q[3], q[4], q[5]), false);
    });
    nett.på('klar', () => { const g = finn('g'); if (g?.respawnTil === Infinity) g.respawnTil = t; });
    nett.på('treff', (d) => {
      const g = finn('g'), mål = finn(d.id);
      if (g && mål && !g.død) skad(mål, d.skade, d.hode, g, d.kniv);
    });
  }
  if (gjest) {
    nett.på('tilstand', (m) => {
      for (const [id, x, y, z, yaw, pitch, kne, hp, nivå, død, drap, dødsfall, hørt] of m.d) {
        const d = finn(id);
        if (!d) continue;
        if (d === meg) {
          if (hp < meg.hp - 0.5 && !død) hud.skadet();
          meg.hp = hp; meg.nivå = nivå; meg.drap = drap; meg.dødsfall = dødsfall;
          if (død && !meg.død) { meg.død = true; meg.respawnTil = t + RESPAWN_SEK; dø(meg.dødTekst || 'Du døde'); }
          continue;
        }
        const varDød = d.død;
        Object.assign(d, { yaw, pitch, kne: !!kne, hp, nivå, død: !!død, drap, dødsfall, hørt: !!hørt });
        d.figur.sett([x, y, z, yaw, pitch], modellFor(d), !!død, { kne: !!kne, direkte: varDød && !død });
      }
      for (const q of m.spor || []) spor(new THREE.Vector3(q[0], q[1], q[2]), new THREE.Vector3(q[3], q[4], q[5]), false);
    });
    nett.på('død', (tekst) => { meg.dødTekst = tekst; if (meg.død) hud.død(true, tekst); });
    nett.på('spawn', ([x, y, z, yaw]) => {
      meg.død = false; meg.hp = maksHp; meg.dødTekst = null;
      levIgjen(new THREE.Vector3(x, y, z), yaw);
    });
    nett.på('drap', () => xp(XP_DRAP));
    nett.på('slutt', (id) => slutt(finn(id)));
    meg.død = true; meg.respawnTil = Infinity; // til verten sender startplassen
    nett.send('klar', 1);
  }

  // ---------- Input ----------
  const pause = lagPause(motor, spiller, { vis: (på) => hud.pause(på), erOver: () => s.over });
  motor.lytt(window, 'keydown', (e) => {
    if (e.code === 'Tab') { e.preventDefault(); hud.tavle(true); return; }
    if (pause.på || e.repeat || !spiller.låst) return;
    if (e.code === 'KeyR') lad();
    if (e.code === 'KeyF' || e.code === 'KeyV') stikk();
  });
  motor.lytt(window, 'keyup', (e) => { if (e.code === 'Tab') hud.tavle(false); });
  motor.lytt(window, 'mousedown', (e) => {
    if (!spiller.låst) return;
    if (e.button === 2) return erKniv() ? stikk() : sikt(true);
    if (e.button !== 0) return;
    if (erKniv()) return stikk();
    s.holder = true; skyt();
  });
  motor.lytt(window, 'mouseup', (e) => { if (e.button === 0) s.holder = false; if (e.button === 2) sikt(false); });
  hud.pauseKnapp(() => pause.sett(false), () => slutt(null, 'Du avsluttet runden'));

  // ---------- Løkke ----------
  const sistPunch = new THREE.Vector2();
  taFram();
  hud.melding('GUN GAME', 'Drep for å få neste våpen. Siste trinn: kniv.', 3);
  motor.start((dt) => {
    if (s.over || (pause.på && !nett)) return;
    t += dt; verden.t = t;
    const id = aktivId(), v = erKniv() ? null : VÅPEN[id];
    spiller.tilstand.fartFaktor = (VEKT[id] || 1.05) * (s.kikkert ? 0.6 : 1);
    spiller.oppdater(dt, t, !meg.død);
    meg.yaw = kamera.rotation.y; meg.pitch = kamera.rotation.x; meg.kne = spiller.tilstand.kne;
    if (!meg.død) sjekkNivå(); // nytt våpen (og melding) først når du lever igjen
    if (s.ladesTil && t >= s.ladesTil) { s.ladesTil = 0; vapen.lad(false); if (v) s.mag = v.mag; }
    if (s.holder && v?.auto) skyt();

    // Rekylen slipper når du ikke skyter
    if (v && t - s.sistSkudd > Math.max(0.12, 60 / v.rpm * 1.5)) s.punch.multiplyScalar(Math.max(0, 1 - dt * 7));
    kamera.rotation.x = THREE.MathUtils.clamp(kamera.rotation.x + (s.punch.y - sistPunch.y) * grad, -1.55, 1.55);
    kamera.rotation.y -= (s.punch.x - sistPunch.x) * grad;
    sistPunch.copy(s.punch);

    if (vert) {
      for (const d of deltakere) {
        if (d.død) { if (t >= d.respawnTil) respawn(d); continue; }
        if (t - d.sistSkadet > HELSE_IGJEN.vent) d.hp = Math.min(d.maksHp, d.hp + HELSE_IGJEN.perSek * dt * d.maksHp / 100);
        if (d.stikk && t - d.sistStikk > KNIV.glemmer) d.stikk = 0;
        d.hørt = t - d.sistSkudd < 1.5;
        if (d.styres === 'ai') {
          oppdaterBot(d, dt, verden);
          if (s.over) return;
          d.figur.sett([d.pos.x, d.pos.y, d.pos.z, d.yaw, d.pitch], modellFor(d), false, { kne: d.kne, direkte: true });
        }
      }
      for (const d of deltakere) if (d.død && d.figur && d.styres !== 'fjern') d.figur.sett([d.pos.x, d.pos.y, d.pos.z, d.yaw, 0], modellFor(d), true, { direkte: true });
    }
    for (const d of deltakere) d.figur?.oppdater(dt);
    if (nett) coopFrame();

    for (let i = spor_.length - 1; i >= 0; i--) if (t > spor_[i].til) { scene.remove(spor_[i].l); spor_[i].l.geometry.dispose(); spor_.splice(i, 1); }
    gnister.oppdater(dt);
    døgn.oppdater(0, spiller.pos); // sola står stille
    arena.oppdater(t);

    hud.oppdater({
      meg, deltakere, kamera, arena,
      våpen: v && { navn: v.navn, mag: s.mag, maks: v.mag, lader: !!s.ladesTil },
      spredning: v ? spredning(v) + Math.hypot(s.punch.x, s.punch.y) * 0.3 : 1,
      respawnOm: meg.død && meg.respawnTil < Infinity ? Math.max(0, meg.respawnTil - t) : null,
    });
  });
  spiller.lås();

  // ---------- Slutt ----------
  // vinner = deltakeren som vant, eller null (avsluttet / mistet kontakten – grunn vises)
  function slutt(vinner, grunn = '') {
    if (s.over) return;
    s.over = true;
    sikt(false);
    if (vert && nett && vinner) nett.send('slutt', vinner.id);
    if (vinner === meg) xp(XP_SEIER);
    lagreProfil(profil);
    spiller.lås_opp();
    hud.pause(false); hud.død(false);
    hud.slutt(vinner, grunn, deltakere, s.xp, () => { nett?.lukk(); motor.rydd(); vedSlutt(); });
  }
}
