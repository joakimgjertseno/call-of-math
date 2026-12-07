import { zombiesModus } from './zombies/zombies.js';
import { blinkModus } from './blink/blink.js';
import { parkourModus } from './parkour/parkour.js';

// Alle game modes. En ny modus = ny mappe i src/modi + én linje her.
// Modusen får { profil, kilde, vedSlutt } og velger selv oppgavefilter og regler.
export const MODI = [
  zombiesModus,
  blinkModus,
  parkourModus,
  { id: 'coop', navn: 'Co-op Zombies', beskrivelse: 'Forsvar basen sammen', kommer: true },
  { id: 'eksamen', navn: 'Eksamensmodus', beskrivelse: '5-timers survival med et helt sett', kommer: true },
  { id: 'feilbank', navn: 'Feilbank', beskrivelse: 'Bare oppgaver du har bommet på', kommer: true },
];
