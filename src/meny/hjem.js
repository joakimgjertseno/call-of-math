import { TEMAER } from '../oppgaver/temaer.js';
import { ALLE } from '../oppgaver/oppgavekilde.js';
import { hentProfil, settAktivtNavn, aktivtNavn, level, xpForLevel, mestret, synkFraSky } from '../profil/profil.js';
import { MODI } from '../modi/register.js';
import { formaterTid } from '../spill/stoppeklokke.js';
import { hentToppliste, tidsModus } from '../nett/toppliste.js';

// Vanlig eller Formler (gjenkjenn formelen) – huskes mellom besøk og gjelder alle moduser
const TYPE_NØKKEL = 'com-oppgavetype';
const erFormler = () => localStorage.getItem(TYPE_NØKKEL) === 'formler';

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
        <div class="oppgavetype"><span>Oppgaver:</span>
          <button data-t="vanlig" class="${erFormler() ? '' : 'valgt'}">Vanlig</button>
          <button data-t="formler" class="${erFormler() ? 'valgt' : ''}" title="Se en formel, velg hvilken regel det er (30 s)">Formler</button></div>
        ${MODI.map((m) => `<div class="modusrad"><button class="modus ${m.kommer ? 'last' : ''}" data-id="${m.id}" ${m.kommer ? 'disabled' : ''}>
          <b>${m.navn}</b><span>${m.kommer ? 'Kommer snart' : m.beskrivelse}</span></button>
          ${m.harTest ? `<button class="testknapp" data-id="${m.id}" title="Uten matteoppgaver – tiden lagres ikke">Test</button>` : ''}</div>`).join('')}
        <h2>Lagkamerater</h2>
        <div class="makkere liten">Laster …</div>
        <h2>Beste tider</h2>
        <div class="topplister"><div><h3>Blinkskyting${erFormler() ? ' · Formler' : ''}</h3><div class="toppliste liten" data-modus="${tidsModus('blink', erFormler())}">Laster …</div></div>
        <div><h3>Parkour${erFormler() ? ' · Formler' : ''}</h3><div class="toppliste liten" data-modus="${tidsModus('parkour', erFormler())}">Laster …</div></div></div>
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
  import('../nett/firebase.js').then((f) => f.hentAlleSpillere()).then((alle) => {
    const el = rot.querySelector('.makkere');
    if (!el) return;
    const andre = alle.filter((a) => a.navn.toLowerCase() !== p.navn.toLowerCase());
    el.innerHTML = andre.length ? andre.map((a) => {
      const svake = TEMAER.map((t) => ({ t, s: a.tema?.[t.id] })).filter((x) => x.s?.forsok)
        .map((x) => ({ navn: x.t.navn, pros: Math.round((100 * x.s.riktig) / x.s.forsok) })).sort((x, y) => x.pros - y.pros);
      const mest = TEMAER.filter((t) => { const s = a.tema?.[t.id]; return s && s.siste?.length >= 20 && s.siste.reduce((q, w) => q + w, 0) / s.siste.length >= 0.8; }).length;
      return `<div class="makker"><b>${a.navn}</b> · level ${level(a.xp)} · ${a.xp} XP · eksamensklar ${mest}/${TEMAER.length}
        ${svake.length ? `<br>Svakest: ${svake.slice(0, 2).map((x) => `${x.navn} ${x.pros} %`).join(', ')}` : ''}
        <br><small>Sist aktiv ${new Date(a.oppdatert).toLocaleString('no-NO', { dateStyle: 'short', timeStyle: 'short' })}</small></div>`;
    }).join('') : 'Ingen andre spillere ennå.';
  }).catch(() => { const el = rot.querySelector('.makkere'); if (el) el.textContent = 'Fikk ikke kontakt med serveren.'; });
  rot.querySelectorAll('.toppliste').forEach((el) => hentToppliste(el.dataset.modus).then((liste) => {
    el.innerHTML = liste.length ? liste.map((r, i) => `<div class="topprad"><b>${i + 1}.</b> ${r.navn} <span>${formaterTid(r.tid)}</span></div>`).join('') : 'Ingen tider ennå.';
  }));
  rot.querySelector('.bytt').onclick = () => velgSpiller(rot, () => visHjem(rot, startModus));
  rot.querySelectorAll('.oppgavetype button').forEach((b) => (b.onclick = () => {
    localStorage.setItem(TYPE_NØKKEL, b.dataset.t);
    visHjem(rot, startModus);
  }));
  rot.querySelectorAll('.modus:not([disabled])').forEach((b) => (b.onclick = () => startModus(b.dataset.id, p, { formler: erFormler() })));
  rot.querySelectorAll('.testknapp').forEach((b) => (b.onclick = () => startModus(b.dataset.id, p, { test: true, formler: erFormler() })));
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
