// Oppgavepanelet: vises når spilleren lader. Zombiene går videre imens.
export function lagOppgavepanel(rot) {
  const el = document.createElement('div');
  el.className = 'oppgavepanel skjult';
  rot.appendChild(el);

  let o = null, valg = null, tilstand = null, igjen = 0, brukteHint = false, streak = null;

  const fmt = (sek) => `${Math.floor(sek / 60)}:${String(Math.floor(sek % 60)).padStart(2, '0')}`;

  function tegn() {
    if (!o) return;
    const hintVist = brukteHint || el.dataset.gratis === '1';
    el.innerHTML = `
      <div class="op-topp"><span class="op-kilde">${o.kilde}</span><span class="op-niva">${'★'.repeat(o.niva)}</span><span class="op-tid">${cb.utenTid ? (cb.overskrift || '') : fmt(igjen)}</span></div>
      <div class="op-spm">${o.sporsmal}</div>
      <div class="op-alt">${o.alternativer.map((a, i) => {
        let k = 'alt';
        if (tilstand === 'resultat') k += i === o.riktigIndeks ? ' riktig' : i === valg ? ' galt' : ' dempet';
        return `<button class="${k}" data-i="${i}"><span class="nr">${i + 1}</span>${a}</button>`;
      }).join('')}</div>
      ${tilstand === 'svar'
        ? (hintVist ? `<div class="op-hint">Hint: ${o.hint}</div>` : `<button class="op-hintknapp">Vis hint (H)${cb.utenTid ? '' : ' – mister headshot-bonus'}</button>`)
        : `<div class="op-res ${valg === o.riktigIndeks ? 'ok' : 'nei'}">${valg === o.riktigIndeks ? 'RIKTIG' : valg === -1 ? 'TIDEN GIKK UT' : 'FEIL'} · ${el.dataset.res}</div>
           <div class="op-losning">${o.losning}</div>
           <div class="op-knapper"><button class="knapp videre">${cb.videreTekst || 'Tilbake til kampen'} (Enter)</button>${cb.utenTid ? '' : '<button class="knapp sekundar ny">Ny oppgave (R)</button>'}</div>`}`;
    el.querySelectorAll('.alt').forEach((b) => (b.onclick = () => svar(+b.dataset.i)));
    const hk = el.querySelector('.op-hintknapp');
    if (hk) hk.onclick = hint;
    const v = el.querySelector('.videre');
    if (v) v.onclick = () => lukkOgFortsett(false);
    const n = el.querySelector('.ny');
    if (n) n.onclick = () => lukkOgFortsett(true);
  }

  let cb = null;
  function hint() {
    if (tilstand !== 'svar') return;
    if (!cb.gratisHint()) brukteHint = true;
    else el.dataset.gratis = '1';
    tegn();
  }
  function svar(i) {
    if (tilstand !== 'svar') return;
    valg = i;
    tilstand = 'resultat';
    const r = cb.vedSvar(i === o.riktigIndeks, brukteHint);
    el.dataset.res = r.tekst;
    streak = r.streak || null;
    tegn();
  }
  function lukkOgFortsett(ny) {
    if (tilstand !== 'resultat') return;
    const st = streak, varRiktig = valg === o.riktigIndeks;
    api.lukk();
    cb.vedLukk(st, ny, varRiktig);
  }

  const api = {
    get åpen() { return !!o; },
    vis(oppgave, callbacks) {
      o = oppgave; cb = callbacks; valg = null; tilstand = 'svar'; brukteHint = false; streak = null;
      el.dataset.gratis = callbacks.gratisHint() ? '1' : '';
      igjen = oppgave.tid;
      el.classList.remove('skjult');
      tegn();
    },
    lukk() { o = null; el.classList.add('skjult'); el.innerHTML = ''; },
    tast(e) {
      if (tilstand === 'svar') {
        if (/^Digit[1-4]$/.test(e.code)) svar(+e.code.slice(5) - 1);
        if (e.code === 'KeyH') hint();
      } else if (tilstand === 'resultat') {
        if (e.code === 'Enter' || e.code === 'Space') lukkOgFortsett(false);
        if (e.code === 'KeyR' && !cb.utenTid) lukkOgFortsett(true);
      }
    },
    oppdater(dt) {
      if (!o || tilstand !== 'svar' || cb.utenTid) return;
      const før = Math.ceil(igjen);
      igjen -= dt;
      if (igjen <= 0) { svar(-1); return; }
      if (Math.ceil(igjen) !== før) {
        const t = el.querySelector('.op-tid');
        if (t) { t.textContent = fmt(igjen); t.classList.toggle('varsel', igjen < 15); }
      }
    },
  };
  return api;
}
