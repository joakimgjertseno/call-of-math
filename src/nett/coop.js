import Peer from 'peerjs';

// Direkte kobling mellom to nettlesere (WebRTC via PeerJS sin gratis formidlingsserver).
// Verten lager et rom med en kode på 4 bokstaver, gjesten skriver inn koden.
// Etter at koblingen er oppe, går all trafikk direkte mellom de to nettleserne.
const PREFIKS = 'call-of-math-coop-';
const BOKSTAVER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // uten I og O (lette å forveksle)

// ?peer=host:port bruker en egen formidlingsserver (til testing); ellers PeerJS sin gratis sky
const egen = new URLSearchParams(location.search).get('peer');
const SERVER = egen ? { host: egen.split(':')[0], port: +egen.split(':')[1], path: '/', secure: false } : {};

const lagKode = () => Array.from({ length: 4 }, () => BOKSTAVER[Math.floor(Math.random() * BOKSTAVER.length)]).join('');

// Pakker inn en DataConnection: send(type, data), på(type, fn), vedLukket(fn), lukk()
function innpakk(peer, kobling, rolle, kode) {
  const lyttere = {}, lukket = [];
  kobling.on('data', (m) => (lyttere[m?.t] || []).forEach((fn) => fn(m.d)));
  const ferdig = () => { lukket.splice(0).forEach((fn) => fn()); };
  kobling.on('close', ferdig);
  kobling.on('error', ferdig);
  peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* rommet lever videre uten formidleren */ } });
  return {
    rolle, kode,
    send(t, d) { if (kobling.open) kobling.send({ t, d }); },
    på(t, fn) { (lyttere[t] ||= []).push(fn); },
    vedLukket(fn) { lukket.push(fn); },
    lukk() { try { kobling.close(); peer.destroy(); } catch { /* allerede lukket */ } },
  };
}

// Følger med på den direkte koblingen: kalles med 'failed' hvis nettverkene ikke slipper den gjennom
function vedIceFeil(kobling, fn) {
  const pc = kobling.peerConnection;
  if (!pc) return;
  pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed') fn(); });
}
const ICE_FEIL = 'Fant rommet, men nettverket slipper ikke gjennom koblingen mellom dere. Prøv at begge er på samme wifi, eller at én bruker mobildata/hotspot.';

// Vert: lager rom og venter på gjesten. vedKode(kode) kalles når rommet er klart.
// vedFeil(tekst): en gjest prøvde å koble til, men det gikk ikke (rommet venter videre)
export function lagRom(vedKode, vedFeil = () => {}) {
  return new Promise((ok, feil) => {
    const prøv = (forsøk) => {
      const kode = lagKode();
      const peer = new Peer(PREFIKS + kode, SERVER);
      peer.on('open', () => vedKode(kode));
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && forsøk < 5) { peer.destroy(); prøv(forsøk + 1); }
        else feil(new Error(feilTekst(e)));
      });
      peer.on('connection', (kobling) => {
        let åpen = false;
        kobling.on('open', () => { åpen = true; ok(innpakk(peer, kobling, 'vert', kode)); });
        vedIceFeil(kobling, () => { if (!åpen) { kobling.close(); vedFeil(ICE_FEIL); } });
      });
    };
    prøv(0);
  });
}

// Gjest: kobler til et rom med koden
export function bliMed(kode) {
  return new Promise((ok, feil) => {
    const peer = new Peer(SERVER);
    let fikkKontakt = false; // kontakt med formidlingsserveren
    const stopp = (tekst) => { clearTimeout(tidsavbrudd); peer.destroy(); feil(new Error(tekst)); };
    const tidsavbrudd = setTimeout(() => stopp(fikkKontakt ? ICE_FEIL : 'Fikk ikke kontakt med co-op-serveren. Prøv igjen.'), 25000);
    peer.on('open', () => {
      fikkKontakt = true;
      const kobling = peer.connect(PREFIKS + kode.trim().toUpperCase(), { reliable: true });
      kobling.on('open', () => { clearTimeout(tidsavbrudd); ok(innpakk(peer, kobling, 'gjest', kode)); });
      vedIceFeil(kobling, () => { if (!kobling.open) stopp(ICE_FEIL); });
    });
    peer.on('error', (e) => stopp(feilTekst(e)));
  });
}

function feilTekst(e) {
  if (e.type === 'peer-unavailable') return 'Fant ikke rommet. Sjekk koden og at verten venter.';
  if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return 'Fikk ikke kontakt med co-op-serveren. Prøv igjen.';
  if (e.type === 'browser-incompatible') return 'Nettleseren støtter ikke co-op.';
  return 'Noe gikk galt med koblingen (' + (e.type || e.message) + ').';
}
