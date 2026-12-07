// Laster oppgavebanken og deler ut oppgaver. Game modes velger oppgaver med filter,
// f.eks. feilbank-modus: filter = (o) => profil.feilbank.includes(o.id).
// Formler-modus bruker formelbanken (./formler, lages av verktoy/lag_formler.py).
const lesBank = (filer) => Object.entries(filer).flatMap(([sti, liste]) => {
  const tema = sti.split('/').pop().replace('.json', '');
  return liste.map((o) => ({ ...o, tema }));
});
export const ALLE = lesBank(import.meta.glob('./bank/*.json', { eager: true, import: 'default' }));
export const FORMLER = lesBank(import.meta.glob('./formler/*.json', { eager: true, import: 'default' }));

export const temaerMedOppgaver = () => [...new Set(ALLE.map((o) => o.tema))];

const stokk = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

export function lagKilde(filter = () => true, { formler = false } = {}) {
  const pool = (formler ? FORMLER : ALLE).filter(filter);
  const kø = {};
  return {
    formler,
    antall: pool.length,
    // Gjennomsnittlig tid (sekunder) for oppgavene i et tema – styrer zombienes fart
    snittTid(tema = null) {
      let k = tema ? pool.filter((o) => o.tema === tema) : pool;
      if (!k.length) k = pool;
      return k.reduce((a, o) => a + o.tid, 0) / k.length;
    },
    // tema = null betyr blanding av alle temaer (boss-bølge)
    // valg.maxNiva: bare lette oppgaver (f.eks. ammokasser)
    neste(tema = null, valg = {}) {
      const maks = valg.maxNiva || 3;
      const nøkkel = (tema || '*') + maks + (valg.niva || '');
      let kandidater = pool.filter((o) => (!tema || o.tema === tema) && o.niva <= maks && (!valg.niva || o.niva === valg.niva));
      if (!kandidater.length && valg.niva) kandidater = pool.filter((o) => (!tema || o.tema === tema) && o.niva <= maks);
      if (!kandidater.length) kandidater = pool.filter((o) => o.niva <= maks);
      if (!kandidater.length) kandidater = pool;
      if (!kø[nøkkel] || !kø[nøkkel].length) kø[nøkkel] = stokk(kandidater);
      const o = kø[nøkkel].pop();
      const alternativer = stokk([o.riktig, ...o.feil]);
      return { ...o, alternativer, riktigIndeks: alternativer.indexOf(o.riktig) };
    },
  };
}
