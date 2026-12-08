import * as THREE from 'three';

// Prosedyrale teksturer tegnet på canvas – ingen bildefiler trengs.
const cache = {};
const rnd = (a, b) => a + Math.random() * (b - a);

function støy(ctx, s, mengde, alfa) {
  mengde *= (s / 256) ** 2; // samme tetthet uansett oppløsning
  for (let i = 0; i < mengde; i++) {
    const v = Math.floor(rnd(0, 255));
    ctx.fillStyle = `rgba(${v},${v},${v},${alfa})`;
    ctx.fillRect(rnd(0, s), rnd(0, s), rnd(1, 3), rnd(1, 3));
  }
}
function flekker(ctx, s, n, farge) {
  for (let i = 0; i < n; i++) {
    const x = rnd(0, s), y = rnd(0, s), r = rnd(10, 60);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, farge); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
function sprekker(ctx, s, n) {
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  for (let i = 0; i < n; i++) {
    ctx.lineWidth = rnd(0.5, 1.5);
    let x = rnd(0, s), y = rnd(0, s);
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 8; j++) { x += rnd(-14, 14); y += rnd(-14, 14); ctx.lineTo(x, y); }
    ctx.stroke();
  }
}

const tegnere = {
  betong(ctx, s) {
    ctx.fillStyle = '#4a4d52'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 9000, 0.08); flekker(ctx, s, 14, 'rgba(20,18,15,0.35)'); flekker(ctx, s, 6, 'rgba(90,70,40,0.15)');
    sprekker(ctx, s, 5);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, s, s); // fuger
  },
  vegg(ctx, s) {
    ctx.fillStyle = '#3d4045'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 6000, 0.07);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    for (let y = 0; y < s; y += s / 8) for (let x = (y / (s / 8)) % 2 ? -s / 8 : 0; x < s; x += s / 4) ctx.strokeRect(x, y, s / 4, s / 8);
    flekker(ctx, s, 8, 'rgba(10,10,10,0.4)');
    // gul/svart varselstripe nederst
    for (let x = -40; x < s + 40; x += 40) {
      ctx.fillStyle = '#a8851a'; ctx.beginPath();
      ctx.moveTo(x, s); ctx.lineTo(x + 20, s); ctx.lineTo(x + 40, s - 28); ctx.lineTo(x + 20, s - 28); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, s - 28, s, 28);
  },
  metall(ctx, s) {
    ctx.fillStyle = '#50565c'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 5000, 0.06);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, s - 8, s - 8);
    ctx.fillStyle = 'rgba(20,20,20,0.7)';
    [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); });
    flekker(ctx, s, 6, 'rgba(110,60,20,0.35)'); // rust
  },
  kasse(ctx, s) {
    ctx.fillStyle = '#6b4f2e'; ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += s / 6) {
      ctx.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.2)})`; ctx.fillRect(0, y, s, s / 6);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
    }
    støy(ctx, s, 4000, 0.08);
    ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, s - 14, s - 14);
    ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(s - 10, s - 10); ctx.stroke();
  },
  ammo(ctx, s) {
    ctx.fillStyle = '#2f3b2a'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 3000, 0.08);
    ctx.fillStyle = '#ffcc33'; ctx.font = `bold ${s / 4}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('AMMO', s / 2, s / 2 + s / 12);
    ctx.strokeStyle = '#ffcc33'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, s - 20, s - 20);
  },
  // ---------- Vietnam-kartet (Zombies) ----------
  gress(ctx, s) {
    ctx.fillStyle = '#4d6b2a'; ctx.fillRect(0, 0, s, s);
    flekker(ctx, s, 20, 'rgba(90,120,40,0.35)'); flekker(ctx, s, 14, 'rgba(60,45,20,0.3)');
    for (let i = 0; i < 2600 * (s / 256) ** 2; i++) { ctx.strokeStyle = `rgba(${rnd(40, 120)},${rnd(90, 150)},${rnd(20, 50)},0.6)`; ctx.lineWidth = 1; const x = rnd(0, s), y = rnd(0, s); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rnd(-2, 2), y - rnd(3, 7)); ctx.stroke(); }
  },
  gjørme(ctx, s) {
    ctx.fillStyle = '#5a4630'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 7000, 0.08); flekker(ctx, s, 18, 'rgba(40,30,18,0.45)'); flekker(ctx, s, 10, 'rgba(110,90,60,0.25)');
  },
  halm(ctx, s) {
    ctx.fillStyle = '#8a7444'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800 * (s / 256) ** 2; i++) { ctx.strokeStyle = `rgba(${rnd(90, 190)},${rnd(80, 150)},${rnd(30, 70)},0.7)`; ctx.lineWidth = rnd(0.5, 2); const x = rnd(0, s), y = rnd(0, s); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rnd(-3, 3), y + rnd(10, 30)); ctx.stroke(); }
    for (let y = 0; y < s; y += 32) { ctx.fillStyle = 'rgba(30,20,5,0.35)'; ctx.fillRect(0, y, s, 4); }
  },
  bambus(ctx, s) {
    ctx.fillStyle = '#9c8a52'; ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 16) {
      ctx.fillStyle = `rgb(${rnd(140, 175)},${rnd(125, 150)},${rnd(70, 90)})`; ctx.fillRect(x + 1, 0, 14, s);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, 0, 2, s);
      for (let y = rnd(0, 30); y < s; y += rnd(40, 70)) { ctx.fillStyle = 'rgba(60,45,20,0.6)'; ctx.fillRect(x + 1, y, 14, 3); }
    }
  },
  planker(ctx, s) {
    ctx.fillStyle = '#6a5a44'; ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) {
      ctx.fillStyle = `rgba(${rnd(80, 120)},${rnd(65, 95)},${rnd(45, 65)},1)`; ctx.fillRect(0, y, s, 30);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, y + 30, s, 2);
      for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(30,20,10,0.25)'; ctx.fillRect(rnd(0, s), y + rnd(0, 30), rnd(10, 60), 1); }
    }
    flekker(ctx, s, 6, 'rgba(20,20,10,0.35)');
  },
  rust(ctx, s) {
    ctx.fillStyle = '#6e4a2e'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 8000, 0.1); flekker(ctx, s, 16, 'rgba(140,70,25,0.5)'); flekker(ctx, s, 10, 'rgba(60,60,55,0.5)'); flekker(ctx, s, 8, 'rgba(25,15,8,0.45)');
  },
  korrugert(ctx, s) {
    for (let x = 0; x < s; x += 8) { const v = x % 16 ? 95 : 70; ctx.fillStyle = `rgb(${v},${v + 6},${v + 4})`; ctx.fillRect(x, 0, 8, s); }
    flekker(ctx, s, 14, 'rgba(130,70,25,0.45)'); støy(ctx, s, 4000, 0.07);
  },
  oliven(ctx, s) {
    ctx.fillStyle = '#4f5634'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 6000, 0.07); flekker(ctx, s, 10, 'rgba(30,30,15,0.35)');
    ctx.fillStyle = '#e8e2d0'; ctx.font = `bold ${s / 7}px sans-serif`; ctx.textAlign = 'center'; ctx.globalAlpha = 0.55;
    ctx.fillText('A-27', s / 2, s / 2); ctx.globalAlpha = 1;
  },
  sandsekk(ctx, s) {
    ctx.fillStyle = '#8b7d58'; ctx.fillRect(0, 0, s, s);
    støy(ctx, s, 9000, 0.09);
    ctx.strokeStyle = 'rgba(60,50,30,0.35)'; for (let i = 0; i < s; i += 4) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke(); }
    flekker(ctx, s, 8, 'rgba(50,40,25,0.4)');
  },
  vann(ctx, s) {
    ctx.fillStyle = '#4b5a3c'; ctx.fillRect(0, 0, s, s);
    flekker(ctx, s, 26, 'rgba(120,150,120,0.25)'); flekker(ctx, s, 12, 'rgba(30,40,25,0.4)');
  },
};

export function tekstur(navn, gjentaX = 1, gjentaY = gjentaX) {
  const nøkkel = `${navn}-${gjentaX}-${gjentaY}`;
  if (cache[nøkkel]) return cache[nøkkel];
  let base = cache[navn];
  if (!base) {
    const c = document.createElement('canvas');
    c.width = c.height = 512; // høyere oppløsning = skarpere på nært hold
    tegnere[navn](c.getContext('2d'), 512);
    base = cache[navn] = c;
  }
  const t = new THREE.CanvasTexture(base);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(gjentaX, gjentaY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return (cache[nøkkel] = t);
}
