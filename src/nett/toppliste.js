// Delte tider for Blinkskyting via Firebase, med lokal reserve hvis nettet svikter.
import { hentProfil } from '../profil/profil.js';
import { leggTilBlinkTid, hentBlinkTider } from './firebase.js';

export const lagreBlinkTid = (navn, tid, splitter) => leggTilBlinkTid(navn, tid, splitter);

// Beste tid per spiller, sortert
export async function hentToppliste() {
  try {
    const alle = await hentBlinkTider(200);
    const beste = {};
    for (const r of alle) if (!beste[r.navn] || r.tid < beste[r.navn].tid) beste[r.navn] = r;
    return Object.values(beste).sort((a, b) => a.tid - b.tid).slice(0, 10);
  } catch {
    return ['Joakim', 'Oscar'].map((n) => ({ navn: n, tid: hentProfil(n).blinkBeste })).filter((r) => r.tid).sort((a, b) => a.tid - b.tid);
  }
}
