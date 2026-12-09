import { visLobby } from '../gungame/lobby.js';
import { FFA } from '../gungame/regler.js';

// Free for all: alle mot alle på en bane like stor som to Zombies-soner (140 × 70 m),
// med to våpen du velger selv. Bruker GunGame sin bane, våpen, bots og nettkode (src/modi/gungame/).
export const ffaModus = {
  id: 'ffa',
  navn: 'Free for all',
  beskrivelse: `Alle mot alle med to våpen du velger selv. Først til ${FFA.mål} drap. Mot opptil 10 bots og venner.`,
  start: (rot, valg) => visLobby(rot, valg, {
    modus: 'ffa',
    logo: 'FREE <span>FOR ALL</span>',
    regler: `Velg et hovedvåpen og et sekundærvåpen (1/2 bytter). F = kniv når som helst – Bowie-kniven dreper på ett stikk. Først til ${FFA.mål} drap, ellers flest drap etter ${FFA.minutter} minutter.`,
  }),
};
