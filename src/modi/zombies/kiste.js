import * as THREE from 'three';
import { tekstur } from '../../grafikk/teksturer.js';
import { lagModell } from './modeller.js';
import { VÅPEN } from './vapen.js';
import { SONE, SONER } from './kart.js';

// Kista: kjøp et tilfeldig våpen for $500. Står i en tilfeldig sone (også låste) med en svak lysstråle opp.
// Etter 5–8 kjøp flyr den bort og dukker opp i en annen sone.
// Tilstander: 'klar' → 'ruller' (våpnene blafrer forbi) → 'ferdig' (ta våpenet med E) → 'klar' … → 'flyr' → 'klar'.
export const KISTE = { pris: 500, rulletid: 2.6, ventetid: 9, flytid: 2.5, raygun: 0.05, minKjøp: 5, maksKjøp: 8 };

export function lagKiste(scene, kart) {
  const g = new THREE.Group();
  const tre = new THREE.MeshStandardMaterial({ map: tekstur('kasse'), color: 0x9a7a52, roughness: 0.85 });
  const jern = new THREE.MeshStandardMaterial({ color: 0x3a3a36, roughness: 0.5, metalness: 0.6 });
  const kasse = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 0.9), tre);
  kasse.position.y = 0.375; kasse.castShadow = true;
  g.add(kasse);
  for (const x of [-0.7, 0.7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.94), jern); b.position.set(x, 0.39, 0); g.add(b); }
  const lokk = new THREE.Group(); // hengslet bak
  const lokkPlate = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.92), tre);
  lokkPlate.position.set(0, 0.07, 0.46); lokkPlate.castShadow = true;
  lokk.add(lokkPlate);
  lokk.position.set(0, 0.75, -0.46);
  g.add(lokk);
  // Svak lysstråle opp, så den synes fra hele kartet
  const stråle = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 80, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  stråle.position.y = 40;
  g.add(stråle);
  const lys = new THREE.PointLight(0x9fdcff, 4, 6);
  lys.position.y = 1.4;
  g.add(lys);
  scene.add(g);
  const hindring = { x: 0, z: 0, hx: 0.85, hz: 0.45, bunn: 0, topp: 0.9 };
  kart.hindringer.push(hindring);

  g.visible = false; // vises når den er plassert (sett)
  let tilstand = 'borte', tid = 0, resultat = null, visning = null, sone = null;
  const pos = new THREE.Vector3();

  const modeller = {}; // lages én gang per våpen og gjenbrukes
  function vis(id) {
    if (visning) g.remove(visning);
    visning = id ? (modeller[id] ??= lagModell(VÅPEN[id].modell, false)) : null;
    if (visning) { visning.scale.setScalar(1.6); visning.position.set(0, 1.2, 0); visning.rotation.y = 0; visning.userData.id = id; g.add(visning); }
  }
  // Tilfeldig våpen: Ray gun er sjelden, ellers alle våpen unntatt pistolen og dem du har
  function trekk(har) {
    if (!har.includes('raygun') && Math.random() < KISTE.raygun) return 'raygun';
    const valg = Object.keys(VÅPEN).filter((id) => id !== 'pistol' && id !== 'raygun' && !har.includes(id));
    return valg[Math.floor(Math.random() * valg.length)] || 'raygun';
  }

  const api = {
    pos,
    get tilstand() { return tilstand; },
    get resultat() { return resultat; },
    get sone() { return sone; },
    // Sett kista i en sone: et ledig sted et stykke fra sperringene. Returnerer [x, z, vinkel] (sendes til gjesten i co-op)
    flyttTil(id) {
      const [i, j] = id.split(',').map(Number);
      for (let forsøk = 0; forsøk < 200; forsøk++) {
        const x = i * SONE + (Math.random() - 0.5) * (SONE - 16), z = j * SONE + (Math.random() - 0.5) * (SONE - 16);
        if (kart.fritt(x, z, 2)) return api.sett(x, z, Math.floor(Math.random() * 4) * Math.PI / 2);
      }
      return api.sett(i * SONE + 6, j * SONE + 6, 0);
    },
    sett(x, z, vinkel) {
      g.position.set(x, 0, z); g.rotation.y = vinkel; g.scale.setScalar(1); g.visible = true;
      pos.set(x, 0, z);
      Object.assign(hindring, { x, z, hx: Math.abs(Math.cos(vinkel)) > 0.5 ? 0.85 : 0.45, hz: Math.abs(Math.cos(vinkel)) > 0.5 ? 0.45 : 0.85 });
      sone = `${Math.round(x / SONE)},${Math.round(z / SONE)}`;
      tilstand = 'klar'; vis(null);
      return [+x.toFixed(2), +z.toFixed(2), vinkel];
    },
    tilfeldigSone: (unntatt = null) => { const s = Object.keys(SONER).filter((id) => id !== unntatt); return s[Math.floor(Math.random() * s.length)]; },
    // Kjøpt: våpnene ruller i noen sekunder. fast = resultatet er allerede trukket (co-op: den andre kjøpte)
    åpne(har, fast = null) { tilstand = 'ruller'; tid = 0; resultat = fast || trekk(har); return resultat; },
    // Spilleren tok våpenet (eller lot det ligge)
    lukk() { tilstand = 'klar'; resultat = null; vis(null); },
    // Fly bort; ferdig() kalles når den er borte, så den kan settes et nytt sted
    flyBort(ferdig) { tilstand = 'flyr'; tid = 0; vis(null); api._ferdig = ferdig; },
    oppdater(dt, t) {
      tid += dt;
      stråle.material.opacity = 0.1 + Math.sin(t * 2) * 0.03;
      lokk.rotation.x = THREE.MathUtils.lerp(lokk.rotation.x, tilstand === 'ruller' || tilstand === 'ferdig' ? -1.6 : 0, Math.min(1, dt * 6));
      if (tilstand === 'ruller') {
        const ider = Object.keys(VÅPEN);
        const vis_ = ider[Math.floor(tid * 9) % ider.length];
        if (visning?.userData.id !== vis_) vis(vis_);
        visning.position.y = 0.9 + Math.min(tid / KISTE.rulletid, 1) * 0.6;
        if (tid >= KISTE.rulletid) { tilstand = 'ferdig'; tid = 0; vis(resultat); visning.position.y = 1.5; }
      } else if (tilstand === 'ferdig') {
        visning.rotation.y = t * 1.5;
        if (tid >= KISTE.ventetid) api.lukk(); // lot det ligge: det forsvinner ned i kista
      } else if (tilstand === 'flyr') {
        g.position.y = tid * tid * 3;
        g.rotation.y += dt * 4;
        if (tid >= KISTE.flytid) { g.visible = false; const f = api._ferdig; api._ferdig = null; tilstand = 'borte'; f?.(); }
      }
    },
  };
  return api;
}
