import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { lagVapen } from '../../grafikk/vapen.js';
import { tekstur } from '../../grafikk/teksturer.js';
import { lagOppgavepanel } from '../../ui/oppgavepanel.js';
import { temaNavn } from '../../oppgaver/temaer.js';
import { registrerSvar, lagreProfil } from '../../profil/profil.js';
import { lagreBlinkTid } from '../../nett/toppliste.js';

// Gungame + blinkskyting. Løs oppgave = 1 skudd. Treff blinken, svar på temaets
// andre spørsmål, og gå videre til neste våpen. Klokka måler hele løpet.
const MAKS_AVSTAND = 32;
export const VÅPEN = [
  { navn: 'Pistol', tema: 'algebra', avstand: 8, niva: 1, lengde: 0.6, farge: 0x3a3d44, sving: 0 },
  { navn: 'Hagle', tema: 'lineaer', avstand: 12, niva: 1, lengde: 1.1, farge: 0x4a3524, sving: 0.004 },
  { navn: 'Rifle', tema: 'derivasjon', avstand: 17, niva: 2, lengde: 1.2, farge: 0x2c2f35, sving: 0.006 },
  { navn: 'Maskingevær', tema: 'drofting', avstand: 23, niva: 2, lengde: 1.35, farge: 0x30352c, sving: 0.008 },
  { navn: 'Granatkaster', tema: 'finans', avstand: MAKS_AVSTAND, niva: 2, lengde: 0.9, farge: 0x3f4a2c, sving: 0.008, beveger: 0 },
  { navn: 'Armbrøst', tema: 'integrasjon', avstand: MAKS_AVSTAND, niva: 2, lengde: 1.0, farge: 0x5a4028, sving: 0.008, beveger: 2.5 },
  { navn: 'Sniper', tema: 'lagrange', avstand: MAKS_AVSTAND, niva: 3, lengde: 1.6, farge: 0x23262b, sving: 0.01, beveger: 4.5, kikkert: true },
];

export const blinkModus = {
  id: 'blink',
  navn: 'Blinkskyting',
  beskrivelse: 'Gungame på tid: løs, skyt, treff blinken',
  start,
};

