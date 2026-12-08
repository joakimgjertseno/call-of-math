import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { lagStoppeklokke, formaterTid } from '../../spill/stoppeklokke.js';
import { tekstur } from '../../grafikk/teksturer.js';
import { lagBlink } from '../../grafikk/blink.js';
import { lagreProfil } from '../../profil/profil.js';
import { lagreTid } from '../../nett/toppliste.js';
import { VÅPEN, ZOOM_FOV, ROLIG_SEK } from './innstillinger.js';
import { lagModell, PLASS } from '../zombies/modeller.js';
import { SIKTE } from '../../spill/sikte.js';

const modell = (v) => ({ lag: () => lagModell(v.modell), plass: PLASS[v.modell] }); // samme våpen som i GunGame

// Blinkskyting på tid: ett skudd per forsøk, poeng 10–1 etter hvor nær midten. Bom: +10 s, −5 poeng, nytt forsøk.
// Treff = neste våpen. Bom = tilbake til pistolen. Klokka går hele tiden.
const XP_FULLFØRT = 100;
const BOM_STRAFF_MS = 10000, BOM_POENG = 5; // straff for bom
export const blinkModus = {
  id: 'blink',
  navn: 'Blinkskyting',
  beskrivelse: 'På tid: treff blinken med 7 våpen – 10 poeng i midten, bom gir +10 s',
  start,
  harTest: true, // Test-knapp: bom gir nytt skudd med samme våpen
  testTekst: 'Bom gir ingen straff.',
};

