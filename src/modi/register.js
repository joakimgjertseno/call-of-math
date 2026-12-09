import { zombiesModus } from './zombies/zombies.js';
import { blinkModus } from './blink/blink.js';
import { parkourModus } from './parkour/parkour.js';
import { coopModus } from './coop/coop.js';
import { gungameModus } from './gungame/gungame.js';
import { ffaModus } from './ffa/ffa.js';

// Alle game modes. En ny modus = ny mappe i src/modi + én linje her.
// Modusen får { profil, vedSlutt } og styrer resten selv.
export const MODI = [
  zombiesModus,
  blinkModus,
  parkourModus,
  coopModus,
  gungameModus,
  ffaModus,
];
