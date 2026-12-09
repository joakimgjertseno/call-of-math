// Reglene i GunGame. Endre tallene her for å justere.
//
// Stigen: drap med våpen = neste våpen. Siste trinn er kniv – drep noen med kniven for å vinne.
// Kniv (F når som helst): to stikk dreper alltid. Kniv-drap gir ikke opprykk,
// men offeret går 3 våpen tilbake (ikke lenger enn til pistol).
export const STIGE = ['pistol', 'mp', 'hagle', 'm16', 'ak', 'bazooka', 'lmg', 'sniper', 'armbrost', 'kniv'];
export const KNIVTRINN = STIGE.length - 1;
export const TILBAKE = 3;

export const RESPAWN_SEK = 3;
export const HELSE_IGJEN = { vent: 5, perSek: 10 }; // som i Zombies: tilbake 5 s etter siste skade
export const KNIV = { rekkevidde: 2.0, tid: 0.55, glemmer: 5 }; // glemmer = sekunder før første stikk «glemmes»

// Vanskelighetsgrad for bots
//   reaksjon – sekunder fra de ser deg til de skyter
//   bom      – grader unøyaktighet i siktet (i tillegg til våpenets egen spredning)
//   hode     – sjanse for å sikte på hodet
//   fart     – ganges med vanlig gangfart
//   salve    – hvor lenge de holder inne (s) før en liten pause
export const BOTNIVÅ = {
  lett: { navn: 'Lett', reaksjon: 0.8, bom: 4.5, hode: 0.08, fart: 0.75, salve: 0.35 },
  middels: { navn: 'Middels', reaksjon: 0.5, bom: 2.4, hode: 0.2, fart: 0.9, salve: 0.6 },
  vanskelig: { navn: 'Vanskelig', reaksjon: 0.28, bom: 1.2, hode: 0.35, fart: 1.0, salve: 0.9 },
};

// Hvor langt unna bots gidder å skyte med hvert våpen (meter)
export const REKKEVIDDE = { pistol: 30, mp: 28, hagle: 14, m16: 55, ak: 50, bazooka: 40, lmg: 50, sniper: 80, armbrost: 60 };

export const BOTNAVN = ['Viper', 'Ghost', 'Tiger', 'Cobra', 'Falk', 'Ulv', 'Hauk', 'Bjørn', 'Rev', 'Gaupe'];

// Hva skjer med nivåene etter et drap? Returnerer { drapsmann, offer, vinner }.
export function etterDrap(nivåDrapsmann, nivåOffer, medKniv) {
  if (medKniv) {
    if (nivåDrapsmann === KNIVTRINN) return { drapsmann: nivåDrapsmann, offer: Math.max(0, nivåOffer - TILBAKE), vinner: true };
    return { drapsmann: nivåDrapsmann, offer: Math.max(0, nivåOffer - TILBAKE), vinner: false };
  }
  return { drapsmann: Math.min(KNIVTRINN, nivåDrapsmann + 1), offer: nivåOffer, vinner: false };
}

// ---------- Free for all (bruker samme bane-, bot- og våpenkode som GunGame) ----------
// Alle mot alle med to våpen du velger før start. Først til MÅL drap vinner, ellers flest drap når tida er ute.
// Kniv (F når som helst): to stikk dreper. Bowie-kniven dreper på ett stikk.
export const FFA = { mål: 30, minutter: 10 };
export const HOVEDVÅPEN = ['mp', 'hagle', 'm16', 'ak', 'lmg', 'sniper', 'armbrost', 'bazooka'];
export const SEKUNDÆR = { pistol: 'Pistol', kniv: 'Kniv', bowie: 'Bowie-kniv' };
export const BOWIE_SKALA = 1.5; // Bowie-kniven er større i hånda
