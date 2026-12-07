import * as THREE from 'three';
import { lagMotor } from '../../spill/motor.js';
import { lagSpiller } from '../../spill/spiller.js';
import { lagPause } from '../../spill/pause.js';
import { byggKart, kollider, ledigPunkt, SPAWNPUNKTER, KART_STR } from '../../grafikk/kart.js';
import { lagZombie, animerZombie, blinkZombie, animerDød } from '../../grafikk/zombie.js';
import { lagGnister } from '../../grafikk/effekter.js';
import { tekstur } from '../../grafikk/teksturer.js';
import { lagOppgavepanel } from '../../ui/oppgavepanel.js';
import { temaNavn } from '../../oppgaver/temaer.js';
import { modusMerke } from '../../ui/merke.js';
import { registrerSvar, lagreProfil } from '../../profil/profil.js';

// Bølgerekkefølge. Hver 7. bølge er boss-bølge med alle temaer blandet.
const BØLGER = ['derivasjon', 'lineaer', 'finans', 'drofting', 'lagrange', 'integrasjon'];
const MAGASIN = { 1: 8, 2: 12, 3: 18 }; // kuler per riktig svar etter vanskelighet
const SKADE = 34;
const STREAKS = { 3: 'uav', 5: 'rakett', 7: 'jagerfly' };
const KASSE_KULER = 10; // ammokasse på bakken: lett oppgave gir 10 skudd
const KNIV_REKKEVIDDE = 2.0;

export const zombiesModus = {
  id: 'zombies',
  navn: 'Zombies',
  beskrivelse: 'Overlev bølger. Riktige svar gir ammo.',
  start,
};

