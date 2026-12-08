import * as THREE from 'three';
import { tekstur } from '../../grafikk/teksturer.js';
import { lagModell } from './modeller.js';
import { VÅPEN } from './vapen.js';
import { vind, leggTilSvai, leggTilBølger } from './vind.js';

// Vietnam-kartet: 3 × 3 soner à 70 × 70 m. Du starter på Landingsplassen i midten,
// og kjøper deg videre ut. Mellom sonene står bambusgjerder som forsvinner når begge sider er åpne.
//
// Alt som stopper spilleren er bokser { x, z, hx, hz, bunn, topp } i `hindringer`.
// `adkomst` på en hindring = stigen opp (zombiene går dit først når du står på toppen).
export const SONE = 70;
export const HALV = SONE * 1.5; // kartet går fra −105 til 105

export const SONER = {
  '0,0': { navn: 'Landingsplassen' },
  '0,-1': { navn: 'Landsbyen' },
  '1,-1': { navn: 'Rismarkene' },
  '1,0': { navn: 'Elva' },
  '1,1': { navn: 'Bilkirkegården' },
  '0,1': { navn: 'Leiren' },
  '-1,1': { navn: 'Ruinene' },
  '-1,0': { navn: 'Jungelen' },
  '-1,-1': { navn: 'Tempelet' },
};
export const soneVed = (x, z) => `${Math.round(x / SONE)},${Math.round(z / SONE)}`;
export const prisForSone = (antallKjøpt) => 750 + 250 * antallKjøpt;

