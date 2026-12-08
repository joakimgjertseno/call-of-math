// De 7 parkournivåene i klosseverdenen, fra lett til vanskelig.
// Hvert nivå: startplattform (terminal åpner porten) → banen under → sluttplattform
// (terminal åpner porten) → bonusområde (valgfritt: våpen + blink = −30 s).
// Lava under hele banen: berører du den, dør du med en gang.
// Grenser for hopp står i bygger.js (MAKS_HULL); bygger.hopp() advarer hvis noe blir umulig.
export const NIVÅER = [
  {
    navn: 'Engen', tips: 'Shift = kryp under lave tak',
    bygg(b) {
      b.hopp(1); b.hopp(1); b.hopp(2);
      b.hopp(1, { dy: 1 }); b.hopp(1, { dy: 1 });
      b.hopp(2, { dx: 1 }); b.hopp(2, { dx: -1 });
      b.hopp(2, { dy: -1, type: 'planke', lengde: 2 });
      b.trapp(2);
      b.hopp(3, { dy: -1 }); b.hopp(2);
      b.kryp(4);
      b.hopp(2); b.hopp(3);
    },
  },
  {
    navn: 'Skogen', tips: 'Hold W i stigen. Neo: hopp skrått rundt enden av veggen',
    bygg(b) {
      b.hopp(2, { type: 'planke' }); b.hopp(2, { dx: 1, type: 'planke' });
      b.stige(4);
      b.hopp(2, { type: 'planke' }); b.hopp(3, { dy: -1, type: 'planke' });
      b.neo();
      b.hopp(2, { dy: 1 }); b.hopp(3);
      b.neo({ side: -1 });
      b.hopp(2, { dx: -1 }); b.hopp(2, { dx: 1, dy: -1 });
      b.stige(3);
      b.hopp(3, { dy: -2 }); b.hopp(3);
    },
  },
  {
    navn: 'Smelteverket', tips: 'Magma brenner uten flammeresistens – lava dreper alltid',
    fordel: 'flamme', // magma brenner uten flammeresistens
    bygg(b) {
      b.hopp(2, { type: 'mur' });
      b.magma(6);
      b.hopp(2, { type: 'mur' });
      b.hopp(2, { type: 'magma' }); b.hopp(2, { type: 'magma', dx: 1 }); b.hopp(2, { type: 'magma', dx: -1 });
      b.magma(4);
      b.hopp(2, { dy: 1, type: 'mur' }); b.hopp(3, { dy: -1, type: 'magma' }); b.hopp(3, { type: 'mur' });
      b.kryp(5);
      b.hopp(2, { dy: 1, type: 'mur' });
      b.neo({ smal: true });
      b.hopp(3, { type: 'magma' }); b.hopp(2, { dy: 1, type: 'mur' });
    },
  },
  {
    navn: 'Kloakken', tips: 'Is: få opp farten og hopp fra kanten. Mellomrom = svøm opp',
    fordel: 'gjeller', // tunnelen er for lang til å holde pusten
    bygg(b) {
      b.plattform(2, { bredde: 1, type: 'stein' });
      b.vann(14);
      b.plattform(2, { bredde: 1, type: 'stein' });
      b.hopp(2); b.hopp(2, { dx: 1 });
      b.is(5); b.hopp(4, { fraIs: true }); // langt ishopp
      b.hopp(2, { dy: 1 });
      b.plattform(1, { bredde: 1, type: 'stein' });
      b.vann(6);
      b.plattform(2, { bredde: 1, type: 'stein' });
      b.hopp(3); b.hopp(2, { dy: 1 }); b.hopp(2, { dx: -1, dy: -1 });
    },
  },
  {
    navn: 'Siloene', tips: 'Gå (ikke sprint) mot sprettklossene. Høye vegger: dobbelthopp. Mange enkeltklosser',
    fordel: 'dobbelthopp', // veggene er to klosser høye
    bygg(b) {
      b.hopp(3);
      b.høyVegg();
      b.hopp(2, { dx: 1 });
      b.sprett({ opp: 2 });
      b.hopp(3, { dy: -1 }); b.høyVegg();
      b.hopp(2, { dy: 1 }); b.hopp(3);
      b.neo({ smal: true });
      b.hopp(3, { dy: -2 }); b.hopp(2, { dx: 1 });
      b.sprett({ opp: 3 }); // sprett + dobbelthopp
      b.hopp(4, { dy: -2 }); b.hopp(1, { dy: 1, dx: -1 });
      b.høyVegg();
      b.hopp(2, { dx: 1 }); b.sprett({ opp: 2 });
      b.hopp(3, { dy: -1 }); b.høyVegg();
      b.hopp(4, { dy: -2 }); b.hopp(3);
    },
  },
  {
    navn: 'Isgruva', tips: 'Lange hopp fra isen, smale vegger og magma',
    bygg(b) {
      b.is(4); b.hopp(4, { fraIs: true, type: 'is' });
      b.is(3); b.hopp(4, { fraIs: true });
      b.hopp(3); b.hopp(2, { dx: 1 }); b.hopp(2, { dy: 1 });
      b.neo({ smal: true });
      b.hopp(3, { dy: -1 });
      b.magma(4); b.hopp(3, { type: 'magma' }); b.hopp(3);
      b.stige(4);
      b.hopp(4, { dy: -2 });
      b.neo({ side: -1, smal: true });
      b.is(3); b.hopp(4, { fraIs: true, dy: -1 }); b.hopp(2, { dy: 1 });
      b.kryp(3); b.hopp(3); b.hopp(2, { dx: -1 }); b.hopp(3, { dy: -1 }); b.hopp(3);
    },
  },
  {
    navn: 'Tårnet', tips: 'Alt du har lært – lykke til!',
    bygg(b) {
      b.hopp(3); b.hopp(1, { dy: 1, dx: 1 }); b.hopp(1, { dy: 1, dx: -1 });
      b.stige(5);
      b.hopp(3);
      b.neo({ side: -1, smal: true });
      b.sprett({ opp: 2 });
      b.hopp(3, { dy: -1 });
      b.is(4); b.hopp(4, { fraIs: true });
      b.plattform(1, { bredde: 1, type: 'stein' });
      b.vann(7);
      b.plattform(1, { bredde: 1, type: 'stein' });
      b.høyVegg();
      b.hopp(4, { dy: -2 });
      b.magma(3);
      b.hopp(3, { dy: -1 }); b.hopp(2, { dy: 1 }); b.hopp(3);
    },
  },
];

export const FORDELER = {
  flamme: { navn: 'Flammeresistens', ikon: '🔥', tekst: 'Gå trygt på magma (lava dreper fortsatt)' },
  gjeller: { navn: 'Gjeller', ikon: '🫧', tekst: 'Puste under vann' },
  dobbelthopp: { navn: 'Dobbelthopp', ikon: '⤊', tekst: 'Hopp en gang til i lufta' },
};
