import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagStoppeklokke, formaterTid } from '../../spill/stoppeklokke.js';
import { lagBlink } from '../../grafikk/blink.js';
import { SIKTE } from '../../spill/sikte.js';
import { lagreProfil } from '../../profil/profil.js';
import { lagreTid } from '../../nett/toppliste.js';
import { lagBygger } from './bygger.js';
import { lagVerden } from './verden.js';
import { NIVÅER, FORDELER } from './nivaer.js';
import { lagModell, PLASS } from '../zombies/modeller.js';
import { VÅPEN } from '../zombies/vapen.js';
import { STIGE } from '../gungame/regler.js';

// Våpenet til blinken på hvert nivå: GunGame-rekkefølgen uten bazooka (pistol, MP, hagle, M16, AK, LMG, sniper)
const BLINKVÅPEN = STIGE.filter((id) => id !== 'bazooka' && id !== 'kniv');

// Parkour på tid i en lys klosseverden, uten fiender. Bare kniven i hånda.
// Hvert nivå åpnes med ett skudd på blinken ved startplattformen: treff = ingen straff, bom = +15 s (åpnes likevel).
// Hvert nivå har sin egen blink, så i GOD MODE kan du fly rett til et hvilket som helst nivå og låse det opp.
// Fordelen til nivået (flammeresistens, gjeller, dobbelthopp) får du når du går over startlinja.
// Flammeresistens og gjeller varer 30 s fra startlinja (starter på nytt hvis du dør). Gul terminal (E) åpner porten ut.
// Lava = død med en gang. Magma = død uten flammeresistens. Død = tilbake til starten av nivået. Klokka går hele tiden.
// Fysikk tilpasset klosser: sprinthopp over 3 klosser, vanlig hopp over 2, hopp 1 kloss opp.
const FYSIKK = { gå: 4.3, sprint: 6.6, kne: 1.8, svøm: 3.0, hopp: 9.2, tyngde: 32, sprett: 15.5, klatre: 3.2 };
const PUST = 5; // sekunder under vann uten gjeller
const BOM_STRAFF = 15000; // ms lagt til tiden når du bommer på blinken
const XP_NIVÅ = 20;
const FOV = 78;

export const parkourModus = {
  id: 'parkour',
  navn: 'Parkour',
  beskrivelse: '7 nivåer på tid – hopp, kryp og dykk',
  start,
  harTest: true,
  testTekst: 'Fly med 2× Mellomrom, 2×W = superfart.',
};

