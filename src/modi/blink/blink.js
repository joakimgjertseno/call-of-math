import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagStoppeklokke, formaterTid } from '../../spill/stoppeklokke.js';
import { tekstur } from '../../grafikk/teksturer.js';
import { lagBlink } from '../../grafikk/blink.js';
import { lagOppgavepanel } from '../../ui/oppgavepanel.js';
import { temaNavn } from '../../oppgaver/temaer.js';
import { registrerSvar, lagreProfil } from '../../profil/profil.js';
import { lagreTid, tidsModus } from '../../nett/toppliste.js';
import { modusMerke } from '../../ui/merke.js';
import { VÅPEN, ZOOM_FOV } from './innstillinger.js';

// Gungame + blinkskyting på tid.
// Vanlig: riktig svar = 1 skudd → treff = spørsmål 2 → neste våpen. Bom = tilbake til pistolen.
// Test: ingen oppgaver. Treff = neste våpen (med nytt skudd). Bom = tilbake til pistolen.
export const blinkModus = {
  id: 'blink',
  navn: 'Blinkskyting',
  beskrivelse: 'Gungame på tid: løs, skyt, treff blinken',
  harTest: true,
  start,
};

function start(rot, { profil, kilde, vedSlutt, test = false, formler = false }) {
  const motor = lagMotor(rot, { eksponering: 1.3, glød: [0.4, 0.4, 0.95], fov: 70 });
  const { scene, kamera } = motor;
  const bane = byggSkytebane(scene);
  const spiller = lagSpiller(motor, {
    hindringer: bane.hindringer, start: new THREE.Vector3(0, 0, 2), kanKaste: false,
    grenser: { minX: -6, maxX: 6, minZ: 0, maxZ: 11 }, // bak skytelinja
    våpenValg: VÅPEN[0],
  });
  const blink = lagBlink(scene);
  const hud = lagHud(rot, test, formler);
  const panel = lagOppgavepanel(rot);
  const klokke = lagStoppeklokke();

  const s = { nr: 0, kuler: 0, fase: 'oppgave1', feil: 0, bom: 0, over: false, zoom: false, t: 0, splitter: [], sisteSplit: 0 };
  const pause = lagPause(motor, spiller, {
    panel, vis: (på) => hud.pause(på), erOver: () => s.over,
    vedEndring: (på) => (på ? klokke.stopp() : klokke.fortsett()),
  });

  function settVåpen(i) {
    const v = VÅPEN[i];
    s.nr = i;
    spiller.giVåpen(v);
    blink.plasser(v.avstand);
    hud.våpen(i, v);
  }

  function nyttForsøk(melding) {
    // Brukes ved start, nytt våpen og etter bom
    const v = VÅPEN[s.nr];
    hud.melding(melding || v.navn.toUpperCase(), `${temaNavn(v.tema)} · ${v.avstand} m`);
    if (test) { s.kuler = 1; s.fase = 'skyt'; return; }
    s.fase = 'oppgave1';
    setTimeout(spørsmål, 1000);
  }

  function spørsmål() {
    if (s.over) return;
    const v = VÅPEN[s.nr];
    const andre = s.fase === 'oppgave2';
    const oppgave = kilde.neste(v.tema, { niva: v.niva });
    spiller.lås_opp();
    panel.vis(oppgave, {
      utenTid: true,
      overskrift: `${v.navn} · ${andre ? 'spørsmål 2 av 2' : 'løs for 1 skudd'}`,
      videreTekst: andre ? 'Neste våpen' : 'Til skytebanen',
      gratisHint: () => false,
      vedSvar(riktig, brukteHint) {
        registrerSvar(profil, oppgave, riktig, brukteHint);
        lagreProfil(profil);
        if (!riktig) s.feil++;
        return { tekst: riktig ? (andre ? `${v.navn} fullført!` : '+1 skudd. Treff blinken!') : 'Prøv en ny oppgave.' };
      },
      vedLukk(_, __, riktig) {
        if (!riktig) return spørsmål();
        if (andre) return nesteVåpen();
        s.kuler = 1;
        s.fase = 'skyt';
        spiller.lås();
      },
    });
  }

  function nesteVåpen() {
    const nå = klokke.tid();
    s.splitter[s.nr] = nå - s.sisteSplit;
    s.sisteSplit = nå;
    if (s.nr + 1 >= VÅPEN.length) return ferdig();
    settVåpen(s.nr + 1);
    nyttForsøk();
  }

  // Siktet svaier mer for hvert våpen (verdier i skjermkoordinater, -1..1)
  const sving = () => {
    const a = VÅPEN[s.nr].sving * (s.zoom ? 0.6 : 1) * 10;
    return { x: (Math.sin(s.t * 1.3) + Math.sin(s.t * 3.1) * 0.3) * a, y: Math.cos(s.t * 1.7) * a };
  };

  const ray = new THREE.Raycaster();
  function skyt() {
    if (s.over || panel.åpen || s.fase !== 'skyt' || !spiller.låst || s.kuler <= 0 || spiller.aktiv !== 'våpen') return;
    s.kuler = 0;
    s.fase = 'venter';
    spiller.vapen.skyt();
    ray.setFromCamera(sving(), kamera);
    if (blink.treff(ray)) {
      if (test) { hud.melding('TREFF!', 'Neste våpen'); setTimeout(() => !s.over && nesteVåpen(), 700); return; }
      hud.melding('TREFF!', 'Svar på spørsmål 2 for å gå videre');
      s.fase = 'oppgave2';
      setTimeout(spørsmål, 900);
    } else {
      s.bom++;
      setTimeout(() => {
        if (s.over) return;
        s.sisteSplit = klokke.tid();
        s.splitter = [];
        settVåpen(0);
        nyttForsøk('BOM – TILBAKE TIL PISTOLEN');
      }, 900);
    }
  }

  function settZoom(på) {
    if (s.zoom === på) return;
    s.zoom = på;
    kamera.fov = på ? ZOOM_FOV : 70;
    kamera.updateProjectionMatrix();
    spiller.vapen.vis(!på);
    hud.kikkert(på);
  }
  motor.lytt(window, 'keydown', (e) => { if (!pause.på && panel.åpen) panel.tast(e); });
  motor.lytt(window, 'mousedown', (e) => {
    if (pause.på) return;
    if (e.button === 0) skyt();
    if (e.button === 2 && VÅPEN[s.nr].kikkert && spiller.aktiv === 'våpen') settZoom(true);
  });
  motor.lytt(window, 'mouseup', (e) => { if (e.button === 2) settZoom(false); });
  hud.pauseKnapper(() => pause.sett(false), () => { s.over = true; motor.rydd(); vedSlutt(); });

  motor.start((dt) => {
    if (pause.på || s.over) return;
    s.t += dt;
    spiller.oppdater(dt, s.t, !panel.åpen);
    blink.oppdater(s.t, VÅPEN[s.nr]);
    hud.oppdater(klokke.tid(), s, sving());
  });

  function ferdig() {
    s.over = true;
    const total = klokke.tid();
    spiller.lås_opp();
    // Formler-modus har bare delt toppliste, ikke egen rekord i profilen
    const før = formler ? null : profil.blinkBeste;
    if (!test) {
      if (!formler && (!før || total < før)) profil.blinkBeste = total;
      lagreProfil(profil);
      lagreTid(tidsModus('blink', formler), profil.navn, total, s.splitter).catch(() => {});
    }
    hud.slutt(total, s, før, test, () => { motor.rydd(); vedSlutt(); });
  }

  settVåpen(0);
  spiller.lås();
  nyttForsøk();
}

