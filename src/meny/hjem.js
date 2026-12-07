import { TEMAER } from '../oppgaver/temaer.js';
import { ALLE } from '../oppgaver/oppgavekilde.js';
import { hentProfil, settAktivtNavn, aktivtNavn, level, xpForLevel, mestret } from '../profil/profil.js';
import { MODI } from '../modi/register.js';

export function visHjem(rot, startModus) {
  const navn = aktivtNavn();
  if (!navn) return velgSpiller(rot, () => visHjem(rot, startModus));
  const p = hentProfil(navn);
  const l = level(p.xp);
  const andel = (p.xp - xpForLevel(l)) / (xpForLevel(l + 1) - xpForLevel(l));
  const antMestret = TEMAER.filter((t) => mestret(p, t.id)).length;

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
        ${MODI.map((m) => `<button class="modus ${m.kommer ? 'last' : ''}" data-id="${m.id}" ${m.kommer ? 'disabled' : ''}>
          <b>${m.navn}</b><span>${m.kommer ? 'Kommer snart' : m.beskrivelse}</span></button>`).join('')}
        <p class="liten">Beste bølge: ${p.beste || 0} · Feilbank: ${p.feilbank.length} oppgaver · ${ALLE.length} oppgaver i banken</p>
      </section>
      <section>
        <h2>Eksamensklar ${antMestret}/${TEMAER.length}</h2>
        <div class="klar"><div style="width:${(antMestret / TEMAER.length) * 100}%"></div></div>
        <h2>Combat record</h2>
        <table class="record"><tr><th>Tema</th><th>Våpen</th><th>Treff</th><th>Siste 20</th></tr>
        ${TEMAER.map((t) => {
          const s = p.tema[t.id];
          const pros = s && s.forsok ? Math.round((100 * s.riktig) / s.forsok) : null;
          const siste = s && s.siste.length ? Math.round((100 * s.siste.reduce((a, b) => a + b, 0)) / s.siste.length) : null;
          const ok = mestret(p, t.id);
          return `<tr class="${ok ? 'mestret' : ''}"><td>${t.navn}</td><td>${ok ? '🔓' : '🔒'} ${t.vapen}</td>
            <td>${pros === null ? '–' : `${pros} % <small>(${s.riktig}/${s.forsok})</small>`}</td>
            <td><div class="minibar ${siste !== null && siste < 60 ? 'svak' : ''}"><div style="width:${siste || 0}%"></div></div></td></tr>`;
        }).join('')}
        </table>
        <p class="liten">Våpen låses opp når du har minst 80 % riktig på de siste 20 oppgavene i temaet.</p>
      </section>
    </main>
    <footer>WASD gå · Mellomrom hopp · Shift løp · E ammokasse · Mus sikt · Klikk skyt · F/høyreklikk kniv · R lad (løs oppgave) · 1–4 svar · H hint · P pause</footer>
  </div>`;
  rot.querySelector('.bytt').onclick = () => velgSpiller(rot, () => visHjem(rot, startModus));
  rot.querySelectorAll('.modus:not([disabled])').forEach((b) => (b.onclick = () => startModus(b.dataset.id, p)));
}

function velgSpiller(rot, ferdig) {
  rot.innerHTML = `<div class="meny velg"><div class="logo">CALL <span>OF</span> MATH</div>
    <h2>Hvem spiller?</h2>
    <div class="spillere">${['Joakim', 'Oscar'].map((n) => `<button class="knapp spiller">${n}</button>`).join('')}</div>
    <div class="annen"><input placeholder="Annet navn" maxlength="20"><button class="knapp sekundar ok">OK</button></div></div>`;
  const velg = (n) => { if (n.trim()) { settAktivtNavn(n.trim()); ferdig(); } };
  rot.querySelectorAll('.spiller').forEach((b) => (b.onclick = () => velg(b.textContent)));
  rot.querySelector('.ok').onclick = () => velg(rot.querySelector('input').value);
}
