import * as THREE from 'three';
import { klossAtlas, flisUV, FLIS } from '../../grafikk/klossteksturer.js';

// Byggeklosser for parkourbanene i klosseverdenen. Banen går langs −z.
// Markøren m = { x, y, z }: y er høyden man står på, z er neste ledige rad framover.
//
// Fysikk (Parkour): gå 4,3 m/s, sprint 6,6 m/s, hopp 1,3 m høyt.
// Største hull (antall tomme klosser mellom start og landing) som går an, med sprint:
//   samme høyde 3 · én opp 2 · én ned 3 · to ned 4 · fra is 4.
// Uten sprint: ett mindre. Opp 2 krever dobbelthopp, høyere enn det krever sprettkloss.
// hopp() sjekker dette og advarer i konsollen hvis en bane blir umulig.
export const MAKS_HULL = { 1: 2, 0: 3, [-1]: 3, [-2]: 4, [-3]: 4 };

export function lagBygger(scene, verden) {
  const m = { x: 0, y: 0, z: 0 };
  const terminaler = [], porter = [], advarsler = [], punkter = []; // punkter: hvor spesielle hopp er (for testing)
  const S = (x, y, z, t) => verden.sett(x, y, z, t);
  // Kloss man står på i markørens rad
  const gulv = (x, z, t, dybde = 1, under = 'stein') => { S(x, m.y - 1, z, t); for (let d = 2; d <= dybde; d++) S(x, m.y - d, z, under); };

  const b = {
    markør: m, terminaler, porter, advarsler, punkter,

    // Bred plattform (bredde = antall klosser på hver side av midten)
    plattform(lengde, { bredde = 2, type = 'gress', dybde = 2, x = m.x } = {}) {
      for (let i = 0; i < lengde; i++) for (let dx = -bredde; dx <= bredde; dx++) gulv(x + dx, m.z - i, type, dybde, type === 'gress' ? 'jord' : type);
      m.z -= lengde; m.x = x;
    },
    // Hopp over 'hull' tomme rader til én kloss (eller en rad på 'lengde'), dy opp/ned, dx til siden
    hopp(hull, { dy = 0, dx = 0, type = 'stein', lengde = 1, bredde = 0, fraIs = false, sprett = false } = {}) {
      const eff = Math.hypot(hull + 1, dx) - 1; // diagonal gjør hoppet lengre
      const maks = (MAKS_HULL[Math.max(-3, Math.min(1, dy))] ?? 0) + (fraIs ? 1 : 0);
      if (!sprett && (dy > 1 || eff > maks + 0.05)) advarsler.push(`Umulig hopp ved z=${m.z}: hull ${hull}, dy ${dy}, dx ${dx}`);
      m.z -= hull; m.y += dy; m.x += dx;
      for (let i = 0; i < lengde; i++) for (let d = -bredde; d <= bredde; d++) gulv(m.x + d, m.z - i, type);
      m.z -= lengde;
    },
    // Trapp av enkeltklosser rett opp (1 opp per kloss, 1 hull mellom)
    trapp(antall, type = 'planke') { for (let i = 0; i < antall; i++) b.hopp(1, { dy: 1, type }); },
    // Stige opp en vegg. Står på toppen av veggen etterpå.
    stige(høyde, { vegg = 'planke' } = {}) {
      for (let i = 0; i < høyde; i++) { S(m.x, m.y + i, m.z, 'stige'); S(m.x, m.y + i - 1, m.z - 1, vegg); }
      S(m.x, m.y - 1, m.z, vegg);
      m.y += høyde; m.z -= 1;
      gulv(m.x, m.z, vegg); m.z -= 1;
    },
    // Lavt tak: må gå på kne (Shift). Vegger på sidene så man ikke kan hoppe rundt.
    kryp(lengde, { type = 'mur' } = {}) {
      for (let i = 0; i < lengde; i++) {
        const z = m.z - i;
        gulv(m.x, z, type);
        S(m.x, m.y + 1, z, type); S(m.x, m.y + 2, z, type);
        for (const s of [-1, 1]) for (let h = 0; h < 3; h++) S(m.x + s, m.y + h, z, type);
      }
      m.z -= lengde;
      // To rader uten tak etterpå, så man rekker å reise seg og få fart før neste hopp
      for (let i = 0; i < 2; i++) gulv(m.x, m.z - i, type);
      m.z -= 2;
    },
    // «Neo»: én tom rad, så en vegg rett foran, så landing rett bak veggen.
    // Man må hoppe skrått ut rundt enden av veggen (side = 1 høyre, −1 venstre).
    // smal = true: landingen er bare én kloss bred (vanskeligere å treffe).
    neo({ side = 1, type = 'mur', land = 'stein', smal = false } = {}) {
      punkter.push({ type: 'neo', x: m.x, y: m.y, z: m.z + 1, side, smal });
      const vz = m.z - 1;
      for (let k = 0; k <= 3; k++) for (let h = -1; h < 3; h++) S(m.x - side * k, m.y + h, vz, type);
      m.z -= 2;
      gulv(m.x, m.z, land);
      if (!smal) gulv(m.x + side, m.z, land);
      m.z -= 1;
    },
    // Isbane: glatt, gir ekstra fart for et langt hopp etterpå
    is(lengde) { for (let i = 0; i < lengde; i++) gulv(m.x, m.z - i, 'is'); m.z -= lengde; },
    // Sprettkloss ett hakk ned; kaster deg opp til en plattform 'opp' høyere enn utgangspunktet
    sprett({ opp = 2, hullFør = 1, hullEtter = 1 } = {}) {
      punkter.push({ type: 'sprett', x: m.x, y: m.y, z: m.z + 1, opp });
      b.hopp(hullFør, { dy: -1, type: 'sprett', sprett: true, lengde: 2 });
      b.hopp(hullEtter, { dy: opp + 1, type: 'planke', lengde: 2, sprett: true });
    },
    // Magmagang: brenner uten flammeresistens. Lava på sidene.
    magma(lengde) {
      for (let i = 0; i < lengde; i++) {
        gulv(m.x, m.z - i, 'magma');
        for (const s of [-1, 1]) S(m.x + s, m.y - 1, m.z - i, 'lava');
      }
      m.z -= lengde;
    },
    // Vanntunnel: dykk under veggen. Lang tunnel krever gjeller.
    vann(tunnel) {
      const inn = 2, ut = 2, lengde = inn + tunnel + ut;
      for (let i = 0; i < lengde; i++) {
        const z = m.z - i;
        for (let dx = -1; dx <= 1; dx++) {
          S(m.x + dx, m.y - 5, z, 'stein');
          for (let d = -4; d <= -1; d++) S(m.x + dx, m.y + d, z, 'vann');
          if (i >= inn && i < inn + tunnel) for (let h = -2; h <= 2; h++) S(m.x + dx, m.y + h, z, 'stein');
        }
        for (const s of [-2, 2]) for (let d = -5; d <= (i >= inn && i < inn + tunnel ? 2 : 0); d++) S(m.x + s, m.y + d, z, 'stein');
      }
      // Endevegger så man ikke svømmer ut under plattformene. Bakveggen er kanten man klatrer opp på.
      for (let dx = -1; dx <= 1; dx++) for (let d = -5; d <= -1; d++) { S(m.x + dx, m.y + d, m.z + 1, 'stein'); S(m.x + dx, m.y + d, m.z - lengde, 'stein'); }
      m.z -= lengde;
    },
    // Undervannsbane: lukket tunnel (5 bred, 5 dyp) full av vann under et glasstak, med hindre.
    // Åpent basseng i starten (hopp ned i det) og i slutten (svøm opp og hopp ut).
    // En høy mur over inngangen hindrer at man går på glasstaket.
    // hindre (i rekkefølge langs banen), høyde 0 = bunnen, 4 = øverst under taket:
    //   ['åpent', n]            n rader uten hindre
    //   ['hull', x, y, b = 2]   vegg med et b×2-hull; x = venstre kant (−2…2), y = nederste rad
    //   ['søyler', n]           annenhver rad med forskjøvne søyler – svøm i sikksakk
    //   ['lavt', n]             taket senkes: bare de to nederste radene er åpne
    //   ['høyt', n]             bunnen heves: bare de to øverste radene er åpne
    undervann(hindre) {
      const bunnY = m.y - 6, vY = (h) => m.y - 5 + h; // vannrad h (0–4)
      const rad = (z, åpenTopp) => {
        for (let dx = -2; dx <= 2; dx++) {
          S(m.x + dx, bunnY, z, 'stein');
          for (let h = 0; h <= 4; h++) S(m.x + dx, vY(h), z, 'vann');
          if (!åpenTopp) S(m.x + dx, m.y, z, 'glass');
        }
        for (const s of [-3, 3]) for (let y = bunnY; y <= m.y; y++) S(m.x + s, y, z, 'stein');
      };
      const fast = (dx, h, z) => S(m.x + dx, vY(h), z, 'stein');
      // Bakvegg under startplattformen
      for (let dx = -2; dx <= 2; dx++) for (let y = bunnY; y < m.y; y++) S(m.x + dx, y, m.z + 1, 'stein');
      rad(m.z, true); rad(m.z - 1, true); m.z -= 2; // inngangsbasseng
      for (let dx = -6; dx <= 6; dx++) for (let y = m.y; y <= m.y + 3; y++) S(m.x + dx, y, m.z, 'mur'); // mur over inngangen
      for (const [type, a, b2, c = 2] of hindre) {
        if (type === 'åpent') { for (let i = 0; i < a; i++) rad(m.z - i, false); m.z -= a; }
        if (type === 'hull') {
          rad(m.z, false);
          for (let dx = -2; dx <= 2; dx++) for (let h = 0; h <= 4; h++) if (!(dx >= a && dx < a + c && h >= b2 && h < b2 + 2)) fast(dx, h, m.z);
          m.z -= 1;
        }
        if (type === 'søyler') {
          // Annenhver rad har søyler, og søylene står forskjøvet fra rad til rad
          for (let i = 0; i < a; i++) {
            rad(m.z - i, false);
            if (i % 2) continue;
            const søyler = (i / 2) % 2 ? [-1, 1] : [-2, 0, 2];
            for (const dx of søyler) for (let h = 0; h <= 4; h++) fast(dx, h, m.z - i);
          }
          m.z -= a;
        }
        if (type === 'lavt' || type === 'høyt') {
          for (let i = 0; i < a; i++) { rad(m.z - i, false); for (let dx = -2; dx <= 2; dx++) for (const h of type === 'lavt' ? [2, 3, 4] : [0, 1, 2]) fast(dx, h, m.z - i); }
          m.z -= a;
        }
      }
      rad(m.z, true); rad(m.z - 1, true); m.z -= 2; // utgangsbasseng
      for (let dx = -2; dx <= 2; dx++) for (let y = bunnY; y < m.y; y++) S(m.x + dx, y, m.z, 'stein'); // kanten man klatrer opp på
      m.z -= 1;
    },
    // Vegg man må over med dobbelthopp (2 klosser høy)
    høyVegg(type = 'mur') {
      const y0 = m.y, z0 = m.z;
      punkter.push({ type: 'vegg', x: m.x, y: m.y, z: m.z + 1 });
      b.hopp(0, { dy: 2, type, bredde: 1, lengde: 2, sprett: true });
      // Massiv vegg ned til der man står, så man ikke kan gå under den
      for (let z = z0; z > z0 - 2; z--) for (let dx = -1; dx <= 1; dx++) for (let y = y0 - 1; y <= y0; y++) S(m.x + dx, y, z, type);
    },
    hull(n) { m.z -= n; },

    // ---------- Terminaler og porter ----------
    terminal(type, data = {}, { x = 1 } = {}) {
      const p = new THREE.Vector3(m.x + 0.5 + x, m.y, m.z + 1.5);
      const g = new THREE.Group();
      const farge = { start: 0x33ccaa, slutt: 0xffbb22, fordel: 0xa060ff, bonus: 0xff6a3a }[type];
      const stolpe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), klossMat(FLIS.kvarts));
      stolpe.position.y = 0.55;
      const skjerm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.08), new THREE.MeshBasicMaterial({ color: farge }));
      skjerm.position.set(0, 1.3, 0);
      skjerm.rotation.x = -0.4;
      g.add(stolpe, skjerm);
      g.position.copy(p);
      scene.add(g);
      const t = { type, pos: p, mesh: g, skjerm, ferdig: false, ...data };
      terminaler.push(t);
      return t;
    },
    // Rød port over hele bredden (bredde klosser til hver side)
    port(nivå, type, bredde = 2) {
      const w = bredde * 2 + 1, z = m.z + 1; // grensen mellom siste rad og neste
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 3, 0.2), new THREE.MeshBasicMaterial({ map: portTekstur(), transparent: true, depthWrite: false }));
      mesh.position.set(m.x + 0.5, m.y + 1.5, z);
      scene.add(mesh);
      const h = { x: m.x + 0.5, z, hx: w / 2, hz: 0.15, bunn: m.y - 0.5, topp: m.y + 3, aktiv: true, mesh };
      verden.ekstra.push(h);
      const p = { h, nivå, type, åpen: false };
      porter.push(p);
      return p;
    },
    åpne(port) { port.åpen = true; port.h.aktiv = false; port.h.mesh.visible = false; },
  };
  return b;
}

const matCache = {};
function klossMat(flis) {
  if (matCache[flis]) return matCache[flis];
  const tex = klossAtlas().clone();
  const { u0, u1, v0, v1 } = flisUV(flis);
  tex.offset.set(u0, v0); tex.repeat.set(u1 - u0, v1 - v0);
  tex.needsUpdate = true;
  return (matCache[flis] = new THREE.MeshLambertMaterial({ map: tex }));
}
let portTex = null;
function portTekstur() {
  if (portTex) return portTex;
  portTex = klossAtlas().clone();
  const { u0, u1, v0, v1 } = flisUV(FLIS.port);
  portTex.offset.set(u0, v0); portTex.repeat.set(u1 - u0, v1 - v0);
  portTex.needsUpdate = true;
  return portTex;
}