function start(rot, { profil, kilde, vedSlutt, formler = false }) {
  // ---------- Oppsett ----------
  const motor = lagMotor(rot, { glød: [0.7, 0.5, 0.8] });
  const { scene, kamera } = motor;
  const lommelykt = new THREE.SpotLight(0xfff2dd, 40, 35, 0.55, 0.5, 1.1);
  kamera.add(lommelykt);
  lommelykt.target.position.set(0, 0, -1);
  kamera.add(lommelykt.target);

  const kart = byggKart(scene);
  const gnister = lagGnister(scene);
  const spiller = lagSpiller(motor, {
    hindringer: kart.hindringer, start: new THREE.Vector3(0, 0, 10),
    grenser: { minX: -KART_STR + 0.5, maxX: KART_STR - 0.5, minZ: -KART_STR + 0.5, maxZ: KART_STR - 0.5 },
  });
  const vapen = spiller.vapen;
  const kontroll = { lock: spiller.lås, unlock: spiller.lås_opp, get isLocked() { return spiller.låst; } };

  const hud = lagHud(rot, formler);
  const panel = lagOppgavepanel(rot);

  // ---------- Tilstand ----------
  const s = {
    hp: 100, bølge: 0, drap: 0, riktig: 0, feil: 0, xp: 0, rekke: 0,
    magasiner: [], // [{kuler, skade}]
    zombier: [], igjenÅSpawne: 0, nesteSpawn: 0, pauseTil: 0,
    uavTil: 0, feilListe: [], døende: [], kasser: [], nesteKasse: 15, over: false, nesteSkudd: 0, nesteStikk: 0, holderAvtrekker: false,
  };
  if (location.search.includes('debug')) window.__com = { s, kamera, spiller, spawn: () => spawn() };
  let t = 0;

  // ---------- Bølger ----------
  const erBoss = (n) => n % 7 === 0;
  const bølgeTema = (n) => (erBoss(n) ? null : BØLGER[(n - 1 - Math.floor((n - 1) / 7)) % BØLGER.length]);
  // Zombienes fart tilpasses hvor lang tid oppgavene i temaet tar (1, 2 eller 4 min)
  function fartFor(n) {
    const tid = kilde.snittTid(bølgeTema(n));
    return (38 / tid) * (1 + 0.06 * (n - 1));
  }
  function nyBølge() {
    s.bølge++;
    s.igjenÅSpawne = Math.min(4 + 2 * s.bølge, 24);
    s.nesteSpawn = t + 1;
    s.fart = fartFor(s.bølge);
    const tema = bølgeTema(s.bølge);
    hud.melding(erBoss(s.bølge) ? `BOSS-BØLGE ${s.bølge}` : `BØLGE ${s.bølge}`, tema ? temaNavn(tema) : 'Alle temaer – som en eksamen', 3);
    if (erBoss(s.bølge)) spawn(true);
  }
  function spawn(boss = false) {
    const z = lagZombie(boss);
    const [x, zPos] = SPAWNPUNKTER[Math.floor(Math.random() * SPAWNPUNKTER.length)];
    z.position.set(x + Math.random() * 2 - 1, 0, zPos + Math.random() * 2 - 1);
    const maxHp = (boss ? 800 : 100) * (1 + 0.1 * (s.bølge - 1));
    z.userData.hp = maxHp;
    z.userData.maxHp = maxHp;
    z.userData.boss = boss;
    scene.add(z);
    s.zombier.push(z);
  }
  function drep(z) {
    s.zombier = s.zombier.filter((q) => q !== z);
    s.døende.push(z);
    s.drap++;
    // +1 skudd per drept zombie
    if (s.magasiner[0]) s.magasiner[0].kuler++;
    else s.magasiner.push({ kuler: 1, skade: 1 });
    hud.drapBonus();
  }
  function skad(z, mengde) {
    z.userData.hp -= mengde;
    blinkZombie(z);
    if (z.userData.hp <= 0) drep(z);
  }

  // ---------- Ammokasser på bakken ----------
  const kasseGeo = new THREE.BoxGeometry(0.7, 0.45, 0.45);
  const kasseMat = new THREE.MeshStandardMaterial({ map: tekstur('ammo'), roughness: 0.7, emissive: 0x332200, emissiveIntensity: 0.6 });
  function nyKasse() {
    const k = new THREE.Group();
    const m = new THREE.Mesh(kasseGeo, kasseMat);
    m.castShadow = true;
    const lys = new THREE.PointLight(0xffcc33, 1.5, 3.5, 1.5);
    lys.position.y = 0.6;
    k.add(m, lys);
    k.position.copy(ledigPunkt(kart.hindringer, kamera.position));
    scene.add(k);
    s.kasser.push(k);
  }
  function nærmesteKasse() {
    return s.kasser.find((k) => Math.hypot(k.position.x - kamera.position.x, k.position.z - kamera.position.z) < 1.8);
  }
  function åpneKasse(k) {
    if (s.over || panel.åpen) return;
    const oppgave = kilde.neste(bølgeTema(s.bølge || 1), { maxNiva: 1 });
    kontroll.unlock();
    panel.vis({ ...oppgave, tid: Math.min(oppgave.tid, 60) }, {
      gratisHint: () => t < s.uavTil,
      vedSvar(riktig, brukteHint) {
        scene.remove(k);
        s.kasser = s.kasser.filter((q) => q !== k);
        const xp = registrerSvar(profil, oppgave, riktig, brukteHint);
        lagreProfil(profil);
        s.xp += xp;
        if (riktig) {
          s.riktig++;
          s.magasiner.push({ kuler: KASSE_KULER, skade: brukteHint ? 1 : 2 });
          return { tekst: `Ammokasse: +${KASSE_KULER} skudd${brukteHint ? '' : ' · HEADSHOT ×2'} · +${xp} XP` };
        }
        s.feil++;
        s.feilListe.push(oppgave);
        return { tekst: 'Kassen var tom denne gangen.' };
      },
      vedLukk(_, ny) { if (ny) lad(); else if (!s.over) kontroll.lock(); },
    });
  }

  // ---------- Skyting ----------
  const ray = new THREE.Raycaster();
  function skyt() {
    if (s.over || panel.åpen || !kontroll.isLocked || spiller.aktiv !== 'våpen') return;
    if (t < s.nesteSkudd) return;
    let mag = s.magasiner[0];
    if (mag && mag.kuler <= 0) { s.magasiner.shift(); mag = s.magasiner[0]; }
    if (!mag) { hud.melding('TOMT FOR AMMO', 'Trykk R og løs en oppgave for å lade', 1.5); return; }
    mag.kuler--;
    s.nesteSkudd = t + 0.14;
    vapen.skyt();
    ray.setFromCamera({ x: 0, y: 0 }, kamera);
    const treff = ray.intersectObjects(s.zombier, true)[0];
    if (treff) {
      let o = treff.object;
      while (o.parent && !s.zombier.includes(o)) o = o.parent;
      if (s.zombier.includes(o)) { skad(o, SKADE * mag.skade); hud.treff(mag.skade > 1); }
      gnister.utløs(treff.point, 0x9cff6a);
    }
    if (mag.kuler <= 0) s.magasiner.shift();
  }

  // ---------- Kniv: 2 stikk i bølge 1, dobbelt så mange for hver bølge ----------
  function stikk() {
    if (s.over || panel.åpen || !kontroll.isLocked || t < s.nesteStikk) return;
    s.nesteStikk = t + 0.45;
    vapen.stikk();
    const dir = new THREE.Vector3();
    kamera.getWorldDirection(dir); dir.y = 0; dir.normalize();
    let best = null, bestD = KNIV_REKKEVIDDE;
    for (const z of s.zombier) {
      const dx = z.position.x - kamera.position.x, dz = z.position.z - kamera.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD && (dx * dir.x + dz * dir.z) / (d || 1) > 0.6) { best = z; bestD = d; }
    }
    if (best) {
      const stikkNødvendig = 2 ** s.bølge * (best.userData.boss ? 4 : 1);
      skad(best, best.userData.maxHp / stikkNødvendig + 0.001);
      hud.treff(false);
      gnister.utløs(best.position.clone().setY(1.2 * best.scale.y), 0x9cff6a);
    }
  }

  // ---------- Killstreaks ----------
  function eksplosjon(pos, radius, farge = 0xff7722) {
    const kule = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: farge, transparent: true, opacity: 0.8 }));
    kule.position.copy(pos);
    const l = new THREE.PointLight(farge, 40, radius * 3);
    l.position.copy(pos).setY(3);
    scene.add(kule, l);
    const start = t;
    effekter.push((now) => {
      const k = (now - start) / 0.6;
      kule.scale.setScalar(radius * Math.min(1, k * 1.5));
      kule.material.opacity = 0.8 * (1 - k);
      l.intensity = 40 * (1 - k);
      if (k >= 1) { scene.remove(kule, l); return true; }
    });
  }
  const effekter = [];
  function streak(type) {
    if (type === 'uav') {
      s.uavTil = t + 30;
      hud.melding('UAV-DRONE', 'Zombiene vises på kartet + gratis hint i 30 s', 2.5);
    } else if (type === 'rakett') {
      // Treff området med flest zombier
      let best = null, flest = -1;
      for (const z of s.zombier) {
        const n = s.zombier.filter((q) => q.position.distanceTo(z.position) < 8).length;
        if (n > flest) { flest = n; best = z.position.clone(); }
      }
      hud.melding('RAKETTANGREP', '', 2);
      if (best) {
        eksplosjon(best, 8);
        [...s.zombier].forEach((z) => z.position.distanceTo(best) < 8 && skad(z, z.userData.boss ? z.userData.maxHp * 0.4 : 9999));
      }
    } else if (type === 'jagerfly') {
      hud.melding('JAGERFLY', 'Angriper hele kartet', 2.5);
      [...s.zombier].forEach((z) => { eksplosjon(z.position.clone(), 3, 0xffaa33); skad(z, z.userData.boss ? z.userData.maxHp * 0.5 : 9999); });
    }
  }

  // ---------- Oppgaver = ammo ----------
  function lad() {
    if (s.over || panel.åpen) return;
    const oppgave = kilde.neste(bølgeTema(s.bølge || 1));
    kontroll.unlock();
    panel.vis(oppgave, {
      gratisHint: () => t < s.uavTil,
      vedSvar(riktig, brukteHint) {
        const xp = registrerSvar(profil, oppgave, riktig, brukteHint);
        lagreProfil(profil);
        s.xp += xp;
        if (riktig) {
          s.riktig++;
          const headshot = !brukteHint;
          const kuler = MAGASIN[oppgave.niva] || 10;
          s.magasiner.push({ kuler, skade: headshot ? 2 : 1 });
          s.rekke++;
          const st = STREAKS[s.rekke];
          if (s.rekke >= 7) s.rekke = 0;
          return { tekst: `+${kuler} kuler${headshot ? ' · HEADSHOT ×2 skade' : ''} · +${xp} XP`, streak: st };
        }
        s.feil++;
        s.rekke = 0;
        s.feilListe.push(oppgave);
        return { tekst: 'Ingen ammo. Les løsningen.' };
      },
      vedLukk(st, nyOppgave) {
        if (st) streak(st);
        if (nyOppgave) lad();
        else if (!s.over) kontroll.lock();
      },
    });
  }

  // ---------- Input ----------
  // Bevegelse, hopp, sprint, kne og våpenbytte (1/2/Q) håndteres av spiller.js
  const pause = lagPause(motor, spiller, { panel, vis: (på) => hud.pause(på), erOver: () => s.over });
  motor.lytt(window, 'keydown', (e) => {
    if (pause.på || e.repeat) return;
    if (panel.åpen) { panel.tast(e); return; }
    if (e.code === 'KeyR') lad();
    if (e.code === 'KeyF' || e.code === 'KeyV') stikk();
    if (e.code === 'KeyE' && !spiller.plukkOpp()) { const k = nærmesteKasse(); if (k) åpneKasse(k); }
  });
  motor.lytt(window, 'mousedown', (e) => {
    if (e.button === 2) return stikk();
    if (e.button !== 0) return;
    if (spiller.aktiv === 'kniv') return stikk();
    s.holderAvtrekker = true; skyt();
  });
  motor.lytt(window, 'mouseup', (e) => { if (e.button === 0) s.holderAvtrekker = false; });
  hud.pauseKnapp(() => pause.sett(false), slutt);

  // ---------- Løkke ----------
  motor.start((dt) => {
    if (pause.på || s.over) return;
    t += dt;
    // Man står stille mens man løser en oppgave (man «lader»)
    spiller.oppdater(dt, t, !panel.åpen);
    if (!panel.åpen && spiller.låst && s.holderAvtrekker && spiller.aktiv === 'våpen') skyt();

    // Ammokasser dukker opp tilfeldig (maks 2 om gangen)
    if (t >= s.nesteKasse) {
      if (s.kasser.length < 2) nyKasse();
      s.nesteKasse = t + 25 + Math.random() * 20;
    }
    s.kasser.forEach((k, i) => { k.rotation.y = t * 1.2 + i; k.children[0].position.y = 0.35 + Math.sin(t * 3 + i) * 0.08; });
    hud.kasseTips(!panel.åpen && !!nærmesteKasse(), !panel.åpen && spiller.nærKastet());

    // Bølger og spawning
    if (s.bølge === 0) nyBølge();
    if (s.igjenÅSpawne > 0 && t >= s.nesteSpawn) {
      spawn(); s.igjenÅSpawne--;
      s.nesteSpawn = t + Math.max(2, 9 - s.bølge * 0.5);
    }
    if (s.igjenÅSpawne === 0 && s.zombier.length === 0 && !s.pauseTil) {
      s.pauseTil = t + 6;
      hud.melding(`BØLGE ${s.bølge} RYDDET`, 'Neste bølge kommer straks. Lad nå!', 3);
    }
    if (s.pauseTil && t >= s.pauseTil) { s.pauseTil = 0; nyBølge(); }

    // Zombier går mot spilleren – også mens du regner. De når deg ikke hvis du står høyere enn 1,6 m.
    const sp = spiller.pos;
    for (const z of s.zombier) {
      const dx = sp.x - z.position.x, dz = sp.z - z.position.z;
      const d = Math.hypot(dx, dz);
      const fart = s.fart * (z.userData.boss ? 0.8 : 1);
      if (d > 1.1 || sp.y > 1.6) {
        if (d > 0.9) {
          z.position.x += (dx / d) * fart * dt;
          z.position.z += (dz / d) * fart * dt;
        }
        kollider(z.position, 0.35 * z.scale.x, kart.hindringer);
      } else {
        s.hp -= (z.userData.boss ? 30 : 12) * dt;
        hud.skadet();
      }
      z.rotation.y = Math.atan2(dx, dz);
      animerZombie(z, t, dt);
    }
    for (let i = s.døende.length - 1; i >= 0; i--) if (animerDød(s.døende[i], dt)) { scene.remove(s.døende[i]); s.døende.splice(i, 1); }
    gnister.oppdater(dt);
    // Zombier skyver hverandre litt fra hverandre
    for (let i = 0; i < s.zombier.length; i++) for (let j = i + 1; j < s.zombier.length; j++) {
      const a = s.zombier[i].position, b = s.zombier[j].position;
      const ddx = a.x - b.x, ddz = a.z - b.z, d = Math.hypot(ddx, ddz);
      if (d < 0.8 && d > 0.001) { const k = (0.8 - d) / 2 / d; a.x += ddx * k; a.z += ddz * k; b.x -= ddx * k; b.z -= ddz * k; }
    }

    if (s.hp <= 0) return slutt();

    for (let i = effekter.length - 1; i >= 0; i--) if (effekter[i](t)) effekter.splice(i, 1);
    kart.oppdater(t);
    hud.oppdater(s, t, kamera, bølgeTema(s.bølge));
    panel.oppdater(dt);
  });
  spiller.lås();

  // ---------- Slutt ----------
  function slutt() {
    if (s.over) return;
    s.over = true;
    if (!formler) profil.beste = Math.max(profil.beste || 0, s.bølge); // rekorden gjelder vanlige oppgaver
    lagreProfil(profil);
    spiller.lås_opp();
    panel.lukk();
    hud.pause(false);
    hud.slutt(s, () => { motor.rydd(); vedSlutt(); });
  }
}

