// Innstillinger for Blinkskyting. Endre tallene her for å justere vanskeligheten.
//   avstand  – meter fra skytelinja til blinken
//   fart     – hvor fort blinken svinger fram og tilbake (1 = rolig)
//   utslag   – hvor langt til hver side blinken beveger seg (meter, maks ca. 5)
//   sving    – hvor mye siktet svaier (0 = helt stødig)
//   modell   – samme våpenmodell som i GunGame og Zombies (zombies/modeller.js)
export const VÅPEN = [
  { navn: 'Pistol', modell: 'pistol', avstand: 8, fart: 0.6, utslag: 1.5, sving: 0 },
  { navn: 'Hagle', modell: 'hagle', avstand: 12, fart: 0.75, utslag: 2.0, sving: 0.003 },
  { navn: 'M16', modell: 'm16', avstand: 16, fart: 0.9, utslag: 2.5, sving: 0.004 },
  { navn: 'LMG', modell: 'lmg', avstand: 20, fart: 1.05, utslag: 3.0, sving: 0.005 },
  { navn: 'Bazooka', modell: 'bazooka', avstand: 24, fart: 1.2, utslag: 3.5, sving: 0.006 },
  { navn: 'Armbrøst', modell: 'armbrost', avstand: 28, fart: 1.35, utslag: 4.0, sving: 0.007 },
  { navn: 'Sniper', modell: 'sniper', avstand: 32, fart: 1.5, utslag: 4.5, sving: 0.008, kikkert: true },
];

export const BLINK_RADIUS = 0.6; // meter
export const ZOOM_FOV = 18; // sniperkikkert
export const ROLIG_SEK = 1; // sekunder uten svai rett etter at du har siktet inn
