import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagStoppeklokke, formaterTid } from '../../spill/stoppeklokke.js';
import { lagBlink } from '../../grafikk/blink.js';
import { lagBakkeVåpen } from '../../grafikk/vapen.js';
import { lagOppgavepanel } from '../../ui/oppgavepanel.js';
import { temaNavn } from '../../oppgaver/temaer.js';
import { registrerSvar, lagreProfil } from '../../profil/profil.js';
import { lagreTid, tidsModus } from '../../nett/toppliste.js';
import { modusMerke } from '../../ui/merke.js';
import { lagBygger } from './bygger.js';
import { NIVÅER, FORDELER } from './nivaer.js';

// Parkour på tid, uten fiender. Bare kniven i hånda (våpen kan plukkes opp i bonusrommene).
// Start av nivå: lett oppgave åpner porten. Slutt: vanskelig oppgave åpner døra.
// Fordeler (flammeresistens, gjeller, dobbelthopp) låses opp ved terminaler.
// Død = tilbake til starten av nivået. Klokka går hele tiden.
const LAVA_TÅLER = 6; // sekunder med flammeresistens
const PUST = 5; // sekunder under vann uten gjeller
const BONUS_TREKK = 30000; // ms

export const parkourModus = {
  id: 'parkour',
  navn: 'Parkour',
  beskrivelse: '7 nivåer på tid – hopp, kryp, dykk og løs',
  harTest: true,
  start,
};

