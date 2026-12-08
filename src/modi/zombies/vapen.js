// Våpnene i Zombies. Endre tallene her for å justere balansen.
//   pris     – kjøpes på vegger rundt på kartet (ammo for våpenet koster halvparten)
//   skade    – per kule (hagle: per hagl). Hodeskudd gir ×hode
//   rpm      – skudd per minutt. auto = hold inne museknappen
//   mag/reserve – kuler i magasinet / i reserve
//   spredning – grader unøyaktighet når du står stille (mer når du går, hopper)
//   rekyl    – fast spray-mønster (grader opp og til siden per skudd) – lær deg å trekke musa motsatt vei
//   modell   – hvilken 3D-modell (modeller.js)

// Lager et fast spray-mønster: først rett opp, så svinger det til sidene.
// opp = grader per skudd i starten, side = hvor langt til siden, tak = etter hvor mange skudd det flater ut
function mønster(antall, { opp = 0.6, side = 0.5, tak = 9, venstreFørst = true } = {}) {
  const ut = [];
  let x = 0, y = 0;
  for (let i = 0; i < antall; i++) {
    if (i === 0) { ut.push([0, 0]); continue; } // første skudd går rett der siktet er
    y += i < tak ? opp * (1 - i / (tak * 2.2)) : opp * 0.12;
    if (i >= tak - 3) {
      // Fast sving: venstre i 5 skudd, høyre i 7, venstre igjen …
      const fase = Math.floor((i - tak + 3) / 6) % 2;
      x += (fase === 0) === venstreFørst ? -side : side;
    } else x += (i % 2 ? 0.05 : -0.05) * side;
    ut.push([x, y]);
  }
  return ut;
}

export const VÅPEN = {
  pistol: { navn: 'Pistol', pris: 0, skade: 34, hode: 3, rpm: 380, auto: false, mag: 12, reserve: 60, ladetid: 1.4, spredning: 0.35, rekyl: mønster(12, { opp: 1.1, side: 0.25, tak: 4 }), modell: 'pistol' },
  mp: { navn: 'Maskinpistol', pris: 500, skade: 26, hode: 2.5, rpm: 850, auto: true, mag: 30, reserve: 120, ladetid: 2.0, spredning: 0.6, rekyl: mønster(30, { opp: 0.45, side: 0.35, tak: 8 }), modell: 'mp' },
  hagle: { navn: 'Hagle', pris: 750, skade: 24, hode: 1.5, rpm: 70, auto: false, mag: 7, reserve: 28, ladetid: 3.0, spredning: 4.5, hagl: 9, rekyl: mønster(7, { opp: 3.5, side: 0.4, tak: 2 }), modell: 'hagle' },
  m16: { navn: 'M16', pris: 1000, skade: 36, hode: 4, rpm: 700, auto: true, mag: 30, reserve: 90, ladetid: 2.4, spredning: 0.25, rekyl: mønster(30, { opp: 0.55, side: 0.4, tak: 9, venstreFørst: false }), modell: 'm16' },
  ak: { navn: 'AK', pris: 1200, skade: 44, hode: 4, rpm: 600, auto: true, mag: 30, reserve: 90, ladetid: 2.5, spredning: 0.3, rekyl: mønster(30, { opp: 0.75, side: 0.55, tak: 10 }), modell: 'ak' },
  sniper: { navn: 'Sniper', pris: 1500, skade: 250, hode: 3, rpm: 42, auto: false, mag: 5, reserve: 25, ladetid: 3.6, spredning: 0.05, gjennomskudd: 3, kikkert: true, rekyl: mønster(5, { opp: 4, side: 0.2, tak: 1 }), modell: 'sniper' },
  lmg: { navn: 'Lett maskingevær', pris: 2000, skade: 38, hode: 3, rpm: 750, auto: true, mag: 100, reserve: 200, ladetid: 5.0, spredning: 0.5, rekyl: mønster(100, { opp: 0.5, side: 0.45, tak: 12 }), modell: 'lmg' },
  // Bazooka: bare i GunGame og fra kista. Armbrøst henger også på veggen i Zombies.
  // eksplosjon: full skade innenfor «indre» meter fra smellet, så synker den til «kant» ved «radius» (også på deg selv)
  bazooka: { navn: 'Bazooka', pris: 2500, skade: 200, hode: 1, rpm: 40, auto: false, mag: 1, reserve: 20, ladetid: 2.8, spredning: 0.3, eksplosjon: { indre: 1.5, radius: 4, skade: 100, kant: 30 }, rekyl: mønster(1), modell: 'bazooka' },
  armbrost: { navn: 'Armbrøst', pris: 1800, skade: 140, hode: 2, rpm: 50, auto: false, mag: 1, reserve: 30, ladetid: 1.6, spredning: 0.1, rekyl: mønster(1), modell: 'armbrost' },
  // Bare fra kista i Zombies: grønne energikuler som eksploderer litt. Ammo bare på ammostasjonen.
  raygun: { navn: 'Ray gun', pris: 0, skade: 300, hode: 1.5, rpm: 360, auto: false, mag: 20, reserve: 160, ladetid: 2.2, spredning: 0.25, eksplosjon: { indre: 1, radius: 1, skade: 100, kant: 100 }, spor: 0x66ff77, rekyl: mønster(20, { opp: 0.4, side: 0.1, tak: 3 }), modell: 'raygun' },
};

// Fart ganges med dette når du bærer våpenet (tunge våpen gjør deg tregere)
export const VEKT = { pistol: 1, mp: 1, hagle: 0.95, m16: 0.93, ak: 0.92, sniper: 0.88, lmg: 0.82, bazooka: 0.85, armbrost: 0.95, raygun: 1 };
for (const [id, v] of Object.entries(VÅPEN)) v.id = id;

// Forsterkningsmaskinen i Zombies: dobbel skade (også sprengskade), 50 % større magasin.
// Kniv og skjold forsterkes til halv pris (dobbel skade).
export const FORSTERK = { pris: 5000, nærkamp: 2500, skade: 2, mag: 1.5 };
export function forsterket(v) {
  const e = v.eksplosjon;
  return { ...v, navn: v.navn + '+', skade: v.skade * FORSTERK.skade, mag: Math.ceil(v.mag * FORSTERK.mag), eksplosjon: e && { ...e, skade: e.skade * FORSTERK.skade, kant: e.kant * FORSTERK.skade } };
}

// Sprengskade a meter fra smellet (0 utenfor radius)
export function sprengSkade({ indre, radius, skade, kant }, a) {
  if (a > radius) return 0;
  if (a <= indre) return skade;
  return skade + (kant - skade) * (a - indre) / (radius - indre);
}
