import * as THREE from 'three';

// Dag og natt: 10 minutter dag (sol) og 10 minutter natt (måne), med 20 s overgang.
// Sola og månen går over himmelen. Om natta er det mørkt, og lommelykta tennes.
export const DAG = 600, NATT = 600, OVERGANG = 20;
const SYKLUS = DAG + NATT;

const FARGER = {
  dag: { himmel: new THREE.Color(0x9cc3d8), tåke: new THREE.Color(0xa9bfa8), lys: new THREE.Color(0xfff1d6), omgivelse: 1.0, hoved: 2.6, tåkeTetthet: 0.011 },
  natt: { himmel: new THREE.Color(0x070b16), tåke: new THREE.Color(0x0a111c), lys: new THREE.Color(0x9fb6ff), omgivelse: 0.4, hoved: 0.6, tåkeTetthet: 0.022 },
};

export function lagDøgn(scene, kamera, { start = 30 } = {}) {
  scene.background = new THREE.Color();
  scene.fog = new THREE.FogExp2(0xffffff, 0.01);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x3a3422, 1);
  scene.add(hemi);

  // Ett retningslys som er sol om dagen og måne om natta. Skyggekameraet følger spilleren.
  const lys = new THREE.DirectionalLight(0xffffff, 2);
  lys.castShadow = true;
  lys.shadow.mapSize.set(2048, 2048);
  Object.assign(lys.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  lys.shadow.bias = -0.0006;
  lys.shadow.normalBias = 0.03;
  scene.add(lys, lys.target);

  const sol = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff2b0, fog: false }));
  const måne = new THREE.Mesh(new THREE.SphereGeometry(4.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false }));
  scene.add(sol, måne);

  // Stjerner
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.random() * 0.45 * Math.PI;
    pos.set([Math.cos(u) * Math.cos(v) * 200, Math.sin(v) * 200 + 10, Math.sin(u) * Math.cos(v) * 200], i * 3);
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
  const himmel = new THREE.Color(), tåke = new THREE.Color(), farge = new THREE.Color();
  const retning = new THREE.Vector3();

  // 0 = full dag, 1 = full natt
  function mørke(tt) {
    const x = tt % SYKLUS;
    if (x < DAG - OVERGANG) return 0;
    if (x < DAG) return (x - (DAG - OVERGANG)) / OVERGANG;
    if (x < SYKLUS - OVERGANG) return 1;
    return 1 - (x - (SYKLUS - OVERGANG)) / OVERGANG;
  }

  return {
    get tid() { return tid; },
    set tid(v) { tid = v; },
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
      const D = FARGER.dag, N = FARGER.natt;
      himmel.copy(D.himmel).lerp(N.himmel, m);
      tåke.copy(D.tåke).lerp(N.tåke, m);
      scene.background.copy(himmel);
      scene.fog.color.copy(tåke);
      scene.fog.density = THREE.MathUtils.lerp(D.tåkeTetthet, N.tåkeTetthet, m);
      hemi.intensity = THREE.MathUtils.lerp(D.omgivelse, N.omgivelse, m);
      hemi.color.copy(farge.set(0xcfe3ff).lerp(new THREE.Color(0x3a4a7a), m));

      // Sola går i en bue over himmelen gjennom dagen, månen gjennom natta
      const x = tid % SYKLUS;
      const dagAndel = THREE.MathUtils.clamp(x / DAG, 0, 1), nattAndel = THREE.MathUtils.clamp((x - DAG) / NATT, 0, 1);
      const bue = (a) => retning.set(Math.cos(Math.PI * (0.15 + 0.7 * a)), Math.sin(Math.PI * (0.15 + 0.7 * a)), 0.35).normalize();
      bue(m < 0.5 ? dagAndel : nattAndel);
      lys.position.copy(senter).addScaledVector(retning, 120);
      lys.target.position.copy(senter);
      lys.color.copy(D.lys).lerp(N.lys, m);
      // Svakt under overgangen, så skiftet ikke blinker
      const styrke = m < 0.5 ? D.hoved * (1 - 2 * m) : N.hoved * (2 * m - 1);
      lys.intensity = Math.max(0.05, styrke);

      sol.visible = m < 0.5;
      måne.visible = m >= 0.5;
      (m < 0.5 ? sol : måne).position.copy(kamera.position).addScaledVector(retning, 190);
      stjerner.position.copy(kamera.position);
      stjerner.material.opacity = THREE.MathUtils.clamp(m * 1.4 - 0.3, 0, 1);
      stjerner.visible = m > 0.25;
      lykt.intensity = 60 * THREE.MathUtils.clamp(m * 1.5 - 0.3, 0, 1);
    },
  };
}
