import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

// Dag og natt: 5 minutter dag og 5 minutter natt.
// Dag: fysisk himmel (lysspredning i lufta) med sol som står opp, går over himmelen og går ned,
// varmt lys og lange skygger morgen og kveld, drivende skyer. Himmelen gir også refleksjoner (miljøkart).
// Natt: måne, stjerner, blått svakt lys og lommelykt.
export const DAG = 300, NATT = 300, OVERGANG = 12;
const SYKLUS = DAG + NATT;
const SOL_MAKS = 62; // grader over horisonten midt på dagen
const NATT_HIMMEL = new THREE.Color(0x060a14), NATT_TÅKE = new THREE.Color(0x0a111c);
const DAG_TÅKE = new THREE.Color(0xb7c6c4), KVELD_TÅKE = new THREE.Color(0xc99a74);
const SOL_HVIT = new THREE.Color(0xfff4e2), SOL_ORANSJE = new THREE.Color(0xff9a4a), MÅNE = new THREE.Color(0x9fb6ff);

// Sky-shaderen gir veldig sterkt lys; demp den (lysstyrke) så himmel og refleksjoner ikke blir hvite
function lagHimmel(lysstyrke) {
  const h = new Sky();
  h.material.uniforms.lysstyrke = { value: lysstyrke };
  h.material.fragmentShader = 'uniform float lysstyrke;\n' + h.material.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb *= lysstyrke;\n#include <tonemapping_fragment>');
  return h;
}

