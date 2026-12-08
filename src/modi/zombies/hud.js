import * as THREE from 'three';
import { SONE, HALV, SONER } from './kart.js';

// Taktisk HUD i CS-stil (egen design): radar og penger oppe til venstre, helse nede til venstre,
// ammo og våpen nede til høyre, bølge og klokke øverst i midten, drapsliste oppe til høyre.
const RADAR = 200, RADAR_M = 70; // radaren viser 70 m tvers over
const HØRBAR = 18; // zombier nærmere enn dette vises alltid på radaren

export function lagHud(rot, { test = false } = {}) {
  const el = document.createElement('div');
  el.className = 'hud cs';
  el.innerHTML = `
    <div class="cs-sikte"><i class="o"></i><i class="n"></i><i class="v"></i><i class="h"></i></div>
    <div class="kikkert skjult"></div><div class="cs-prikk skjult"></div>
    <div class="cs-venstre"><canvas class="cs-radar" width="${RADAR}" height="${RADAR}"></canvas><div class="cs-sone"></div><div class="cs-penger">$0</div><div class="cs-pluss"></div></div>
    <div class="cs-topp"><div class="cs-bolge"></div><div class="cs-klokke"></div><div class="cs-igjen"></div></div>
    <div class="cs-feed"></div>
    <div class="cs-hp"><span class="kors">+</span><b class="hp-tall">100</b><div class="cs-hpbar"><div></div></div></div>
    <div class="cs-fordeler"></div><div class="cs-oppdrag"></div>
    <div class="cs-slots"></div>
    <div class="cs-ammo"><div class="cs-vnavn"></div><div><b class="mag">0</b><span class="res">/ 0</span></div></div>
    <div class="cs-kjop skjult"></div>
    <div class="melding"><div class="m1"></div><div class="m2"></div></div>
    <div class="treffmerke"></div>
    <div class="skadeblink"></div>
    <div class="pause skjult"><h2>PAUSE</h2><button class="knapp fortsett">Fortsett</button><button class="knapp sekundar avslutt">Avslutt runden</button>
      <p class="kontroller">WASD gå · 2×W sprint · Shift kne · Mellomrom hopp · Mus sikt · Klikk skyt · Høyreklikk (hold) sikt inn · R lad<br>
      1–3 våpen · 4 skjold (klikk = slag) · musehjul bytt · F kniv · E kjøp/bruk · P pause${test ? '<br>GOD MODE: 2× Mellomrom = fly av/på · Mellomrom opp · Shift ned · 2×W = superfart' : ''}</p></div>
    <div class="sluttskjerm skjult"></div>`;
  rot.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const ctx = $('.cs-radar').getContext('2d');
  let meldingTil = 0, sistPenger = null, feed = [];

  return {
    melding(a, b, sek) { $('.m1').textContent = a; $('.m2').textContent = b; $('.melding').classList.add('vis'); meldingTil = performance.now() + sek * 1000; },
    treff(hs) { const m = $('.treffmerke'); m.className = 'treffmerke vis' + (hs ? ' hs' : ''); clearTimeout(this._t); this._t = setTimeout(() => (m.className = 'treffmerke'), 110); },
    skadet() { $('.skadeblink').classList.add('vis'); clearTimeout(this._s); this._s = setTimeout(() => $('.skadeblink').classList.remove('vis'), 150); },
    penger(beløp) {
      const p = $('.cs-pluss');
      p.textContent = (beløp > 0 ? '+$' : '−$') + Math.abs(beløp);
      p.className = 'cs-pluss vis' + (beløp < 0 ? ' minus' : '');
      clearTimeout(this._p); this._p = setTimeout(() => (p.className = 'cs-pluss'), 900);
    },
    drap(tekst, hode) {
      feed.unshift({ tekst, hode, til: performance.now() + 4000 });
      feed = feed.slice(0, 5);
    },
    kjøp(tekst, kanBetale = true) {
      const k = $('.cs-kjop');
      k.classList.toggle('skjult', !tekst);
      if (tekst) { k.innerHTML = tekst; k.classList.toggle('dyr', !kanBetale); }
    },
    // kikkert: sniperkikkert; siktet: siktet inn med vanlig våpen (sikteringen skjules, siktet på våpenet brukes)
    kikkert(på, siktet = på) { $('.kikkert').classList.toggle('skjult', !på); $('.cs-sikte').classList.toggle('skjult', siktet); $('.cs-prikk').classList.toggle('skjult', !siktet || på); },
    pause(på) { $('.pause').classList.toggle('skjult', !på); },
    pauseKnapp(fortsett, avslutt) { $('.fortsett').onclick = fortsett; $('.avslutt').onclick = avslutt; },

    // Kalles hver frame
    oppdater({ s, våpen, slots, døgn, kamera, kart, spredning, zombier, uav, heli, venn, kiste, iKrypt, oppdrag }) {
      if (performance.now() > meldingTil) $('.melding').classList.remove('vis');
      if (sistPenger !== s.penger) { $('.cs-penger').textContent = test ? '$ ∞  GOD MODE' : `$${s.penger}`; sistPenger = s.penger; }
      $('.cs-bolge').textContent = `BØLGE ${s.bølge}`;
      const st = døgn.status();
      const mm = Math.floor(st.igjen / 60), ss = String(Math.floor(st.igjen % 60)).padStart(2, '0');
      $('.cs-klokke').innerHTML = `<span class="${st.natt ? 'mane' : 'sol'}">${st.natt ? '☾ NATT' : '☀ DAG'}</span> ${st.natt ? 'dag' : 'natt'} om ${mm}:${ss}`;
      $('.cs-igjen').textContent = `${s.igjenÅSpawne + zombier.length} zombier igjen` + (uav ? ` · UAV ${Math.ceil(uav)} s` : '') + (heli ? ` · Helikopter ${Math.ceil(heli.igjen)} s` : '');
      $('.hp-tall').textContent = Math.max(0, Math.ceil(s.hp));
      $('.cs-hpbar div').style.width = Math.max(0, (s.hp / s.maksHp) * 100) + '%';
      $('.cs-hp').classList.toggle('lav', s.hp < 35);
      $('.cs-sone').textContent = iKrypt ? 'Krypta' : SONER[s.sone]?.navn || '';
      // Ammo
      if (våpen) {
        $('.cs-vnavn').textContent = våpen.navn;
        $('.mag').textContent = s.ladesTil ? '…' : våpen.mag;
        $('.res').textContent = `/ ${våpen.reserve}`;
        $('.mag').classList.toggle('tom', våpen.mag <= Math.ceil(våpen.maks * 0.2));
      } else { $('.cs-vnavn').textContent = s.slot === 'skjold' ? 'Skjold' : 'Kniv'; $('.mag').textContent = '–'; $('.res').textContent = ''; }
      $('.cs-slots').innerHTML = slots.map((x) => `<div class="${x.aktiv ? 'aktiv' : ''}${x.tom ? ' tom' : ''}"><i>${x.tast}</i>${x.navn}</div>`).join('');
      $('.cs-fordeler').innerHTML = s.fordeler.map((f) => `<span>${f}</span>`).join('');
      $('.cs-oppdrag').textContent = oppdrag || '';
      // Sikte: mellomrommet vokser med spredningen
      const gap = 4 + spredning * 9;
      el.style.setProperty('--gap', `${gap}px`);
      // Drapsliste
      const nå = performance.now();
      feed = feed.filter((f) => f.til > nå);
      $('.cs-feed').innerHTML = feed.map((f) => `<div>${f.tekst}${f.hode ? ' <b>✸</b>' : ''}</div>`).join('');
      tegnRadar(ctx, kamera, kart, zombier, uav, heli, s, venn, kiste);
    },
    slutt(s, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      sl.innerHTML = `<h2>DU FALT PÅ BØLGE ${s.bølge}</h2>
        <div class="stat-rad"><div><b>${s.drap}</b>drap</div><div><b>${s.hodeskudd}</b>hodeskudd</div><div><b>$${s.tjent}</b>tjent</div><div><b>+${s.xp}</b>XP</div></div>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}

const dir = new THREE.Vector3();
function tegnRadar(ctx, kamera, kart, zombier, uav, heli, s, venn, kiste) {
  const W = RADAR, k = W / RADAR_M, p = kamera.position;
  kamera.getWorldDirection(dir);
  const vinkel = Math.atan2(dir.x, -dir.z); // radaren roterer med deg (fremover = opp)
  ctx.save();
  ctx.clearRect(0, 0, W, W);
  ctx.beginPath(); ctx.rect(0, 0, W, W); ctx.clip();
  ctx.fillStyle = 'rgba(14,20,12,0.78)'; ctx.fillRect(0, 0, W, W);
  ctx.translate(W / 2, W / 2);
  ctx.rotate(-vinkel);
  const tx = (x) => (x - p.x) * k, tz = (z) => (z - p.z) * k;
  // Soner: låste er mørke og skraverte
  for (const id of Object.keys(SONER)) {
    const [i, j] = id.split(',').map(Number);
    const x0 = tx(i * SONE - SONE / 2), z0 = tz(j * SONE - SONE / 2);
    ctx.fillStyle = kart.åpne.has(id) ? 'rgba(90,120,70,0.28)' : 'rgba(0,0,0,0.55)';
    ctx.fillRect(x0, z0, SONE * k, SONE * k);
    ctx.strokeStyle = kart.åpne.has(id) ? 'rgba(160,200,140,0.35)' : 'rgba(255,90,80,0.5)';
    ctx.strokeRect(x0, z0, SONE * k, SONE * k);
    if (id === s.oppdrag?.sone && !s.oppdrag.ferdig) { ctx.strokeStyle = '#b066ff'; ctx.lineWidth = 3; ctx.strokeRect(x0 + 2, z0 + 2, SONE * k - 4, SONE * k - 4); ctx.lineWidth = 1; }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.strokeRect(tx(-HALV), tz(-HALV), HALV * 2 * k, HALV * 2 * k);
  // Vann
  ctx.fillStyle = 'rgba(70,120,150,0.45)';
  for (const v of kart.vann) ctx.fillRect(tx(v.x - v.hx), tz(v.z - v.hz), v.hx * 2 * k, v.hz * 2 * k);
  // Bygninger og hindringer (bare de store)
  ctx.fillStyle = 'rgba(200,200,180,0.35)';
  for (const h of kart.hindringer) if (h.hx * h.hz > 1 && h.topp < 50) ctx.fillRect(tx(h.x - h.hx), tz(h.z - h.hz), h.hx * 2 * k, h.hz * 2 * k);
  // Kjøpesteder
  const ikon = (pos, farge, tekst) => { ctx.save(); ctx.translate(tx(pos.x), tz(pos.z)); ctx.rotate(vinkel); ctx.fillStyle = farge; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(tekst, 0, 4); ctx.restore(); };
  for (const v of kart.veggKjøp) ikon(v.pos, '#ffd24a', '$');
  for (const a of kart.ammo) ikon(a, '#ffcc33', 'A');
  if (kart.radio) ikon(kart.radio, '#7fffd4', 'R');
  if (kart.signal) ikon(kart.signal, '#ff8a5c', 'H');
  // Kista vises alltid: utenfor radaren står den i kanten, i retning av der den er
  if (kiste) {
    const dx = kiste.x - p.x, dz = kiste.z - p.z, d = Math.hypot(dx, dz), maks = RADAR_M / 2 - 4;
    const f = d > maks ? maks / d : 1;
    ikon({ x: p.x + dx * f, z: p.z + dz * f }, '#9fdcff', '?');
  }
  // Zombier: nære alltid, alle med UAV
  for (const z of zombier) {
    const d = Math.hypot(z.position.x - p.x, z.position.z - p.z);
    if (!uav && d > HØRBAR && !z.userData.boss) continue;
    ctx.fillStyle = z.userData.boss ? '#ff00aa' : '#ff3b30';
    ctx.beginPath(); ctx.arc(tx(z.position.x), tz(z.position.z), z.userData.boss ? 5 : 3, 0, 7); ctx.fill();
  }
  if (venn) { ctx.fillStyle = '#4fc3ff'; ctx.beginPath(); ctx.arc(tx(venn.x), tz(venn.z), 4.5, 0, 7); ctx.fill(); }
  if (heli) { ctx.fillStyle = '#7fffd4'; ctx.beginPath(); ctx.arc(tx(heli.pos.x), tz(heli.pos.z), 4, 0, 7); ctx.fill(); }
  ctx.restore();
  // Spilleren i midten
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(W / 2, W / 2 - 7); ctx.lineTo(W / 2 + 5, W / 2 + 5); ctx.lineTo(W / 2 - 5, W / 2 + 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.strokeRect(0.5, 0.5, W - 1, W - 1);
}
