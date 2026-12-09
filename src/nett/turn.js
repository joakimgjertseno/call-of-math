// Egen TURN-server: videresender co-op-trafikken når nettverkene (skole, jobb, mobil) ikke slipper
// en direkte kobling gjennom. Uten den brukes PeerJS sine gratis servere, som ikke alltid holder.
//
// Oppsett (gratis, 20 GB i måneden): lag konto på metered.ca → «TURN Server» → lag en app.
// Lim inn app-navnet (det foran .metered.live) og API-nøkkelen under.
// Til testing kan du også legge ?turn=app:nøkkel bak adressen.
const fraAdresse = new URLSearchParams(location.search).get('turn')?.split(':');
const METERED = { app: fraAdresse?.[0] || '', nøkkel: fraAdresse?.[1] || '' };

let hentet = null;
// Gir en liste med ICE-servere (STUN + TURN), eller null når ingen egen TURN er satt opp / den ikke svarer
export function iceServere() {
  if (!METERED.app || !METERED.nøkkel) return Promise.resolve(null);
  return (hentet ||= fetch(`https://${METERED.app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(METERED.nøkkel)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((liste) => (Array.isArray(liste) && liste.length ? [{ urls: 'stun:stun.l.google.com:19302' }, ...liste] : null))
    .catch(() => null));
}
