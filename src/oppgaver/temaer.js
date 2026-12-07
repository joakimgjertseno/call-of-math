// Temaer i BØK108 og våpenet hvert tema låser opp.
export const TEMAER = [
  { id: 'derivasjon', navn: 'Derivasjon', vapen: 'Rifle' },
  { id: 'lineaer', navn: 'Lineære funksjoner', vapen: 'Hagle' },
  { id: 'finans', navn: 'Finansmatematikk', vapen: 'Granatkaster' },
  { id: 'drofting', navn: 'Drøfting og optimering', vapen: 'Maskingevær' },
  { id: 'lagrange', navn: 'To variabler og Lagrange', vapen: 'Sniper' },
  { id: 'integrasjon', navn: 'Integrasjon', vapen: 'Armbrøst' },
  { id: 'algebra', navn: 'Algebra og brøk', vapen: 'Pistol' },
];
export const temaNavn = (id) => (TEMAER.find((t) => t.id === id) || { navn: id }).navn;
