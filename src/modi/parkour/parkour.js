import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagStoppeklokke, formaterTid } from '../../spill/stoppeklokke.js';
import { lagBlink } from '../../grafikk/blink.js';
import { lagBakkeVåpen } from '../../grafikk/vapen.js';
import { lagreProfil } from '../../profil/profil.js';
import { lagreTid } from '../../nett/toppliste.js';
import { lagBygger } from './bygger.js';
import { lagVerden } from './verden.js';
import { NIVÅER, FORDELER } from './nivaer.js';

// Parkour på tid i en lys klosseverden, uten fiender. Bare kniven i hånda (våpen kan plukkes opp i bonusområdene).
// Terminaler (E): grønn åpner porten inn til nivået, gul porten ut, lilla gir en fordel
// (flammeresistens, gjeller, dobbelthopp), oransje gir ett skudd på blinken.
// Etter hvert nivå MÅ du skyte på blinken før neste nivå låses opp: treff = ingen straff, bom = +15 s (låses opp likevel).
// Flammeresistens og gjeller varer 30 s fra du går inn i nivået (starter på nytt hvis du dør).
// Lava = død med en gang. Magma = død uten flammeresistens. Død = tilbake til starten av nivået. Klokka går hele tiden.
// Fysikk tilpasset klosser: sprinthopp over 3 klosser, vanlig hopp over 2, hopp 1 kloss opp.
const FYSIKK = { gå: 4.3, sprint: 6.6, kne: 1.8, svøm: 3.0, hopp: 9.2, tyngde: 32, sprett: 15.5, klatre: 3.2 };
const PUST = 5; // sekunder under vann uten gjeller
const BOM_STRAFF = 15000; // ms lagt til tiden når du bommer på blinken
const XP_NIVÅ = 20;

export const parkourModus = {
  id: 'parkour',
  navn: 'Parkour',
  beskrivelse: '7 nivåer på tid – hopp, kryp og dykk',
  start,
  harTest: true,
  testTekst: 'Fly med 2× Mellomrom, 2×W = superfart.',
};

