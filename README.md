# Call of Math

Førstepersons zombie-spill i nettleseren for å øve til BØK108 Matematisk metode for økonomer.
Riktige svar gir ammo. Laget med Three.js og Vite.

## Kjøre lokalt
```
npm install
npm run dev
```

## Oppgavebanken
`src/oppgaver/bank/<tema>.json`. Hver oppgave:

| felt | betydning |
|---|---|
| id | unik id |
| kilde | eksamen/hefte, f.eks. `H23-k 2b` eller `Hefte 2 opp. 18b` |
| niva | 1–3 (gir 8/12/18 kuler) |
| tid | sekunder: 60 enkel, 120 standard, 240 stor oppgave |
| sporsmal, riktig, feil[3] | flervalg |
| hint | formelen som trengs |
| losning | kort utregning |

## Game modes
Hver modus ligger i `src/modi/<navn>/` og registreres i `src/modi/register.js`.
