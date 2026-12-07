// Felles pause for alle moduser: P pauser alt (også midt i en oppgave),
// og spillet pauser av seg selv hvis musa slippes (Esc) utenfor en oppgave.
export function lagPause(motor, spiller, { panel, vis, vedEndring = () => {}, erOver = () => false }) {
  let pauset = false;
  function sett(på) {
    if (erOver() || på === pauset) return;
    pauset = på;
    vis(på);
    vedEndring(på);
    if (på) { if (spiller.låst) spiller.lås_opp(); }
    else if (!panel.åpen) spiller.lås();
    motor.nullstillKlokke();
  }
  motor.lytt(window, 'keydown', (e) => { if (e.code === 'KeyP') sett(!pauset); });
  spiller.kontroll.addEventListener('unlock', () => { if (!panel.åpen && !erOver()) sett(true); });
  spiller.kontroll.addEventListener('lock', () => { if (pauset) { pauset = false; vis(false); vedEndring(false); } });
  motor.lytt(document, 'pointerlockerror', () => { if (!panel.åpen && !erOver()) { pauset = false; sett(true); } });
  return { get på() { return pauset; }, sett };
}
