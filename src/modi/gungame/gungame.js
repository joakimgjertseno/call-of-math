import { visLobby } from './lobby.js';

// GunGame: alle mot alle der hvert drap gir neste våpen på stigen. Menyen og runden deles med Free for all (lobby.js, spill.js).
export const gungameModus = {
  id: 'gungame',
  navn: 'GunGame',
  beskrivelse: 'Alle mot alle. Hvert drap gir neste våpen – vinn med kniven. Mot bots eller venner.',
  start: (rot, valg) => visLobby(rot, valg, {
    modus: 'gungame',
    logo: 'GUN <span>GAME</span>',
    regler: 'Pistol → MP → Hagle → M16 → AK → Bazooka → LMG → Sniper → Armbrøst → Kniv. Kniv-drap sender offeret 3 våpen tilbake.',
  }),
};
