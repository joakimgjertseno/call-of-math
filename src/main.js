import './style.css';
import { visHjem } from './meny/hjem.js';
import { MODI } from './modi/register.js';

const meny = document.getElementById('meny');
const spill = document.getElementById('spill');

function hjem() {
  spill.classList.add('skjult');
  meny.classList.remove('skjult');
  visHjem(meny, startModus);
}

function startModus(id, profil, valg = {}) {
  const modus = MODI.find((m) => m.id === id);
  meny.classList.add('skjult');
  spill.classList.remove('skjult');
  modus.start(spill, { profil, vedSlutt: hjem, ...valg });
}

hjem();
