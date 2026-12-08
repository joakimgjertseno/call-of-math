import { lagRom, bliMed } from '../../nett/coop.js';
import { zombiesModus } from '../zombies/zombies.js';

// Co-op Zombies for to spillere. Den ene lager et rom og får en kode, den andre skriver inn koden.
// Verten styrer zombiene; begge spiller på samme Vietnam-kart med egne penger og våpen.
export const coopModus = {
  id: 'coop',
  navn: 'Co-op Zombies',
  beskrivelse: 'To spillere sammen i Vietnam – lag et rom eller bli med med kode',
  start,
};

function start(rot, { profil, vedSlutt }) {
  let nett = null, avbrutt = false;
  rot.innerHTML = `
    <div class="coop-lobby coop"><div class="meny velg">
      <div class="logo">CO-OP <span>ZOMBIES</span></div>
      <p class="liten">Begge må være inne på siden samtidig. Den ene lager rom, den andre skriver inn koden.</p>
      <div class="spillere"><button class="knapp lag">Lag rom</button></div>
      <div class="annen"><input class="kode" maxlength="4" placeholder="KODE" autocomplete="off"><button class="knapp sekundar med">Bli med</button></div>
      <h2 class="status"></h2>
      <p class="liten feil"></p>
      <button class="lenke tilbake">Tilbake til menyen</button>
    </div></div>`;
  const $ = (q) => rot.querySelector(q);
  const status = (t) => ($('.status').textContent = t);
  const feil = (e) => { $('.feil').textContent = e.message || String(e); status(''); lås(false); };
  const lås = (på) => rot.querySelectorAll('.lag, .med, .kode').forEach((el) => (el.disabled = på));
  $('.tilbake').onclick = () => { avbrutt = true; nett?.lukk(); rot.innerHTML = ''; vedSlutt(); };

  // Begge sier hei med navnet sitt; når vi har hørt fra den andre, starter spillet
  function klar(n) {
    if (avbrutt) return n.lukk();
    nett = n;
    status('Koblet til – starter …');
    n.på('hei', (d) => {
      if (n.medNavn) return;
      n.medNavn = d.navn || 'Medspiller';
      n.send('hei', { navn: profil.navn });
      setTimeout(() => {
        if (avbrutt) return;
        rot.innerHTML = '';
        zombiesModus.start(rot, { profil, vedSlutt, nett: n });
      }, 300);
    });
    n.send('hei', { navn: profil.navn });
  }

  $('.lag').onclick = () => {
    lås(true); $('.feil').textContent = '';
    status('Lager rom …');
    lagRom((kode) => status(`Romkode: ${kode} – venter på medspiller …`), (tekst) => ($('.feil').textContent = tekst)).then(klar, feil);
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