export function lagDøgn(scene, kamera, renderer, { start = 40 } = {}) {
  const dagHimmel = lagHimmel(0.2);
  dagHimmel.scale.setScalar(1000);
  const u = dagHimmel.material.uniforms;
  u.turbidity.value = 6; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.82;
  u.cloudCoverage.value = 0.45; u.cloudDensity.value = 0.5; u.cloudSpeed.value = 0.00006;
  scene.add(dagHimmel);
  scene.background = new THREE.Color();
  scene.fog = new THREE.FogExp2(0xffffff, 0.01);

  // Miljøkart fra himmelen (gir naturlige refleksjoner på våpen og vann). Lages på nytt når sola har flyttet seg.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const himmelScene = new THREE.Scene();
  const envHimmel = lagHimmel(0.2);
  envHimmel.scale.setScalar(1000);
  envHimmel.material.uniforms.showSunDisc.value = 0;
  himmelScene.add(envHimmel);
  let envMål = null, sistEnvVinkel = -99;
  function lagMiljø(solPos) {
    const e = envHimmel.material.uniforms;
    e.sunPosition.value.copy(solPos);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) e[k].value = u[k].value;
    e.cloudCoverage.value = 0;
    const nytt = pmrem.fromScene(himmelScene, 0, 1, 2000);
    scene.environment = nytt.texture;
    if (envMål) envMål.dispose();
    envMål = nytt;
  }

  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a4028, 0.6);
  scene.add(hemi);

  // Ett retningslys som er sol om dagen og måne om natta. Skyggekameraet følger spilleren.
  const lys = new THREE.DirectionalLight(0xffffff, 3);
  lys.castShadow = true;
  lys.shadow.mapSize.set(2048, 2048);
  Object.assign(lys.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
  lys.shadow.bias = -0.0005;
  lys.shadow.normalBias = 0.04;
  lys.shadow.radius = 3; // myke skyggekanter
  scene.add(lys, lys.target);

  const måne = new THREE.Mesh(new THREE.SphereGeometry(4.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false }));
  scene.add(måne);

  // Stjerner
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = Math.random() * 0.45 * Math.PI;
    pos.set([Math.cos(a) * Math.cos(v) * 200, Math.sin(v) * 200 + 10, Math.sin(a) * Math.cos(v) * 200], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stjerner = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false, transparent: true, fog: false }));
  scene.add(stjerner);

  // Lommelykt på kameraet (bare om natta)
  const lykt = new THREE.SpotLight(0xfff2dd, 0, 40, 0.5, 0.5, 1.2);
  kamera.add(lykt);
  lykt.target.position.set(0, 0, -1);
  kamera.add(lykt.target);

  let tid = start;
  const retning = new THREE.Vector3();

  // 0 = full dag, 1 = full natt (kort overgang rundt solnedgang og soloppgang)
  function mørke(tt) {
    const x = tt % SYKLUS;
    if (x < DAG - OVERGANG) return 0;
    if (x < DAG) return (x - (DAG - OVERGANG)) / OVERGANG;
    if (x < SYKLUS - OVERGANG) return 1;
    return 1 - (x - (SYKLUS - OVERGANG)) / OVERGANG;
  }
  // Retning til sola (dag) eller månen (natt). a = 0 → 1 gjennom perioden. Står opp i øst, går ned i vest.
  function bue(a, maks) {
    const høyde = THREE.MathUtils.degToRad(-3 + (maks + 3) * Math.sin(Math.PI * a));
    const asimut = Math.PI * (0.1 + 0.8 * a);
    return retning.set(Math.cos(asimut) * Math.cos(høyde), Math.sin(høyde), 0.35 * Math.cos(høyde)).normalize();
  }

  return {
    get tid() { return tid; },
    set tid(v) { tid = v; sistEnvVinkel = -99; },
    get erNatt() { return mørke(tid) > 0.5; },
    get mørke() { return mørke(tid); },
    // Sekunder til neste skifte, og om det er dag nå
    status() {
      const x = tid % SYKLUS;
      return x < DAG ? { natt: false, igjen: DAG - x } : { natt: true, igjen: SYKLUS - x };
    },
    oppdater(dt, senter) {
      tid += dt;
      const m = mørke(tid);
      const x = tid % SYKLUS;
      const natt = m >= 0.5;
      // Rundt overgangen står sola/månen ved horisonten
      const a = natt ? THREE.MathUtils.clamp((x - DAG) / NATT, 0, 1) : x >= DAG ? 1 : THREE.MathUtils.clamp(x / DAG, 0, 1);
      bue(a, natt ? 50 : SOL_MAKS);
      const høyde = Math.max(0, retning.y); // 0 i horisonten, 1 rett opp
      lys.position.copy(senter).addScaledVector(retning, 150);
      lys.target.position.copy(senter);
      u.time.value = tid;

      if (!natt) {
        // Lavt sollys er varmt og svakt, høyt sollys er hvitt og sterkt
        const lav = 1 - THREE.MathUtils.smoothstep(høyde, 0.05, 0.45);
        lys.color.copy(SOL_HVIT).lerp(SOL_ORANSJE, lav);
        lys.intensity = 2.6 * THREE.MathUtils.smoothstep(høyde, -0.02, 0.25) * (1 - m) + 0.05;
        u.sunPosition.value.copy(retning);
        u.rayleigh.value = 1.4 + lav * 1.6;
        dagHimmel.visible = true;
        scene.fog.color.copy(DAG_TÅKE).lerp(KVELD_TÅKE, lav * 0.8).lerp(NATT_TÅKE, m);
        scene.fog.density = 0.006 + 0.006 * lav + 0.014 * m;
        hemi.intensity = 0.25 + 0.35 * høyde;
        hemi.color.set(0xcfe3ff).lerp(SOL_ORANSJE, lav * 0.3);
        scene.environmentIntensity = (0.2 + 0.25 * THREE.MathUtils.smoothstep(høyde, 0, 0.3)) * (1 - m);
        const v = Math.asin(retning.y);
        if (Math.abs(v - sistEnvVinkel) > 0.035) { lagMiljø(retning); sistEnvVinkel = v; }
      } else {
        lys.color.copy(MÅNE);
        lys.intensity = 0.55 * THREE.MathUtils.smoothstep(høyde, 0, 0.2) * (2 * m - 1) + 0.05;
        dagHimmel.visible = false;
        scene.background.copy(NATT_HIMMEL);
        scene.fog.color.copy(NATT_TÅKE);
        scene.fog.density = 0.022;
        hemi.intensity = 0.35;
        hemi.color.set(0x3a4a7a);
        scene.environmentIntensity = 0.08;
      }
      måne.visible = natt;
      måne.position.copy(kamera.position).addScaledVector(retning, 190);
      dagHimmel.position.copy(kamera.position);
      stjerner.position.copy(kamera.position);
      stjerner.visible = m > 0.25;
      stjerner.material.opacity = THREE.MathUtils.clamp(m * 1.4 - 0.3, 0, 1);
      lykt.intensity = 60 * THREE.MathUtils.clamp(m * 1.5 - 0.3, 0, 1);
    },
    rydd() { pmrem.dispose(); if (envMål) envMål.dispose(); },
  };
}
