import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Felles 3D-oppsett for alle moduser: renderer, kamera, glød, størrelse, løkke og opprydding.
export function lagMotor(rot, { eksponering = 1.35, glød = [0.6, 0.5, 0.85], fov = 75 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = eksponering;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  rot.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.05, 250);
  scene.add(kamera);

  // Kantutjevning (MSAA) må ligge på composerens render target – renderer-ens antialias virker ikke med etterbehandling
  const mål = new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, mål);
  composer.addPass(new RenderPass(scene, kamera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), ...glød));
  composer.addPass(new OutputPass());

  const størrelse = () => {
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    kamera.aspect = innerWidth / innerHeight;
    kamera.updateProjectionMatrix();
  };
  addEventListener('resize', størrelse);
  const ingenMeny = (e) => e.preventDefault();
  addEventListener('contextmenu', ingenMeny);

  const klokke = new THREE.Clock();
  const opprydding = [];
  let raf = null;
  return {
    renderer, scene, kamera, composer,
    // oppdater(dt) kalles hver frame; dt er maks 0,05 s
    start(oppdater) {
      const løkke = () => {
        raf = requestAnimationFrame(løkke);
        oppdater(Math.min(klokke.getDelta(), 0.05));
        composer.render();
      };
      løkke();
    },
    nullstillKlokke: () => klokke.getDelta(),
    // Registrer lyttere som skal fjernes når modusen avsluttes
    lytt(mål, type, fn) { mål.addEventListener(type, fn); opprydding.push(() => mål.removeEventListener(type, fn)); },
    vedRydd(fn) { opprydding.push(fn); },
    rydd() {
      cancelAnimationFrame(raf);
      removeEventListener('resize', størrelse);
      removeEventListener('contextmenu', ingenMeny);
      opprydding.forEach((f) => f());
      composer.dispose();
      renderer.dispose();
      rot.innerHTML = '';
    },
  };
}
