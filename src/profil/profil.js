// Spillerprofil, lagret lokalt i nettleseren (synkes senere til Firebase).
const AKTIV = 'com-aktiv';
const nøkkel = (navn) => 'com-profil-' + navn.toLowerCase();

export const aktivtNavn = () => localStorage.getItem(AKTIV) || '';
export const settAktivtNavn = (navn) => localStorage.setItem(AKTIV, navn);

export function hentProfil(navn = aktivtNavn()) {
  const lagret = JSON.parse(localStorage.getItem(nøkkel(navn)) || 'null');
  return { navn, xp: 0, prestige: 0, tema: {}, feilbank: [], beste: 0, ...lagret };
}
export const lagreProfil = (p) => localStorage.setItem(nøkkel(p.navn), JSON.stringify(p));

export const level = (xp) => Math.floor(Math.sqrt(xp / 100)) + 1;
export const xpForLevel = (l) => 100 * (l - 1) ** 2;

// Registrer ett svar. Returnerer XP som ble tjent.
export function registrerSvar(p, oppgave, riktig, brukteHint) {
  const t = (p.tema[oppgave.tema] ||= { forsok: 0, riktig: 0, siste: [] });
  t.forsok++;
  if (riktig) t.riktig++;
  t.siste = [...t.siste, riktig ? 1 : 0].slice(-20);
  if (!riktig && !p.feilbank.includes(oppgave.id)) p.feilbank.push(oppgave.id);
  if (riktig && !brukteHint) p.feilbank = p.feilbank.filter((id) => id !== oppgave.id);
  const xp = riktig ? 10 * oppgave.niva * (brukteHint ? 1 : 2) : 0;
  p.xp += xp;
  return xp;
}

// Mestret = minst 80 % riktig på de siste 20 i temaet
export const mestret = (p, tema) => {
  const t = p.tema[tema];
  return !!t && t.siste.length >= 20 && t.siste.reduce((a, b) => a + b, 0) / t.siste.length >= 0.8;
};