function start(rot, { profil, kilde, vedSlutt }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = true;
  rot.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 200);
  kamera.position.set(0, 1.7, 0);
  scene.add(kamera);
  byggSkytebane(scene);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, kamera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.4, 0.95));
  composer.addPass(new OutputPass());
  const kontroll = new PointerLockControls(kamera, renderer.domElement);

  // Blinken
  const blink = new THREE.Group();
  const skive = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), new THREE.MeshStandardMaterial({ map: blinkTekstur(), roughness: 0.8 }));
  skive.position.y = 1.6;
  const stativ = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.08), new THREE.MeshStandardMaterial({ color: 0x333 }));
  stativ.position.y = 0.65;
  const bak = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.05), new THREE.MeshStandardMaterial({ map: tekstur('kasse') }));
  bak.position.set(0, 1.6, -0.04);
  blink.add(stativ, bak, skive);
  blink.traverse((m) => (m.castShadow = true));
  const blinkLys = new THREE.SpotLight(0xfff0d0, 25, 20, 0.35, 0.5, 1);
  scene.add(blink, blinkLys, blinkLys.target);
  const hull = [];

  const hud = lagHud(rot);
  const panel = lagOppgavepanel(rot);

  const s = {
    nr: 0, kuler: 0, fase: 'oppgave1', start: performance.now(), pauseStart: 0, pauset: 0,
    splitter: [], feil: 0, bom: 0, sisteSplit: 0, over: false, zoom: false, t: 0,
  };
  let vapen = null;

  function settVåpen(i) {
    const v = VÅPEN[i];
    if (vapen) vapen.fjern();
    vapen = lagVapen(kamera, { lengde: v.lengde, farge: v.farge, kikkert: v.kikkert });
    blink.position.set(0, 0, -v.avstand);
    hull.forEach((h) => skive.remove(h));
    hull.length = 0;
    blinkLys.position.set(0, 6, -v.avstand + 6);
    blinkLys.target.position.set(0, 1.6, -v.avstand);
    hud.våpen(i, v);
  }

  const tid = () => (s.pauseStart ? s.pauseStart : performance.now()) - s.start - s.pauset;

  function spørsmål() {
    if (s.over) return;
    const v = VÅPEN[s.nr];
    const oppgave = kilde.neste(v.tema, { niva: v.niva });
    kontroll.unlock();
    const andre = s.fase === 'oppgave2';
    panel.vis(oppgave, {
      utenTid: true,
      overskrift: `${v.navn} · ${andre ? 'spørsmål 2 av 2' : 'løs for 1 skudd'}`,
      videreTekst: andre ? 'Neste våpen' : 'Til skytebanen',
      gratisHint: () => false,
      vedSvar(riktig, brukteHint) {
        registrerSvar(profil, oppgave, riktig, brukteHint);
        lagreProfil(profil);
        if (!riktig) { s.feil++; return { tekst: 'Prøv en ny oppgave.' }; }
        if (andre) return { tekst: `${v.navn} fullført!` };
        s.kuler = 1;
        return { tekst: '+1 skudd. Treff blinken!' };
      },
      vedLukk() {
        const varRiktig = panel.sisteRiktig;
        if (!varRiktig) return spørsmål();
        if (andre) return nesteVåpen();
        s.fase = 'skyt';
        kontroll.lock();
      },
    });
  }

  function nesteVåpen() {
    const nå = tid();
    s.splitter.push(nå - s.sisteSplit);
    s.sisteSplit = nå;
    s.nr++;
    if (s.nr >= VÅPEN.length) return ferdig();
    settVåpen(s.nr);
    s.fase = 'oppgave1';
    hud.melding(VÅPEN[s.nr].navn.toUpperCase(), `${temaNavn(VÅPEN[s.nr].tema)} · ${VÅPEN[s.nr].avstand} m${VÅPEN[s.nr].beveger ? ' · blinken beveger seg' : ''}`);
    setTimeout(spørsmål, 1200);
  }

  // Siktet svaier mer for hvert våpen
  const sving = () => {
    const a = VÅPEN[s.nr]?.sving || 0;
    const k = s.zoom ? 0.6 : 1;
    return { x: Math.sin(s.t * 1.3) * a * k + Math.sin(s.t * 3.1) * a * 0.3 * k, y: Math.cos(s.t * 1.7) * a * k };
  };

  const ray = new THREE.Raycaster();
  function skyt() {
    if (s.over || panel.åpen || s.fase !== 'skyt' || !kontroll.isLocked || s.kuler <= 0) return;
    s.kuler = 0;
    vapen.skyt();
    const sv = sving();
    ray.setFromCamera({ x: sv.x * 10, y: sv.y * 10 }, kamera);
    const treff = ray.intersectObject(skive)[0];
    if (treff) {
      const h = new THREE.Mesh(new THREE.CircleGeometry(0.025, 10), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      h.position.copy(skive.worldToLocal(treff.point.clone())).setZ(0.002);
      skive.add(h);
      hull.push(h);
      hud.melding('TREFF!', 'Svar på spørsmål 2 for å gå videre');
      s.fase = 'oppgave2';
      setTimeout(spørsmål, 900);
    } else {
      s.bom++;
      hud.melding('BOM', 'Løs en ny oppgave for neste skudd');
      s.fase = 'oppgave1';
      setTimeout(spørsmål, 900);
    }
  }

  function settPause(på) {
    if (s.over) return;
    if (på && !s.pauseStart) { s.pauseStart = performance.now(); hud.pause(true); if (kontroll.isLocked) kontroll.unlock(); }
    else if (!på && s.pauseStart) {
      s.pauset += performance.now() - s.pauseStart; s.pauseStart = 0; hud.pause(false);
      if (!panel.åpen) kontroll.lock();
    }
  }

  const tastNed = (e) => {
    if (e.code === 'KeyP') return settPause(!s.pauseStart);
    if (s.pauseStart) return;
    if (panel.åpen) return panel.tast(e);
  };
  const museNed = (e) => {
    if (e.button === 0) skyt();
    if (e.button === 2 && VÅPEN[s.nr]?.kikkert) { s.zoom = true; kamera.fov = 18; kamera.updateProjectionMatrix(); vapen.vis(false); hud.kikkert(true); }
  };
  const museOpp = (e) => {
    if (e.button === 2 && s.zoom) { s.zoom = false; kamera.fov = 70; kamera.updateProjectionMatrix(); vapen.vis(true); hud.kikkert(false); }
  };
  const ingenMeny = (e) => e.preventDefault();
  const størrelse = () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
  addEventListener('keydown', tastNed);
  addEventListener('mousedown', museNed);
  addEventListener('mouseup', museOpp);
  addEventListener('contextmenu', ingenMeny);
  addEventListener('resize', størrelse);
  kontroll.addEventListener('unlock', () => { if (!panel.åpen && !s.over && !s.pauseStart) settPause(true); });
  const låsFeil = () => { if (!panel.åpen && !s.over && !s.pauseStart) settPause(true); };
  document.addEventListener('pointerlockerror', låsFeil);
  hud.pauseKnapper(() => settPause(false), () => { s.over = true; rydd(); vedSlutt(); });

  const klokke = new THREE.Clock();
  let raf;
  function løkke() {
    raf = requestAnimationFrame(løkke);
    const dt = Math.min(klokke.getDelta(), 0.05);
    if (!s.pauseStart) {
      s.t += dt;
      const v = VÅPEN[s.nr];
      if (v?.beveger) blink.position.x = Math.sin(s.t * 0.6 * (v.beveger / 2.5)) * v.beveger;
      vapen?.oppdater(dt, s.t, false);
    }
    hud.oppdater(tid(), s, sving());
    composer.render();
  }

  function ferdig() {
    s.over = true;
    const total = tid();
    kontroll.unlock();
    const før = profil.blinkBeste;
    if (!før || total < før) profil.blinkBeste = total;
    profil.blinkLøp = [...(profil.blinkLøp || []), { tid: total, dato: Date.now(), feil: s.feil, bom: s.bom }].slice(-50);
    lagreProfil(profil);
    lagreBlinkTid(profil.navn, total, s.splitter).catch(() => {});
    hud.slutt(total, s, før, () => { rydd(); vedSlutt(); });
  }

  function rydd() {
    cancelAnimationFrame(raf);
    removeEventListener('keydown', tastNed);
    removeEventListener('mousedown', museNed);
    removeEventListener('mouseup', museOpp);
    removeEventListener('contextmenu', ingenMeny);
    removeEventListener('resize', størrelse);
    document.removeEventListener('pointerlockerror', låsFeil);
    kontroll.dispose();
    composer.dispose();
    renderer.dispose();
    rot.innerHTML = '';
  }

  // Panelet trenger å si om forrige svar var riktig
  const vis = panel.vis;
  panel.vis = (o, cb) => vis(o, { ...cb, vedSvar: (r, h) => { panel.sisteRiktig = r; return cb.vedSvar(r, h); } });

  settVåpen(0);
  løkke();
  hud.melding('PISTOL', `${temaNavn('algebra')} · 8 m`);
  setTimeout(spørsmål, 1200);
}

