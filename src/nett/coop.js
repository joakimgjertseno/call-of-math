import Peer from 'peerjs';
import { iceServere } from './turn.js';

// Direkte kobling mellom nettlesere (WebRTC via PeerJS sin gratis formidlingsserver).
// Verten lager et rom med en kode på 4 bokstaver, gjestene skriver inn koden.
// Etter at koblingen er oppe, går all trafikk direkte mellom verten og hver gjest
// (eller via TURN-serveren i turn.js når nettverkene ikke slipper direkte kobling gjennom).
const PREFIKS = 'call-of-math-coop-';
const BOKSTAVER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // uten I og O (lette å forveksle)

// ?peer=host:port bruker en egen formidlingsserver (til testing); ellers PeerJS sin gratis sky
const egen = new URLSearchParams(location.search).get('peer');
const SERVER = egen ? { host: egen.split(':')[0], port: +egen.split(':')[1], path: '/', secure: false } : {};

// Innstillinger til Peer: formidlingsserver + egen TURN-server hvis den er satt opp
async function peerValg() {
  const ice = await iceServere();
  return ice ? { ...SERVER, config: { iceServers: ice } } : SERVER;
}

const lagKode = () => Array.from({ length: 4 }, () => BOKSTAVER[Math.floor(Math.random() * BOKSTAVER.length)]).join('');

// Pakker inn en DataConnection: send(type, data), på(type, fn), vedLukket(fn), lukk()
// egenPeer = false: lukk() lukker bare denne koblingen (verten med flere gjester lukker rommet selv)
function innpakk(peer, kobling, rolle, kode, egenPeer = true) {
  const lyttere = {}, lukket = [];
  kobling.on('data', (m) => (lyttere[m?.t] || []).forEach((fn) => fn(m.d)));
  const ferdig = () => { lukket.splice(0).forEach((fn) => fn()); };
  kobling.on('close', ferdig);
  kobling.on('error', ferdig);
  return {
    rolle, kode,
    send(t, d) { if (kobling.open) kobling.send({ t, d }); },
    på(t, fn) { (lyttere[t] ||= []).push(fn); },
    vedLukket(fn) { lukket.push(fn); },
    lukk() { try { kobling.close(); if (egenPeer) peer.destroy(); } catch { /* allerede lukket */ } },
  };
}
const holdOppe = (peer) => peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* rommet lever videre uten formidleren */ } });

// Følger med på den direkte koblingen: kalles med 'failed' hvis nettverkene ikke slipper den gjennom
function vedIceFeil(kobling, fn) {
  const pc = kobling.peerConnection;
  if (!pc) return;
  pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed') fn(); });
}
const ICE_FEIL = 'Fant rommet, men nettverket slipper ikke gjennom koblingen mellom dere. Prøv at begge er på samme wifi, eller at én bruker mobildata/hotspot.';

// Vert: lager rom og venter på én gjest (Zombies). vedKode(kode) kalles når rommet er klart.
// vedFeil(tekst): en gjest prøvde å koble til, men det gikk ikke (rommet venter videre)
export function lagRom(vedKode, vedFeil = () => {}) {
  return new Promise((ok, feil) => {
    let ferdig = false;
    åpneRom(vedKode, (k) => { if (!ferdig) { ferdig = true; ok(k); } }, vedFeil, true).catch(feil);
  });
}

// Vert for flere gjester: rommet står åpent til rom.lukk(). vedGjest(kobling) kalles for hver gjest som kobler til.
// Gir { kode, lukk } når rommet er klart.
export async function åpneRom(vedKode, vedGjest, vedFeil = () => {}, én = false) {
  const valg = await peerValg();
  return new Promise((ok, feil) => {
    const prøv = (forsøk) => {
      const kode = lagKode();
      const peer = new Peer(PREFIKS + kode, valg);
      holdOppe(peer);
      let åpnet = false;
      peer.on('open', () => { åpnet = true; vedKode(kode); ok({ kode, lukk: () => peer.destroy() }); });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && forsøk < 5) { peer.destroy(); prøv(forsøk + 1); }
        else if (åpnet) vedFeil(feilTekst(e));
        else feil(new Error(feilTekst(e)));
      });
      peer.on('connection', (kobling) => {
        let åpen = false;
        kobling.on('open', () => { åpen = true; vedGjest(innpakk(peer, kobling, 'vert', kode, én)); });
        vedIceFeil(kobling, () => { if (!åpen) { kobling.close(); vedFeil(ICE_FEIL); } });
      });
    };
    prøv(0);
  });
}

// Verten samler gjestene (Map id → kobling) til én gruppe:
// send til alle, sendTil(id), på(type, fn(data, id)), vedLukket(fn(id)), lukk() (lukker hele rommet)
export function lagGruppe(rom, koblinger) {
  const lukket = [];
  for (const [id, k] of koblinger) k.vedLukket(() => { if (koblinger.delete(id)) lukket.forEach((fn) => fn(id)); });
  return {
    rolle: 'vert',
    send(t, d) { for (const k of koblinger.values()) k.send(t, d); },
    sendTil(id, t, d) { koblinger.get(id)?.send(t, d); },
    på(t, fn) { for (const [id, k] of koblinger) k.på(t, (d) => fn(d, id)); },
    vedLukket(fn) { lukket.push(fn); },
    lukk() { for (const k of koblinger.values()) k.lukk(); rom.lukk(); },
  };
}

// Gjesten snakker bare med verten (id 'v'), men med samme grensesnitt som gruppa
export function gjesteGruppe(k) {
  return {
    rolle: 'gjest',
    send: (t, d) => k.send(t, d),
    sendTil: (id, t, d) => k.send(t, d),
    på: (t, fn) => k.på(t, (d) => fn(d, 'v')),
    vedLukket: (fn) => k.vedLukket(() => fn('v')),
    lukk: () => k.lukk(),
  };
}

// Gjest: kobler til et rom med koden
export async function bliMed(kode) {
  const valg = await peerValg();
  return new Promise((ok, feil) => {
    const peer = new Peer(valg);
    holdOppe(peer);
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