function start(rot, { profil, kilde, vedSlutt, test = false, formler = false }) {
  const motor = lagMotor(rot, { eksponering: 1.3, glød: [0.7, 0.5, 0.75], fov: 78 });
  const { scene, kamera } = motor;
  byggOmgivelser(scene);
  const b = lagBygger(scene);

  // ---------- Bygg alle nivåene etter hverandre ----------
  const nivåer = NIVÅER.map((n, i) => {
    const data = { ...n, i, spawn: null };
    b.plattform(8);
    data.spawn = new THREE.Vector3(0, b.markør.y, b.markør.z + 5);
    b.terminal('start', { nivå: i });
    if (n.fordel) b.terminal('fordel', { nivå: i, fordel: n.fordel }, { x: -1.4 });
    data.startPort = b.port(i, 'start');
    n.bygg(b);
    b.plattform(6);
    b.terminal('slutt', { nivå: i });
    data.sluttPort = b.port(i, 'slutt');
    // Bonusrom: bred plattform med våpen, terminal og blink ute til høyre
    const bonusZ = b.markør.z - 5;
    b.plattform(10, { bredde: 8, x: 2 });
    data.bonus = { våpenPos: new THREE.Vector3(4.5, b.markør.y + 1, bonusZ + 2), blinkPos: new THREE.Vector3(20, b.markør.y, bonusZ) };
    b.markør.z += 2.5;
    b.terminal('bonus', { nivå: i }, { x: 4.5 });
    b.markør.z -= 2.5;
    return data;
  });
  // Mål
  const mål = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.12, 10, 40), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xffcc33, emissiveIntensity: 2 }));
  mål.position.set(0, b.markør.y + 2, b.markør.z + 4);
  scene.add(mål);

  const spiller = lagSpiller(motor, {
    hindringer: b.hindringer, vann: b.vannSoner, start: nivåer[0].spawn, harVåpen: false, ingenGulv: true,
  });
  kamera.rotation.set(0, 0, 0);
  const blink = lagBlink(scene);
  const bakkeVåpen = lagBakkeVåpen();
  scene.add(bakkeVåpen);
  const hud = lagHud(rot, test, formler);
  const panel = lagOppgavepanel(rot);
  const klokke = lagStoppeklokke();

  const s = {
    nivå: 0, over: false, t: 0, død: 0, feil: 0, bonus: 0,
    fordeler: new Set(), varme: 0, pust: PUST, bonusSkudd: 0, splitter: [], sisteSplit: 0,
  };
  const pause = lagPause(motor, spiller, {
    panel, vis: (på) => hud.pause(på), erOver: () => s.over,
    vedEndring: (på) => (på ? klokke.stopp() : klokke.fortsett()),
  });
  if (location.search.includes('debug')) window.__com = { s, spiller, b, nivåer };

  function giFordel(f) {
    s.fordeler.add(f);
    if (f === 'dobbelthopp') spiller.gi('dobbelthopp');
    hud.fordeler(s.fordeler);
  }
  if (test) { Object.keys(FORDELER).forEach(giFordel); b.porter.forEach((p) => b.åpne(p)); }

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
    s.varme = 0; s.pust = PUST;
    hud.melding('DU DØDE', `${årsak} – tilbake til starten av nivå ${s.nivå + 1}`);
    spiller.teleporter(nivåer[s.nivå].spawn, 0);
  }

  // ---------- Terminaler ----------
  const nærmesteTerminal = () => b.terminaler.find((t) => !t.ferdig && t.nivå === s.nivå
    && t.pos.distanceTo(spiller.pos) < 2.3 && !(t.type === 'fordel' && s.fordeler.has(t.fordel)));

  function brukTerminal(t) {
    const n = nivåer[t.nivå];
    if (test) return fullfør(t, true);
    const niva = { start: 1, slutt: 3, fordel: 2, bonus: 1 }[t.type];
    const oppgave = kilde.neste(n.tema, { niva });
    const tittel = {
      start: 'Åpne porten', slutt: 'Åpne døra til neste nivå',
      fordel: `Lås opp ${FORDELER[t.fordel]?.navn}`, bonus: 'Løs for 1 skudd på bonusblinken',
    }[t.type];
    spiller.lås_opp();
    panel.vis(oppgave, {
      utenTid: true, overskrift: tittel, videreTekst: 'Fortsett', gratisHint: () => false,
      vedSvar(riktig, brukteHint) {
        registrerSvar(profil, oppgave, riktig, brukteHint);
        lagreProfil(profil);
        if (!riktig) s.feil++;
        return { tekst: riktig ? 'Riktig!' : 'Feil – prøv terminalen igjen.' };
      },
      vedLukk(_, __, riktig) { if (riktig) fullfør(t, false); spiller.lås(); },
    });
  }

  function fullfør(t, erTest) {
    const n = nivåer[t.nivå];
    if (t.type === 'start') { t.ferdig = true; s.bonusSkudd = 0; if (!erTest) b.åpne(n.startPort); spiller.taVåpen(); hud.melding(`NIVÅ ${t.nivå + 1}`, `${n.navn} · ${temaNavn(n.tema)}`); }
    if (t.type === 'fordel') { t.ferdig = true; giFordel(t.fordel); hud.melding(FORDELER[t.fordel].navn.toUpperCase(), FORDELER[t.fordel].tekst); }
    if (t.type === 'slutt') {
      t.ferdig = true;
      const nå = klokke.tid();
      s.splitter[t.nivå] = nå - s.sisteSplit;
      s.sisteSplit = nå;
      if (!erTest) b.åpne(n.sluttPort);
      if (t.nivå === nivåer.length - 1) return ferdig();
      hud.melding('DØRA ER ÅPEN', 'Bonusrom: plukk opp våpenet og treff blinken for −30 s (valgfritt)');
    }
    if (t.type === 'bonus') {
      if (!spiller.tilstand.harVåpen) { hud.melding('PLUKK OPP VÅPENET FØRST', 'E ved våpenet'); return; }
      s.bonusSkudd = 1;
      spiller.vapen.settAktiv('våpen');
      hud.melding('1 SKUDD', 'Treff den bevegelige blinken');
    }
  }

  // ---------- Skyting på bonusblinken ----------
  const ray = new THREE.Raycaster();
  function skyt() {
    if (s.bonusSkudd <= 0 || spiller.aktiv !== 'våpen' || panel.åpen || !spiller.låst) return;
    s.bonusSkudd = 0;
    spiller.vapen.skyt();
    blink.gruppe.updateMatrixWorld(true);
    ray.setFromCamera({ x: 0, y: 0 }, kamera);
    if (blink.treff(ray)) {
      s.bonus++;
      klokke.trekkFra(BONUS_TREKK);
      const bt = b.terminaler.find((t) => t.type === 'bonus' && t.nivå === s.nivå);
      if (bt) bt.ferdig = true;
      hud.melding('−30 SEKUNDER!', 'Fortsett til neste nivå');
    } else hud.melding('BOM', 'Løs bonusterminalen igjen for et nytt skudd');
  }

  // ---------- Input ----------
  motor.lytt(window, 'keydown', (e) => {
    if (pause.på || e.repeat) return;
    if (panel.åpen) return panel.tast(e);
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
    b.oppdaterBevegelige(s.t);
    spiller.oppdater(dt, s.t, !panel.åpen);
    blink.oppdater(s.t, { fart: 1.2 + s.nivå * 0.15, utslag: 3 });
    bakkeVåpen.rotation.y = s.t;
    mål.rotation.y = s.t;

    // Når spilleren går fra bonusrommet inn på neste startplattform, er vi på neste nivå
    const neste = nivåer[s.nivå + 1];
    if (neste && spiller.pos.z < neste.spawn.z + 2.5) gåTilNivå(s.nivå + 1);
    // I test åpnes alt automatisk når man passerer terminalene
    if (test) {
      for (const t of b.terminaler) {
        if (t.nivå === s.nivå && !t.ferdig && (t.type === 'start' || t.type === 'slutt') && spiller.pos.z < t.pos.z - 0.5) fullfør(t, true);
        if (s.over) return;
      }
    }

    // Farer
    const st = spiller.tilstand;
    if (spiller.pos.y < -12) dø('Du falt');
    else if (st.støtte?.lava) {
      if (!s.fordeler.has('flamme')) dø('Lava uten flammeresistens');
      else { s.varme += dt; if (s.varme > LAVA_TÅLER) dø('For lenge i lavaen'); }
    } else s.varme = Math.max(0, s.varme - dt * 2);
    if (st.underVann && !s.fordeler.has('gjeller')) { s.pust -= dt; if (s.pust <= 0) dø('Druknet – du trenger gjeller'); }
    else s.pust = Math.min(PUST, s.pust + dt * 2);

    const t = nærmesteTerminal();
    const våpenNær = bakkeVåpen.visible && bakkeVåpen.position.distanceTo(kamera.position) < 2.5;
    hud.tips(panel.åpen ? '' : våpenNær ? 'E = plukk opp våpen' : t ? `E = ${tipsTekst(t)}` : '');
    hud.oppdater(klokke.tid(), s, st, LAVA_TÅLER, PUST);
  });

  function ferdig() {
    s.over = true;
    const total = klokke.tid();
    spiller.lås_opp();
    // Formler-modus har bare delt toppliste, ikke egen rekord i profilen
    const før = formler ? null : profil.parkourBeste;
    if (!test) {
      if (!formler && (!før || total < før)) profil.parkourBeste = total;
      lagreProfil(profil);
      lagreTid(tidsModus('parkour', formler), profil.navn, total, s.splitter).catch(() => {});
    }
    hud.slutt(total, s, før, test, nivåer, () => { motor.rydd(); vedSlutt(); });
  }

  gåTilNivå(0);
  spiller.teleporter(nivåer[0].spawn, 0);
  spiller.lås();
  hud.melding('PARKOUR', test ? 'Testmodus: alle fordeler og porter er åpne' : 'Gå til terminalen (grønn) og trykk E for å starte');
}

