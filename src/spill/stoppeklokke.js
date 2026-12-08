// Stoppeklokke som kan pauses. tid() gir millisekunder.
export function lagStoppeklokke() {
  let start = performance.now(), pauseStart = 0, pauset = 0;
  return {
    tid: () => (pauseStart || performance.now()) - start - pauset,
    stopp() { if (!pauseStart) pauseStart = performance.now(); },
    fortsett() { if (pauseStart) { pauset += performance.now() - pauseStart; pauseStart = 0; } },
    trekkFra(ms) { start += ms; }, // negativ ms legger til tid (bom-straff i Blink og Parkour)
  };
}

export const formaterTid = (ms) => {
  const sek = Math.max(0, ms) / 1000;
  return `${Math.floor(sek / 60)}:${(sek % 60).toFixed(1).padStart(4, '0')}`;
};
