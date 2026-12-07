import './style.css';
import { visHjem } from './meny/hjem.js';
import { MODI } from './modi/register.js';
import { lagKilde } from './oppgaver/oppgavekilde.js';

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
  // valg.formler: Formler-modus (gjenkjenn formelen) i stedet for vanlige oppgaver
  const formler = !!valg.formler;
  modus.start(spill, { profil, kilde: lagKilde(undefined, { formler }), vedSlutt: hjem, test: !!valg.test, formler });
}

hjem();