function start(rot, { profil, vedSlutt, test = false }) {
  const motor = lagMotor(rot, { eksponering: 1.0, glød: [0.12, 0.2, 0.98], fov: 78 });
  const { scene, kamera } = motor;
  const følgSol = byggOmgivelser(scene);
  const verden = lagVerden(scene);
  const b = lagBygger(scene, verden);
  const m = b.markør;

  // ---------- Bygg alle nivåene etter hverandre ----------
  const nivåer = NIVÅER.map((n, i) => {
    const data = { ...n, i, spawn: null };
    b.plattform(6, { type: 'kvarts' });
    data.spawn = new THREE.Vector3(m.x + 0.5, m.y, m.z + 4.5);
    b.terminal('start', { nivå: i });
    if (n.fordel) b.terminal('fordel', { nivå: i, fordel: n.fordel }, { x: -1 });
    data.startPort = b.port(i, 'start');
    n.bygg(b);
    b.hopp(2, { type: 'kvarts', lengde: 4, bredde: 2 });
    b.terminal('slutt', { nivå: i });
    data.sluttPort = b.port(i, 'slutt');
    // Bonusområde: bred plattform med våpen og terminal, blinken svever ute til høyre
    b.plattform(7, { bredde: 3, type: 'planke' });
    data.bonus = { våpenPos: new THREE.Vector3(m.x + 3, m.y + 1, m.z + 5.5), blinkPos: new THREE.Vector3(m.x + 18, m.y + 1, m.z + 4) };
    m.z += 3; b.terminal('bonus', { nivå: i }, { x: 2.5 }); m.z -= 3;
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
    omgivelser: verden.omgivelser, fysikk: FYSIKK, start: nivåer[0].spawn, harVåpen: false, ingenGulv: true, kanFly: test,
  });
  kamera.rotation.set(0, 0, 0);
  const blink = lagBlink(scene);
  const bakkeVåpen = lagBakkeVåpen();
  scene.add(bakkeVåpen);
  const hud = lagHud(rot, test);
  const klokke = lagStoppeklokke();

  const s = {
    nivå: 0, over: false, t: 0, død: 0, bonus: 0, dødPerNivå: NIVÅER.map(() => 0),
    fordeler: new Set(), pust: PUST, bonusSkudd: 0, splitter: [], sisteSplit: 0,
    skutt: new Set(), // nivåer der du har skutt på blinken (låser opp neste)
    nivåStart: -99, startet: -1, // når du gikk inn i nivået (fordeler med varighet regnes fra da), og hvilket nivå
  };
  const pause = lagPause(motor, spiller, {
    vis: (på) => hud.pause(på), erOver: () => s.over,
    vedEndring: (på) => (på ? klokke.stopp() : klokke.fortsett()),
  });
  if (location.search.includes('debug')) window.__com = { s, spiller, b, nivåer, verden };

  // Har du fordelen akkurat nå? Fordeler med varighet (flamme, gjeller) varer 30 s fra du gikk inn i nivået.
  function harFordel(f) {
    if (!s.fordeler.has(f)) return false;
    const v = FORDELER[f].varighet;
    return !v || s.t - s.nivåStart < v;
  }
  const igjenAv = (f) => (FORDELER[f].varighet ? Math.max(0, FORDELER[f].varighet - (s.t - s.nivåStart)) : null);

  function giFordel(f) {
    s.fordeler.add(f);
    if (f === 'dobbelthopp') spiller.gi('dobbelthopp');
    hud.fordeler(s.fordeler);
  }

  function gåTilNivå(i) {
    s.nivå = i;
    const n = nivåer[i];
    bakkeVåpen.position.copy(n.bonus.våpenPos);
    bakkeVåpen.visible = true;
    blink.plasserVed(n.bonus.blinkPos, -Math.PI / 2);
    hud.nivå(i, n);
  }

  function dø(årsak) {
    s.død++;
    s.dødPerNivå[s.nivå]++;
    hud.død(s.død);
    s.pust = PUST;
    if (s.startet === s.nivå) s.nivåStart = s.t; // tiden på fordelene starter på nytt
    hud.melding('DU DØDE', `${årsak} – tilbake til starten av nivå ${s.nivå + 1}`);
    spiller.teleporter(nivåer[s.nivå].spawn, 0);
  }

  // ---------- Terminaler ----------
  // (startterminalen til neste nivå tas med, så den kan si fra at nivået er låst)
  const nærmesteTerminal = () => b.terminaler.find((t) => !t.ferdig && (t.nivå === s.nivå || (t.type === 'start' && t.nivå === s.nivå + 1))
    && t.pos.distanceTo(spiller.pos) < 2.3 && !(t.type === 'fordel' && s.fordeler.has(t.fordel)));

  function brukTerminal(t) {
    const n = nivåer[t.nivå];
    if (t.type === 'start') {
      if (t.nivå > 0 && !s.skutt.has(t.nivå - 1)) { hud.melding('NIVÅET ER LÅST', 'Skyt på blinken først (oransje terminal bak deg)'); return; }
      // Tidsbegrensede fordeler fra forrige nivå forsvinner
      for (const f of [...s.fordeler]) if (FORDELER[f].varighet && f !== n.fordel) s.fordeler.delete(f);
      hud.fordeler(s.fordeler);
      s.nivåStart = s.t; s.startet = t.nivå;
      t.ferdig = true; s.bonusSkudd = 0; b.åpne(n.startPort); spiller.taVåpen(); hud.melding(`NIVÅ ${t.nivå + 1}`, `${n.navn} – ${n.tips}`);
    }
    if (t.type === 'fordel') { t.ferdig = true; giFordel(t.fordel); hud.melding(FORDELER[t.fordel].navn.toUpperCase(), FORDELER[t.fordel].tekst); }
    if (t.type === 'slutt') {
      t.ferdig = true;
      const nå = klokke.tid();
      s.splitter[t.nivå] = nå - s.sisteSplit;
      s.sisteSplit = nå;
      b.åpne(n.sluttPort);
      if (!test) profil.xp += XP_NIVÅ;
      if (t.nivå === nivåer.length - 1) return ferdig();
      hud.melding('PORTEN ER ÅPEN', 'Ta våpenet og skyt på blinken for å låse opp neste nivå (bom = +15 s)');
    }
    if (t.type === 'bonus') {
      if (!spiller.tilstand.harVåpen) { hud.melding('PLUKK OPP VÅPENET FØRST', 'E ved våpenet'); return; }
      t.ferdig = true; // ett skudd per nivå
      s.bonusSkudd = 1;
      spiller.vapen.settAktiv('våpen');
      hud.melding('1 SKUDD', 'Treff den bevegelige blinken');
    }
  }

  // ---------- Skyting på bonusblinken ----------
  const ray = new THREE.Raycaster();
  function skyt() {
    if (s.bonusSkudd <= 0 || spiller.aktiv !== 'våpen' || !spiller.låst) return;
    s.bonusSkudd = 0;
    spiller.vapen.skyt();
    blink.gruppe.updateMatrixWorld(true);
    ray.setFromCamera({ x: 0, y: 0 }, kamera);
    s.skutt.add(s.nivå);
    if (blink.treff(ray)) {
      s.bonus++;
      hud.melding('TREFF!', 'Neste nivå er låst opp');
    } else {
      klokke.trekkFra(-BOM_STRAFF);
      hud.melding('BOM – +15 SEKUNDER', 'Neste nivå er låst opp likevel');
    }
  }

  // ---------- Input ----------
  motor.lytt(window, 'keydown', (e) => {
    if (pause.på || e.repeat) return;
    if (e.code !== 'KeyE') return;
    if (spiller.plukkOpp()) return;
    if (bakkeVåpen.visible && bakkeVåpen.position.distanceTo(kamera.position) < 2.5) {
      bakkeVåpen.visible = false;
      spiller.giVåpen({ lengde: 1.1, farge: 0x3a3d44 });
      hud.melding('VÅPEN', 'Gå til bonusterminalen (oransje) for et skudd');
      return;
    }
    const t = nærmesteTerminal();
    if (t) brukTerminal(t);
  });
  motor.lytt(window, 'mousedown', (e) => {
    if (pause.på) return;
    if (e.button === 0 && spiller.aktiv === 'våpen') skyt();
    if (e.button === 0 && spiller.aktiv === 'kniv') spiller.vapen.stikk();
  });
  hud.pauseKnapper(() => pause.sett(false), () => { s.over = true; motor.rydd(); vedSlutt(); });

  // ---------- Løkke ----------
  motor.start((dt) => {
    if (pause.på || s.over) return;
    s.t += dt;
    spiller.oppdater(dt, s.t);
    følgSol(spiller.pos);
    blink.oppdater(s.t, { fart: 1.2 + s.nivå * 0.15, utslag: 3 });
    bakkeVåpen.rotation.y = s.t;

    // Når spilleren har skutt på blinken og går inn på neste startplattform, er vi på neste nivå
    const neste = nivåer[s.nivå + 1];
    if (neste && s.skutt.has(s.nivå) && spiller.pos.z < neste.spawn.z + 0.5) gåTilNivå(s.nivå + 1);

    // Farer
    const st = spiller.tilstand;
    if (verden.rørerLava(spiller.pos)) dø('Du falt i lavaen');
    else if (spiller.pos.y < lavaY - 2) dø('Du falt');
    else if (st.påBakken && st.støtte?.magma && !harFordel('flamme')) dø(s.fordeler.has('flamme') ? 'Flammeresistensen gikk ut' : 'Magma brenner – du trenger flammeresistens');
    // På undervannsnivået teller hele vannet (også rett under glasstaket)
    const underVann = st.underVann || (nivåer[s.nivå].underVann && st.iVann);
    if (underVann && !harFordel('gjeller')) { s.pust -= dt; if (s.pust <= 0) dø(s.fordeler.has('gjeller') ? 'Druknet – gjellene gikk ut' : 'Druknet – du trenger gjeller'); }
    else s.pust = Math.min(PUST, s.pust + dt * 2);

    const t = nærmesteTerminal();
    const våpenNær = bakkeVåpen.visible && bakkeVåpen.position.distanceTo(kamera.position) < 2.5;
    hud.tips(våpenNær ? 'E = plukk opp våpen' : t ? `E = ${tipsTekst(t)}` : '');
    hud.oppdater(klokke.tid(), s, st, PUST, igjenAv);
  });

  function ferdig() {
    s.over = true;
    const total = klokke.tid();
    spiller.lås_opp();
    // Formler-modus har bare delt toppliste, ikke egen rekord i profilen
    const før = profil.parkourBeste;
    if (!test) { // testrunder (med flyging) gir ingen rekord
      if (!før || total < før) profil.parkourBeste = total;
      lagreProfil(profil);
      lagreTid('parkour', profil.navn, total, s.splitter).catch(() => {});
    }
    hud.slutt(total, s, før, nivåer, () => { motor.rydd(); vedSlutt(); });
  }

  gåTilNivå(0);
  spiller.teleporter(nivåer[0].spawn, 0);
  spiller.lås();
  hud.melding('PARKOUR', 'Gå til terminalen (grønn) og trykk E for å starte');
}

