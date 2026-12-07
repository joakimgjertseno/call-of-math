// Delte tider (Blinkskyting og Parkour) via Firebase, med lokal reserve hvis nettet svikter.
import { hentProfil } from '../profil/profil.js';
import { leggTilTid, hentTider } from './firebase.js';

const LOKALT_FELT = { blink: 'blinkBeste', parkour: 'parkourBeste' };

// Formler-modus har egne topplister: 'blink' → 'blink-formler'
export const tidsModus = (modus, formler) => (formler ? `${modus}-formler` : modus);

export const lagreTid = (modus, navn, tid, splitter) => leggTilTid(modus, navn, tid, splitter);

// Beste tid per spiller, sortert
export async function hentToppliste(modus) {
  try {
    const alle = await hentTider(modus);
    const beste = {};
    for (const r of alle) if (!beste[r.navn] || r.tid < beste[r.navn].tid) beste[r.navn] = r;
    return Object.values(beste).sort((a, b) => a.tid - b.tid).slice(0, 10);
  } catch {
    return ['Joakim', 'Oscar'].map((n) => ({ navn: n, tid: LOKALT_FELT[modus] && hentProfil(n)[LOKALT_FELT[modus]] })).filter((r) => r.tid).sort((a, b) => a.tid - b.tid);
  }
}
