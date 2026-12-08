// Spillerprofil, lagret lokalt i nettleseren (synkes senere til Firebase).
const AKTIV = 'com-aktiv';
const nøkkel = (navn) => 'com-profil-' + navn.toLowerCase();

export const aktivtNavn = () => localStorage.getItem(AKTIV) || '';
export const settAktivtNavn = (navn) => localStorage.setItem(AKTIV, navn);

export function hentProfil(navn = aktivtNavn()) {
  const lagret = JSON.parse(localStorage.getItem(nøkkel(navn)) || 'null');
  return { navn, xp: 0, prestige: 0, beste: 0, ...lagret };
}
// Lagres lokalt med en gang, og synkes til Firebase litt senere (samler opp mange endringer)
let synkTimer = null;
export const lagreProfil = (p) => {
  localStorage.setItem(nøkkel(p.navn), JSON.stringify(p));
  clearTimeout(synkTimer);
  synkTimer = setTimeout(() => import('../nett/firebase.js').then((f) => f.lagreSpiller(p)).catch(() => {}), 3000);
};

// Hent profil fra skyen (ny PC/nettleser). Beholder den med mest XP.
export async function synkFraSky(navn) {
  try {
    const { hentSpiller } = await import('../nett/firebase.js');
    const sky = await hentSpiller(navn);
    const lokal = hentProfil(navn);
    if (sky && sky.xp > lokal.xp) {
      localStorage.setItem(nøkkel(navn), JSON.stringify({ ...lokal, ...sky, navn }));
    }
  } catch { /* uten nett: bruk lokal profil */ }
}

export const level = (xp) => Math.floor(Math.sqrt(xp / 100)) + 1;
export const xpForLevel = (l) => 100 * (l - 1) ** 2;
