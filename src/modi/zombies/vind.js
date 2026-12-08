// Vind: trær, busker og ris svaier, og vannet får små bølger. Alt skjer i grafikkortet (vertex shader),
// så det koster nesten ingenting. vind.tid.value oppdateres hver frame.
export const vind = { tid: { value: 0 }, styrke: { value: 1 } };

// Svai: punkter høyere enn bunn flyttes sidelengs, mer jo høyere de er (i forhold til ref).
// Fasen tas fra hvor instansen står, så ikke alle trær beveger seg i takt.
export function leggTilSvai(materiale, { styrke = 0.3, ref = 8, bunn = 0, flagre = 0 } = {}) {
  materiale.onBeforeCompile = (shader) => {
    shader.uniforms.uVindTid = vind.tid;
    shader.uniforms.uVindStyrke = vind.styrke;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uVindTid;\nuniform float uVindStyrke;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec2 sted = vec2(0.0);
          #ifdef USE_INSTANCING
            sted = instanceMatrix[3].xz;
          #endif
          float fase = sted.x * 0.21 + sted.y * 0.17;
          float h = max(transformed.y - ${bunn.toFixed(2)}, 0.0) / ${ref.toFixed(2)};
          float kast = 0.65 + 0.35 * sin(uVindTid * 0.35 + fase * 0.1); // vindkast
          float s = ${styrke.toFixed(3)} * h * h * kast * uVindStyrke;
          transformed.x += (sin(uVindTid * 1.3 + fase) + 0.5) * s;
          transformed.z += cos(uVindTid * 1.05 + fase * 1.3) * s * 0.5;
          transformed.y += sin(uVindTid * 4.0 + transformed.x * 3.0 + fase) * ${flagre.toFixed(3)} * h;
        }`);
  };
  materiale.customProgramCacheKey = () => `svai-${styrke}-${ref}-${bunn}-${flagre}`;
}

// Bølger på vannflater (PlaneGeometry med nok ruter, lagt ned: lokal z = opp)
export function leggTilBølger(materiale, høyde = 0.035) {
  materiale.onBeforeCompile = (shader) => {
    shader.uniforms.uVindTid = vind.tid;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uVindTid;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec4 v = modelMatrix * vec4(transformed, 1.0);
          transformed.z += (sin(v.x * 0.9 + uVindTid * 1.6) + sin(v.z * 1.3 - uVindTid * 1.2) * 0.7 + sin((v.x + v.z) * 2.7 + uVindTid * 2.4) * 0.3) * ${høyde.toFixed(3)};
        }`);
  };
  materiale.customProgramCacheKey = () => `bølger-${høyde}`;
}