export const formaterTid = (ms) => {
  const sek = ms / 1000;
  return `${Math.floor(sek / 60)}:${(sek % 60).toFixed(1).padStart(4, '0')}`;
};

function blinkTekstur() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const farger = ['#f4f1e8', '#f4f1e8', '#1b1b1b', '#1b1b1b', '#2b6fd6', '#2b6fd6', '#d63a2b', '#d63a2b', '#f2c230', '#f2c230'];
  for (let i = 0; i < 10; i++) {
    ctx.beginPath(); ctx.arc(128, 128, 128 - i * 12.8, 0, 7);
    ctx.fillStyle = farger[i]; ctx.fill();
    ctx.strokeStyle = i < 2 ? '#222' : '#ddd'; ctx.lineWidth = 1; ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function byggSkytebane(scene) {
  scene.background = new THREE.Color(0x0b0e12);
  scene.fog = new THREE.Fog(0x0b0e12, 30, 70);
  scene.add(new THREE.AmbientLight(0x6a7488, 1.2));
  scene.add(new THREE.HemisphereLight(0x8098b8, 0x1a1008, 0.9));
  const L = 60, B = 14;
  const gulv = new THREE.Mesh(new THREE.PlaneGeometry(B, L), new THREE.MeshStandardMaterial({ map: tekstur('betong', 3, 12), roughness: 0.9 }));
  gulv.rotation.x = -Math.PI / 2; gulv.position.z = -L / 2 + 4; gulv.receiveShadow = true;
  scene.add(gulv);
  const veggMat = new THREE.MeshStandardMaterial({ map: tekstur('vegg', 12, 1), roughness: 0.9 });
  [-B / 2, B / 2].forEach((x) => {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, L), veggMat);
    v.position.set(x, 3, -L / 2 + 4); v.receiveShadow = true; scene.add(v);
  });
  const ende = new THREE.Mesh(new THREE.BoxGeometry(B, 6, 0.5), veggMat);
  ende.position.set(0, 3, -L + 4); scene.add(ende);
  const tak = new THREE.Mesh(new THREE.PlaneGeometry(B, L), new THREE.MeshStandardMaterial({ map: tekstur('metall', 3, 12), color: 0x555a60, side: THREE.DoubleSide }));
  tak.rotation.x = Math.PI / 2; tak.position.set(0, 6, -L / 2 + 4); scene.add(tak);
  // Skytebås
  const disk = new THREE.Mesh(new THREE.BoxGeometry(B - 1, 1.1, 0.6), new THREE.MeshStandardMaterial({ map: tekstur('metall', 4, 1) }));
  disk.position.set(0, 0.55, -1); scene.add(disk);
  // Avstandsmerker og lys
  for (let z = 5; z <= 50; z += 5) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(B - 1, 0.06), new THREE.MeshBasicMaterial({ color: 0x3a6a5e }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.01, -z); scene.add(m);
    if (z % 10 === 0) {
      const l = new THREE.PointLight(0xffd8a0, 18, 14, 1.4); l.position.set(0, 5.5, -z); scene.add(l);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ emissive: 0xffc070, emissiveIntensity: 4 }));
      p.position.copy(l.position); scene.add(p);
    }
  }
}

function lagHud(rot) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="sikte"></div>
    <div class="kikkert skjult"></div>
    <div class="hud-topp"><div class="bolge blink-tid">0:00.0</div><div class="tema"></div></div>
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
      const px = sv.x * 10 * innerWidth / 2, py = -sv.y * 10 * innerHeight / 2;
      $('.sikte').style.transform = `translate(${px}px, ${py}px)`;
    },
    slutt(total, s, før, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      const rekord = !før || total < før;
      sl.innerHTML = `<h2>${rekord ? 'NY PERSONLIG REKORD!' : 'FULLFØRT'}</h2>
        <div class="stat-rad"><div><b>${formaterTid(total)}</b>total tid</div><div><b>${s.feil}</b>feil svar</div><div><b>${s.bom}</b>bom</div></div>
        ${før ? `<p>Forrige beste: ${formaterTid(før)}</p>` : ''}
        <table class="record splitter"><tr><th>Våpen</th><th>Tema</th><th>Tid</th></tr>
        ${s.splitter.map((ms, i) => `<tr><td>${VÅPEN[i].navn}</td><td>${temaNavn(VÅPEN[i].tema)}</td><td>${formaterTid(ms)}</td></tr>`).join('')}</table>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}
