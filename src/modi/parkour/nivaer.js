// De 7 parkournivåene i klosseverdenen, fra lett til vanskelig.
// Hvert nivå: startplattform (skyt på blinken for å åpne porten, bom = +15 s) → banen under →
// sluttplattform (terminal åpner porten) → gangvei til neste nivå. fordel gis når du går over startlinja.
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
    navn: 'Dypet', tips: 'Hele nivået er under vann. Mellomrom = opp, Shift = dykk. Gjellene varer 30 s – så har du bare pusten',
    fordel: 'gjeller', underVann: true,
    bygg(b) {
      b.undervann([
        ['åpent', 2],
        ['hull', -2, 0], // nede til venstre
        ['åpent', 2],
        ['hull', 1, 3], // oppe til høyre
        ['åpent', 2],
        ['søyler', 5],
        ['åpent', 1],
        ['lavt', 4], // svøm langs bunnen
        ['åpent', 1],
        ['hull', -2, 3], ['åpent', 1], ['hull', 1, 0], // S-sving: opp til venstre, ned til høyre
        ['åpent', 2],
        ['høyt', 4], // svøm langs taket
        ['åpent', 1],
        ['hull', 0, 1, 1], // smalt hull i midten
        ['åpent', 2],
      ]);
      b.plattform(2, { bredde: 1, type: 'stein' });
      b.hopp(2); b.hopp(2, { dy: 1 });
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
    navn: 'Isgruva', tips: 'Lange hopp fra isen og smale vegger',
    bygg(b) {
      b.is(4); b.hopp(4, { fraIs: true, type: 'is' });
      b.is(3); b.hopp(4, { fraIs: true });
      b.hopp(3); b.hopp(2, { dx: 1 }); b.hopp(2, { dy: 1 });
      b.neo({ smal: true });
      b.hopp(3, { dy: -1 });
      b.hopp(2, { lengde: 3, type: 'mur' }); b.hopp(3); b.hopp(3);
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
      b.hopp(2, { lengde: 2, type: 'mur' });
      b.hopp(3, { dy: -1 }); b.hopp(2, { dy: 1 }); b.hopp(3);
    },
  },
];

export const FORDELER = {
  flamme: { navn: 'Flammeresistens', ikon: '🔥', tekst: 'Gå trygt på magma i 30 s (lava dreper fortsatt)', varighet: 30 },
  gjeller: { navn: 'Gjeller', ikon: '🫧', tekst: 'Puste under vann i 30 s', varighet: 30 },
  dobbelthopp: { navn: 'Dobbelthopp', ikon: '⤊', tekst: 'Hopp en gang til i lufta' },
};
