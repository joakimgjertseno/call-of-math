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
import { byggArena } from './arena.js';
import { STIGE, KNIV, RESPAWN_SEK, HELSE_IGJEN, BOTNIVÅ, BOTNAVN, etterDrap, FFA, HOVEDVÅPEN, SEKUNDÆR, BOWIE_SKALA } from './regler.js';
import { nyAi, oppdaterBot } from './bot.js';
import { lagHud, våpenNavn } from './hud.js';
import { SIKTE } from '../../spill/sikte.js';

// Selve runden i GunGame og Free for all (samme bane, våpen, bots og nettkode – bare reglene er ulike).
// oppsett = { modus: 'gungame' | 'ffa', bots: 0–10, vansk: 'lett' | 'middels' | 'vanskelig', hp: 1–100 }
// spillere = [{ id, navn, våpen: [hoved, sekundær] }] – menneskene i runden (våpen bare i Free for all)
// nett = gruppe fra coop.js ({ rolle, send, sendTil, på, vedLukket, lukk }) – eller null når du spiller alene.
//
// Verten (eller du alene) bestemmer alt: helse, drap, våpentrinn, bots og respawn.
// Gjestene styrer bare sin egen bevegelse og sitt våpenbytte, sender treffene sine til verten og får tilstanden tilbake ~15 ganger i sekundet.
// Alle deltakere har id: 'v' (verten / deg alene), 'g1'…'g3' (gjester), 'b0'…'b9' (bots).
const XP_DRAP = 10, XP_SEIER = 100;
const UNIFORMER = [0x6b3a2a, 0x2f4a5c, 0x5c4a2f, 0x4a2f5c, 0x2f5c4a, 0x5c2f3a, 0x3a3a3a, 0x6a5a3a, 0x2a3f2a, 0x4f4f6a];