function start(rot, { profil, vedSlutt, test = false }) {
  const motor = lagMotor(rot, { eksponering: 1.0, glød: [0.12, 0.2, 0.98], fov: FOV });
  const { scene, kamera } = motor;
  const følgSol = byggOmgivelser(scene);
  const verden = lagVerden(scene);
  const b = lagBygger(scene, verden);
  const m = b.markør;

  // ---------- Bygg alle nivåene etter hverandre ----------
  // Startplattform (blinken svever ute til høyre) → startport → banen → sluttplattform → sluttport → gangvei
  const nivåer = NIVÅER.map((n, i) => {
    const data = { ...n, i, fra: m.z + 1 }; // fra = z der nivåets område begynner
    b.plattform(6, { type: 'kvarts' });
    data.spawn = new THREE.Vector3(m.x + 0.5, m.y, m.z + 4.5);
    data.blinkPos = new THREE.Vector3(m.x + 18, m.y + 1, m.z + 3);
    data.startPort = b.port(i, 'start');
    n.bygg(b);
    b.hopp(2, { type: 'kvarts', lengde: 4, bredde: 2 });
    b.terminal('slutt', { nivå: i });
    data.sluttPort = b.port(i, 'slutt');
    b.plattform(3, { bredde: 1, type: 'planke' }); // gangvei til neste nivå
    return data;
  });
  if (b.advarsler.length) console.warn('Parkour: umulige hopp', b.advarsler);

  // Mål: gullportal på siste plattform
  for (let h = 0; h < 4; h++) for (const dx of [-2, 2]) verden.sett(m.x + dx, m.y + h, m.z + 2, 'gull');
  for (let dx = -2; dx <= 2; dx++) verden.sett(m.x + dx, m.y + 4, m.z + 2, 'gull');

  // Lavahav under hele banen
  const lavaY = verden.minY - 3;
  for (let z = Math.floor(m.z) - 4; z <= 8; z++) for (let x = -14; x <= 14; x++) verden.sett(x, lavaY, z, 'lava');
  verden.byggMesh();

  const spiller = lagSpiller(motor, {
    omgivelser: verden.omgivelser, fysikk: FYSIKK, start: nivåer[0].spawn, harVåpen: false, kanKaste: false, ingenGulv: true, kanFly: test,
  });
  kamera.rotation.set(0, 0, 0);
  const blink = lagBlink(scene);
  const hud = lagHud(rot, test);
  const klokke = lagStoppeklokke();

  const s = {
    nivå: 0, over: false, t: 0, død: 0, bonus: 0, dødPerNivå: NIVÅER.map(() => 0),
    fordeler: new Set(), pust: PUST, skudd: 0, splitter: [], sisteSplit: 0, zoom: false,
    inne: -1, // nivået du har gått over startlinja til (-1 = står på en startplattform)
    nivåStart: -99, // når du gikk over startlinja (fordeler med varighet regnes fra da)
  };
  const pause = lagPause(motor, spiller, {
    vis: (på) => hud.pause(på), erOver: () => s.over,
    vedEndring: (på) => (på ? klokke.stopp() : klokke.fortsett()),
  });
  if (location.search.includes('debug')) window.__com = { s, spiller, b, nivåer, verden };

  // ---------- Fordeler ----------
  // Fordeler med varighet (flamme, gjeller) varer 30 s fra du gikk over startlinja.
  function harFordel(f) {
    if (!s.fordeler.has(f)) return false;
    const v = FORDELER[f].varighet;
    return !v || s.t - s.nivåStart < v;
  }
  const igjenAv = (f) => (FORDELER[f].varighet ? Math.max(0, FORDELER[f].varighet - (s.t - s.nivåStart)) : null);

  // ---------- Nivåer ----------
  // Hvilket nivå er du i? Det siste nivået du har kommet til langs banen (så GOD MODE kan fly rett til et hvilket som helst nivå)
  const nivåVed = (z) => nivåer.reduce((i, n) => (z < n.fra ? n.i : i), 0);
  function gåTilNivå(i) {
    s.nivå = i; s.inne = -1;
    const n = nivåer[i];
    blink.plasserVed(n.blinkPos, -Math.PI / 2);
    hud.nivå(i, n);
    if (!n.startPort.åpen) { // ett skudd på blinken åpner porten
      s.skudd = 1;
      const id = BLINKVÅPEN[i % BLINKVÅPEN.length];
      spiller.giVåpen({ lag: () => lagModell(VÅPEN[id].modell), plass: PLASS[id] });
      hud.melding(`NIVÅ ${i + 1} · ${n.navn.toUpperCase()}`, `Skyt på blinken med ${VÅPEN[id].navn} for å åpne porten (bom = +15 s)`);
    }
  }
  // Over startlinja: fordelen gis med en gang, og tiden på den starter
  function gåInn(i) {
    const n = nivåer[i];
    s.inne = i; s.nivåStart = s.t;
    for (const f of [...s.fordeler]) if (FORDELER[f].varighet && f !== n.fordel) s.fordeler.delete(f); // tidsbegrensede fra før går ut
    if (n.fordel && !s.fordeler.has(n.fordel)) {
      s.fordeler.add(n.fordel);
      if (n.fordel === 'dobbelthopp') spiller.gi('dobbelthopp');
      hud.melding(FORDELER[n.fordel].navn.toUpperCase(), FORDELER[n.fordel].tekst);
    } else hud.melding(`NIVÅ ${i + 1}`, `${n.navn} – ${n.tips}`);
    hud.fordeler(s.fordeler);
    settZoom(false);
    spiller.taVåpen();
  }

  function dø(årsak) {
    s.død++;
    s.dødPerNivå[s.nivå]++;
    hud.død(s.død);
    s.pust = PUST;
    s.inne = -1; // du går over startlinja igjen, og tiden på fordelen starter på nytt
    hud.melding('DU DØDE', `${årsak} – tilbake til starten av nivå ${s.nivå + 1}`);
    spiller.teleporter(nivåer[s.nivå].spawn, 0);
  }

  // ---------- Sluttterminal (E) ----------
  const nærmesteTerminal = () => b.terminaler.find((t) => !t.ferdig && t.nivå === s.nivå && t.pos.distanceTo(spiller.pos) < 2.3);
  function brukTerminal(t) {
    t.ferdig = true;
    const nå = klokke.tid();
    s.splitter[t.nivå] = nå - s.sisteSplit;
    s.sisteSplit = nå;
    b.åpne(nivåer[t.nivå].sluttPort);
    if (!test) profil.xp += XP_NIVÅ;
    if (t.nivå === nivåer.length - 1) return ferdig();
    hud.melding('PORTEN ER ÅPEN', 'Videre til neste nivå');
  }

  // ---------- Blinken: ett skudd åpner porten inn til nivået ----------
  const ray = new THREE.Raycaster();
  function skyt() {
    if (s.skudd <= 0 || spiller.aktiv !== 'våpen' || !spiller.låst) return;
    s.skudd = 0;
    spiller.vapen.skyt();
    blink.gruppe.updateMatrixWorld(true);
    ray.setFromCamera({ x: 0, y: 0 }, kamera);
    b.åpne(nivåer[s.nivå].startPort);
    if (blink.treff(ray)) {
      s.bonus++;
      hud.melding('TREFF!', 'Porten er åpen');
    } else {
      klokke.trekkFra(-BOM_STRAFF);
      hud.melding('BOM – +15 SEKUNDER', 'Porten er åpen likevel');
    }
  }
  // Sikte inn (hold høyreklikk) mot blinken
  function settZoom(på) {
    if (på && spiller.aktiv !== 'våpen') return;
    if (s.zoom === på) return;
    s.zoom = på;
    kamera.fov = på ? SIKTE.fov : FOV;
    kamera.updateProjectionMatrix();
    spiller.vapen.sikt(på);
    spiller.kontroll.pointerSpeed = på ? SIKTE.mus : 1;
  }

  // ---------- Input ----------
  motor.lytt(window, 'keydown', (e) => {
    if (pause.på || e.repeat || e.code !== 'KeyE') return;
    const t = nærmesteTerminal();
    if (t) brukTerminal(t);
  });
  motor.lytt(window, 'mousedown', (e) => {
    if (pause.på) return;
    if (e.button === 0 && spiller.aktiv === 'våpen') skyt();
    if (e.button === 0 && spiller.aktiv === 'kniv') spiller.vapen.stikk();
    if (e.button === 2) settZoom(true);
  });
  motor.lytt(window, 'mouseup', (e) => { if (e.button === 2) settZoom(false); });
  hud.pauseKnapper(() => pause.sett(false), () => { s.over = true; motor.rydd(); vedSlutt(); });

  // ---------- Løkke ----------
  motor.start((dt) => {
    if (pause.på || s.over) return;
    s.t += dt;
    spiller.oppdater(dt, s.t);
    følgSol(spiller.pos);
    blink.oppdater(s.t, { fart: 1.2 + s.nivå * 0.15, utslag: 3 });

    const i = nivåVed(spiller.pos.z);
    if (i !== s.nivå) gåTilNivå(i);
    if (s.inne !== s.nivå && spiller.pos.z < nivåer[s.nivå].startPort.h.z) gåInn(s.nivå);

    // Farer
    const st = spiller.tilstand;
    if (verden.rørerLava(spiller.pos)) dø('Du falt i lavaen');
    else if (spiller.pos.y < lavaY - 2) dø('Du falt');
    else if (st.påBakken && st.støtte?.magma && !harFordel('flamme')) dø(s.fordeler.has('flamme') ? 'Flammeresistensen gikk ut' : 'Magma brenner – du trenger flammeresistens');
    // På undervannsnivået teller hele vannet (også rett under glasstaket)
    const underVann = st.underVann || (nivåer[s.nivå].underVann && st.iVann);
    if (underVann && !harFordel('gjeller')) { s.pust -= dt; if (s.pust <= 0) dø(s.fordeler.has('gjeller') ? 'Druknet – gjellene gikk ut' : 'Druknet – du trenger gjeller'); }
    else s.pust = Math.min(PUST, s.pust + dt * 2);

    hud.tips(nærmesteTerminal() ? 'E = åpne porten' : s.skudd ? 'Skyt på blinken (høyreklikk = sikt inn)' : '');
    hud.oppdater(klokke.tid(), s, st, PUST, igjenAv);
  });

  function ferdig() {
    s.over = true;
    const total = klokke.tid();
    spiller.lås_opp();
    const før = profil.parkourBeste;
    if (!test) { // GOD MODE-runder (med flyging) gir ingen rekord
      if (!før || total < før) profil.parkourBeste = total;
      lagreProfil(profil);
      lagreTid('parkour', profil.navn, total, s.splitter).catch(() => {});
    }
    hud.slutt(total, s, før, nivåer, () => { motor.rydd(); vedSlutt(); });
  }

  spiller.teleporter(nivåer[0].spawn, 0);
  gåTilNivå(0);
  spiller.lås();
}


