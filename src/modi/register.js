import { zombiesModus } from './zombies/zombies.js';
import { blinkModus } from './blink/blink.js';
import { parkourModus } from './parkour/parkour.js';

// Alle game modes. En ny modus = ny mappe i src/modi + én linje her.
// Modusen får { profil, vedSlutt } og styrer resten selv.
export const MODI = [
  zombiesModus,
  blinkModus,
  parkourModus,
  { id: 'coop', navn: 'Co-op Zombies', beskrivelse: 'Forsvar basen sammen', kommer: true },
];
