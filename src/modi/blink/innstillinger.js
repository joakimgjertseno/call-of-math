// Innstillinger for Blinkskyting. Endre tallene her for å justere vanskeligheten.
//   avstand  – meter fra skytelinja til blinken
//   fart     – hvor fort blinken svinger fram og tilbake (1 = rolig)
//   utslag   – hvor langt til hver side blinken beveger seg (meter, maks ca. 5)
//   sving    – hvor mye siktet svaier (0 = helt stødig)
//   niva     – vanskelighetsgrad på oppgavene (1–3)
export const VÅPEN = [
  { navn: 'Pistol', tema: 'algebra', avstand: 8, fart: 0.6, utslag: 1.5, sving: 0, niva: 1, lengde: 0.6, farge: 0x3a3d44 },
  { navn: 'Hagle', tema: 'lineaer', avstand: 12, fart: 0.75, utslag: 2.0, sving: 0.003, niva: 1, lengde: 1.1, farge: 0x4a3524 },
  { navn: 'Rifle', tema: 'derivasjon', avstand: 16, fart: 0.9, utslag: 2.5, sving: 0.004, niva: 2, lengde: 1.2, farge: 0x2c2f35 },
  { navn: 'Maskingevær', tema: 'drofting', avstand: 20, fart: 1.05, utslag: 3.0, sving: 0.005, niva: 2, lengde: 1.35, farge: 0x30352c },
  { navn: 'Granatkaster', tema: 'finans', avstand: 24, fart: 1.2, utslag: 3.5, sving: 0.006, niva: 2, lengde: 0.9, farge: 0x3f4a2c },
  { navn: 'Armbrøst', tema: 'integrasjon', avstand: 28, fart: 1.35, utslag: 4.0, sving: 0.007, niva: 2, lengde: 1.0, farge: 0x5a4028 },
  { navn: 'Sniper', tema: 'lagrange', avstand: 32, fart: 1.5, utslag: 4.5, sving: 0.008, niva: 3, lengde: 1.6, farge: 0x23262b, kikkert: true },
];

export const BLINK_RADIUS = 0.6; // meter
export const ZOOM_FOV = 18; // sniperkikkert