// Lys dag: blå himmel, sol med skygger som følger spilleren, og flate skyer i klossestil
function byggOmgivelser(scene) {
  const himmel = 0x8ec9ff;
  scene.background = new THREE.Color(himmel);
  scene.fog = new THREE.Fog(himmel, 45, 150);
  scene.add(new THREE.HemisphereLight(0xdff0ff, 0x8a7350, 1.5));
  const sol = new THREE.DirectionalLight(0xfff4dd, 2.2);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
  sol.shadow.bias = -0.0005;
  scene.add(sol, sol.target);
  const skyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false });
  for (let i = 0; i < 40; i++) {
    const sky = new THREE.Mesh(new THREE.BoxGeometry(8 + Math.random() * 16, 1.5, 6 + Math.random() * 10), skyMat);
    sky.position.set((Math.random() - 0.5) * 160, 28 + Math.random() * 10, 40 - Math.random() * 640);
    scene.add(sky);
  }
  // Solen flyttes med spilleren så skyggene alltid er skarpe der man er
  return (p) => { sol.position.set(p.x + 20, p.y + 40, p.z + 15); sol.target.position.copy(p); };
}

function lagHud(rot, test) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="sikte"></div>
    <div class="hud-topp"><div class="bolge blink-tid">0:00.0</div><div class="tema"></div><div class="dodsteller">☠ 0 dødsfall</div>${test ? '<div class="testmerke">GOD MODE · 2× Mellomrom = fly · 2×W = superfart</div>' : ''}</div>
    <div class="gungame nivabar"></div>
    <div class="fordeler"></div>
    <div class="maalere"><div class="maaler pust skjult"><span>Pust</span><div><i></i></div></div></div>
    <div class="kassetips skjult"></div>
    <div class="melding"><div class="m1"></div><div class="m2"></div></div>
    <div class="pause skjult"><h2>PAUSE</h2><p class="kontroller">Klokka står stille.<br>WASD gå · 2×W sprint · Shift kne/kryp/dykk · Mellomrom hopp/svøm opp · E bruk · 1 våpen · 2 kniv · Q kast · P pause</p>
      <button class="knapp fortsett">Fortsett</button><button class="knapp sekundar avslutt">Avslutt</button></div>
    <div class="sluttskjerm skjult"></div>`;
  rot.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let meldingTil = 0;
  return {
    nivå(i, n) {
      $('.tema').textContent = `Nivå ${i + 1}/${NIVÅER.length} · ${n.navn}`;
      $('.nivabar').innerHTML = NIVÅER.map((m, j) => `<span class="${j < i ? 'ferdig' : j === i ? 'aktiv' : ''}">${j + 1}</span>`).join('');
    },
    fordeler(set) { $('.fordeler').innerHTML = [...set].map((f) => `<span data-f="${f}" title="${FORDELER[f].tekst}">${FORDELER[f].ikon} ${FORDELER[f].navn}<b></b></span>`).join(''); },
    død(n) { const d = $('.dodsteller'); d.textContent = `☠ ${n} dødsfall`; d.classList.remove('blink'); void d.offsetWidth; d.classList.add('blink'); },
    tips(tekst) { $('.kassetips').classList.toggle('skjult', !tekst); $('.kassetips').textContent = tekst; },
    melding(a, b) { $('.m1').textContent = a; $('.m2').textContent = b; $('.melding').classList.add('vis'); meldingTil = performance.now() + 2500 + b.length * 25; },
    pause(på) { $('.pause').classList.toggle('skjult', !på); },
    pauseKnapper(fortsett, avslutt) { $('.fortsett').onclick = fortsett; $('.avslutt').onclick = avslutt; },
    oppdater(ms, s, st, pustMaks, igjenAv) {
      if (performance.now() > meldingTil) $('.melding').classList.remove('vis');
      // Nedtelling på fordeler med varighet
      el.querySelectorAll('.fordeler span[data-f]').forEach((sp) => {
        const igjen = igjenAv(sp.dataset.f);
        if (igjen === null) return;
        const inne = s.inne === s.nivå; // før startlinja står den på full tid
        sp.querySelector('b').textContent = ` ${inne ? Math.ceil(igjen) : FORDELER[sp.dataset.f].varighet} s`;
        sp.classList.toggle('utgått', inne && igjen <= 0);
        sp.classList.toggle('snart', inne && igjen > 0 && igjen < 8);
      });
      $('.blink-tid').textContent = formaterTid(ms);
      $('.pust').classList.toggle('skjult', s.pust >= pustMaks);
      $('.pust i').style.width = `${(s.pust / pustMaks) * 100}%`;
    },
    slutt(total, s, før, nivåer, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      const rekord = !før || total < før;
      sl.innerHTML = `<h2>${rekord ? 'NY PERSONLIG REKORD!' : 'BANEN FULLFØRT'}</h2>
        <div class="stat-rad"><div><b>${formaterTid(total)}</b>total tid</div><div><b>${s.død}</b>dødsfall</div><div><b>${s.bonus}/${nivåer.length}</b>blinktreff</div></div>
        ${før ? `<p>Forrige beste: ${formaterTid(før)}</p>` : ''}
        <table class="record splitter"><tr><th>Nivå</th><th>Tid</th><th>Dødsfall</th></tr>
        ${nivåer.map((n, i) => `<tr><td>${i + 1}. ${n.navn}</td><td>${s.splitter[i] ? formaterTid(s.splitter[i]) : '–'}</td><td>${s.dødPerNivå[i]}</td></tr>`).join('')}</table>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}
