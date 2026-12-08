import { lagRom, bliMed } from '../../nett/coop.js';
import { BOTNIVÅ } from './regler.js';
import { startSpill } from './spill.js';

// GunGame: menyen før runden. Alene mot 1–10 bots, eller to spillere mot hverandre med romkode (+ bots).
// Verten velger innstillingene; gjesten får dem når koblingen er oppe.
export const gungameModus = {
  id: 'gungame',
  navn: 'GunGame',
  beskrivelse: 'Alle mot alle. Hvert drap gir neste våpen – vinn med kniven. Mot bots eller en venn.',
  start,
};

const LAGRET = 'com-gungame-oppsett';

function start(rot, { profil, vedSlutt }) {
  const oppsett = { bots: 5, vansk: 'middels', hp: 100, ...JSON.parse(localStorage.getItem(LAGRET) || '{}') };
  let nett = null, avbrutt = false, coop = false;
  rot.innerHTML = `
    <div class="coop-lobby coop gg-lobby"><div class="meny velg">
      <div class="logo">GUN <span>GAME</span></div>
      <p class="liten">Pistol → MP → Hagle → M16 → AK → Bazooka → LMG → Sniper → Armbrøst → Kniv. Kniv-drap sender offeret 3 våpen tilbake.</p>
      <div class="gg-faner"><button class="knapp fane alene">Alene mot bots</button><button class="knapp sekundar fane venn">Mot en venn (romkode)</button></div>
      <div class="gg-valg">
        <label>Bots <b class="v-bots"></b><input type="range" class="bots" min="1" max="10"></label>
        <label>Vanskelighet <span class="vansk">${Object.entries(BOTNIVÅ).map(([id, n]) => `<button class="knapp sekundar" data-v="${id}">${n.navn}</button>`).join('')}</span></label>
        <label>Maks helse <b class="v-hp"></b><input type="range" class="hp" min="1" max="100"></label>
      </div>
      <div class="solo"><button class="knapp start">Start</button></div>
      <div class="rom skjult">
        <div class="spillere"><button class="knapp lag">Lag rom</button></div>
        <div class="annen"><input class="kode" maxlength="4" placeholder="KODE" autocomplete="off"><button class="knapp sekundar med">Bli med</button></div>
        <p class="liten">Den som lager rommet bestemmer bots, vanskelighet og helse.</p>
        <h2 class="status"></h2>
        <p class="liten feil"></p>
      </div>
      <button class="lenke tilbake">Tilbake til menyen</button>
    </div></div>`;
  const $ = (q) => rot.querySelector(q);
  const vis = () => {
    $('.bots').min = coop ? 0 : 1;
    if (!coop && oppsett.bots < 1) oppsett.bots = 1;
    $('.bots').value = oppsett.bots; $('.v-bots').textContent = oppsett.bots;
    $('.hp').value = oppsett.hp; $('.v-hp').textContent = `${oppsett.hp} hp`;
    rot.querySelectorAll('.vansk button').forEach((b) => b.classList.toggle('sekundar', b.dataset.v !== oppsett.vansk));
    $('.alene').classList.toggle('sekundar', coop); $('.venn').classList.toggle('sekundar', !coop);
    $('.solo').classList.toggle('skjult', coop); $('.rom').classList.toggle('skjult', !coop);
    localStorage.setItem(LAGRET, JSON.stringify(oppsett));
  };
  $('.bots').oninput = (e) => { oppsett.bots = +e.target.value; vis(); };
  $('.hp').oninput = (e) => { oppsett.hp = +e.target.value; vis(); };
  rot.querySelectorAll('.vansk button').forEach((b) => (b.onclick = (e) => { e.preventDefault(); oppsett.vansk = b.dataset.v; vis(); }));
  $('.alene').onclick = () => { coop = false; vis(); };
  $('.venn').onclick = () => { coop = true; vis(); };
  vis();

  const spill = (n = null, o = oppsett) => { rot.innerHTML = ''; startSpill(rot, { profil, vedSlutt, oppsett: o, nett: n }); };
  $('.start').onclick = () => spill();
  $('.tilbake').onclick = () => { avbrutt = true; nett?.lukk(); rot.innerHTML = ''; vedSlutt(); };

  // ---------- Co-op ----------
  const status = (t) => ($('.status').textContent = t);
  const lås = (på) => rot.querySelectorAll('.lag, .med, .kode, .gg-valg input, .vansk button, .fane').forEach((el) => (el.disabled = på));
  const feil = (e) => { $('.feil').textContent = e.message || String(e); status(''); lås(false); };
  // Begge sier hei med navnet sitt (verten sender med innstillingene) og svarer på det første hei-et de får,
  // så det går bra selv om det første hei-et kom før den andre lyttet
  function klar(n) {
    if (avbrutt) return n.lukk();
    nett = n;
    status('Koblet til – starter …');
    const hei = () => n.send('hei', { navn: profil.navn, oppsett: n.rolle === 'vert' ? oppsett : null });
    n.på('hei', (d) => {
      if (n.medNavn) return;
      n.medNavn = d.navn || 'Motspiller';
      hei();
      setTimeout(() => { if (!avbrutt) spill(n, n.rolle === 'vert' ? oppsett : d.oppsett); }, 300);
    });
    hei();
  }
  $('.lag').onclick = () => {
    lås(true); $('.feil').textContent = '';
    status('Lager rom …');
    lagRom((kode) => status(`Romkode: ${kode} – venter på motspiller …`), (tekst) => ($('.feil').textContent = tekst)).then(klar, feil);
  };
  $('.med').onclick = () => {
    const kode = $('.kode').value.trim().toUpperCase();
    if (kode.length !== 4) return feil(new Error('Koden har 4 bokstaver.'));
    lås(true); $('.feil').textContent = '';
    status('Kobler til …');
    bliMed(kode).then(klar, feil);
  };
  $('.kode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('.med').click(); });
}
