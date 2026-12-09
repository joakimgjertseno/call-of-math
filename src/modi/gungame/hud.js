import * as THREE from 'three';
import { VÅPEN } from '../zombies/vapen.js';
import { STIGE, FFA } from './regler.js';

// HUD for GunGame og Free for all (samme CS-stil som Zombies): våpenstigen (GunGame) eller drap og tid (Free for all) øverst,
// radar oppe til venstre, helse og ammo nede, drapsliste oppe til høyre, poengtavle på Tab og en egen dødsskjerm.
const RADAR = 180;
export const våpenNavn = (id) => (id === 'kniv' ? 'Kniv' : id === 'bowie' ? 'Bowie-kniv' : VÅPEN[id].navn);
const kort = { pistol: 'Pistol', mp: 'MP', hagle: 'Hagle', m16: 'M16', ak: 'AK', bazooka: 'Bazooka', lmg: 'LMG', sniper: 'Sniper', armbrost: 'Armbrøst', kniv: 'Kniv' };

const tid = (sek) => `${Math.floor(sek / 60)}:${String(Math.floor(sek % 60)).padStart(2, '0')}`;

export function lagHud(rot, { ffa = false } = {}) {
  const el = document.createElement('div');
  el.className = 'hud cs gg';
  el.innerHTML = `
    <div class="cs-sikte"><i class="o"></i><i class="n"></i><i class="v"></i><i class="h"></i></div>
    <div class="kikkert skjult"></div><div class="cs-prikk skjult"></div>
    <div class="cs-venstre"><canvas class="cs-radar" width="${RADAR}" height="${RADAR}"></canvas></div>
    ${ffa ? '<div class="gg-stige"><div class="aktiv ffa-drap"></div><div class="ffa-tid"></div></div>'
    : `<div class="gg-stige">${STIGE.map((id, i) => `<div data-i="${i}"><small>${i + 1}</small>${kort[id]}</div>`).join('')}</div>`}
    <div class="gg-leder"></div>
    <div class="cs-feed"></div>
    <div class="cs-hp"><span class="kors">+</span><b class="hp-tall">100</b><div class="cs-hpbar"><div></div></div></div>
    <div class="cs-ammo">${ffa ? '<div class="ffa-plasser"></div>' : ''}<div class="cs-vnavn"></div><div><b class="mag">0</b><span class="res"></span></div></div>
    <div class="melding"><div class="m1"></div><div class="m2"></div></div>
    <div class="treffmerke"></div>
    <div class="skadeblink"></div>
    <div class="gg-dod skjult"><h2>DU DØDE</h2><p class="av"></p><p class="igjen"></p></div>
    <div class="gg-tavle skjult"></div>
    <div class="pause skjult"><h2>PAUSE</h2><button class="knapp fortsett">Fortsett</button><button class="knapp sekundar avslutt">Avslutt runden</button>
      <p class="kontroller">WASD gå · 2×W sprint · Shift kne (dukk bak dekning) · Mellomrom hopp · Klikk skyt · Høyreklikk (hold) sikt inn · R lad<br>
      F kniv (når som helst) · Tab poengtavle · P pause${ffa ? ' · 1/2 eller musehjul bytt våpen' : ''}<br>
      ${ffa ? `Alle mot alle · Først til ${FFA.mål} drap, ellers flest drap etter ${FFA.minutter} min · Bowie-kniven dreper på ett stikk`
    : 'Drap = neste våpen · Kniv-drap sender offeret 3 våpen tilbake · Siste trinn: drep med kniven for å vinne'}</p></div>
    <div class="sluttskjerm skjult"></div>`;
  rot.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const ctx = $('.cs-radar').getContext('2d');
  let meldingTil = 0, feed = [], sistNivå = -1;

  // Rekkefølge: høyest på stigen (GunGame) eller flest drap (Free for all)
  const sortert = (deltakere) => [...deltakere].sort(ffa ? (a, b) => b.drap - a.drap || a.dødsfall - b.dødsfall : (a, b) => b.nivå - a.nivå || b.drap - a.drap);
  const våpenTekst = (d) => (ffa ? våpenNavn(d.vid) : `${d.nivå + 1}. ${våpenNavn(STIGE[d.nivå])}`);
  const tavle = (deltakere) => `<table><tr><th>Spiller</th><th>Våpen</th><th>Drap</th><th>Død</th></tr>${sortert(deltakere)
    .map((d) => `<tr class="${d.type === 'meg' ? 'meg' : ''}"><td>${d.navn}</td><td>${våpenTekst(d)}</td><td>${d.drap}</td><td>${d.dødsfall}</td></tr>`).join('')}</table>`;

  return {
    melding(a, b, sek) { $('.m1').textContent = a; $('.m2').textContent = b; $('.melding').classList.add('vis'); meldingTil = performance.now() + sek * 1000; },
    treff(hs) { const m = $('.treffmerke'); m.className = 'treffmerke vis' + (hs ? ' hs' : ''); clearTimeout(this._t); this._t = setTimeout(() => (m.className = 'treffmerke'), 110); },
    skadet() { $('.skadeblink').classList.add('vis'); clearTimeout(this._s); this._s = setTimeout(() => $('.skadeblink').classList.remove('vis'), 150); },
    drap(tekst, meg = false) { feed.unshift({ tekst, meg, til: performance.now() + 5000 }); feed = feed.slice(0, 6); },
    kikkert(på, siktet = på) { $('.kikkert').classList.toggle('skjult', !på); $('.cs-sikte').classList.toggle('skjult', siktet); $('.cs-prikk').classList.toggle('skjult', !siktet || på); },
    pause(på) { $('.pause').classList.toggle('skjult', !på); },
    pauseKnapp(fortsett, avslutt) { $('.fortsett').onclick = fortsett; $('.avslutt').onclick = avslutt; },
    tavle(på) { $('.gg-tavle').classList.toggle('skjult', !på); },
    død(på, av = '') { $('.gg-dod').classList.toggle('skjult', !på); if (på) $('.av').textContent = av; },

    // Kalles hver frame
    oppdater({ meg, deltakere, våpen, kamera, arena, spredning, respawnOm, tidIgjen }) {
      if (performance.now() > meldingTil) $('.melding').classList.remove('vis');
      $('.hp-tall').textContent = Math.max(0, Math.ceil(meg.hp));
      $('.cs-hpbar div').style.width = Math.max(0, (meg.hp / meg.maksHp) * 100) + '%';
      $('.cs-hp').classList.toggle('lav', meg.hp < meg.maksHp * 0.35);
      if (ffa) {
        $('.ffa-drap').textContent = `${meg.drap} / ${FFA.mål} drap`;
        $('.ffa-tid').textContent = tid(tidIgjen);
        $('.ffa-plasser').innerHTML = meg.våpen.map((id, i) => `<span class="${i === meg.aktiv ? 'aktiv' : ''}">${i + 1} ${våpenNavn(id)}</span>`).join('');
      } else if (meg.nivå !== sistNivå) {
        sistNivå = meg.nivå;
        el.querySelectorAll('.gg-stige div').forEach((d, i) => { d.className = i < meg.nivå ? 'ferdig' : i === meg.nivå ? 'aktiv' : ''; });
      }
      const leder = sortert(deltakere)[0];
      $('.gg-leder').textContent = leder === meg ? 'Du leder' : `Leder: ${leder.navn} (${ffa ? `${leder.drap} drap` : våpenTekst(leder)})`;
      if (våpen) {
        $('.cs-vnavn').textContent = våpen.navn;
        $('.mag').textContent = våpen.lader ? '…' : våpen.mag;
        $('.res').textContent = '/ ∞';
        $('.mag').classList.toggle('tom', våpen.mag <= Math.floor(våpen.maks * 0.2));
      } else { $('.cs-vnavn').textContent = ffa ? våpenNavn(meg.vid) : 'Kniv – siste trinn'; $('.mag').textContent = '–'; $('.res').textContent = ''; }
      el.style.setProperty('--gap', `${4 + spredning * 9}px`);
      if (respawnOm !== null) $('.igjen').textContent = `Tilbake om ${Math.ceil(respawnOm)} …`;
      const nå = performance.now();
      feed = feed.filter((f) => f.til > nå);
      $('.cs-feed').innerHTML = feed.map((f) => `<div class="${f.meg ? 'meg' : ''}">${f.tekst}</div>`).join('');
      if (!$('.gg-tavle').classList.contains('skjult')) $('.gg-tavle').innerHTML = tavle(deltakere);
      tegnRadar(ctx, kamera, arena, deltakere);
    },
    slutt(vinner, grunn, deltakere, xp, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      const tittel = !vinner ? 'RUNDEN ER SLUTT' : vinner.type === 'meg' ? 'DU VANT!' : `${vinner.navn.toUpperCase()} VANT`;
      sl.innerHTML = `<h2>${tittel}</h2>${grunn ? `<p>${grunn}</p>` : ''}
        ${tavle(deltakere)}<p class="liten">+${xp} XP</p>
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}

// Radaren viser arenaen og fiender som nettopp har skutt (som i et ekte spill hører du dem)
const dir = new THREE.Vector3();
function tegnRadar(ctx, kamera, arena, deltakere) {
  const W = RADAR, k = W / 60, p = kamera.position;
  kamera.getWorldDirection(dir);
  const vinkel = Math.atan2(dir.x, -dir.z);
  ctx.save();
  ctx.clearRect(0, 0, W, W);
  ctx.fillStyle = 'rgba(14,20,12,0.78)'; ctx.fillRect(0, 0, W, W);
  ctx.translate(W / 2, W / 2);
  ctx.rotate(-vinkel);
  const tx = (x) => (x - p.x) * k, tz = (z) => (z - p.z) * k;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.strokeRect(tx(-arena.gx), tz(-arena.gz), arena.gx * 2 * k, arena.gz * 2 * k);
  ctx.fillStyle = 'rgba(200,200,180,0.35)';
  for (const h of arena.hindringer) if (h.hx * h.hz > 0.3 && h.hx < 20 && h.hz < 20) ctx.fillRect(tx(h.x - h.hx), tz(h.z - h.hz), h.hx * 2 * k, h.hz * 2 * k);
  for (const d of deltakere) {
    if (d.type === 'meg' || d.død || !d.hørt) continue;
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(tx(d.pos.x), tz(d.pos.z), 3.5, 0, 7); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(W / 2, W / 2 - 7); ctx.lineTo(W / 2 + 5, W / 2 + 5); ctx.lineTo(W / 2 - 5, W / 2 + 5); ctx.fill();
}