function byggSkytebane(scene) {
  scene.background = new THREE.Color(0x0b0e12);
  scene.fog = new THREE.Fog(0x0b0e12, 30, 75);
  scene.add(new THREE.AmbientLight(0x6a7488, 1.2));
  scene.add(new THREE.HemisphereLight(0x8098b8, 0x1a1008, 0.9));
  const L = 64, B = 14, START = 12; // hallen går fra z = 12 til z = -52
  const midt = START - L / 2;
  const gulv = new THREE.Mesh(new THREE.PlaneGeometry(B, L), new THREE.MeshStandardMaterial({ map: tekstur('betong', 3, 13), roughness: 0.9 }));
  gulv.rotation.x = -Math.PI / 2; gulv.position.z = midt; gulv.receiveShadow = true;
  scene.add(gulv);
  const veggMat = new THREE.MeshStandardMaterial({ map: tekstur('vegg', 13, 1), roughness: 0.9 });
  [-B / 2, B / 2].forEach((x) => { const v = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, L), veggMat); v.position.set(x, 3, midt); v.receiveShadow = true; scene.add(v); });
  [START, START - L].forEach((z) => { const e = new THREE.Mesh(new THREE.BoxGeometry(B, 6, 0.5), veggMat); e.position.set(0, 3, z); scene.add(e); });
  const tak = new THREE.Mesh(new THREE.PlaneGeometry(B, L), new THREE.MeshStandardMaterial({ map: tekstur('metall', 3, 13), color: 0x555a60, side: THREE.DoubleSide }));
  tak.rotation.x = Math.PI / 2; tak.position.set(0, 6, midt); scene.add(tak);
  // Skytedisken markerer skytelinja
  const disk = new THREE.Mesh(new THREE.BoxGeometry(B - 1, 1.1, 0.6), new THREE.MeshStandardMaterial({ map: tekstur('metall', 4, 1) }));
  disk.position.set(0, 0.55, -1); scene.add(disk);
  const linje = new THREE.Mesh(new THREE.PlaneGeometry(B - 1, 0.08), new THREE.MeshStandardMaterial({ color: 0xffcc33, emissive: 0xffaa00, emissiveIntensity: 1 }));
  linje.rotation.x = -Math.PI / 2; linje.position.set(0, 0.01, -0.6); scene.add(linje);
  for (let z = 5; z <= 50; z += 5) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(B - 1, 0.06), new THREE.MeshBasicMaterial({ color: 0x3a6a5e }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.01, -z); scene.add(m);
    if (z % 10 === 0) {
      const l = new THREE.PointLight(0xffd8a0, 18, 14, 1.4); l.position.set(0, 5.5, -z); scene.add(l);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ emissive: 0xffc070, emissiveIntensity: 4 }));
      p.position.copy(l.position); scene.add(p);
    }
  }
  const bakLys = new THREE.PointLight(0xffd8a0, 14, 14, 1.4); bakLys.position.set(0, 5.5, 6); scene.add(bakLys);
  return { hindringer: [{ x: 0, z: -1, hx: (B - 1) / 2, hz: 0.3, bunn: 0, topp: 1.1 }] };
}