// ---------- HUD ----------
function lagHud(rot, formler) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="sikte"></div>
    <div class="hud-topp"><div class="bolge"></div><div class="tema"></div>${modusMerke(false, formler)}</div>
    <div class="hud-hp"><div class="hp-tekst">HELSE</div><div class="hp-bar"><div class="hp-fyll"></div></div></div>
    <div class="hud-ammo"><div class="ammo-tall">0</div><div class="ammo-mag"></div><div class="ammo-tips">R = løs oppgave for ammo</div></div>
    <div class="hud-rekke"></div>
    <canvas class="minikart" width="170" height="170"></canvas>
    <div class="melding"><div class="m1"></div><div class="m2"></div></div>
    <div class="treffmerke"></div>
    <div class="kassetips skjult">E = åpne ammokasse (lett oppgave, +10 skudd)</div>
    <div class="drapbonus">+1</div>
    <div class="skadeblink"></div>
    <div class="pause skjult"><h2>PAUSE</h2><button class="knapp fortsett">Fortsett</button><button class="knapp sekundar avslutt">Avslutt runden</button>
      <p class="kontroller">WASD gå · 2×W sprint · Shift kne · Mellomrom hopp · E ammokasse · Mus sikt · Klikk skyt · 1 våpen · 2 kniv · Q kast · F/høyreklikk kniv · R lad (løs oppgave) · 1–4 svar · H hint · P pause</p></div>
    <div class="sluttskjerm skjult"></div>`;
  rot.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const ctx = $('.minikart').getContext('2d');
  let meldingTil = 0;
  return {
    melding(a, b, sek) { $('.m1').textContent = a; $('.m2').textContent = b; $('.melding').classList.add('vis'); meldingTil = performance.now() + sek * 1000; },
    treff(hs) { const m = $('.treffmerke'); m.className = 'treffmerke vis' + (hs ? ' hs' : ''); setTimeout(() => (m.className = 'treffmerke'), 120); },
    skadet() { $('.skadeblink').classList.add('vis'); clearTimeout(this._s); this._s = setTimeout(() => $('.skadeblink').classList.remove('vis'), 150); },
    kasseTips(kasse, våpen) {
      $('.kassetips').classList.toggle('skjult', !kasse && !våpen);
      $('.kassetips').textContent = våpen ? 'E = plukk opp våpenet' : 'E = åpne ammokasse (lett oppgave, +10 skudd)';
    },
    drapBonus() { const d = $('.drapbonus'); d.classList.remove('vis'); void d.offsetWidth; d.classList.add('vis'); },
    pause(på) { $('.pause').classList.toggle('skjult', !på); },
    pauseKnapp(fortsett, avslutt) { $('.fortsett').onclick = fortsett; $('.avslutt').onclick = avslutt; },
    oppdater(s, t, kamera, tema) {
      if (performance.now() > meldingTil) $('.melding').classList.remove('vis');
      $('.bolge').textContent = `BØLGE ${s.bølge}`;
      $('.tema').textContent = tema ? temaNavn(tema) : 'Boss – alle temaer';
      $('.hp-fyll').style.width = Math.max(0, s.hp) + '%';
      const mag = s.magasiner[0];
      $('.ammo-tall').textContent = mag ? mag.kuler : 0;
      $('.ammo-tall').classList.toggle('hs', !!mag && mag.skade > 1);
      $('.ammo-mag').textContent = `${Math.max(0, s.magasiner.length - 1)} magasiner i reserve`;
      const neste = [3, 5, 7].find((n) => n > s.rekke);
      $('.hud-rekke').innerHTML = `RIKTIG PÅ RAD: <b>${s.rekke}</b><br><span>Neste: ${neste === 3 ? 'UAV (3)' : neste === 5 ? 'Rakettangrep (5)' : 'Jagerfly (7)'}</span>` + (t < s.uavTil ? `<br><span class="uav">UAV aktiv ${Math.ceil(s.uavTil - t)} s</span>` : '');
      tegnMinikart(ctx, s, t, kamera);
    },
    slutt(s, ferdig) {
      const sl = $('.sluttskjerm');
      sl.classList.remove('skjult');
      const treff = s.riktig + s.feil ? Math.round((100 * s.riktig) / (s.riktig + s.feil)) : 0;
      sl.innerHTML = `<h2>DU FALT PÅ BØLGE ${s.bølge}</h2>
        <div class="stat-rad"><div><b>${s.drap}</b>drap</div><div><b>${s.riktig}/${s.riktig + s.feil}</b>riktige (${treff} %)</div><div><b>+${s.xp}</b>XP</div></div>
        ${s.feilListe.length ? '<h3>Oppgaver du bommet på</h3>' + s.feilListe.map((o) => `<div class="feilkort"><div class="kilde">${o.kilde}</div><div class="spm">${o.sporsmal}</div><div class="svar">Svar: ${o.riktig}</div><div class="losning">${o.losning}</div></div>`).join('') : '<p>Ingen feil denne runden!</p>'}
        <button class="knapp tilbake">Tilbake til menyen</button>`;
      sl.querySelector('.tilbake').onclick = ferdig;
    },
  };
}

function tegnMinikart(ctx, s, t, kamera) {
  const W = 170, k = W / (KART_STR * 2);
  const tilX = (x) => (x + KART_STR) * k, tilY = (z) => (z + KART_STR) * k;
  ctx.clearRect(0, 0, W, W);
  ctx.fillStyle = 'rgba(10,14,12,0.75)';
  ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = '#2f6b5a';
  ctx.strokeRect(1, 1, W - 2, W - 2);
  ctx.fillStyle = '#33ffcc';
  ctx.beginPath(); ctx.arc(tilX(0), tilY(0), 4, 0, 7); ctx.fill();
  if (t < s.uavTil) {
    ctx.fillStyle = '#ff3b30';
    for (const z of s.zombier) { ctx.beginPath(); ctx.arc(tilX(z.position.x), tilY(z.position.z), z.userData.boss ? 5 : 3, 0, 7); ctx.fill(); }
  }
  ctx.fillStyle = '#ffcc33';
  for (const k of s.kasser) ctx.fillRect(tilX(k.position.x) - 3, tilY(k.position.z) - 3, 6, 6);
  const p = kamera.position, dir = new THREE.Vector3();
  kamera.getWorldDirection(dir);
  const a = Math.atan2(dir.z, dir.x);
  ctx.save(); ctx.translate(tilX(p.x), tilY(p.z)); ctx.rotate(a);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, 4); ctx.lineTo(-4, -4); ctx.fill();
  ctx.restore();
}
