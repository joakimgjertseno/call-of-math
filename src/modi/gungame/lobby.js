import { åpneRom, bliMed, lagGruppe, gjesteGruppe } from '../../nett/coop.js';
import { VÅPEN } from '../zombies/vapen.js';
import { BOTNIVÅ, HOVEDVÅPEN, SEKUNDÆR } from './regler.js';
import { startSpill } from './spill.js';

// Menyen før en runde GunGame eller Free for all. Alene mot 1–10 bots, eller opptil 4 spillere med romkode (+ bots).
// Verten velger bots, vanskelighet og helse og trykker Start. I Free for all velger hver spiller sine to våpen selv.
//
// Meldinger i lobbyen: gjest → vert 'hei' { navn, våpen } og 'valg' (nye våpen);
// vert → gjest 'velkommen' { id, oppsett }, 'lobby' (spillerliste), 'fullt' og 'start' { oppsett, spillere }.
const MAKS_GJESTER = 3;

export function visLobby(rot, { profil, vedSlutt }, { modus, logo, regler }) {
  const ffa = modus === 'ffa', LAGRET = `com-${modus}-oppsett`;
  const oppsett = { bots: 5, vansk: 'middels', hp: 100, våpen: ['ak', 'pistol'], ...JSON.parse(localStorage.getItem(LAGRET) || '{}'), modus };
  let coop = false, rom = null, vertKobling = null, startet = false, avbrutt = false;
  const gjester = new Map(); // id → { kobling, navn, våpen }

  const knapper = (klasse, valg) => `<span class="velger ${klasse}">${Object.entries(valg).map(([id, navn]) => `<button class="knapp sekundar" data-v="${id}">${navn}</button>`).join('')}</span>`;
  rot.innerHTML = `
    <div class="coop-lobby coop gg-lobby"><div class="meny velg">
      <div class="logo">${logo}</div>
      <p class="liten">${regler}</p>
      <div class="gg-faner"><button class="knapp fane alene">Alene mot bots</button><button class="knapp sekundar fane venn">Med venner (romkode)</button></div>
      <div class="gg-valg">
        ${ffa ? `<label>Hovedvåpen ${knapper('hoved', Object.fromEntries(HOVEDVÅPEN.map((id) => [id, VÅPEN[id].navn])))}</label>
        <label>Sekundærvåpen ${knapper('sek', SEKUNDÆR)}</label>` : ''}
        <label>Bots <b class="v-bots"></b><input type="range" class="bots vertvalg" min="1" max="10"></label>
        <label>Vanskelighet ${knapper('vansk vertvalg', Object.fromEntries(Object.entries(BOTNIVÅ).map(([id, n]) => [id, n.navn])))}</label>
        <label>Maks helse <b class="v-hp"></b><input type="range" class="hp vertvalg" min="1" max="100"></label>
      </div>
      <div class="solo"><button class="knapp start">Start</button></div>
      <div class="rom skjult">
        <div class="spillere"><button class="knapp lag">Lag rom</button></div>
        <div class="annen"><input class="kode" maxlength="4" placeholder="KODE" autocomplete="off"><button class="knapp sekundar med">Bli med</button></div>
        <p class="liten">Opptil ${MAKS_GJESTER + 1} spillere, hver på sin PC. Den som lager rommet bestemmer bots, vanskelighet og helse.</p>
        <h2 class="status"></h2>
        <div class="romliste"></div>
        <button class="knapp romstart skjult">Start runden</button>
        <p class="liten feil"></p>
      </div>
      <button class="lenke tilbake">Tilbake til menyen</button>
    </div></div>`;
  const $ = (q) => rot.querySelector(q);
  const velgKnapper = (klasse, valgt) => rot.querySelectorAll(`.${klasse} button`).forEach((b) => b.classList.toggle('sekundar', b.dataset.v !== valgt));
  const vis = () => {
    if (startet) return;
    $('.bots').min = coop ? 0 : 1;
    if (!coop && oppsett.bots < 1) oppsett.bots = 1;
    $('.bots').value = oppsett.bots; $('.v-bots').textContent = oppsett.bots;
    $('.hp').value = oppsett.hp; $('.v-hp').textContent = `${oppsett.hp} hp`;
    velgKnapper('vansk', oppsett.vansk);
    if (ffa) { velgKnapper('hoved', oppsett.våpen[0]); velgKnapper('sek', oppsett.våpen[1]); }
    $('.alene').classList.toggle('sekundar', coop); $('.venn').classList.toggle('sekundar', !coop);
    $('.solo').classList.toggle('skjult', coop); $('.rom').classList.toggle('skjult', !coop);
    localStorage.setItem(LAGRET, JSON.stringify(oppsett));
  };
  // Vertens valg (gjesten får dem fra verten og kan ikke endre dem)
  const vertsOppsett = () => ({ modus, bots: oppsett.bots, vansk: oppsett.vansk, hp: oppsett.hp });
  const endret = () => { vis(); if (rom) sendListe(); };
  $('.bots').oninput = (e) => { oppsett.bots = +e.target.value; endret(); };
  $('.hp').oninput = (e) => { oppsett.hp = +e.target.value; endret(); };
  rot.querySelectorAll('.vansk button').forEach((b) => (b.onclick = (e) => { e.preventDefault(); oppsett.vansk = b.dataset.v; endret(); }));
  if (ffa) {
    const velgVåpen = (i, id) => { oppsett.våpen[i] = id; vis(); vertKobling?.send('valg', oppsett.våpen); if (rom) sendListe(); };
    rot.querySelectorAll('.hoved button').forEach((b) => (b.onclick = (e) => { e.preventDefault(); velgVåpen(0, b.dataset.v); }));
    rot.querySelectorAll('.sek button').forEach((b) => (b.onclick = (e) => { e.preventDefault(); velgVåpen(1, b.dataset.v); }));
  }
  $('.alene').onclick = () => { coop = false; vis(); };
  $('.venn').onclick = () => { coop = true; vis(); };
  vis();

  // spillere = [{ id, navn, våpen }], megId = din id i runden
  const spill = (n, o, spillere, megId) => {
    startet = true;
    rot.innerHTML = '';
    startSpill(rot, { profil, vedSlutt, oppsett: { ...o, våpen: oppsett.våpen }, nett: n, spillere, megId });
  };
  $('.start').onclick = () => spill(null, vertsOppsett(), null, 'v');
  $('.tilbake').onclick = () => { avbrutt = true; vertKobling?.lukk(); for (const g of gjester.values()) g.kobling.lukk(); rom?.lukk(); rot.innerHTML = ''; vedSlutt(); };

  // ---------- Rom ----------
  const status = (t) => ($('.status').textContent = t);
  const lås = (på) => rot.querySelectorAll('.lag, .med, .kode, .fane').forEach((el) => (el.disabled = på));
  const feil = (e) => { if (startet) return; $('.feil').textContent = e.message || String(e); status(''); lås(false); };
  const alleSpillere = () => [{ id: 'v', navn: profil.navn, våpen: oppsett.våpen }, ...[...gjester].map(([id, g]) => ({ id, navn: g.navn, våpen: g.våpen }))];
  const visListe = (liste, oppsettFraVert) => {
    if (startet) return;
    const o = oppsettFraVert || oppsett;
    $('.romliste').innerHTML = liste.map((sp) => `<div><b>${sp.navn}</b>${sp.id === 'v' ? ' <small>vert</small>' : ''}${ffa ? `<small>${VÅPEN[sp.våpen[0]].navn} + ${SEKUNDÆR[sp.våpen[1]]}</small>` : ''}</div>`).join('')
      + `<p class="liten">${o.bots} bots · ${BOTNIVÅ[o.vansk].navn} · ${o.hp} hp</p>`;
  };
  function sendListe() {
    const liste = alleSpillere();
    for (const g of gjester.values()) g.kobling.send('lobby', { liste, oppsett: vertsOppsett() });
    visListe(liste);
    $('.romstart').classList.toggle('skjult', !gjester.size);
    status(`Romkode: ${rom.kode} – ${gjester.size ? `${gjester.size + 1} spillere klare` : 'venter på spillere …'}`);
  }

  // Verten: rommet står åpent og tar imot gjester til runden starter
  function nyGjest(k) {
    if (avbrutt || startet) return k.lukk();
    k.på('hei', (d) => {
      if (k.id || startet) return;
      if (gjester.size >= MAKS_GJESTER) { k.send('fullt', 1); setTimeout(() => k.lukk(), 500); return; }
      k.id = ['g1', 'g2', 'g3'].find((id) => !gjester.has(id));
      gjester.set(k.id, { kobling: k, navn: d.navn || 'Spiller', våpen: d.våpen || ['ak', 'pistol'] });
      k.send('velkommen', { id: k.id });
      sendListe();
    });
    k.på('valg', (v) => { const g = gjester.get(k.id); if (g && !startet) { g.våpen = v; sendListe(); } });
    k.vedLukket(() => { if (!startet && gjester.delete(k.id)) sendListe(); });
  }
  $('.lag').onclick = () => {
    lås(true); $('.feil').textContent = '';
    status('Lager rom …');
    åpneRom(() => {}, nyGjest, (tekst) => ($('.feil').textContent = tekst))
      .then((r) => { if (avbrutt) return r.lukk(); rom = r; sendListe(); }, feil);
  };
  $('.romstart').onclick = () => {
    const spillere = alleSpillere(), o = vertsOppsett();
    for (const g of gjester.values()) g.kobling.send('start', { oppsett: o, spillere });
    spill(lagGruppe(rom, new Map([...gjester].map(([id, g]) => [id, g.kobling]))), o, spillere, 'v');
  };

  // Gjesten: kobler til, sier hei og venter på at verten starter
  $('.med').onclick = () => {
    const kode = $('.kode').value.trim().toUpperCase();
    if (kode.length !== 4) return feil(new Error('Koden har 4 bokstaver.'));
    lås(true); $('.feil').textContent = '';
    rot.querySelectorAll('.vertvalg, .vansk button').forEach((el) => (el.disabled = true));
    status('Kobler til …');
    bliMed(kode).then((k) => {
      if (avbrutt) return k.lukk();
      vertKobling = k;
      k.på('velkommen', ({ id }) => { k.id = id; status('Koblet til – venter på at verten starter …'); });
      k.på('lobby', ({ liste, oppsett: o }) => visListe(liste, o));
      k.på('fullt', () => feil(new Error(`Rommet er fullt (maks ${MAKS_GJESTER + 1} spillere).`)));
      k.på('start', ({ oppsett: o, spillere }) => { if (!avbrutt) spill(gjesteGruppe(k), o, spillere, k.id); });
      k.vedLukket(() => { vertKobling = null; feil(new Error('Verten lukket rommet.')); rot.querySelectorAll('.vertvalg, .vansk button').forEach((el) => (el.disabled = false)); });
      k.send('hei', { navn: profil.navn, våpen: oppsett.våpen });
    }, (e) => { rot.querySelectorAll('.vertvalg, .vansk button').forEach((el) => (el.disabled = false)); feil(e); });
  };
  $('.kode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('.med').click(); });
}