function start(rot, { profil, vedSlutt, test = false }) {
  const motor = lagMotor(rot, { eksponering: 1.3, glød: [0.4, 0.4, 0.95], fov: 70 });
  const { scene, kamera } = motor;
  const bane = byggSkytebane(scene);
  const spiller = lagSpiller(motor, {
    hindringer: bane.hindringer, start: new THREE.Vector3(0, 0, 2), kanKaste: false,
    grenser: { minX: -6, maxX: 6, minZ: 0, maxZ: 11 }, // bak skytelinja
    våpenValg: modell(VÅPEN[0]),
  });
  const blink = lagBlink(scene);
  const hud = lagHud(rot);
  const klokke = lagStoppeklokke();

  const s = { nr: 0, kuler: 0, fase: 'skyt', bom: 0, over: false, zoom: false, siktetFra: 0, t: 0, splitter: [], sisteSplit: 0, poeng: 0, poengPer: [] };
  const pause = lagPause(motor, spiller, {
    vis: (på) => hud.pause(på), erOver: () => s.over,
    vedEndring: (på) => (på ? klokke.stopp() : klokke.fortsett()),
  });

  if (location.search.includes('debug')) window.__com = { s, kamera, settVåpen: (i) => settVåpen(i) };

  function settVåpen(i) {
    const v = VÅPEN[i];
    s.nr = i;
    spiller.giVåpen(modell(v));
    blink.plasser(v.avstand);
    hud.våpen(i, v);
  }

  // Brukes ved start, nytt våpen og etter bom: ett nytt skudd
  function nyttForsøk(melding) {
    const v = VÅPEN[s.nr];
    hud.melding(melding || v.navn.toUpperCase(), `${v.avstand} m`);
    s.kuler = 1;
    s.fase = 'skyt';
  }

  function nesteVåpen() {
    const nå = klokke.tid();
    s.splitter[s.nr] = nå - s.sisteSplit;
    s.sisteSplit = nå;
    if (s.nr + 1 >= VÅPEN.length) return ferdig();
    settVåpen(s.nr + 1);
    nyttForsøk();
  }

  // Siktet svaier mer for hvert våpen (verdier i skjermkoordinater, -1..1).
  // Når du sikter inn, står siktet helt stille i ROLIG_SEK sekunder før svaien kommer gradvis tilbake.
  const sving = () => {
    let a = VÅPEN[s.nr].sving * 10;
    if (s.zoom) a *= 0.6 * THREE.MathUtils.smoothstep(s.t - s.siktetFra, ROLIG_SEK, ROLIG_SEK + 0.4);
    return { x: (Math.sin(s.t * 1.3) + Math.sin(s.t * 3.1) * 0.3) * a, y: Math.cos(s.t * 1.7) * a };
  };

  const ray = new THREE.Raycaster();
  function skyt() {
    if (s.over || s.fase !== 'skyt' || !spiller.låst || s.kuler <= 0 || spiller.aktiv !== 'våpen') return;
    s.kuler = 0;
    s.fase = 'venter';
    spiller.vapen.skyt();
    ray.setFromCamera(sving(), kamera);
    const poeng = blink.treff(ray); // 10 innerst … 1 ytterst, 0 = bom
    if (poeng) {
      s.poeng += poeng;
      s.poengPer[s.nr] = (s.poengPer[s.nr] || 0) + poeng;
      hud.melding(`TREFF! ${poeng} POENG`, 'Neste våpen');
      setTimeout(() => !s.over && nesteVåpen(), 700);
    } else {
      // Bom: nytt forsøk med samme våpen, men +10 s på tida og −5 poeng (ikke i testmodus)
      s.bom++;
      if (!test) { klokke.trekkFra(-BOM_STRAFF_MS); s.poeng -= BOM_POENG; s.poengPer[s.nr] = (s.poengPer[s.nr] || 0) - BOM_POENG; }
      setTimeout(() => !s.over && nyttForsøk(test ? 'BOM – PRØV IGJEN' : `BOM – +10 SEK, −${BOM_POENG} POENG`), 900);
    }
  }

  // Sikte inn (hold høyreklikk): alle våpen zoomer, sniperen får kikkert
  function settZoom(på) {
    if (s.zoom === på) return;
    s.zoom = på;
    s.siktetFra = s.t;
    const kikkert = på && VÅPEN[s.nr].kikkert;
    kamera.fov = !på ? 70 : kikkert ? ZOOM_FOV : SIKTE.fov;
    spiller.kontroll.pointerSpeed = !på ? 1 : kikkert ? SIKTE.kikkertMus : SIKTE.mus;
    kamera.updateProjectionMatrix();
    spiller.vapen.vis(!kikkert);
    spiller.vapen.sikt(på && !kikkert);
    hud.kikkert(kikkert);
  }
  motor.lytt(window, 'mousedown', (e) => {
    if (pause.på) return;
    if (e.button === 0) skyt();
    if (e.button === 2 && spiller.aktiv === 'våpen') settZoom(true);
  });
  motor.lytt(window, 'mouseup', (e) => { if (e.button === 2) settZoom(false); });
  hud.pauseKnapper(() => pause.sett(false), () => { s.over = true; motor.rydd(); vedSlutt(); });

  motor.start((dt) => {
    if (pause.på || s.over) return;
    s.t += dt;
    spiller.oppdater(dt, s.t);
    blink.oppdater(s.t, VÅPEN[s.nr]);
    const sv = sving();
    spiller.vapen.svai(s.zoom ? sv.x : 0, s.zoom ? sv.y : 0); // siktet inn: våpenets sikte følger svaien
    hud.oppdater(klokke.tid(), s, sv);
  });

  function ferdig() {
    s.over = true;
    const total = klokke.tid();
    spiller.lås_opp();
    const før = profil.blinkBeste;
    if (!test) { // testrunder gir ingen rekord, XP eller topplisteplass
      if (!før || total < før) profil.blinkBeste = total;
      profil.xp += XP_FULLFØRT;
      lagreProfil(profil);
      lagreTid('blink', profil.navn, total, s.splitter).catch(() => {});
    }
    hud.slutt(total, s, før, () => { motor.rydd(); vedSlutt(); });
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

function lagHud(rot) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="sikte"></div>
    <div class="kikkert skjult" style="inset: -15%"></div>
    <div class="hud-topp"><div class="bolge blink-tid">0:00.0</div><div class="tema"></div><div class="blink-poeng">0 poeng</div></div>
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
      $('.tema').textContent = `${v.navn} · ${v.avstand} m`;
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
      $('.blink-poeng').textContent = `${s.poeng} poeng`;
      // Siktet (og trådkorset i kikkerten) svaier – skuddet går nøyaktig dit de peker
      const flytt = `translate(${(sv.x * innerWidth) / 2}px, ${(-sv.y * innerHeight) / 2}px)`;
      $('.sikte').style.transform = flytt;
      $('.kikkert').style.transform = flytt;
    },
    slutt(total, s, før, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      const rekord = !før || total < før;
      sl.innerHTML = `<h2>${rekord ? 'NY PERSONLIG REKORD!' : 'FULLFØRT'}</h2>
        <div class="stat-rad"><div><b>${formaterTid(total)}</b>total tid</div><div><b>${s.poeng}</b>poeng (maks ${VÅPEN.length * 10})</div><div><b>${s.bom}</b>bom</div><div><b>+${XP_FULLFØRT}</b>XP</div></div>
        ${før ? `<p>Forrige beste: ${formaterTid(før)}</p>` : ''}
        <table class="record splitter"><tr><th>Våpen</th><th>Avstand</th><th>Tid</th><th>Poeng</th></tr>
        ${VÅPEN.map((v, i) => `<tr><td>${v.navn}</td><td>${v.avstand} m</td><td>${s.splitter[i] ? formaterTid(s.splitter[i]) : '–'}</td><td>${s.poengPer[i] ?? 0}</td></tr>`).join('')}</table>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}
