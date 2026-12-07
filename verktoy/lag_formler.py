"""Lager formelbanken (src/oppgaver/formler/<tema>.json) for Formler-modus.

Hver oppgave viser en formel; svaret er navnet på regelen/formelen.
Feilalternativer trekkes fra andre navn i samme tema (fast frø, så filene er stabile).
Kjør:  python3 verktoy/lag_formler.py
"""
import json, random, pathlib

UT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'oppgaver' / 'formler'

# tema: [(formel, navn, kort forklaring)]
F = {
 'derivasjon': [
  ('(x⁵)′ = 5x⁴', 'Potensregelen', '(xⁿ)′ = n·xⁿ⁻¹'),
  ('(7)′ = 0', 'Konstantregelen', 'Et rent tall deriveres til 0'),
  ('(4x³)′ = 4·3x² = 12x²', 'Konstant ganger funksjon', '(k·f)′ = k·f′ – konstanten blir stående'),
  ('(x² + 3x)′ = 2x + 3', 'Sumregelen', '(f + g)′ = f′ + g′'),
  ('(eˣ)′ = eˣ', 'Eksponentialregelen (eˣ)', 'eˣ er sin egen derivert'),
  ('(e^(3x))′ = 3·e^(3x)', 'e^(kx)-regelen', '(e^(kx))′ = k·e^(kx), eksponenten er uendret'),
  ('(2ˣ)′ = 2ˣ·ln 2', 'aˣ-regelen', '(aˣ)′ = aˣ·ln a'),
  ('(ln x)′ = 1/x', 'ln-regelen', '(ln x)′ = 1/x'),
  ('(ln(x² + 1))′ = 2x/(x² + 1)', 'ln(u)-regelen', '(ln u)′ = u′/u'),
  ('(x·eˣ)′ = 1·eˣ + x·eˣ', 'Produktregelen', '(u·v)′ = u′v + uv′'),
  ('(x²·ln x)′ = 2x·ln x + x²·(1/x)', 'Produktregelen', '(u·v)′ = u′v + uv′'),
  ('((x+1)/(x−1))′ = ((x−1) − (x+1))/(x−1)²', 'Kvotientregelen', '(u/v)′ = (u′v − uv′)/v²'),
  ('(eˣ/x)′ = (eˣ·x − eˣ)/x²', 'Kvotientregelen', '(u/v)′ = (u′v − uv′)/v²'),
  ('((3x + 2)⁴)′ = 4(3x + 2)³·3', 'Kjerneregelen', 'Ytre derivert · indre derivert'),
  ('(e^(x²))′ = e^(x²)·2x', 'Kjerneregelen', 'Ytre derivert · indre derivert (u = x²)'),
  ('(√x)′ = 1/(2√x)', 'Rotregelen', '√x = x^(1/2) → ½·x^(−1/2)'),
  ('(1/x)′ = −1/x²', 'Potensregelen', '1/x = x⁻¹ → −1·x⁻²'),
  ('(x^(−3))′ = −3x^(−4)', 'Potensregelen', 'Gjelder også negative eksponenter'),
  ('(5e^(−0,2x))′ = −e^(−0,2x)', 'e^(kx)-regelen', '5·(−0,2)·e^(−0,2x)'),
  ('(√(x² + 4))′ = 2x/(2√(x² + 4))', 'Kjerneregelen', 'Ytre: rot, indre: x² + 4'),
 ],
 'algebra': [
  ('(a + b)² = a² + 2ab + b²', '1. kvadratsetning', 'Kvadratet av en sum'),
  ('(a − b)² = a² − 2ab + b²', '2. kvadratsetning', 'Kvadratet av en differanse'),
  ('(a + b)(a − b) = a² − b²', 'Konjugatsetningen', 'Sum ganger differanse'),
  ('aᵐ·aⁿ = aᵐ⁺ⁿ', 'Potens: produkt', 'Like grunntall: legg sammen eksponentene'),
  ('aᵐ/aⁿ = aᵐ⁻ⁿ', 'Potens: kvotient', 'Like grunntall: trekk fra eksponentene'),
  ('(aᵐ)ⁿ = aᵐ·ⁿ', 'Potens av potens', 'Gang eksponentene'),
  ('a⁻ⁿ = 1/aⁿ', 'Negativ eksponent', 'Negativ eksponent = 1 delt på'),
  ('a^(1/n) = ⁿ√a', 'Brøkeksponent', 'Brøkeksponent er en rot'),
  ('ln(a·b) = ln a + ln b', 'ln av produkt', 'Produkt blir sum'),
  ('ln(a/b) = ln a − ln b', 'ln av kvotient', 'Kvotient blir differanse'),
  ('ln(aᵇ) = b·ln a', 'ln av potens', 'Eksponenten flyttes foran'),
  ('e^(ln x) = x', 'e og ln opphever hverandre', 'eˣ og ln x er omvendte funksjoner'),
  ('x = (−b ± √(b² − 4ac)) / 2a', 'abc-formelen', 'Løser ax² + bx + c = 0'),
  ('ax² + bx + c = a(x − x₁)(x − x₂)', 'Faktorisering av andregradsuttrykk', 'x₁ og x₂ er nullpunktene'),
  ('a/b ÷ c/d = a/b · d/c', 'Dele på brøk', 'Gang med den omvendte brøken'),
  ('a/b + c/d = (ad + bc)/bd', 'Felles nevner', 'Utvid til felles nevner før du legger sammen'),
  ('N(t) = a·bᵗ', 'Eksponentialmodell', 'a = startverdi, b = vekstfaktor per periode'),
  ('b = 1 + p/100', 'Vekstfaktor', 'p % vekst per periode'),
 ],
 'lineaer': [
  ('a = (y₂ − y₁)/(x₂ − x₁)', 'Stigningstall', 'Endring i y per enhet endring i x'),
  ('y − y₁ = a(x − x₁)', 'Ettpunktsformelen', 'Linje gjennom (x₁, y₁) med stigningstall a'),
  ('y = ax + b', 'Lineær funksjon', 'a = stigningstall, b = konstantledd'),
  ('x(p) = −50p + 2000', 'Lineær etterspørsel', 'Etterspurt mengde som funksjon av pris'),
  ('p(x) = −0,02x + 40', 'Invers etterspørsel', 'Pris som funksjon av mengde – løs x(p) for p'),
  ('I(x) = p(x)·x', 'Inntektsfunksjon', 'Inntekt = pris · mengde'),
  ('I(p) = p·x(p)', 'Inntekt som funksjon av pris', 'Inntekt = pris · etterspurt mengde'),
  ('K(x) = FK + VK·x', 'Lineær kostnadsfunksjon', 'Faste kostnader + variable per enhet'),
  ('A(x) = K(x)/x', 'Enhetskostnad', 'Gjennomsnittlig kostnad per enhet'),
  ('π(x) = I(x) − K(x)', 'Profittfunksjon', 'Inntekt minus kostnad'),
  ('xᵗᵇ(p) = xᵉᵗ(p)', 'Markedslikevekt', 'Tilbud = etterspørsel'),
  ('I(x) = K(x)', 'Nullpunkt for profitt (break-even)', 'Inntekt dekker akkurat kostnadene'),
  ('x = −b/a', 'Nullpunkt for lineær funksjon', 'Løs ax + b = 0'),
  ('a₁ = a₂', 'Parallelle linjer', 'Parallelle linjer har samme stigningstall'),
 ],
 'drofting': [
  ('K′(x)', 'Grensekostnad', 'Ekstra kostnad ved én enhet til'),
  ('I′(x)', 'Grenseinntekt', 'Ekstra inntekt ved én enhet til'),
  ('I′(x) = K′(x)', 'Betingelse for maks profitt', 'π′(x) = 0 ⇔ grenseinntekt = grensekostnad'),
  ('El = p·x′(p) / x(p)', 'Priselastisitet', 'Prosentvis endring i x når p øker 1 %'),
  ('El_x f(x) = x·f′(x)/f(x)', 'Elastisitet (generell)', 'Relativ endring i f per relativ endring i x'),
  ('|El| > 1', 'Elastisk etterspørsel', 'Mengden reagerer mye på pris'),
  ('|El| < 1', 'Uelastisk etterspørsel', 'Mengden reagerer lite på pris'),
  ('A′(x) = 0 ⇔ K′(x) = A(x)', 'Minste enhetskostnad', 'Grensekostnad = enhetskostnad i bunnpunktet'),
  ('f′(x) = 0', 'Stasjonært punkt', 'Mulig topp- eller bunnpunkt'),
  ('f″(x) = 0 og fortegnsskifte', 'Vendepunkt', 'Krumningen skifter'),
  ('f′(x₀) = 0 og f″(x₀) < 0', 'Lokalt maksimum (andrederivert-test)', 'Konkav i x₀ → topp'),
  ('f′(x₀) = 0 og f″(x₀) > 0', 'Lokalt minimum (andrederivert-test)', 'Konveks i x₀ → bunn'),
  ('f″(x) > 0 for alle x', 'Konveks funksjon', 'Smiler – stasjonært punkt er globalt min'),
  ('f″(x) < 0 for alle x', 'Konkav funksjon', 'Sur munn – stasjonært punkt er globalt maks'),
  ('f′ skifter fra + til −', 'Toppunkt (fortegnsskjema)', 'Stigende før, synkende etter'),
  ('π″(x) = I″(x) − K″(x)', 'Andrederivert av profitt', 'Brukes til å vise at profitten er maks'),
 ],
 'finans': [
  ('Kₙ = K₀(1 + r)ⁿ', 'Renters rente (sluttverdi)', 'Verdien etter n perioder'),
  ('K₀ = Kₙ/(1 + r)ⁿ', 'Nåverdi', 'Diskonter tilbake n perioder'),
  ('K(t) = K₀·e^(rt)', 'Kontinuerlig forrentning', 'Rente lagt til hele tiden'),
  ('r_eff = (1 + r/m)ᵐ − 1', 'Effektiv rente', 'm terminer per år'),
  ('T = L·r / (1 − (1 + r)⁻ⁿ)', 'Terminbeløp annuitetslån', 'Likt beløp hver termin'),
  ('L = T·(1 − (1 + r)⁻ⁿ)/r', 'Nåverdi av annuitet', 'Lånebeløp = nåverdien av alle terminbeløpene'),
  ('S = T·((1 + r)ⁿ − 1)/r', 'Sluttverdi av sparing (etterskudd)', 'Sum av n innskudd med renter'),
  ('S = T·(1 + r)·((1 + r)ⁿ − 1)/r', 'Sluttverdi av sparing (forskudd)', 'Innskudd i starten av hver periode'),
  ('a₁ + a₁k + … + a₁kⁿ⁻¹ = a₁(kⁿ − 1)/(k − 1)', 'Sum av geometrisk rekke', 'Fast kvotient k mellom leddene'),
  ('a₁/(1 − k), |k| < 1', 'Sum av uendelig geometrisk rekke', 'Konvergerer bare når |k| < 1'),
  ('Sₙ = n(a₁ + aₙ)/2', 'Sum av aritmetisk rekke', 'Fast differanse mellom leddene'),
  ('Σ_{i=1}^{n} aᵢ', 'Summetegn', 'Summer leddene fra i = 1 til n'),
  ('Rₖ = L(1 + r)ᵏ − T((1 + r)ᵏ − 1)/r', 'Restlån etter k terminer', 'Lånet forrentet minus innbetalt med renter'),
  ('Rₖ = T(1 − (1 + r)^−(n−k))/r', 'Restlån som nåverdi', 'Nåverdien av de terminene som gjenstår'),
  ('k = aₙ₊₁/aₙ', 'Kvotient i geometrisk rekke', 'Forholdet mellom to nabo-ledd'),
  ('n = ln(Kₙ/K₀)/ln(1 + r)', 'Antall perioder (løs med ln)', 'Ta ln på begge sider av renters rente'),
 ],
 'integrasjon': [
  ('∫ xⁿ dx = xⁿ⁺¹/(n + 1) + C', 'Potensregelen for integral', 'Øk eksponenten med 1 og del'),
  ('∫ 1/x dx = ln|x| + C', 'Integral av 1/x', 'Unntaket fra potensregelen (n = −1)'),
  ('∫ eˣ dx = eˣ + C', 'Integral av eˣ', 'eˣ er sin egen antiderivert'),
  ('∫ e^(kx) dx = (1/k)·e^(kx) + C', 'Integral av e^(kx)', 'Del på k'),
  ('∫ k dx = kx + C', 'Integral av konstant', 'Konstant → k·x'),
  ('∫ (f + g) dx = ∫ f dx + ∫ g dx', 'Sumregelen for integral', 'Integrer ledd for ledd'),
  ('∫ₐᵇ f(x) dx = F(b) − F(a)', 'Analysens fundamentalteorem', 'Bestemt integral med antiderivert'),
  ('∫ₐᵇ f(x) dx, f ≥ 0', 'Areal under kurve', 'Arealet mellom grafen og x-aksen'),
  ('∫₀^{x*} (p(x) − p*) dx', 'Konsumentoverskudd', 'Mellom etterspørselskurven og prisen'),
  ('∫₀^{x*} (p* − pₜ(x)) dx', 'Produsentoverskudd', 'Mellom prisen og tilbudskurven'),
  ('∫ u′v dx = uv − ∫ uv′ dx', 'Delvis integrasjon', 'For produkter, f.eks. x·eˣ'),
  ('∫ f(u)·u′ dx = ∫ f(u) du', 'Substitusjon', 'Bytt ut kjernen med u'),
  ('K(x) = ∫ K′(x) dx', 'Kostnad fra grensekostnad', 'Integrer grensekostnaden, C = faste kostnader'),
  ('(1/(b − a))·∫ₐᵇ f(x) dx', 'Gjennomsnittsverdi', 'Integralet delt på intervallets lengde'),
 ],
 'lagrange': [
  ('L = f(x, y) − λ(g(x, y) − c)', 'Lagrangefunksjonen', 'Mål − λ·(bibetingelse)'),
  ('f′ₓ = λg′ₓ, f′ᵧ = λg′ᵧ, g = c', 'Lagrange-betingelsene', 'Tre likninger, tre ukjente'),
  ('g(x, y) = c', 'Bibetingelse', 'Begrensningen man optimerer under'),
  ('λ ≈ endring i optimal verdi når c øker med 1', 'Tolkning av λ', 'Skyggepris på begrensningen'),
  ('f′ₓ = 0 og f′ᵧ = 0', 'Stasjonært punkt (to variabler)', 'Begge partiellderiverte er null'),
  ('∂f/∂x', 'Partiellderivert', 'Deriver med hensyn på x, y er konstant'),
  ('f″ₓᵧ', 'Kryssderivert', 'Deriver først på x, så på y'),
  ('AC − B² > 0 og A < 0', 'Lokalt maksimum (to variabler)', 'A = f″ₓₓ, B = f″ₓᵧ, C = f″ᵧᵧ'),
  ('AC − B² > 0 og A > 0', 'Lokalt minimum (to variabler)', 'A = f″ₓₓ, B = f″ₓᵧ, C = f″ᵧᵧ'),
  ('AC − B² < 0', 'Sadelpunkt', 'Verken topp eller bunn'),
  ('AC − B² = 0', 'Testen gir ikke svar', 'Andrederivert-testen er ubestemt'),
  ('f′ₓ/f′ᵧ = g′ₓ/g′ᵧ', 'Tangeringsbetingelsen', 'Nivåkurven tangerer bibetingelsen (λ eliminert)'),
 ],
}

random.seed(108)
UT.mkdir(parents=True, exist_ok=True)
for tema, liste in F.items():
    navn = sorted({n for _, n, _ in liste})
    ut = []
    for i, (formel, riktig, forkl) in enumerate(liste, 1):
        andre = [n for n in navn if n != riktig]
        ut.append({
            'id': f'f-{tema[:3]}-{i}', 'kilde': 'Formel', 'niva': 1, 'tid': 30,
            'sporsmal': f'Hvilken formel/regel er dette?<div class="formel">{formel}</div>',
            'riktig': riktig, 'feil': random.sample(andre, 3),
            'hint': forkl, 'losning': f'<b>{riktig}</b>: {forkl}',
        })
    (UT / f'{tema}.json').write_text(json.dumps(ut, ensure_ascii=False, indent=1))
    print(tema, len(ut))
print('totalt', sum(len(v) for v in F.values()))