function lagHud(rot, test, formler) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="sikte"></div>
    <div class="kikkert skjult"></div>
    <div class="hud-topp"><div class="bolge blink-tid">0:00.0</div><div class="tema"></div>${modusMerke(test, formler)}</div>
    <div class="gungame"></div>
    <div class="melding"><div class="m1"></div><div class="m2"></div></div>
    <div class="hud-ammo"><div class="ammo-tall">0</div><div class="ammo-mag">skudd</div></div>
    <div class="pause skjult"><h2>PAUSE</h2><p class="kontroller">Klokka står stille.</p><button class="knapp fortsett">Fortsett</button><button class="knapp sekundar avslutt">Avslutt</button></div>
    <div class="sluttskjerm skjult"></div>`;
  rot.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let meldingTil = 0;
  return {
    våpen(i, v) {
      $('.tema').textContent = `${v.navn} · ${temaNavn(v.tema)} · ${v.avstand} m`;
      $('.gungame').innerHTML = VÅPEN.map((w, j) => `<span class="${j < i ? 'ferdig' : j === i ? 'aktiv' : ''}">${w.navn}</span>`).join('');
    },
    melding(a, b) { $('.m1').textContent = a; $('.m2').textContent = b; $('.melding').classList.add('vis'); meldingTil = performance.now() + 1800; },
    kikkert(på) { $('.kikkert').classList.toggle('skjult', !på); $('.sikte').classList.toggle('skjult', på); },
    pause(på) { $('.pause').classList.toggle('skjult', !på); },
    pauseKnapper(fortsett, avslutt) { $('.fortsett').onclick = fortsett; $('.avslutt').onclick = avslutt; },
    oppdater(ms, s, sv) {
      if (performance.now() > meldingTil) $('.melding').classList.remove('vis');
      $('.blink-tid').textContent = formaterTid(ms);
      $('.ammo-tall').textContent = s.kuler;
      $('.sikte').style.transform = `translate(${(sv.x * innerWidth) / 2}px, ${(-sv.y * innerHeight) / 2}px)`;
    },
    slutt(total, s, før, erTest, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      const rekord = !erTest && (!før || total < før);
      sl.innerHTML = `<h2>${erTest ? 'TEST FULLFØRT' : rekord ? 'NY PERSONLIG REKORD!' : 'FULLFØRT'}</h2>
        <div class="stat-rad"><div><b>${formaterTid(total)}</b>total tid</div><div><b>${s.feil}</b>feil svar</div><div><b>${s.bom}</b>bom</div></div>
        ${før && !erTest ? `<p>Forrige beste: ${formaterTid(før)}</p>` : ''}
        <table class="record splitter"><tr><th>Våpen</th><th>Tema</th><th>Tid (siste forsøk)</th></tr>
        ${VÅPEN.map((v, i) => `<tr><td>${v.navn}</td><td>${temaNavn(v.tema)}</td><td>${s.splitter[i] ? formaterTid(s.splitter[i]) : '–'}</td></tr>`).join('')}</table>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}