// Fast tilfeldighet, så kartet blir likt hver gang
function frø(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function byggKart(scene) {
  const tilf = frø(1968);
  const mellom = (a, b) => a + tilf() * (b - a);
  const hindringer = [], treffbare = [], vann = [], stiger = [], opptatt = [];
  const veggKjøp = [], ammo = [], animer = [], planter = [];
  let radio = null, signal = null, tempelDør = null;

  // ---------- Materialer ----------
  const matCache = {};
  function mat(navn, rx = 1, ry = rx, farge = 0xffffff, ekstra = {}) {
    const k = `${navn}-${rx}-${ry}-${farge}`;
    return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ map: tekstur(navn, rx, ry), color: farge, roughness: 0.92, ...ekstra }));
  }
  const MØRK = new THREE.MeshStandardMaterial({ color: 0x1c1b18, roughness: 0.9 });
  const DEKK = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 });

  // ---------- Byggeklosser ----------
  // Struktur i lokale koordinater (dx, dz), dreid kvart = 0–3 kvarte omdreininger rundt (x, z)
  function sted(x, z, kvart = 0) {
    const c = [1, 0, -1, 0][kvart & 3], s = [0, 1, 0, -1][kvart & 3];
    const p = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
    // Boks med bredde w (lokal x), høyde h, dybde d (lokal z), bunn på y
    // usynlig = bare kollisjon (f.eks. under en pålehytte eller et telt)
    function boks(dx, y, dz, w, h, d, materiale, { kollisjon = true, roter = 0, adkomst = null, usynlig = false } = {}) {
      const [wx, wz] = p(dx, dz);
      if (!usynlig) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materiale);
        m.position.set(wx, y + h / 2, wz);
        m.rotation.y = kvart * Math.PI / 2 + roter;
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
        treffbare.push(m);
        if (!kollisjon) return m;
      }
      if (kollisjon) {
        const [hx, hz] = kvart & 1 ? [d / 2, w / 2] : [w / 2, d / 2];
        const h0 = { x: wx, z: wz, hx, hz, bunn: y, topp: y + h };
        if (adkomst) h0.adkomst = { x: p(...adkomst)[0], z: p(...adkomst)[1] };
        hindringer.push(h0);
        return h0;
      }
      return m;
    }
    function sylinder(dx, y, dz, r, h, materiale, { kollisjon = false, seg = 8, liggende = false } = {}) {
      const [wx, wz] = p(dx, dz);
      const geo = new THREE.CylinderGeometry(r, r, h, seg);
      if (liggende) geo.rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(geo, materiale);
      m.position.set(wx, y + (liggende ? r : h / 2), wz);
      m.rotation.y = kvart * Math.PI / 2;
      m.castShadow = true;
      scene.add(m);
      if (kollisjon) hindringer.push({ x: wx, z: wz, hx: r, hz: r, bunn: y, topp: y + h });
      return m;
    }
    // Hjul: liggende sylinder med aksel langs lokal z
    function hjul(dx, dz, r, bredde = 0.3) {
      const [wx, wz] = p(dx, dz);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, bredde, 12).rotateX(Math.PI / 2), DEKK);
      m.position.set(wx, r, wz);
      m.rotation.y = kvart * Math.PI / 2;
      m.castShadow = true;
      scene.add(m);
    }
    // Kjøpe-tavle på en vegg. Forsida vender mot lokal +z (vend = mot −z)
    function tavle(dx, y, dz, våpenId, vend = false) {
      const [wx, wz] = p(dx, dz);
      const g = new THREE.Group();
      const bak = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 0.06), mat('planker', 1, 1, 0xc8b48c));
      g.add(bak);
      const v = lagModell(VÅPEN[våpenId].modell, false);
      v.rotation.y = Math.PI / 2;
      v.scale.setScalar(1.7);
      v.position.set(0.15, 0.08, 0.08);
      g.add(v);
      const pris = skilt(`${VÅPEN[våpenId].navn}  $${VÅPEN[våpenId].pris}`, '#ffd24a', 1.6, 0.26);
      pris.position.set(0, -0.3, 0.05);
      g.add(pris);
      g.position.set(wx, y, wz);
      g.rotation.y = kvart * Math.PI / 2 + (vend ? Math.PI : 0);
      scene.add(g);
      const [nx, nz] = p(dx, dz + (vend ? -1 : 1));
      veggKjøp.push({ id: våpenId, pos: new THREE.Vector3(wx, y, wz), ut: new THREE.Vector3(nx - wx, 0, nz - wz) });
    }
    return { boks, sylinder, hjul, tavle, p };
  }
  const reserver = (x, z, r) => opptatt.push({ x, z, r });

  // Skilt med tekst (lyser litt, så det synes om natta)
  function skilt(tekst, farge, w = 2, h = 0.4) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = Math.round(512 * h / w);
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(15,14,10,0.85)'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = farge; ctx.font = `bold ${c.height * 0.62}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(tekst, c.width / 2, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.5, roughness: 1 }));
    m.userData.tegn = (ny) => { ctx.clearRect(0, 0, c.width, c.height); ctx.fillStyle = 'rgba(15,14,10,0.85)'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = farge; ctx.fillText(ny, c.width / 2, c.height / 2 + 2); t.needsUpdate = true; };
    return m;
  }

  // ---------- Bakke og stier ----------
  const bakke = new THREE.Mesh(new THREE.PlaneGeometry(HALV * 2 + 80, HALV * 2 + 80), mat('gress', 70));
  bakke.rotation.x = -Math.PI / 2;
  bakke.receiveShadow = true;
  scene.add(bakke);
  treffbare.push(bakke);
  const flate = (x, z, w, d, materiale, y = 0.02, ruter = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d, Math.ceil(w * ruter), Math.ceil(d * ruter)), materiale);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
    scene.add(m); return m;
  };
  // Gjørmestier fra midten ut til hver sone
  const stiZ = mat('gjørme', 1, 40, 0xffffff, { polygonOffset: true, polygonOffsetFactor: -1 });
  const stiX = mat('gjørme', 40, 1, 0xffffff, { polygonOffset: true, polygonOffsetFactor: -1 });
  for (const k of [-SONE, 0, SONE]) { flate(k, 0, 5, HALV * 2, stiZ); flate(0, k, HALV * 2, 5, stiX, 0.021); }
  for (let i = -3; i <= 3; i++) reserver(0, i * 30, 3.5), reserver(i * 30, 0, 3.5), reserver(SONE, i * 30, 3.5), reserver(-SONE, i * 30, 3.5), reserver(i * 30, SONE, 3.5), reserver(i * 30, -SONE, 3.5);

  // Vann: senker farten (rismarker og elva)
  const vannMat = new THREE.MeshStandardMaterial({ map: tekstur('vann', 6), color: 0x8fb4c4, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.85 });
  leggTilBølger(vannMat);
  function vannflate(x, z, w, d, faktor) {
    const m = flate(x, z, w, d, vannMat, 0.08, 1.5); // nok ruter til bølger
    vann.push({ x, z, hx: w / 2, hz: d / 2, faktor });
    return m;
  }

  // ---------- Strukturer ----------
  function sandsekker(x, z, lengde, kvart = 0, høyde = 0.9) {
    sted(x, z, kvart).boks(0, 0, 0, lengde, høyde, 0.7, mat('sandsekk', Math.max(1, Math.round(lengde / 2)), 1));
    reserver(x, z, lengde / 2);
  }

  // Pålehytte: gulv på 1 m, vegger av bambus, stråtak. Kan ha et våpen på bakveggen.
  function hytte(x, z, kvart = 0, våpen = null) {
    const S = sted(x, z, kvart), B = mat('bambus', 2, 1), P = mat('planker', 2, 1);
    for (const [a, b] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) S.sylinder(a, 0, b, 0.12, 1, B);
    S.boks(0, 0.8, 0, 5, 0.2, 5, P, { kollisjon: false });
    S.boks(0, 0, 0, 5, 1, 5, P, { usynlig: true }); // gulvet på påler (kan ikke krabbes under)
    S.boks(0, 0, 2.8, 1.6, 0.66, 0.6, P); // trappetrinn foran døra
    S.boks(0, 0, 3.4, 1.6, 0.33, 0.6, P);
    S.boks(0, 1, -2.43, 5, 2, 0.14, B); // bakvegg
    S.boks(-2.43, 1, 0, 0.14, 2, 5, B);
    S.boks(2.43, 1, 0, 0.14, 2, 5, B);
    S.boks(-1.65, 1, 2.43, 1.7, 2, 0.14, B); // forvegg med døråpning
    S.boks(1.65, 1, 2.43, 1.7, 2, 0.14, B);
    S.boks(0, 2.6, 2.43, 1.6, 0.4, 0.14, B, { kollisjon: false });
    const tak = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.2, 4, 1), mat('halm', 3, 1));
    tak.position.set(x, 4.1, z); tak.rotation.y = Math.PI / 4; tak.castShadow = true;
    scene.add(tak);
    if (våpen) S.tavle(0, 1.9, -2.53, våpen, true);
    reserver(x, z, 4.2);
  }

  function hus(x, z, kvart = 0, våpen = null) {
    const S = sted(x, z, kvart), V = mat('vegg', 2, 1, 0xd8cfb8);
    S.boks(0, 0, -3, 9, 2.6, 0.3, V); // bakvegg
    S.boks(-4.35, 0, 0, 0.3, 1.9, 6, V); // venstre vegg, delvis rast
    S.boks(-4.35, 1.9, -1.5, 0.3, 0.7, 3, V);
    S.boks(4.35, 0, -1, 0.3, 2.6, 4, V); // høyre vegg med hull
    S.boks(-3, 0, 3, 3, 2.6, 0.3, V); // forvegg med åpning
    S.boks(3, 0, 3, 3, 1.1, 0.3, V);
    for (let i = 0; i < 6; i++) S.boks(mellom(-3, 3), 0, mellom(-2, 2), mellom(0.4, 1.1), mellom(0.2, 0.6), mellom(0.4, 1.1), mat('betong'), { roter: mellom(0, 1) , kollisjon: false });
    S.boks(2.5, 2.4, -2, 3.5, 0.2, 2.5, mat('betong', 2, 1)); // rest av taket
    if (våpen) S.tavle(0, 1.5, -3.18, våpen, true);
    reserver(x, z, 6);
  }

  function trailer(x, z, kvart = 0, våpen = null) {
    const S = sted(x, z, kvart);
    S.boks(0, 0, 0, 7, 3.0, 2.5, mat('korrugert', 3, 1, 0xa89f88));
    S.boks(0, 3.0, 0, 7.1, 0.08, 2.6, mat('rust', 3, 1), { kollisjon: false });
    for (const dx of [-2.3, -1.3, 2.3]) for (const dz of [-1.3, 1.3]) S.hjul(dx, dz, 0.42);
    S.boks(-3.9, 0, 0, 0.8, 0.4, 0.3, mat('rust'), { kollisjon: false }); // drag
    if (våpen) S.tavle(0.5, 1.7, 1.29, våpen);
    reserver(x, z, 4.5);
  }

  function jeep(x, z, kvart = 0, vinkel = 0) {
    const S = sted(x, z, kvart), R = mat('rust', 1, 1, 0x9a9a7a);
    S.boks(0, 0.4, 0, 3.8, 0.8, 1.8, R, { roter: vinkel });
    S.boks(1.2, 1.2, 0, 1.2, 0.08, 1.7, mat('oliven'), { kollisjon: false, roter: vinkel });
    S.boks(0.5, 1.2, 0, 0.08, 0.6, 1.6, MØRK, { kollisjon: false, roter: vinkel }); // frontrute-ramme
    for (const [dx, dz] of [[-1.3, -0.95], [1.3, 0.95], [-1.3, 0.95]]) S.hjul(dx, dz, 0.42, 0.28);
    reserver(x, z, 3);
  }

  function lastebil(x, z, kvart = 0, våpen = null) {
    const S = sted(x, z, kvart), O = mat('oliven', 2, 1);
    S.boks(3, 0.5, 0, 2.2, 2.0, 2.4, mat('rust', 1, 1, 0x7a8a5a)); // førerhus
    S.boks(-1.2, 0.5, 0, 6, 0.5, 2.5, mat('rust', 2, 1)); // lasteplan
    S.boks(-1.2, 1.0, 0, 6, 2.0, 2.5, O); // presenning
    for (const dx of [-3, -1.6, 3]) for (const dz of [-1.25, 1.25]) S.hjul(dx, dz, 0.5, 0.35);
    if (våpen) S.tavle(-1.2, 1.9, 1.3, våpen);
    reserver(x, z, 5);
  }

  function bunker(x, z, kvart = 0, våpen = null) {
    const S = sted(x, z, kvart), SS = mat('sandsekk', 3, 1);
    S.boks(0, 0, -2.5, 7, 1.8, 1, SS);
    S.boks(-3.2, 0, 0, 1, 1.8, 4, SS);
    S.boks(3.2, 0, 0, 1, 1.8, 4, SS);
    S.boks(-2.2, 0, 2.5, 2.6, 1.8, 1, SS);
    S.boks(2.2, 0, 2.5, 2.6, 1.0, 1, SS); // skyteluke
    S.boks(0, 1.8, 0, 7.4, 0.15, 6, mat('korrugert', 3, 2), { kollisjon: false });
    if (våpen) S.tavle(0, 1.0, -1.95, våpen) ;
    reserver(x, z, 5);
  }

  // Vakttårn med stige (H = høyden på plattformen). Zombiene går til stigen og klatrer opp når du står der.
  // Snipertårnet er høyere og har sandsekker rundt kanten.
  function tårn(x, z, kvart = 0, H = 4, sniper = false) {
    const S = sted(x, z, kvart), P = mat('planker', 2, 1);
    for (const [a, b] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) S.boks(a, 0, b, 0.25, H, 0.25, P);
    if (H > 4) for (const b of [-1.4, 1.4]) S.boks(0, H / 2, b, 2.8, 0.12, 0.12, P, { kollisjon: false, roter: 0 }); // tverrstag
    const plattform = S.boks(0, H - 0.2, 0, 3.3, 0.2, 3.3, P);
    const kant = sniper ? mat('sandsekk', 2, 1) : P, kh = sniper ? 1.1 : 1, kt = sniper ? 0.4 : 0.1;
    S.boks(0, H, -1.65 + kt / 2, 3.3, kh, kt, kant); S.boks(-1.65 + kt / 2, H, 0, kt, kh, 3.3, kant); S.boks(1.65 - kt / 2, H, 0, kt, kh, 3.3, kant);
    S.boks(-1.15, H, 1.6, 1.0, kh, 0.1, kant); S.boks(1.15, H, 1.6, 1.0, kh, 0.1, kant);
    S.boks(0, 0, 1.6, 2.6, H - 0.2, 0.1, P); // vegg bak stigen
    for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) S.boks(a, H, b, 0.12, 2.1, 0.12, P, { kollisjon: false });
    const tak = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.4, 4), mat('halm', 2, 1));
    tak.position.set(x, H + 2.8, z); tak.rotation.y = Math.PI / 4; tak.castShadow = true; scene.add(tak);
    // Stigen (klatres med W)
    const [sx, sz] = S.p(0, 1.85);
    for (let y = 0.3; y < H; y += 0.4) S.boks(0, y, 1.85, 0.8, 0.05, 0.05, P, { kollisjon: false });
    S.boks(-0.4, 0, 1.85, 0.06, H + 0.1, 0.06, P, { kollisjon: false }); S.boks(0.4, 0, 1.85, 0.06, H + 0.1, 0.06, P, { kollisjon: false });
    stiger.push({ x: sx, z: sz, hx: 0.45, hz: 0.45, bunn: 0, topp: H + 0.05 });
    plattform.adkomst = { x: sx, z: sz };
    reserver(x, z, 4);
  }

  function telt(x, z, kvart = 0) {
    const S = sted(x, z, kvart);
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 3.2, 2.6, 4, 1, true), mat('oliven', 2, 1));
    g.position.set(x, 1.3, z); g.rotation.y = Math.PI / 4 + kvart * Math.PI / 2; g.scale.set(1.4, 1, 1); g.castShadow = true;
    g.material.side = THREE.DoubleSide;
    scene.add(g); treffbare.push(g);
    S.boks(0, 0, 0, 3.6, 2.4, 2.4, null, { usynlig: true });
    reserver(x, z, 4);
  }

  function ammostasjon(x, z, kvart = 0) {
    const S = sted(x, z, kvart);
    S.boks(0, 0, 0, 2.2, 0.6, 1.2, mat('kasse'));
    S.boks(-0.4, 0.6, 0, 1.0, 0.5, 0.9, mat('ammo'));
    S.boks(0.6, 0.6, 0.1, 0.8, 0.4, 0.7, mat('ammo'), { roter: 0.3 });
    const sk = skilt('AMMO  $250', '#ffcc33', 1.6, 0.35);
    const [wx, wz] = S.p(0, 0.62);
    sk.position.set(wx, 1.6, wz); sk.rotation.y = kvart * Math.PI / 2;
    scene.add(sk);
    S.boks(0, 0, 0.58, 0.08, 1.4, 0.08, MØRK, { kollisjon: false });
    ammo.push(new THREE.Vector3(x, 0, z));
    reserver(x, z, 2.5);
  }

  // Radioen (UAV) og nødbluss for helikopter står på Landingsplassen
  function radiobord(x, z) {
    const S = sted(x, z, 0);
    S.boks(0, 0, 0, 1.6, 0.9, 0.9, mat('planker'));
    S.boks(0, 0.9, 0, 0.8, 0.45, 0.45, mat('oliven'));
    S.boks(0.3, 1.35, 0, 0.03, 1.6, 0.03, MØRK, { kollisjon: false });
    const sk = skilt('RADIO: UAV $100', '#7fffd4', 1.8, 0.35);
    sk.position.set(x, 2.0, z + 0.5); scene.add(sk);
    radio = new THREE.Vector3(x, 0, z);
    reserver(x, z, 2);
  }
  function nødbluss(x, z) {
    const S = sted(x, z, 0);
    S.boks(0, 0, 0, 1.0, 0.7, 0.7, mat('kasse', 1, 1, 0xff9a7a));
    const sk = skilt('HELIKOPTER $500', '#ff8a5c', 1.8, 0.35);
    sk.position.set(x, 1.5, z + 0.4); scene.add(sk);
    const glød = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3a1a }));
    glød.position.set(x, 0.85, z); scene.add(glød);
    animer.push((t) => glød.scale.setScalar(0.7 + Math.abs(Math.sin(t * 5)) * 0.6));
    signal = new THREE.Vector3(x, 0, z);
    reserver(x, z, 2);
  }

  function helikoptervrak(x, z, kvart = 0) {
    const S = sted(x, z, kvart), O = mat('oliven', 2, 1, 0x8a9070);
    S.boks(0, 0, 0, 2.6, 2.2, 6, O, { roter: 0.15 });
    S.boks(0, 1.2, -5.5, 0.6, 0.7, 5, O, { roter: 0.4 });
    S.boks(0, 2.2, 0, 0.3, 0.1, 9, MØRK, { kollisjon: false, roter: 1.1 });
    S.boks(0, 0.1, 0, 0.3, 0.06, 8, MØRK, { kollisjon: false, roter: -0.6 });
    reserver(x, z, 7);
  }

  function tempel(x, z) {
    const S = sted(x, z, 0), St = mat('betong', 2, 1, 0x9a9478);
    // Trappepyramide: trinn på 0,3 m kan gås opp
    for (let i = 0; i < 6; i++) S.boks(0, i * 0.3, 0, 16 - i * 2.4, 0.3, 16 - i * 2.4, St);
    S.boks(0, 1.8, 0, 3.4, 3, 3.4, St);
    S.boks(0, 1.8, 1.71, 1.4, 2.2, 0.05, MØRK, { kollisjon: false }); // døra ned til krypta
    tempelDør = new THREE.Vector3(x, 1.8, z + 2.3);
    for (const [a, b] of [[-7, 9], [7, 9], [-7, -9], [7, -9]]) { S.boks(a, 0, b, 1.2, 2.6, 1.2, St); S.boks(a, 2.6, b, 1.6, 0.3, 1.6, St); }
    reserver(x, z, 12);
  }

  // ---------- Sonene ----------
  // Landingsplassen (midten)
  {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.1, 40), new THREE.MeshStandardMaterial({ map: helipadTekstur(), roughness: 0.85 }));
    pad.position.set(0, 0.05, -6); pad.receiveShadow = true; scene.add(pad); treffbare.push(pad);
    reserver(0, -6, 8);
    for (const [x, z, l, k] of [[-11, -14, 6, 0], [11, -14, 6, 0], [-15, -6, 6, 1], [15, -6, 6, 1], [-11, 3, 5, 0], [11, 3, 5, 0]]) sandsekker(x, z, l, k);
    radiobord(9, 9);
    nødbluss(4, -6);
    ammostasjon(-9, 9);
    trailer(-20, 16, 0, 'mp');
    telt(18, 18, 0);
    telt(22, -20, 1);
    jeep(-22, -18, 1, 0.3);
    tårn(-24, 8, 1, 6.5, true); // snipertårn
  }
  // Landsbyen
  {
    const [cx, cz] = [0, -SONE];
    const hytter = [[-12, -10, 0, 'hagle'], [12, -10, 0, null], [-16, 8, 1, null], [16, 8, 3, null], [0, 18, 2, null], [-4, -24, 0, null], [20, -24, 0, null]];
    for (const [x, z, k, v] of hytter) hytte(cx + x, cz + z, k, v);
    const bål = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 0.25, 12), mat('betong', 1, 1, 0x555555));
    bål.position.set(cx, 0.12, cz); scene.add(bål); reserver(cx, cz, 2);
    sandsekker(cx - 25, cz + 20, 5, 1);
  }
  // Rismarkene: vanndammer skilt av jordvoller du kan gå på
  {
    const [cx, cz] = [SONE, -SONE];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const x = cx - 22 + i * 18, z = cz - 22 + j * 18;
      vannflate(x, z, 15, 15, 0.5);
      reserver(x, z, 9);
      // risplanter
      for (let n = 0; n < 50; n++) planter.push([x + mellom(-7, 7), z + mellom(-7, 7)]);
    }
    for (let i = 0; i < 4; i++) {
      sted(cx - 31 + i * 18, cz - 4, 0).boks(0, 0, 0, 2.4, 0.3, 54, mat('gjørme', 1, 12));
      sted(cx - 4, cz - 31 + i * 18, 0).boks(0, 0, 0, 54, 0.3, 2.4, mat('gjørme', 12, 1));
    }
    hytte(cx + 24, cz + 24, 3, 'm16');
    tårn(cx + 25, cz - 26, 3, 6.5, true); // snipertårn over rismarkene
  }
  // Elva med bru (vann senker farten mye)
  {
    const [cx, cz] = [SONE, 0];
    vannflate(cx, cz, 12, SONE, 0.4);
    for (let z = -32; z <= 32; z += 4) if (Math.abs(z) > 5) opptatt.push({ x: cx, z: cz + z, r: 7 });
    // Bru med ramper
    const P = mat('planker', 2, 4);
    sted(cx, cz, 0).boks(0, 0, 0, 14, 0.6, 4, P);
    for (let i = 1; i <= 2; i++) { sted(cx - 7 - i * 0.6, cz, 0).boks(0, 0, 0, 0.6, 0.6 - i * 0.2, 4, P); sted(cx + 7 + i * 0.6, cz, 0).boks(0, 0, 0, 0.6, 0.6 - i * 0.2, 4, P); }
    sted(cx, cz - 2, 0).boks(0, 0.6, 0, 14, 0.8, 0.12, P); sted(cx, cz + 2, 0).boks(0, 0.6, 0, 14, 0.8, 0.12, P);
    lastebil(cx + 18, cz + 16, 1, 'ak');
    sandsekker(cx - 14, cz - 6, 5, 1); sandsekker(cx - 14, cz + 6, 5, 1);
    hytte(cx - 20, cz - 20, 1);
  }
  // Bilkirkegården
  {
    const [cx, cz] = [SONE, SONE];
    trailer(cx - 6, cz - 8, 0, 'sniper');
    trailer(cx + 10, cz + 4, 1, 'armbrost');
    trailer(cx - 18, cz + 14, 0);
    jeep(cx + 4, cz - 22, 0, 0.6); jeep(cx - 20, cz - 4, 1, -0.4); jeep(cx + 20, cz - 12, 0, 1.2); jeep(cx + 18, cz + 22, 1, 0.2); jeep(cx - 4, cz + 18, 0, -0.9);
    lastebil(cx + 22, cz - 26, 0);
  }
  // Leiren: bunkere, skyttergraver og vakttårn
  {
    const [cx, cz] = [0, SONE];
    bunker(cx - 14, cz - 8, 0, 'lmg');
    bunker(cx + 14, cz + 10, 2);
    tårn(cx + 18, cz - 16);
    for (let i = -2; i <= 2; i++) { sandsekker(cx + i * 7, cz + 24, 6, 0, 1.2); sandsekker(cx + i * 7 + 2, cz + 20, 6, 0, 1.2); }
    telt(cx - 20, cz + 14, 1);
    ammostasjon(cx, cz - 4, 0);
  }
  // Ruinene
  {
    const [cx, cz] = [-SONE, SONE];
    hus(cx - 14, cz - 12, 0); hus(cx + 12, cz - 14, 1); hus(cx - 10, cz + 14, 2); hus(cx + 14, cz + 12, 3);
    jeep(cx, cz + 2, 1, 0.7);
    ammostasjon(cx - 24, cz + 26, 1);
  }
  // Jungelen: tett skog og et helikoptervrak
  {
    const [cx, cz] = [-SONE, 0];
    helikoptervrak(cx + 8, cz - 10, 1);
    hytte(cx - 18, cz + 16, 1);
  }
  // Tempelet
  {
    const [cx, cz] = [-SONE, -SONE];
    tempel(cx, cz);
    hus(cx + 22, cz + 22, 2);
    ammostasjon(cx - 24, cz + 24, 0);
  }

  // ---------- Trær og busker (instanser) ----------
  const trær = [], busker = [];
  const ledigTre = (x, z, r) => opptatt.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);
  for (const id of Object.keys(SONER)) {
    const [i, j] = id.split(',').map(Number);
    const tetthet = id === '-1,0' ? 140 : id === '0,0' ? 20 : 45;
    for (let n = 0; n < tetthet; n++) {
      const x = i * SONE + mellom(-32, 32), z = j * SONE + mellom(-32, 32); // ikke helt inntil sperringene
      if (!ledigTre(x, z, 1.2)) continue;
      trær.push([x, z, mellom(0.8, 1.3)]);
      opptatt.push({ x, z, r: 1.2 });
      hindringer.push({ x, z, hx: 0.3, hz: 0.3, bunn: 0, topp: 8 });
    }
    for (let n = 0; n < tetthet; n++) {
      const x = i * SONE + mellom(-34, 34), z = j * SONE + mellom(-34, 34);
      if (ledigTre(x, z, 0.8)) busker.push([x, z, mellom(0.6, 1.4)]);
    }
  }
  // Tett jungelvegg rundt hele kartet
  for (let n = 0; n < 520; n++) {
    const side = n % 4, u = mellom(-HALV - 20, HALV + 20), d = HALV + mellom(1, 24);
    const [x, z] = side === 0 ? [u, -d] : side === 1 ? [u, d] : side === 2 ? [-d, u] : [d, u];
    trær.push([x, z, mellom(1, 1.6)]);
  }
  lagTrær(trær);
  lagBusker(busker);
  lagRis(planter);

  function lagTrær(liste) {
    const stamme = new THREE.CylinderGeometry(0.18, 0.3, 8, 12).translate(0, 4, 0);
    const krone = new THREE.IcosahedronGeometry(2.6, 2).scale(1, 0.6, 1).translate(0, 8.2, 0);
    const blad = new THREE.ConeGeometry(3.2, 1.2, 16, 1, true).translate(0, 7.6, 0);
    const [ms, mk, mb] = [new THREE.MeshStandardMaterial({ color: 0x6b5a40, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x2f5a22, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x3d6e2a, roughness: 1, side: THREE.DoubleSide })];
    leggTilSvai(ms, { styrke: 0.35 }); leggTilSvai(mk, { styrke: 0.35 }); leggTilSvai(mb, { styrke: 0.35, flagre: 0.06 }); // samme svai, så krona følger stammen
    const sm = new THREE.InstancedMesh(stamme, ms, liste.length);
    const km = new THREE.InstancedMesh(krone, mk, liste.length);
    const bm = new THREE.InstancedMesh(blad, mb, liste.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    liste.forEach(([x, z, s], i) => {
      q.setFromEuler(e.set(mellom(-0.08, 0.08), tilf() * 6.3, mellom(-0.08, 0.08)));
      m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * mellom(0.8, 1.2), s));
      sm.setMatrixAt(i, m); km.setMatrixAt(i, m); bm.setMatrixAt(i, m);
    });
    for (const im of [sm, km, bm]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }
    treffbare.push(sm);
  }
  function lagBusker(liste) {
    const bmat = new THREE.MeshStandardMaterial({ color: 0x35571f, roughness: 1 });
    leggTilSvai(bmat, { styrke: 0.12, ref: 0.8, bunn: -0.3 });
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.9, 2).scale(1.3, 0.8, 1.3), bmat, liste.length);
    const m = new THREE.Matrix4();
    liste.forEach(([x, z, s], i) => { m.makeScale(s, s, s).setPosition(x, 0.3 * s, z); im.setMatrixAt(i, m); });
    im.castShadow = true; scene.add(im);
  }
  function lagRis(liste) {
    const rmat = new THREE.MeshStandardMaterial({ color: 0x7aa83a, roughness: 1, side: THREE.DoubleSide });
    leggTilSvai(rmat, { styrke: 0.12, ref: 0.7 });
    const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 0.7, 4, 1, true).translate(0, 0.35, 0), rmat, liste.length);
    const m = new THREE.Matrix4();
    liste.forEach(([x, z], i) => { m.makeRotationY(tilf() * 3).setPosition(x, 0, z); im.setMatrixAt(i, m); });
    scene.add(im);
  }

  // ---------- Sperringer mellom sonene ----------
  // Gjerdet står for alltid. Midt i det er en port som glir opp når sonen kjøpes.
  // Gjerdet består av deler langs aksen u (−SONE/2 … SONE/2); Bowie-kniven kan kutte hull (2 m) i gjerder mellom åpne soner.
  const PORT = 6, HULL = 2;
  const åpne = new Set(['0,0']);
  const sperringer = [];
  const gjerdeMat = mat('bambus', 12, 1, 0xb8a070);
  const portMat = new THREE.MeshStandardMaterial({ map: tekstur('planker'), color: 0x8a6a48, roughness: 0.8 });
  const jernMat = new THREE.MeshStandardMaterial({ color: 0x3a3a36, roughness: 0.5, metalness: 0.6 });
  // En bit av gjerdet fra u = fra til u = til
  function lagDel(sp, fra, til, materiale = gjerdeMat) {
    const l = til - fra, m = (fra + til) / 2;
    const w = sp.loddrett ? 0.4 : l, d = sp.loddrett ? l : 0.4;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 2.6, d), materiale);
    mesh.position.set(sp.loddrett ? 0 : m, 1.3, sp.loddrett ? m : 0); mesh.castShadow = true;
    sp.gruppe.add(mesh); treffbare.push(mesh);
    const hindring = { x: sp.x + (sp.loddrett ? 0 : m), z: sp.z + (sp.loddrett ? m : 0), hx: w / 2, hz: d / 2, bunn: 0, topp: 50 };
    hindringer.push(hindring);
    return { fra, til, mesh, hindring };
  }
  function fjernDel(sp, del) {
    sp.gruppe.remove(del.mesh); del.mesh.geometry.dispose();
    treffbare.splice(treffbare.indexOf(del.mesh), 1);
    hindringer.splice(hindringer.indexOf(del.hindring), 1);
  }
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const [di, dj] of [[1, 0], [0, 1]]) {
    const a = `${i},${j}`, b = `${i + di},${j + dj}`;
    if (!SONER[b]) continue;
    const loddrett = di === 1; // gjerdet står langs z
    const x = loddrett ? i * SONE + SONE / 2 : i * SONE, z = loddrett ? j * SONE : j * SONE + SONE / 2;
    const gruppe = new THREE.Group();
    gruppe.position.set(x, 0, z);
    const sp = { a, b, x, z, loddrett, gruppe, deler: [], port: null, åpen: false };
    sp.deler.push(lagDel(sp, -SONE / 2, -PORT / 2), lagDel(sp, PORT / 2, SONE / 2));
    sp.port = lagDel(sp, -PORT / 2, PORT / 2, portMat);
    for (const k of [-1, 1]) { // jernbeslag på porten
      const b_ = new THREE.Mesh(new THREE.BoxGeometry(loddrett ? 0.46 : PORT, 0.18, loddrett ? PORT : 0.46), jernMat);
      b_.position.y = k * 0.8; sp.port.mesh.add(b_);
    }
    const piggtråd = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, SONE, 6, 1, true).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x777777, wireframe: true }));
    if (loddrett) piggtråd.rotation.y = Math.PI / 2;
    piggtråd.position.y = 2.75;
    gruppe.add(piggtråd);
    const skilter = [];
    for (const side of [-1, 1]) {
      const sk = skilt('STENGT', '#ff5a4f', 3, 0.5);
      sk.position.set(loddrett ? side * 0.25 : 0, 1.6, loddrett ? 0 : side * 0.25);
      sk.rotation.y = loddrett ? side * Math.PI / 2 : side < 0 ? Math.PI : 0;
      gruppe.add(sk); skilter.push(sk);
    }
    scene.add(gruppe);
    sp.skilter = skilter;
    sperringer.push(sp);
  }
  const uPå = (sp, x, z) => (sp.loddrett ? z - sp.z : x - sp.x); // posisjon langs gjerdet
  const tvers = (sp, x, z) => (sp.loddrett ? x - sp.x : z - sp.z); // avstand ut fra gjerdet

  // Ingenting står her (r = avstand som må være fri), og det er innenfor kartet
  function fritt(x, z, r = 0.6) {
    if (Math.abs(x) > HALV - 1 || Math.abs(z) > HALV - 1) return false;
    return !hindringer.some((h) => Math.abs(x - h.x) < h.hx + r && Math.abs(z - h.z) < h.hz + r && h.bunn < 1.8);
  }

  function oppdaterSkilt(pris) {
    for (const s of sperringer) {
      const låst = !åpne.has(s.a) ? s.a : !åpne.has(s.b) ? s.b : null;
      if (!låst) continue;
      const kanKjøpes = åpne.has(s.a) || åpne.has(s.b);
      s.skilter.forEach((sk) => sk.material.map && sk.userData.tegn(kanKjøpes ? `${SONER[låst].navn}  $${pris}` : 'STENGT'));
    }
  }

  return {
    hindringer, treffbare, vann, stiger, veggKjøp, ammo,
    get radio() { return radio; }, get signal() { return signal; }, tempelDør,
    skilt,
    åpne,
    // Sperringen spilleren står ved (og hvilken sone den åpner), eller null
    sperringer,
    // Porten spilleren står ved (og hvilken sone den åpner), eller null
    sperringVed(p) {
      for (const s of sperringer) {
        if (s.åpen) continue;
        const låst = åpne.has(s.a) ? (åpne.has(s.b) ? null : s.b) : åpne.has(s.b) ? s.a : null;
        if (låst && Math.abs(tvers(s, p.x, p.z)) < 3 && Math.abs(uPå(s, p.x, p.z)) < PORT) return { sperring: s, sone: låst };
      }
      return null;
    },
    åpneSone(id, nestePris) {
      åpne.add(id);
      for (const s of sperringer) {
        if (s.åpen || !åpne.has(s.a) || !åpne.has(s.b)) continue;
        s.åpen = true; s.portStart = null; // porten glir opp (kart.oppdater)
        treffbare.splice(treffbare.indexOf(s.port.mesh), 1);
        hindringer.splice(hindringer.indexOf(s.port.hindring), 1);
        s.skilter.forEach((sk) => (sk.visible = false));
      }
      oppdaterSkilt(nestePris);
    },
    // Gjerdebit mellom to åpne soner i punktet (x, z) – der Bowie-kniven kan kutte. Ikke porten.
    gjerdeVed(x, z) {
      for (const s of sperringer) {
        if (!s.åpen || Math.abs(tvers(s, x, z)) > 0.6) continue;
        const u = uPå(s, x, z);
        if (s.deler.some((d) => u > d.fra && u < d.til)) return { nr: sperringer.indexOf(s), u: +u.toFixed(2) };
      }
      return null;
    },
    // Hvor en zombie i (x, z) må gå for å komme til (tx, tz) i en annen sone: midt i nærmeste åpning
    // (porten eller et hull) i første gjerde på korteste vei mellom sonene. null = samme sone eller ingen vei.
    veiPunkt(x, z, tx, tz) {
      const fra = soneVed(x, z), til = soneVed(tx, tz);
      if (fra === til || !SONER[fra] || !SONER[til]) return null;
      const forrige = new Map([[fra, null]]), kø = [fra]; // sone → { sone, s } den ble nådd fra
      while (kø.length && !forrige.has(til)) {
        const id = kø.shift();
        for (const s of sperringer) {
          const neste = s.a === id ? s.b : s.b === id ? s.a : null;
          if (neste && s.åpen && !forrige.has(neste)) { forrige.set(neste, { sone: id, s }); kø.push(neste); }
        }
      }
      if (!forrige.has(til)) return null;
      let steg = forrige.get(til);
      while (steg.sone !== fra) steg = forrige.get(steg.sone);
      // Åpningene i gjerdet er mellomrommene mellom delene
      const sp = steg.s, deler = [...sp.deler].sort((p, q) => p.fra - q.fra);
      const zu = uPå(sp, x, z), zt = tvers(sp, x, z), side = Math.sign(zt) || 1;
      let best = null;
      for (let k = 0; k < deler.length - 1; k++) {
        const fraU = deler[k].til, tilU = deler[k + 1].fra, u = (fraU + tilU) / 2;
        const d = Math.hypot(u - zu, zt);
        if (!best || d < best.d) best = { d, u, inne: zu > fraU + 0.3 && zu < tilU - 0.3 };
      }
      if (!best) return null;
      // Først rett foran åpningen, så gjennom den og 1,5 m inn på den andre siden
      const ut = best.inne && Math.abs(zt) < 2 ? -side * 1.5 : side * 1.5;
      return sp.loddrett ? { x: sp.x + ut, z: sp.z + best.u } : { x: sp.x + best.u, z: sp.z + ut };
    },
    // Kutt et hull på 2 m rundt u (blir stående resten av runden)
    kutt(nr, u) {
      const s = sperringer[nr], del = s?.deler.find((d) => u > d.fra && u < d.til);
      if (!del) return false;
      fjernDel(s, del);
      s.deler.splice(s.deler.indexOf(del), 1);
      if (u - HULL / 2 - del.fra > 0.2) s.deler.push(lagDel(s, del.fra, u - HULL / 2));
      if (del.til - (u + HULL / 2) > 0.2) s.deler.push(lagDel(s, u + HULL / 2, del.til));
      return true;
    },
    oppdaterSkilt,
    // Hvor mye vannet bremser deg (1 = ingenting)
    fartFaktor(p) {
      for (const v of vann) if (Math.abs(p.x - v.x) < v.hx && Math.abs(p.z - v.z) < v.hz && p.y < 0.3) return v.faktor;
      return 1;
    },
    // Ledig punkt på bakken (ikke inni noe), innenfor en åpen sone
    ledigPunkt(x, z) { return åpne.has(soneVed(x, z)) && fritt(x, z); },
    fritt,
    oppdater(t) {
      animer.forEach((f) => f(t));
      for (const s of sperringer) if (s.åpen && s.portStart !== undefined) { // porten glir opp på 1,5 s
        s.portStart ??= t;
        const k = Math.min(1, (t - s.portStart) / 1.5);
        s.port.mesh.position.y = 1.3 + k * 2.9;
        if (k >= 1) s.portStart = undefined;
      }
      vind.tid.value = t; vannMat.map.offset.set(t * 0.012, t * 0.005); },
  };
}
function helipadTekstur() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#5c5e58'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  x.strokeStyle = '#e8e0c8'; x.lineWidth = 14; x.beginPath(); x.arc(256, 256, 220, 0, 7); x.stroke();
  x.fillStyle = '#e8e0c8'; x.font = 'bold 260px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 256, 270);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
