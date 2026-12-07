// De 7 parkournivåene – ett per tema, i samme rekkefølge som Blinkskyting.
// Hvert nivå: startplattform (lett oppgave åpner porten) → hindringer → sluttplattform
// (vanskelig oppgave åpner døra) → bonusrom (valgfritt: plukk opp våpen, skyt blinken = −30 s).
//
// Fysikk å regne med: gå 4,6 m/s, sprint (2×W) 8,2 m/s, hopp ca. 2,0 m høyt.
// Vanlig hopp rekker ca. 4 m, sprinthopp ca. 7 m. Dobbelthopp gir ca. 3,5 m høyde.
export const NIVÅER = [
  {
    navn: 'Lagerhallen', tema: 'algebra',
    bygg(b) {
      b.plattform(6); b.hull(2.5); b.plattform(4); b.hull(3);
      b.trinn(0.6, 4); b.hull(3); b.trinn(0.6, 3); b.trinn(0.6, 3);
      b.hull(3.5); b.plattform(3, { x: -1, bredde: 2 }); b.hull(2.5); b.plattform(3, { x: 1, bredde: 2 }); b.hull(3);
    },
  },
  {
    navn: 'Transportbåndene', tema: 'lineaer',
    bygg(b) {
      b.plattform(4); b.hull(2); b.bevegelig(3, { utslag: 2.5, fart: 1 }); b.hull(2);
      b.bevegelig(3, { utslag: 3, fart: 1.3 }); b.hull(2); b.plattform(5);
      b.hull(5.5); // sprinthopp
      b.plattform(4); b.hull(2); b.bevegelig(4, { akse: 'z', utslag: 1.5, fart: 1.1 }); b.hull(2.5);
    },
  },
  {
    navn: 'Smelteverket', tema: 'derivasjon',
    fordel: 'flamme',
    bygg(b) {
      b.plattform(4); b.kryp(8); b.plattform(3);
      b.lava(11); // krever flammeresistens
      b.plattform(4); b.hull(3); b.plattform(1.6, { x: -1.2, bredde: 1.6 }); b.hull(2.5);
      b.plattform(1.6, { x: 1.2, bredde: 1.6 }); b.hull(2.5); b.plattform(3);
    },
  },
  {
    navn: 'Kloakken', tema: 'drofting',
    fordel: 'gjeller',
    bygg(b) {
      b.plattform(4); b.vann(12); // krever gjeller
      b.plattform(3); b.hull(2); b.bevegelig(3, { utslag: 2.5, fart: 1.4 }); b.hull(2); b.plattform(4);
    },
  },
  {
    navn: 'Siloene', tema: 'finans',
    fordel: 'dobbelthopp',
    bygg(b) {
      b.plattform(4); b.trinn(3, 4); // krever dobbelthopp
      b.hull(3.5); b.plattform(3); b.trinn(3, 4); b.hull(4); b.plattform(3, { y: b.markør.y - 1.5 });
      b.hull(3); b.plattform(4, { y: 0 });
    },
  },
  {
    navn: 'Lavagruva', tema: 'integrasjon',
    bygg(b) {
      b.plattform(4); b.lava(6); b.plattform(2); b.hull(2.5);
      b.bevegelig(3, { utslag: 3, fart: 1.6 }); b.hull(2.5); b.bevegelig(3, { utslag: 3, fart: 1.9 }); b.hull(2.5);
      b.plattform(3); b.kryp(6); b.plattform(4); b.hull(6); // langt sprinthopp
      b.plattform(4);
    },
  },
  {
    navn: 'Kontrolltårnet', tema: 'lagrange',
    bygg(b) {
      b.plattform(4); b.hull(6); b.plattform(3); b.trinn(3.2, 4); b.hull(3); b.plattform(3, { y: 0 });
      b.lava(8); b.plattform(3); b.vann(10); b.plattform(3); b.hull(2);
      b.bevegelig(3, { utslag: 3, fart: 2 }); b.hull(2); b.kryp(5); b.plattform(3); b.hull(4.5); b.plattform(4);
    },
  },
];

export const FORDELER = {
  flamme: { navn: 'Flammeresistens', ikon: '🔥', tekst: 'Tåler lava i 6 sekunder' },
  gjeller: { navn: 'Gjeller', ikon: '🫧', tekst: 'Puste under vann' },
  dobbelthopp: { navn: 'Dobbelthopp', ikon: '⤊', tekst: 'Hopp en gang til i lufta' },
};
