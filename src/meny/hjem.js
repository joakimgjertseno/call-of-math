import { hentProfil, settAktivtNavn, aktivtNavn, level, xpForLevel, synkFraSky } from '../profil/profil.js';
import { MODI } from '../modi/register.js';
import { formaterTid } from '../spill/stoppeklokke.js';
import { hentToppliste } from '../nett/toppliste.js';

const tid = (ms) => (ms ? formaterTid(ms) : '–');

export function visHjem(rot, startModus) {
  const navn = aktivtNavn();
  if (!navn) return velgSpiller(rot, () => visHjem(rot, startModus));
  const p = hentProfil(navn);
  const l = level(p.xp);
  const andel = (p.xp - xpForLevel(l)) / (xpForLevel(l + 1) - xpForLevel(l));

  rot.innerHTML = `
  <div class="meny">
    <header>
      <div class="logo">CALL <span>OF</span> MATH</div>
      <div class="profil">
        <div class="lvl">${l}</div>
        <div><div class="pnavn">${p.navn} ${p.prestige ? `<span class="prestige">P${p.prestige}</span>` : ''}</div>
        <div class="xpbar"><div style="width:${andel * 100}%"></div></div>
        <div class="xptekst">${p.xp} XP · level ${l + 1} ved ${xpForLevel(l + 1)}</div></div>
        <button class="lenke bytt">Bytt spiller</button>
      </div>
    </header>
    <main>
      <section class="modi">
        <h2>Spill</h2>
        ${MODI.map((m) => `<div class="modusrad"><button class="modus ${m.kommer ? 'last' : ''}" data-id="${m.id}" ${m.kommer ? 'disabled' : ''}>
          <b>${m.navn}</b><span>${m.kommer ? 'Kommer snart' : m.beskrivelse}</span></button>${m.harTest ? `<button class="knapp sekundar testknapp" data-id="${m.id}" title="Uendelig penger og ammo, fly med dobbelthopp. Rekorder lagres ikke.">Test</button>` : ''}</div>`).join('')}
        <h2>Lagkamerater</h2>
        <div class="makkere liten">Laster …</div>
      </section>
      <section>
        <h2>Dine rekorder</h2>
        <table class="record"><tr><th>Modus</th><th>Beste</th></tr>
          <tr><td>Zombies</td><td>Bølge ${p.beste || 0}</td></tr>
          <tr><td>Blinkskyting</td><td>${tid(p.blinkBeste)}</td></tr>
          <tr><td>Parkour</td><td>${tid(p.parkourBeste)}</td></tr></table>
        <h2>Beste tider</h2>
        <div class="topplister"><div><h3>Blinkskyting</h3><div class="toppliste liten" data-modus="blink">Laster …</div></div>
        <div><h3>Parkour</h3><div class="toppliste liten" data-modus="parkour">Laster …</div></div></div>
      </section>
    </main>
    <footer>WASD gå · 2×W sprint · Shift kne · Mellomrom hopp · Mus sikt · Klikk skyt · R lad · 1 våpen · 2 kniv · Q kast · E bruk/plukk opp · F/høyreklikk kniv · P pause</footer>
  </div>`;
  import('../nett/firebase.js').then((f) => f.hentAlleSpillere()).then((alle) => {
    const el = rot.querySelector('.makkere');
    if (!el) return;
    const andre = alle.filter((a) => a.navn.toLowerCase() !== p.navn.toLowerCase());
    el.innerHTML = andre.length ? andre.map((a) => `<div class="makker"><b>${a.navn}</b> · level ${level(a.xp)} · ${a.xp} XP
        <br>Bølge ${a.beste || 0} · Blink ${tid(a.blinkBeste)} · Parkour ${tid(a.parkourBeste)}
        <br><small>Sist aktiv ${new Date(a.oppdatert).toLocaleString('no-NO', { dateStyle: 'short', timeStyle: 'short' })}</small></div>`).join('') : 'Ingen andre spillere ennå.';
  }).catch(() => { const el = rot.querySelector('.makkere'); if (el) el.textContent = 'Fikk ikke kontakt med serveren.'; });
  rot.querySelectorAll('.toppliste').forEach((el) => hentToppliste(el.dataset.modus).then((liste) => {
    el.innerHTML = liste.length ? liste.map((r, i) => `<div class="topprad"><b>${i + 1}.</b> ${r.navn} <span>${formaterTid(r.tid)}</span></div>`).join('') : 'Ingen tider ennå.';
  }));
  rot.querySelector('.bytt').onclick = () => velgSpiller(rot, () => visHjem(rot, startModus));
  rot.querySelectorAll('.modus:not([disabled])').forEach((b) => (b.onclick = () => startModus(b.dataset.id, p)));
  rot.querySelectorAll('.testknapp').forEach((b) => (b.onclick = () => startModus(b.dataset.id, p, { test: true })));
}

function velgSpiller(rot, ferdig) {
  rot.innerHTML = `<div class="meny velg"><div class="logo">CALL <span>OF</span> MATH</div>
    <h2>Hvem spiller?</h2>
    <div class="spillere">${['Joakim', 'Oscar'].map((n) => `<button class="knapp spiller">${n}</button>`).join('')}</div>
    <div class="annen"><input placeholder="Annet navn" maxlength="20"><button class="knapp sekundar ok">OK</button></div></div>`;
  const velg = async (n) => { if (n.trim()) { settAktivtNavn(n.trim()); await synkFraSky(n.trim()); ferdig(); } };
  rot.querySelectorAll('.spiller').forEach((b) => (b.onclick = () => velg(b.textContent)));
  rot.querySelector('.ok').onclick = () => velg(rot.querySelector('input').value);
}
