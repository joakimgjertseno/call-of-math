// Felles pause for alle moduser: P pauser alt, og spillet pauser av seg selv hvis musa slippes (Esc).
// erOver: når runden er slutt skal ikke pausemenyen dukke opp.
export function lagPause(motor, spiller, { vis, vedEndring = () => {}, erOver = () => false }) {
  let pauset = false;
  function sett(på) {
    if (erOver() || på === pauset) return;
    pauset = på;
    vis(på);
    vedEndring(på);
    if (på) { if (spiller.låst) spiller.lås_opp(); }
    else spiller.lås();
    motor.nullstillKlokke();
  }
  motor.lytt(window, 'keydown', (e) => { if (e.code === 'KeyP') sett(!pauset); });
  spiller.kontroll.addEventListener('unlock', () => { if (!erOver()) sett(true); });
  spiller.kontroll.addEventListener('lock', () => { if (pauset) { pauset = false; vis(false); vedEndring(false); } });
  motor.lytt(document, 'pointerlockerror', () => { if (!erOver()) { pauset = false; sett(true); } });
  return { get på() { return pauset; }, sett };
}