const tipsTekst = (t) => ({ start: 'start nivået', slutt: 'åpne porten', fordel: `ta ${FORDELER[t.fordel]?.navn}`, bonus: 'ett skudd på blinken (låser opp neste nivå)' }[t.type]);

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
        const startet = s.startet === s.nivå; // før du har startet nivået står den på 30 s
        sp.querySelector('b').textContent = ` ${startet ? Math.ceil(igjen) : 30} s`;
        sp.classList.toggle('utgått', startet && igjen <= 0);
        sp.classList.toggle('snart', startet && igjen > 0 && igjen < 8);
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
        <div class="stat-rad"><div><b>${formaterTid(total)}</b>total tid</div><div><b>${s.død}</b>dødsfall</div><div><b>${s.bonus}/${nivåer.length - 1}</b>blinktreff</div></div>
        ${før ? `<p>Forrige beste: ${formaterTid(før)}</p>` : ''}
        <table class="record splitter"><tr><th>Nivå</th><th>Tid</th><th>Dødsfall</th></tr>
        ${nivåer.map((n, i) => `<tr><td>${i + 1}. ${n.navn}</td><td>${s.splitter[i] ? formaterTid(s.splitter[i]) : '–'}</td><td>${s.dødPerNivå[i]}</td></tr>`).join('')}</table>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}