const tipsTekst = (t) => ({ start: 'start nivået (lett oppgave)', slutt: 'åpne døra (vanskelig oppgave)', fordel: `lås opp ${FORDELER[t.fordel]?.navn}`, bonus: 'bonusskudd (lett oppgave)' }[t.type]);

function byggOmgivelser(scene) {
  scene.background = new THREE.Color(0x070a10);
  scene.fog = new THREE.FogExp2(0x070a10, 0.018);
  scene.add(new THREE.AmbientLight(0x7080a0, 1.0));
  scene.add(new THREE.HemisphereLight(0x8aa8d8, 0x201008, 1.1));
  const måne = new THREE.DirectionalLight(0xb0c4ff, 1.2);
  måne.position.set(-20, 40, 10);
  scene.add(måne);
  // Stjerner/støv i det fjerne
  const n = 1500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 200; pos[i * 3 + 1] = Math.random() * 60 - 20; pos[i * 3 + 2] = -Math.random() * 500 + 50; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8899aa, size: 0.15 })));
}

function lagHud(rot, test, formler) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="sikte"></div>
    <div class="hud-topp"><div class="bolge blink-tid">0:00.0</div><div class="tema"></div>${modusMerke(test, formler)}</div>
    <div class="gungame nivabar"></div>
    <div class="fordeler"></div>
    <div class="maalere"><div class="maaler varme skjult"><span>Varme</span><div><i></i></div></div><div class="maaler pust skjult"><span>Pust</span><div><i></i></div></div></div>
    <div class="kassetips skjult"></div>
    <div class="melding"><div class="m1"></div><div class="m2"></div></div>
    <div class="pause skjult"><h2>PAUSE</h2><p class="kontroller">Klokka står stille.<br>WASD gå · 2×W sprint · Shift kne/kryp · Mellomrom hopp/svøm opp · E bruk · 1 våpen · 2 kniv · Q kast · P pause</p>
      <button class="knapp fortsett">Fortsett</button><button class="knapp sekundar avslutt">Avslutt</button></div>
    <div class="sluttskjerm skjult"></div>`;
  rot.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let meldingTil = 0;
  return {
    nivå(i, n) {
      $('.tema').textContent = `Nivå ${i + 1}/${NIVÅER.length} · ${n.navn} · ${temaNavn(n.tema)}`;
      $('.nivabar').innerHTML = NIVÅER.map((m, j) => `<span class="${j < i ? 'ferdig' : j === i ? 'aktiv' : ''}">${j + 1}</span>`).join('');
    },
    fordeler(set) { $('.fordeler').innerHTML = [...set].map((f) => `<span title="${FORDELER[f].tekst}">${FORDELER[f].ikon} ${FORDELER[f].navn}</span>`).join(''); },
    tips(tekst) { $('.kassetips').classList.toggle('skjult', !tekst); $('.kassetips').textContent = tekst; },
    melding(a, b) { $('.m1').textContent = a; $('.m2').textContent = b; $('.melding').classList.add('vis'); meldingTil = performance.now() + 2500; },
    pause(på) { $('.pause').classList.toggle('skjult', !på); },
    pauseKnapper(fortsett, avslutt) { $('.fortsett').onclick = fortsett; $('.avslutt').onclick = avslutt; },
    oppdater(ms, s, st, lavaMaks, pustMaks) {
      if (performance.now() > meldingTil) $('.melding').classList.remove('vis');
      $('.blink-tid').textContent = formaterTid(ms);
      $('.varme').classList.toggle('skjult', s.varme <= 0);
      $('.varme i').style.width = `${Math.min(100, (s.varme / lavaMaks) * 100)}%`;
      $('.pust').classList.toggle('skjult', s.pust >= pustMaks);
      $('.pust i').style.width = `${(s.pust / pustMaks) * 100}%`;
    },
    slutt(total, s, før, erTest, nivåer, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      const rekord = !erTest && (!før || total < før);
      sl.innerHTML = `<h2>${erTest ? 'TEST FULLFØRT' : rekord ? 'NY PERSONLIG REKORD!' : 'BANEN FULLFØRT'}</h2>
        <div class="stat-rad"><div><b>${formaterTid(total)}</b>total tid</div><div><b>${s.død}</b>dødsfall</div><div><b>${s.feil}</b>feil svar</div><div><b>${s.bonus}</b>bonus (−30 s)</div></div>
        ${før && !erTest ? `<p>Forrige beste: ${formaterTid(før)}</p>` : ''}
        <table class="record splitter"><tr><th>Nivå</th><th>Tema</th><th>Tid</th></tr>
        ${nivåer.map((n, i) => `<tr><td>${i + 1}. ${n.navn}</td><td>${temaNavn(n.tema)}</td><td>${s.splitter[i] ? formaterTid(s.splitter[i]) : '–'}</td></tr>`).join('')}</table>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}
