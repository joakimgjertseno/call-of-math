// Firebase (Firestore) for å dele fremgang og tider mellom spillerne.
// Config-en er ikke hemmelig; tilgang styres av firestore.rules.
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, getDocs, addDoc, collection, query, orderBy, limit } from 'firebase/firestore/lite';

const app = initializeApp({
  apiKey: 'AIzaSyCuh1IQTiqWFBW8_23GJHUH7CqpCdklOBY',
  authDomain: 'call-of-math.firebaseapp.com',
  projectId: 'call-of-math',
  storageBucket: 'call-of-math.firebasestorage.app',
  messagingSenderId: '240169587840',
  appId: '1:240169587840:web:3e307ce5f86478d3080265',
});
// Firestore-databasens ID (opprettet med navnet «default»)
export const DB_ID = 'default';
const db = getFirestore(app, DB_ID);
export const spillerId = (navn) => navn.toLowerCase().replace(/[^a-zæøå0-9_-]/g, '').slice(0, 20) || 'ukjent';

export async function lagreSpiller(p) {
  const data = {
    navn: p.navn.slice(0, 20), xp: p.xp, prestige: p.prestige || 0, beste: p.beste || 0,
    blinkBeste: p.blinkBeste || 0, ...(p.parkourBeste ? { parkourBeste: p.parkourBeste } : {}), tema: p.tema, feilbank: p.feilbank.slice(-300), oppdatert: Date.now(),
  };
  await setDoc(doc(db, 'spillere', spillerId(p.navn)), data);
}
export async function hentSpiller(navn) {
  const d = await getDoc(doc(db, 'spillere', spillerId(navn)));
  return d.exists() ? d.data() : null;
}
export async function hentAlleSpillere() {
  const r = await getDocs(collection(db, 'spillere'));
  return r.docs.map((d) => d.data());
}
// Tider for moduser med stoppeklokke. modus = 'blink' | 'parkour'
const SAMLING = { blink: 'blinktider', parkour: 'parkourtider', 'blink-formler': 'blinkformler', 'parkour-formler': 'parkourformler' };
export async function leggTilTid(modus, navn, tid, splitter) {
  await addDoc(collection(db, SAMLING[modus]), { navn: navn.slice(0, 20), tid: Math.round(tid), splitter: splitter.map((x) => Math.round(x || 0)), dato: Date.now() });
}
export async function hentTider(modus, n = 200) {
  const r = await getDocs(query(collection(db, SAMLING[modus]), orderBy('tid'), limit(n)));
  return r.docs.map((d) => d.data());
}