export function startSpill(rot, { profil, vedSlutt, oppsett, nett = null, spillere = null, megId = 'v' }) {
  const vert = !nett || nett.rolle === 'vert', gjest = nett?.rolle === 'gjest';
  const maksHp = oppsett.hp, botNivå = BOTNIVÅ[oppsett.vansk];
  const ffa = oppsett.modus === 'ffa';
  spillere ||= [{ id: 'v', navn: profil.navn, våpen: oppsett.våpen }];

  // ---------- Oppsett ----------
  const motor = lagMotor(rot, { eksponering: 1.0, glød: [0.15, 0.3, 1.0], fov: 74 });
  const { scene, kamera } = motor;
  kamera.rotation.order = 'YXZ';
  const arena = byggArena(scene, { halvdeler: ffa ? 2 : 1 });
  const døgn = lagDøgn(scene, kamera, motor.renderer, { start: 95 }); // fast formiddagssol
  motor.vedRydd(() => døgn.rydd());
  const gnister = lagGnister(scene);
  const spiller = lagSpiller(motor, {
    start: new THREE.Vector3(0, 0, 20),
    hindringer: arena.hindringer,
    grenser: { minX: -arena.gx + 0.6, maxX: arena.gx - 0.6, minZ: -arena.gz + 0.6, maxZ: arena.gz - 0.6 },
    våpenValg: { lag: () => lagModell('pistol'), plass: PLASS.pistol },
    egneVåpentaster: true, kanKaste: false,
  });
  const vapen = spiller.vapen;
  const hud = lagHud(rot, { ffa });

  // ---------- Deltakere ----------
  // styres: 'lokal' (deg), 'nett' (en annen spiller), 'ai' (bot hos verten), 'fjern' (bot hos gjesten)
  // våpen: [hoved, sekundær] og aktiv: 0 | 1 (Free for all). vid = våpenet i hånda nå.
  function deltaker(id, navn, styres, farge, våpen = null) {
    const d = {
      id, navn, styres, type: styres === 'lokal' ? 'meg' : styres === 'nett' ? 'spiller' : 'bot',
      pos: new THREE.Vector3(), yaw: 0, pitch: 0, kne: false, hp: maksHp, maksHp, nivå: 0,
      død: false, respawnTil: 0, drap: 0, dødsfall: 0, sistSkadet: -99, sistSkadetAv: null,
      stikk: 0, sistStikk: -99, sistSkudd: -99, hørt: false, beveger: false,
      våpen: våpen || ['ak', 'pistol'], aktiv: 0,
    };
    d.vid = ffa ? d.våpen[0] : STIGE[0];
    if (styres !== 'lokal') {
      d.figur = lagMedspiller(scene, navn, { uniform: farge, navnFarge: '#ff9a8a', navnGjennomVegg: false });
      if (styres === 'nett' || styres === 'fjern') d.pos = d.figur.pos; // treffes der du ser figuren
    }
    if (styres === 'ai') { d.ai = nyAi(); d.botNivå = botNivå; }
    return d;
  }
  const deltakere = [];
  for (const sp of spillere) deltakere.push(deltaker(sp.id, sp.navn, sp.id === megId ? 'lokal' : 'nett', 0x2f4a6a, sp.våpen));
  const tilfeldig = (liste) => liste[Math.floor(Math.random() * liste.length)];
  for (let i = 0; i < oppsett.bots; i++) deltakere.push(deltaker(`b${i}`, BOTNAVN[i], vert ? 'ai' : 'fjern', UNIFORMER[i], [tilfeldig(HOVEDVÅPEN), tilfeldig(Object.keys(SEKUNDÆR))]));
  const meg = deltakere.find((d) => d.styres === 'lokal');
  meg.pos = spiller.pos; // samme vektor: spillerkontrollen flytter deg
  const finn = (id) => deltakere.find((d) => d.id === id);
  // Våpenet i hånda: trinnet på stigen i GunGame, valgt våpen i Free for all
  const våpenId = (d) => (ffa ? d.vid : STIGE[d.nivå]);
  const erKnivId = (id) => id === 'kniv' || id === 'bowie';
  // Kniven på F: Bowie hvis du valgte den som sekundærvåpen
  const knivFor = (d) => (ffa && d.våpen[1] === 'bowie' ? 'bowie' : 'kniv');
  const øye = (d) => new THREE.Vector3(d.pos.x, d.pos.y + (d.kne ? 0.9 : 1.6), d.pos.z);

  const s = {
    over: false, holder: false, nesteSkudd: 0, nesteStikk: 0, spray: 0, sistSkudd: -9, ladesTil: 0, mag: 0,
    kikkert: false, punch: new THREE.Vector2(), xp: 0, tavle: false, mager: {}, // mager: kuler igjen per våpen (Free for all)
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
  const aktivId = () => våpenId(meg);
  const erKniv = () => erKnivId(aktivId());
  vapen.knivSkala(knivFor(meg) === 'bowie' ? BOWIE_SKALA : 1);
  function taFram() {
    sikt(false);
    s.ladesTil = 0; vapen.lad(false); s.spray = 0;
    if (erKniv()) { vapen.settAktiv('kniv'); return; }
    const id = aktivId();
    vapen.byttModell({ lag: () => lagModell(VÅPEN[id].modell), plass: PLASS[id] });
    vapen.settAktiv('våpen');
    s.mag = ffa ? s.mager[id] ?? VÅPEN[id].mag : VÅPEN[id].mag;
    s.nesteSkudd = t + 0.35;
  }
  // Free for all: 1 = hovedvåpen, 2 = sekundærvåpen (musehjulet bytter)
  function bytt(i) {
    if (!ffa || i === meg.aktiv || meg.død || s.over) return;
    if (!erKniv()) s.mager[aktivId()] = s.mag;
    meg.aktiv = i; meg.vid = meg.våpen[i];
    taFram();
  }
  let visteNivå = 0;
  function sjekkNivå() { // nivået kan endres av drap, knivstikk eller (for gjesten) av verten
    if (ffa || meg.nivå === visteNivå) return;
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
      skad(mål, 0, false, meg, knivFor(meg));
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
  // kniv = false | 'kniv' | 'bowie'
  function skad(mål, mengde, hode, skytter, kniv) {
    if (s.over || mål.død || skytter.død) return;
    if (skytter === meg && mål !== meg) hud.treff(hode);
    if (gjest) { if (skytter === meg) nett.send('treff', { id: mål.id, skade: mengde, hode, kniv }); return; }
    mål.sistSkadet = t; mål.sistSkadetAv = skytter.id;
    if (mål === meg) hud.skadet();
    if (kniv) {
      // Bowie dreper på ett stikk. Ellers dreper to stikk alltid; det første tar halve helsa (men aldri livet).
      if (kniv === 'bowie') return drep(mål, skytter, kniv, false);
      if (mål.stikk >= 1 && t - mål.sistStikk < KNIV.glemmer) return drep(mål, skytter, kniv, false);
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
    const våpen = våpenNavn(kniv || våpenId(drapsmann));
    // GunGame: stigen (kniv-drap sender offeret 3 tilbake). Free for all: først til FFA.mål drap.
    const r = selv || ffa ? { drapsmann: drapsmann.nivå, offer: offer.nivå, vinner: ffa && drapsmann.drap >= FFA.mål } : etterDrap(drapsmann.nivå, offer.nivå, kniv);
    drapsmann.nivå = r.drapsmann; offer.nivå = r.offer;
    const tilbake = kniv && !ffa && !r.vinner;
    const tekst = `${drapsmann.navn} <span>[${våpen}]</span> ${offer.navn}${hode ? ' <b>✸</b>' : ''}${tilbake ? ' <i>−3</i>' : ''}`;
    feed(tekst, drapsmann === meg || offer === meg);
    if (drapsmann === meg && !selv) xp(XP_DRAP);
    const dødTekst = selv ? `Du sprengte deg selv (${våpen})` : `Drept av ${drapsmann.navn} (${våpen})${tilbake ? ' – 3 våpen tilbake' : ''}`;
    if (offer === meg) dø(dødTekst);
    if (vert && nett) {
      nett.send('feed', tekst);
      if (offer.styres === 'nett') nett.sendTil(offer.id, 'død', dødTekst);
      if (drapsmann.styres === 'nett' && !selv) nett.sendTil(drapsmann.id, 'drap', 1);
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
  function levIgjen(p, yaw) { // du respawner (med hovedvåpenet og fulle magasiner i Free for all)
    spiller.teleporter(p, yaw);
    hud.død(false);
    vapen.vis(true);
    if (ffa) { s.mager = {}; meg.aktiv = 0; meg.vid = meg.våpen[0]; }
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
      if (ffa) d.vid = d.våpen[0]; // bots holder seg til hovedvåpenet (kniven har de på F)
      d.figur.sett([p.x, 0, p.z, yaw, 0], modellFor(d), false, { direkte: true });
    } else if (d.styres === 'nett') { // gjesten flytter seg selv
      if (ffa) { d.aktiv = 0; d.vid = d.våpen[0]; }
      d.figur.sett([p.x, 0, p.z, yaw, 0], modellFor(d), false, { direkte: true });
      d.ignorerPosTil = t + 0.5;
      nett.sendTil(d.id, 'spawn', [p.x, 0, p.z, yaw]);
    }
  }
  const modellFor = (d) => (erKnivId(våpenId(d)) ? null : VÅPEN[våpenId(d)].modell);
  // Alle starter spredt utover
  // (gjesten venter til den sier «klar», ellers kan startposisjonen komme før den lytter)
  if (vert) for (const d of deltakere) { d.død = true; if (d.styres === 'nett') d.respawnTil = Infinity; else respawn(d); }

  // ---------- Bots (hos verten) ----------
  const verden = {
    deltakere, arena, t: 0, øye, våpenId, erKnivId,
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
    stikk(b, mål) { skad(mål, 0, false, b, knivFor(b)); },
  };

  // ---------- Co-op ----------
  let sendTil = 0;
  function coopFrame() {
    if (t < sendTil) return;
    sendTil = t + 1 / 15;
    const r = (v) => +v.toFixed(3);
    if (gjest) {
      const p = spiller.pos;
      nett.send('pos', { p: [p.x, p.y, p.z, kamera.rotation.y, kamera.rotation.x].map(r), kne: spiller.tilstand.kne, spor: sporUt, skjøt: t - meg.sistSkudd < 0.3, v: meg.vid });
    } else {
      nett.send('tilstand', {
        d: deltakere.map((d) => [d.id, r(d.pos.x), r(d.pos.y), r(d.pos.z), r(d.styres === 'lokal' ? kamera.rotation.y : d.yaw), r(d.styres === 'lokal' ? kamera.rotation.x : d.pitch),
          (d.styres === 'lokal' ? spiller.tilstand.kne : d.kne) ? 1 : 0, Math.ceil(d.hp * 10) / 10, d.nivå, d.død ? 1 : 0, d.drap, d.dødsfall, t - d.sistSkudd < 1.5 ? 1 : 0, d.vid]),
        spor: sporUt,
      });
    }
    sporUt = [];
  }
  // Mistet kontakten med en gjest: fjern den (gjesten: runden er over når verten er borte)
  function fjernSpiller(id) {
    if (s.over) return;
    if (gjest) return slutt(null, 'Mistet kontakten med verten');
    const g = finn(id);
    if (!g) return;
    g.figur.fjern();
    deltakere.splice(deltakere.indexOf(g), 1);
    hud.melding(`${g.navn.toUpperCase()} KOBLET FRA`, 'Dere andre spiller videre', 4);
    nett.send('borte', id);
  }
  // En spiller som lukker fanen merkes ofte først etter lang tid, så den regnes som borte etter BORTE_SEK uten meldinger
  const BORTE_SEK = 20;
  function sjekkBorte() {
    if (gjest) { if (t - (meg.sistHørtVert ?? t) > BORTE_SEK) fjernSpiller('v'); return; }
    for (const d of deltakere) if (d.styres === 'nett' && d.sistHørt !== undefined && t - d.sistHørt > BORTE_SEK) fjernSpiller(d.id);
  }
  if (nett) {
    nett.vedLukket((id) => fjernSpiller(id));
    nett.på('feed', (tekst) => feed(tekst, false));
    nett.på('borte', (id) => { const g = finn(id); if (g && g !== meg) { g.figur.fjern(); deltakere.splice(deltakere.indexOf(g), 1); } });
  }
  if (vert && nett) {
    nett.på('pos', (d, id) => {
      const g = finn(id);
      if (g) g.sistHørt = t;
      if (!g || g.død || t < (g.ignorerPosTil || 0)) return;
      if (ffa && g.våpen.includes(d.v)) g.vid = d.v;
      g.figur.sett(d.p, modellFor(g), false, { kne: d.kne });
      g.yaw = d.p[3]; g.pitch = d.p[4]; g.kne = d.kne;
      if (d.skjøt) g.sistSkudd = t;
      for (const q of d.spor || []) spor(new THREE.Vector3(q[0], q[1], q[2]), new THREE.Vector3(q[3], q[4], q[5]), false);
    });
    nett.på('klar', (_, id) => { const g = finn(id); if (g?.respawnTil === Infinity) g.respawnTil = t; });
    nett.på('treff', (d, id) => {
      const g = finn(id), mål = finn(d.id);
      if (g && mål && !g.død) skad(mål, d.skade, d.hode, g, d.kniv && knivFor(g));
    });
  }
  if (gjest) {
    nett.på('tilstand', (m) => {
      meg.sistHørtVert = t;
      for (const [id, x, y, z, yaw, pitch, kne, hp, nivå, død, drap, dødsfall, hørt, vid] of m.d) {
        const d = finn(id);
        if (!d) continue;
        if (d === meg) {
          if (hp < meg.hp - 0.5 && !død) hud.skadet();
          meg.hp = hp; meg.nivå = nivå; meg.drap = drap; meg.dødsfall = dødsfall;
          if (død && !meg.død) { meg.død = true; meg.respawnTil = t + RESPAWN_SEK; dø(meg.dødTekst || 'Du døde'); }
          continue;
        }
        const varDød = d.død;
        Object.assign(d, { yaw, pitch, kne: !!kne, hp, nivå, død: !!død, drap, dødsfall, hørt: !!hørt, vid });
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
    nett.på('slutt', ({ id, grunn }) => slutt(finn(id), grunn));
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
    if (e.code === 'Digit1') bytt(0);
    if (e.code === 'Digit2') bytt(1);
  });
  motor.lytt(window, 'wheel', (e) => { if (spiller.låst && !pause.på) bytt(meg.aktiv ? 0 : 1); });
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
  if (ffa) hud.melding('FREE FOR ALL', `Først til ${FFA.mål} drap · 1/2 bytter våpen`, 3);
  else hud.melding('GUN GAME', 'Drep for å få neste våpen. Siste trinn: kniv.', 3);
  motor.start((dt) => {
    if (s.over || (pause.på && !nett)) return;
    t += dt; verden.t = t;
    if (ffa && vert && t >= FFA.minutter * 60) return slutt([...deltakere].sort((a, b) => b.drap - a.drap || a.dødsfall - b.dødsfall)[0], 'Tida er ute');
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
    if (nett) { coopFrame(); sjekkBorte(); }

    for (let i = spor_.length - 1; i >= 0; i--) if (t > spor_[i].til) { scene.remove(spor_[i].l); spor_[i].l.geometry.dispose(); spor_.splice(i, 1); }
    gnister.oppdater(dt);
    døgn.oppdater(0, spiller.pos); // sola står stille
    arena.oppdater(t);

    hud.oppdater({
      meg, deltakere, kamera, arena,
      våpen: v && { navn: v.navn, mag: s.mag, maks: v.mag, lader: !!s.ladesTil },
      spredning: v ? spredning(v) + Math.hypot(s.punch.x, s.punch.y) * 0.3 : 1,
      respawnOm: meg.død && meg.respawnTil < Infinity ? Math.max(0, meg.respawnTil - t) : null,
      tidIgjen: ffa ? Math.max(0, FFA.minutter * 60 - t) : null,
    });
  });
  spiller.lås();

  // ---------- Slutt ----------
  // vinner = deltakeren som vant, eller null (avsluttet / mistet kontakten – grunn vises)
  function slutt(vinner, grunn = '') {
    if (s.over) return;
    s.over = true;
    sikt(false);
    if (vert && nett && vinner) nett.send('slutt', { id: vinner.id, grunn });
    if (vinner === meg) xp(XP_SEIER);
    lagreProfil(profil);
    spiller.lås_opp();
    hud.pause(false); hud.død(false);
    hud.slutt(vinner, grunn, deltakere, s.xp, () => { nett?.lukk(); motor.rydd(); vedSlutt(); });
  }
}
