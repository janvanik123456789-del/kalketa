# Kalketa — Jazyk výpočtu

**Verze:** 0.1 (návrh pro fázi F1 a F2)
**Datum:** 2026-09-29
**Navazuje na:** [01-filozofie.md](01-filozofie.md), [02-architektura.md](02-architektura.md)

Tento dokument popisuje textovou podobu výpočtu uloženou v `sheet.cc`. Uživatel ji v editoru uvidí jako sázené vzorce a v tisku jako klasický technický výpočet.

Každé rozhodnutí u sebe uvádí, **odkud je převzaté** (konkurence), nebo **proč je jiné**.

---

## 1. Ukázka (referenční výpočet R1)

```text
# Posouzení nosníku N1

## Zadání
L := 5 m                               ' rozpětí
q := 12 kN/m                           ' spojité zatížení
material := pick(Materialy, "S235")
profil   := pick(Profily_IPE, "IPE 200")

## Výpočet
M_Ed := q·L²/8                   | kN·m
σ    := M_Ed / profil.Wy         | MPa
w    := 5·q·L⁴ / (384·material.E·profil.Iy)   | mm

## Posouzení
check "Ohyb":   σ ≤ material.fy        source "EN 1993-1-1, 6.2.5"
check "Průhyb": w ≤ L/250              source "EN 1990, A1.4"
```

V tisku (s dosazením):

```text
M_Ed = q·L²/8 = 12 kN/m · (5 m)² / 8 = 37.5 kN·m
σ = M_Ed / Wy = 37.5 kN·m / 194 cm³ = 193.3 MPa
Ohyb: σ = 193.3 MPa ≤ fy = 235 MPa   využití 82 %  ✓   [EN 1993-1-1, 6.2.5]
```

---

## 2. Základní pravidla zápisu

| Prvek | Zápis | Poznámka |
|---|---|---|
| Definice | `a := 5 m` | Jako Mathcad. Odlišuje definici od rovnice. V editoru stačí napsat `=` za novým jménem na začátku řádku, editor sám vloží `:=` a zobrazí ho jako `≔` (rozhodnuto 2026-09-29). |
| Zobrazení výsledku | `a =` nebo jen `a` na řádku | Vypíše hodnotu |
| Rovnice pro řešič | `x² + 2·x == 8` | viz kap. 9 |
| Komentář | `' text` | Převzato z Calcpadu a Mathcadu |
| Nadpisy | `#`, `##`, `###` | Známé z Markdownu, v tisku kapitoly |
| Volný text | řádek bez výrazu v uvozovkách `"…"`, nebo blok `text: …`; za textem smí stát odkazy na zdroj `"…" [T1]`, `[ST:T1]` (2026-10-06) | v tisku odstavec, odkaz šedě za ním; jména s indexem a mocniny v textu (`σ_Kt`, `mm^2`) se vysází jako ve vzorci (2026-10-08); vektor `p⃗_1` (kombinující šipka U+20D7 za písmenem, tlačítko na liště Operátory) má šipku nad písmenem i indexem; tečka, dvě tečky, stříška a vlnovka za písmenem (`ẋ_0`, `ẍ`, `x̂`, `x̃`) stojí nad ním (2026-10-26). Vzorec v LaTeXu vložený do řádku (z Wikipedie, diplomky, odpovědi AI) se převede do jazyka výpočtu: `$$\tau = \frac{16 M_k}{\pi d^{3}}$$` → `τ := 16·M_k/(π·d^3)`, `\dot{x}` → `ẋ` (2026-10-26) |
| Cílová jednotka | `výraz \| kN·m` | **Převzato z Calcpadu.** Určuje jednotku zobrazení. |
| Pořadí | proměnná musí být definovaná **výše** | Čte se shora dolů jako technický výpočet. Graf závislostí přesto přepočítává jen potřebné. |

**Opakovaná definice** stejného jména je chyba. Na rozdíl od Calcpadu, kde se proměnná přepíše, by u nás přepsání rozbilo dohledatelnost (provenance): každé jméno musí mít jeden zdroj.

---

## 3. Identifikátory

- Písmena včetně řeckých a diakritiky, číslice, `_`. Musí začínat písmenem.
- `_` zahajuje dolní index: `M_Ed` → M<sub>Ed</sub>, `T_1` → T<sub>1</sub> (**převzato z Calcpadu**).
- Unicode a ASCII zápisy jsou rovnocenné a v tisku se zobrazí stejně:

| Unicode | ASCII |
|---|---|
| `σ`, `Δ`, `η` | `sigma`, `Delta`, `eta` |
| `·`, `×` | `*` |
| `÷` | `/` |
| `²`, `³`, `⁴` | `^2`, `^3`, `^4` |
| `≤`, `≥`, `≠` | `<=`, `>=`, `!=` |
| `√(x)` | `sqrt(x)` |
| `ṁ` | `m_dot` |

---

## 4. Čísla a jednotky

### 4.1 Zápis

```text
2.4 kg/s
4180 J/(kg·K)
1.5e-3 m
20 °C
21 %
```

- **V souboru** je desetinná **tečka** a čárka odděluje argumenty funkcí, aby list šel otevřít v libovolném jazyce.
- **Při psaní** se používá zápis jazyka programu (upraveno 2026-09-30 na přání uživatele). V češtině se píše `50,5` a argumenty se oddělují **středníkem** jako v českém Excelu: `max(1,5; 2)`. Editor řádek při úpravě převádí mezi oběma zápisy, texty v uvozovkách a komentáře nemění. Tečka napsaná ze zvyku (`50.5`) se přijme také. Čárka s mezerou (`max(1, 2)`) se bere jako oddělovač argumentů.
- Tisk používá formát čísel jazyka tisku (`50,5` v češtině).
- Jednotka **bezprostředně za číslem** je vždy jednotka (**převzato z Calcpadu**).

### 4.2 Jednotka, nebo proměnná?

Tohle je nejčastější zdroj chyb, proto pravidlo **přísnější než u konkurence**:

1. Za číslem (`5 m`) je to vždy jednotka. Jednotka za číslem pokračuje přes `/`, `·` a mocniny, dokud následují jednotky (`12 kN/m`, `4180 J/(kg·K)`). `5 m / 2 s` je proto (5 m)/(2 s). A `3/8 in` je 3/(8 in), s jednotkou ve jmenovateli; program na to upozorní, zlomek palce se píše `(3/8) in`.
2. Samostatně stojící název:
   - je-li definovaný jako proměnná, je to proměnná,
   - jinak je to jednotka.
3. **Pokud je jméno za číslem zároveň definovaná proměnná** (`L := 5 m`, pak `V := 2 L`: litr, nebo L?), program ho čte jako jednotku a na prvním takovém místě v listu to oznámí **informací** `I-AMBIGUOUS-UNIT`. (*Calcpad to tiše přijme. U nás platí princip „nehádat potichu“.*)
   *Upraveno 2026-11-05:* za lomítkem je to varování `W-NAME-AS-UNIT` na každém takovém místě, když proměnná má jiný rozměr než jednotka a ta jednotka v listu jinde jako jednotka nestojí. `100 kN/A` s plochou `A` se tak neztratí; `10 N/m` v listu s hmotností `m`, kde se metry používají, varování nemá. Čtení zůstává stejné, proměnná se píše `(100 kN)/A`.
   *Upraveno 2026-10-23:* dřív to bylo varování na každém místě. S hmotností `m` a délkami v metrech (vzor R23) svítilo varování u každého metru, a uživatel tak musel přejmenovat nejběžnější značky (m, L). Pravidlo čtení se nemění: za číslem jednotka (i uvnitř `kN·m`), samostatně stojící jméno proměnná (`m·L`, `2·L`).
   *Upraveno při implementaci F1:* původně navržené varování už při definici (`L := 5 m`) by se objevovalo pořád, protože běžná inženýrská jména (L, A, F, T, V, h, d, t, m) jsou zároveň jednotky. Varuje se proto jen tam, kde nejednoznačnost opravdu vznikne.
4. *Upraveno 2026-11-05:* samostatně stojící `[L]` s definovanou proměnnou `L` je řada s její hodnotou (`beam(…, pins: [L])`), za číslem a za `·` nebo `/` zůstává jednotkou (`2 [L]`, `kN/[A]`).
5. Vynucení jednotky: `[m]` v hranatých závorkách (**inspirace EPX**, který jednotky vždy píše do hranatých závorek). Ekvivalent Calcpadové tečky `.m`, ale čitelnější.

### 4.2a Jednotka výsledku součinu a podílu

*Upřesněno 2026-10-01:* jednotky činitelů se **skládají**: `q·L²/8` z kN/m a m dá **kN·m**, `M/L` dá kN, `1000 kWh · 4,2 Kč/kWh` dá Kč. Stejné jednotky se krátí. Výjimky, kdy se výsledek ukáže v SI: složená jednotka, pro kterou existuje vlastní název (MPa·mm² → N, kg·m/s² → N), dvě jednotky stejného rozměru (mm²·m → m³) a víc než tři různé jednotky. **Joule se sám nevolí**, protože stejný rozměr má moment (kN·m); energii ukáže cílová jednotka (`| kWh`, `| J`).

*Upřesněno 2026-10-06 (měřítko výpočtu):* výsledek zůstane v měřítku, ve kterém se počítá; metry se neobjeví tam, kde se počítalo v mm.
- **Vlastní název s předponou téže velikosti:** N·mm/mm³ → **MPa**, N/mm² → MPa (i 0,8 MPa), kN/m² → **kPa**, MPa·mm² → N, kN·m/s → **kW**. Joule dál ne: moment je kN·m.
- **Mocnina délky:** podíl či součin různých druhů, který je plochou nebo objemem, dostane mm², cm³…: `F/τ` z N a MPa → **mm²** (ne N/MPa).
- **Odmocnina** zachová jednotku: √mm² → mm, ∛cm³ → cm, √(m²/s²) → m/s; platí pro `√`, `sqrt`, `cbrt`, `^0.5` i `^(1/3)`. `√(4·S/π)` s S v mm² → **mm**, `sqrt(a² + b²)` s a, b v mm → mm.
- **Smíšené jednotky jednoho druhu** (m a cm v kN·m/cm³): předpona, ve které je hodnota aspoň 1: 193 MPa, ne 0,193 GPa. mm²·m dál v SI (m³).

### 4.3 Vnitřní reprezentace

- Hodnota je uložena **v základních jednotkách SI** a k ní vektor exponentů dimenzí (**převzato z postgresql-unit a Calcpadu**).
- Jednotka zobrazení se určí takto: (1) cílová jednotka `| …`, (2) jednotka z nastavení listu pro danou dimenzi, (3) jednotka odvozená ze zápisu vstupu.

### 4.4 Teplota

Nejčastější past jednotkových systémů. Pravidla (**převzato z Calcpadu + EPX**):

- `°C`, `°F` jsou **absolutní teploty** s posunem nuly.
- `Δ°C`, `Δ°F` (ASCII `delta_degC`) jsou **teplotní rozdíly** bez posunu. `1 Δ°C = 1 K`.
- `°R` (Rankine) je termodynamická teplota ve stupních Fahrenheita od absolutní nuly, jako `K` bez posunu. Pro staré učebnice a americké příručky dále `lbm`, `oz`, `yd`, `mi`, `gal` (americký), `kip`, `ksi`, `inHg`, `Btu`, `hp`, `hr` (hodina, Btu/(hr·ft·°F)) (2026-10-26); samotné `psi` je jednotka tlaku, `psi_1` je dál ψ₁.
- `T₂ - T₁` dvou absolutních teplot dává **rozdíl** (v K, zobrazitelný v `Δ°C`).
- Sčítání dvou absolutních teplot je **chyba** s vysvětlením.
- Násobení absolutní teploty (např. `p·V = n·R·T` s `T := 20 °C`) je fyzikálně správné, počítá se v kelvinech. Program ale vydá **varování**, protože častěji jde o záměnu s rozdílem. (*Upraveno při implementaci F1, původně navrženo jako chyba.*)
- `4180 J/(kg·K)` · `60 K` funguje. `4180 J/(kg·°C)` se v jednotce interpretuje jako rozdíl, tedy `J/(kg·Δ°C)`.
- **Jméno rozdílu (2026-10-26):** `ΔT := 50 °C` (jméno začíná `Δ`, hodnota je číslo ve `°C` nebo `°F`) je rozdíl `50 Δ°C`, jak to píšou učebnice; `α_T·ΔT` pak není součin absolutní teploty. Jiné jméno (`T := 50 °C`) zůstává absolutní teplotou.
- **Teplota v kelvinech podle jména (2026-10-27):** hodnota v `K` (nebo `°R`) přiřazená jménu je **teplota od absolutní nuly**, jako ji píšou knihy (`T_1 := 298.15 K`, i spočtená `T_2 := p_2·V/(m·r)` nebo `T := t | K`). Jméno začínající `Δ` nebo `δ` (`ΔT := 10 K`, `δ_T`, také psáno `delta_T`) zůstává rozdílem, stejně hodnota v `Δ°C` (korekce teploměru). Holé číslo s `K` ve vzorci (`t + 10 K`) je rozdíl jako dřív. Proto:
  - `T_2 | °C` dá 621,3 °C, ne 894,45 Δ°C; `t − T` a `T − t` teploty ve °C a v K dají rozdíl (stejná teplota 0);
  - součin teploty v K (`p·V = m·r·T`, `T_2/T_1`) je termodynamická teplota a **nehlásí varování**; varuje jen teplota ve °C nebo °F v součinu (`m·c·t` je spíš záměna s rozdílem);
  - součet dvou teplot v K (průměr `(T_1 + T_2)/2`) je v pořádku; teplota v K přičtená k teplotě ve °C se počítá jako rozdíl s varováním `W-TEMP-AS-DIFFERENCE`; teplota pod 150 K vedle teploty ve °C nebo °F dostane varování `W-TEMP-LOW-KELVIN` (spíš je to rozdíl bez Δ ve jménu).
- **Veličiny v textu (0.7):** v textovém řádku i v nadpisu `{A}` vysází jméno jako ve vzorci, `{=M_max}` vytiskne hodnotu, kterou list má (nad místem; je-li veličina definovaná až níž, její hodnotu), `{=L | mm}` v dané jednotce. Přejmenování přes hledání veličin je přepíše také. Neznámé jméno dostane varování `W-TEXT-NAME`, jméno bez hodnoty `W-TEXT-VALUE`; co nejde vysadit (i nehodící se jednotka), zůstane v textu, jak je napsáno. Automaticky se slova za veličiny neberou (v češtině by to byla `a`, `o`, `v`, `s`).
- **Číslo krát `°C` je teplota (0.7):** `T := x*°C` i `20*°C` je teplota jako `20 °C` (`T | K` dá 293,15 K, dřív tiše 20 K); jméno rozdílu (`ΔT := x*°C`) ji drží jako rozdíl. V jednotce (`J/(kg·°C)`) zůstává `°C` rozdílem. Past, kterou opravil i Quire (0.3.0).
- **Jednotka za mocninou deseti (0.7):** `2.5*10^-4 m^3`, `3*10^2 mm`, `2·10^5 MPa` jako v učebnicích: jednotka za číslem exponentu patří celé mocnině, exponent jednotku nemá (dřív chyba `E-POWER-DIM`). Exponent v závorce (`2^(3 m)`) zůstává chybou.
- **Převrácená jednotka za číslem (2026-10-26):** `12e-6 1/°C`, `50 1/s`, `3 1/(m·s)` jako v knihách (vedle sebe dvě čísla jinak součin nejsou).
- **Jednotka v závorce za číslem nebo výrazem (2026-10-27):** `K_s := 1.8e-10 (mol/l)^2`, `K_s := 10^(-pK_s) (mol/l)^3` jako součiny rozpustnosti v knihách: mocnina patří jen jednotce, ne číslu. Obsahuje-li závorka jméno definované výše nebo cokoli jiného než jednotky, zůstává součinem (`2(a + b)`, `2(L)`).

### 4.5 Bezrozměrné a zvláštní dimenze

- `%`, `‰`, `ppm` jsou bezrozměrné násobitele (`21 % = 0.21`).
- **Úhel je bezrozměrný** podle SI (`rad = 1`, `° = π/180`). `sin(30°)` funguje, `sin(30)` je v radiánech. Geodetické grady: `gon = π/200` (pravý úhel je 100 gon; směrníky v S-JTSK, 2026-10-25).
  *Upraveno při implementaci F1:* Calcpad dává úhlu vlastní dimenzi, aby se nemíchal s procenty. To ale rozbije běžné vzorce jako `v = ω·r` (vyšlo by m·rad/s místo m/s). Záměna úhlu s procentem je vzácnější než tyto vzorce.
- **Vlastní základní dimenze** (kap. 4.6).

### 4.6 Vlastní dimenze a jednotky

```text
dimension Mena                   ' nová základní dimenze
unit CZK: Mena                   ' základní jednotka dimenze
unit EUR := kurz(Kurzy, "EUR", 2026-09-29) CZK     ' převod z tabulky k datu
unit ks: dimensionless           ' počitatelné kusy
unit kNm := kN·m                 ' odvozená jednotka (alias)
```

*Doplněno po F10:* **měny jsou vestavěné**, každá má vlastní dimenzi: CZK (i „Kč“), EUR („€“), USD („$“), GBP („£“), CHF, PLN („zł“), HUF („Ft“), JPY („¥“). `5 CZK + 2 EUR` je chyba, dokud list neurčí kurz (`unit EUR := 24,7 CZK` nebo kurzem z tabulky k datu); vestavěnou měnu jde takto v listu předefinovat. Listy, které si měnu deklarovaly samy (`dimension Mena`, `unit CZK: Mena`), fungují dál. Výkon panelů: `kWp`.

*Upřesněno při implementaci F8:*
- `dimension`, `unit … : …` a `unit … := …` platí od svého řádku dolů (jednotku nejde použít nad ním) a jen v tomto listu.
- Základní jednotka pojmenuje výsledky bez jednotky: `1000 CZK / 4 os` se ukáže jako „250 CZK/os“, ne „Mena/Osoby“.
- `unit ks: dimensionless` (nebo `unit ks: 1`) je počitatelná jednotka bez dimenze. Výsledek si ji ponese (`12 ks · 2 = 24 ks`).
- Jednotka daná hodnotou smí číst hodnoty shora: `unit EUR := kurz·CZK`. V tisku je vidět jako předpoklad „1 EUR = 25 CZK“, deklarace dimenzí a základních jednotek se netisknou.
- Změna kterékoli vlastní jednotky přepočte celý list.
- Chyby: neznámá dimenze (E-UNDEFINED), jméno už použité pro jednotku nebo základní dimenzi SI (E-REDEFINED).
- Kurz k datu z tabulky (`kurz(Kurzy, "EUR", 2026-09-29)`) přijde s daty v F10.

*Oproti Calcpadu:* tam jsou všechny vlastní bezrozměrné jednotky v jedné společné „deváté dimenzi“, takže nejde odlišit měny od bitů. U nás má každá vlastní dimenze vlastní exponent. Převod měn je vázaný na **datum a zdroj**, a je tedy dohledatelný.

### 4.7 Jednotky mol konkrétní látky (chemie, R3)

Mol je v jádru obyčejný mol. Rozlišení „mol NaCl vs. mol H₂O“ se neřeší dimenzí, ale **tabulkou látek** (molární hmotnost jako sloupec). Jádro tím zůstane oborově neutrální.

**Molarita (2026-10-26):** jednotka `M` = mol/l s předponami (`0,1 mM`, `5 μM`); jméno `M`, které list definuje (moment), zůstává jménem. Látkové množství dělené objemem v cm³ nebo dm³ se ukáže v `mol/l` (ne `mol/cm³`); `mmol/l` a `mol/m³` zůstávají, jak jsou zapsané.

---

## 5. Operátory a priority

Od nejvyšší priority (**převzato z Calcpadu, standardní školní matematika**):

| Priorita | Operátory | Asociativita |
|---|---|---|
| 1 | `( )`, volání funkce, `.` (přístup ke sloupci/členu), indexace `[ ]` | — |
| 2 | `^` (mocnina) | **zprava** (`2^3^2 = 2^9`) |
| 3 | unární `-`, `+`, `±` | — |
| 4 | implicitní násobení číslo·jednotka (`5 m`) | — |
| 5 | `*`, `·`, `/`, `÷`, `∥` (paralelní spojení: `R_1 ∥ R_2` = `1/(1/R_1 + 1/R_2)`, i komplexní impedance; zapisuje se jako funkce `parallel(a, b, …)`, 2026-10-26) | zleva |
| 6 | `+`, `-`, `±` (obě hodnoty: `a ± b` = `[a + b; a − b]`, 2026-10-12) | zleva |
| 7 | `<`, `≤`, `>`, `≥`, `==`, `≠` | — |
| 8 | `not` | — |
| 9 | `and`, `or` | zleva |
| 10 | `\|` cílová jednotka (vždy na konci výrazu) | — |

**Implicitní násobení** mezi dvěma proměnnými (`a b`) **není povoleno**. Je to chyba s nápovědou „chybí `·`?“.
*Proč:* zápis `ab` by mohl být jedna proměnná `ab`, nebo `a·b`. Povoluje se jen číslo·jednotka (`5 m`), číslo·závorka (`2(a+b)`) a závorka·jednotka (`(3 + 4j) Ω`, *doplněno v F9*; jméno definované výše zůstává jménem, ne jednotkou).

---

## 6. Typy hodnot

| Typ | Příklad | Fáze |
|---|---|---|
| Veličina (číslo s jednotkou) | `5 m`, `0.21` | F1 |
| Logická hodnota | `true`, výsledek `≤` | F1 |
| Text | `"S235"` | F2 |
| Řádek tabulky | `pick(Profily, "IPE 200")` | F2 |
| Tabulka | `Profily_IPE` | F2 |
| Komplexní číslo | `(3 + 4j) Ω`, `4i` | F9 ✓ |
| Řada / vektor | `[100; 120; 150] CZK`, `range(1, 25)` | F10 ✓ |
| Datum a období | `2026-09-29`, `25 yr` | F10 ✓ |

---

## 7. Funkce

### 7.1 Vestavěné (F1)

Funkce jsou v **registru funkcí** rozdělené do modulů. Každá funkce má v registru název, modul, parametry, počet argumentů a výpočet. Jádro se na funkci jen ptá registru, takže přidat modul (obor, později zásuvný modul) nevyžaduje zásah do jádra. Z registru vzniká i nápověda **Nápověda → Funkce (F1)**: hledání, ke každé funkci zápis v Kalketě, popis, podrobnosti (argumenty, jednotka výsledku, záludnosti) a příklad s hodnotou, kterou dá; F1 s kurzorem ve volání otevře nápovědu té funkce. Vkládá se z **Vložit → Funkce… (Shift+F3)**: hledání podle jména nebo podle toho, co funkce dělá, Enter nebo klik ji vloží na místo kurzoru. Panel **Podrobnosti** u vybraného nebo právě psaného řádku ukáže, jak se jeho funkce zapisují (zápis, věta, příklad). Příklady jsou v `packages/editor/src/logic/functionHelp.ts` a test je všechny spočítá (2026-10-21). Nápověda má i skupinu **Řádky výpočtu**: `solve`, `derive`, `relation`, `check`, `source`, `table`, `unit`, `dimension`, `input` (2026-10-23). Pod popisem v Podrobnostech jsou **volby funkce jako přepínače** (2026-10-23): druh křivky a postup u `fit`, postup u `polyfit`, řád u `derivative`, druh grafu a kořeny u `plot`, obor řešení u `solve`; změna přepíše řádek (volba ve výchozí hodnotě se nepíše).

| Modul | Funkce |
|---|---|
| Matematika | `sqrt` (také `√x`), `cbrt` (také `∛x`, ze záporného čísla záporná), `root(x, n)` (n-tá odmocnina), `abs`, `min`, `max`, `hypot(a, b, …)`, `mod(a, b)`, `sign`, `floor`, `ceil`, `round(x)` / `round(x, n)`, `exp`, `ln`, `log10`, `log(x, b)`, `factorial(n)` |
| Goniometrické a hyperbolické | `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2(y, x)`, `sinh`, `cosh`, `tanh`, `asinh`, `acosh`, `atanh` |
| Komplexní čísla | `re`, `im`, `conj`, `arg`, `polar(r, φ)` (7.1a) |
| Řady | `range`, `linspace`, `sum`, `prod`, `len`, `cumsum`, `cumprod`, `diff`, `trapz`, `cumtrapz`, `sort`, `ranks`, `each` (7.1b) |
| Statistika | `mean`, `median`, `stdev` (výběrová, n − 1); rozdělení jako v MATLABu: `normcdf(x)`, `norminv(p)`, `tcdf(t, ν)`, `tinv(p, ν)` – koeficient rozšíření pro 95 % z n měření `k := tinv(0.975, n - 1)` (2026-10-26). Pro testy hypotéz `chi2cdf(x, ν)`, `chi2inv(p, ν)`, `fcdf(x, ν₁, ν₂)`, `finv(p, ν₁, ν₂)`: p-hodnota testu dobré shody `1 - chi2cdf(G, k - 1)`, analýzy rozptylu `1 - fcdf(F, k - 1, n - k)` (2026-10-27). Diskrétní: `nchoosek(n, k)` (tiskne se jako kombinační číslo), `binopdf`, `binocdf(k, n, p)`, `poisspdf`, `poisscdf(k, λ)`; `factorial(n)` se tiskne n!. Průměr a medián teplot ve °C jsou teplotou, směrodatná odchylka rozdílem; řada `[20, 25] °C` jsou teploty jako `20 °C` |
| Finance | `npv`, `irr`, `pmt`, `payback` (7.1b) |
| Data | `date`, `year`, `month`, `day` (7.1b) |
| Logika | `if(podmínka, a, b)` (7.3) |
| Tabulky | `pick`, `interpolate`, `find_min`, `find_max` (kap. 8) |
| Grafy | `plot` (7.1e) |

**Lišta Funkce** (nahoře, jako palety Mathcadu) vloží zápis funkce s kurzorem tam, kde se pokračuje: ∫ `integral(‸; x: 0 .. 1)`, d/dx, ∑, matice 2×2, |x|, if, řešič (nový řádek `solve`), graf a fx (Vložit → Funkce…). Meze a proměnnou stačí přepsat; lištu jde jako ostatní přesunout, skrýt nebo upravit (Nástroje → Přizpůsobit).

Počet argumentů kontroluje registr jednotně (`E-FUNC-ARITY`). `mod` a `hypot` zachovají jednotku (`mod(1250 mm, 1 m) = 250 mm`), `median` a `stdev` jednotku řady.

Goniometrické a logaritmické funkce **vyžadují bezrozměrný argument** (nebo úhel). Jinak je to chyba (**stejně jako Calcpad**).

### 7.1a Komplexní čísla (F9)

```text
Z := (3 + 4j) Ω                 ' j nebo i hned za číslem, bez mezery
I := 230 V / Z                  ' (27,6 − 36,8j) A
abs(I) =                        ' 46 A
arg(Z) | ° =                    ' 53,13°
U := polar(230 V, 30°)          ' zadání v polárním tvaru
S := U·conj(I) | VA             ' zdánlivý výkon
```

- Funkce: `re`, `im`, `conj`, `abs` (velikost), `arg` (úhel), `polar(r, φ)`, `sqrt`. Mocnina jen s reálným exponentem.
- Výsledky se píší s `j`: „(27,6 − 36,8j) A“. S `{polar}` na konci řádku (v editoru pravé tlačítko → „Polární tvar“) v polárním tvaru: „146,6 mA ∠ 58,37°“ (2026-10-26).
- **Otáčky a radiány (2026-11-05):** Hz, rpm a rad/s mají stejný rozměr 1/s, liší se jen o 2π, který rozměr nepozná. Rozhoduje jednotka, se kterou hodnota přišla. `3000 rpm | rad/s` dá 314,16 rad/s, `314 rad/s | rpm` dá 2 998,5 rpm, `1 Hz | rad/s` dá 6,2832 rad/s. Stejně se převede sloupec tabulky, cílová jednotka funkce a grafu, součet a porovnání (`2 Hz + 1 rad/s` je ve Hz). Jméno `ω` nebo `omega` drží radiány: `ω := 3000 rpm` je 314,16 rad/s, takže `M·ω` dá výkon, a `ω := 3000 rpm | rpm` jen ukazuje otáčky. Hodnota bez takové jednotky (obyčejné `1/s`, `sqrt(k/m)` pod jiným jménem) se nepřevádí a 2π se nepřidá. `ω/(2·π)` jsou otáčky, ne úhlová rychlost. Samotné `π` ve vzorci radiány nedělá: rad/s dostane jen bezrozměrný násobek s `π` krát frekvence (`2·π·f`) nebo `2·π/T`, takže `π/(2·L²)·√(E·I/m)` je frekvence v Hz. Jméno `f` znamená cykly i při `π` ve vzorci, jméno `ω` radiány u každé hodnoty 1/s, i `ω := v/r`. Hz nebo kHz, ve kterých se jen ukazuje součin či podíl (`X_L/L` z Ω a mH, `v/r` s poloměrem v mm), není zapsaná jednotka: otáčky z ní neplynou a 2π se nepřidá, takže `ω := v/r` je 5 000 rad/s i pro r = 2 mm (2026-11-07, našla knihovna vzorců). `M·n` s `n` v rpm nebo Hz dá varování `W-TURNS-IN-POWER`, ale číslo nemění, protože součin neprozradí, co autor myslel; práce v J krát frekvence je výkon a varování nemá. Otáčky krát čas jsou **počet otáček** (2026-11-14): `100 rpm · 2 s` je 3,333 rev, v `| °` 1200°, v `| rad` 20,94 rad; v dalším výpočtu je to počet sám (3,333 · 0,1 mm = 0,333 mm), bez 2π. Hz krát čas je počet kmitů, obyčejné číslo. Otáčky krát délka se nemění a nevaruje (posuv `n·f`, vlna `λ·f`); obvodová rychlost je `2·π·n·r`.
- Úhlová rychlost `ω := 2·π·f` (i z otáček `2·π·n`, `2·π/T`) se ukazuje v rad/s, ne v Hz nebo min⁻¹; radián vedle jiných jednotek odpadne (`ω·r` v m/s). Energie ze samých kg, m, s (`J·ω²/2`, `m·v²/2`) je v J; moment zůstává kN·m a práce výkonu kW·h (2026-10-26).
- **Komplexní čísla až do konce (2026-11-05):** `exp`, `ln`, `log10`, `log2`, `sin`, `cos`, `tan`, `sinh`, `cosh`, `tanh` berou komplexní číslo a dají hlavní hodnotu; obecná mocnina `z^w` platí pro čísla bez jednotky. `sum` a `integral` sčítají i komplexní členy. `lsolve`, `det` a `inverse` berou komplexní matice. `eigenvals` a `eigenvecs` jedné nesymetrické nebo komplexní matice dají komplexní čísla, nejdřív podle reálné části; dvojice `K, M` zůstává jen pro symetrické. `unwrap` odstraní skoky fáze. Řada s komplexní položkou v funkci, která čte jen reálná čísla (`stdev`, `max`…), je chyba `E-COMPLEX-ARG`, nikdy tiché zahození.
- Komplexní čísla nemají pořadí: `<`, `≤` i posudek s nimi je chyba s radou porovnat `abs(…)` (E-COMPLEX-ORDER). Kde dávají smysl jen reálná čísla (goniometrické funkce, tabulky, řešič, absolutní teplota), je chyba E-COMPLEX-ARG, nikdy tiché zahození imaginární části.
- `sqrt(-4)` zůstává chybou; odmocnina z komplexního čísla dá hlavní hodnotu.
- Jména `i` a `j` zůstávají volná pro proměnné (`1000·(1 + i)`); imaginární jednotka je jen hned za číslem.

### 7.1b Řady, finance a data (F10)

```text
roky := range(1, 25)                         ' [1; 2; …; 25]
uspora := 43316 CZK·1.03^(roky - 1)          ' počítá se po prvcích
CF := [-258875 CZK, uspora]                  ' řada uvnitř řady se rozvine
CF[1] =                                      ' první prvek (počítá se od 1)
NPV := npv(4 %, CF)                          ' první tok je teď (t = 0)
IRR := irr(CF) | %
doba := payback(CF)                          ' roky, lineárně v roce návratu
splatka := pmt(5 %, 20, 1000000 CZK)         ' anuita
rok := sum(Vyroba.E)                         ' sloupec tabulky jako řada
```

- Řada má všechny prvky stejné dimenze. S číslem nebo stejně dlouhou řadou se počítá po prvcích (`+ − · / ^`). Řady se neporovnávají (`<` je chyba).
- **Volné argumenty a extrémy (2026-11-05):** `sum(1, 2, 3)` a `mean(2, 4, 8)` berou čísla i řady za sebou; `sum(a, b)` s proměnnou `b` zůstává zápis teorie (`Σ` přes index). `max_of(M(x), x: 0 m .. L)` dá největší hodnotu s jednotkou, `min_of` nejmenší, polohu dají `maximize` a `minimize`.
- Funkce: `range(od, do[, krok])`, `sum`, `mean`, `len`, `cumsum`, `min`/`max` přes řadu, `npv`, `irr`, `pmt`, `payback`.
- Funkce čísla (`sqrt`, `abs`, `round`, `mod`, `log`, `norminv`, `tcdf` …) vezmou řadu po položkách, ostatní argumenty zůstanou: `tcdf(t, 5)`. Funkce listu taky, pokud její tělo řadu jako celek neumí; `each(f, v)` ji volá po položkách vždy.
- `round`, `floor`, `ceil` zaokrouhlují v jednotce hodnoty: `ceil(5.5 CZK)` je 6 CZK, `round(25.6 °C)` je 26 °C, `round(x, 2)` na dvě místa.
- **Celá čísla v poměru (2026-11-05):** `whole(v)` dá nejmenší celá čísla ve stejném poměru, první nenulové kladné. `whole(nullspace(A))` z matice prvků vyčíslí chemickou rovnici, třeba KMnO₄ + HCl na 2, 16, 2, 2, 5, 8.
- Statistika řad: `var`, `cov`, `corr` (i po sloupcích matice), `quantile`, `ranks` (shodné dělí průměr, Spearman je `corr(ranks(x), ranks(y))`). `min`, `max`, `argmin`, `argmax` berou i matici, `argmin` matice dá `[řádek, sloupec]`.
- Proložení: `F[k]` čte koeficienty každého druhu křivky, u `exp` je `F[1]` = a a `F[2]` = b z a·e^(b·x); u polynomu od nejvyšší mocniny. `fit_s(F)` je směrodatná odchylka bodů od křivky, `fit_se(F)` řada chyb koeficientů, `fit_r2(F)` R².
- `[m]` zůstává jednotkou; řada je vše ostatní v hranatých závorkách a smí mít jednotku za sebou: `[1, 2] m`.
- V tisku se dlouhá řada zkrátí: „[1; 2; 3; 4; 5; …; 24; 25] (25)“.
- **Roky a počty (2026-10-28):** celé číslo bez jednotky se čtyřmi číslicemi se píše bez mezery (`2030`, `1500`), v tisku, v ose grafu i v příkazové řádce, jak dovoluje ČSN 01 6910 a jak se letopočet píše vždy; od pěti číslic s mezerou (`12 450`). Číslo s jednotkou se seskupuje dál (`2 030 mm`, `1 500 Kč`).
- **Částky (2026-10-27):** spočtená částka v měně (Kč, CZK, EUR, USD) se ukazuje s haléři, jak je píšou české sbírky: `129 226,88 Kč`; celá část se nikdy nezaokrouhluje. Zadaná částka zůstává, jak je napsaná (`120 000 Kč`), `{decimals=…}` nebo `{digits=…}` na řádku má přednost. Vlastnosti výpočtu → Částky: s haléři (výchozí) / v celých jednotkách (`layout.json`, `money`: `cents` / `whole`). Před zaokrouhlením se číslo čte na 15 platných číslic, takže 129 226,875 je ,88, ne ,87 binárního souseda.

**Data:** `2026-09-29` (bez mezer; s mezerami je to odčítání) je absolutní čas jako absolutní teplota:
`datum − datum` dá dny, `datum + 30 d` dá datum, `(d_2 − d_1) | yr` dá roky, dvě data sečíst ani násobit nejde.
Funkce `date(2026, 9, 29)`, `year`, `month`, `day`; jednotky `wk`, `yr` (365,25 d; ne `a`, to je příliš časté jméno) a `mo` (měsíc = yr/12 = 30,4375 d, pro doby ve financích: `5 yr + 7 mo`; datum + `1 mo` není kalendářní měsíc, 2026-10-27).
Tabulky mají sloupce typu `date` (`2026-09-29` i `29.9.2026`); kurz k datu: `find_max(Kurzy, by: datum, where: r.datum ≤ d).EUR`.
Data se píší v jazyce tisku: „29. 9. 2026“.

### 7.1c Integrály, derivace a součty

```text
F := integral(q·x·(L − x)/2, x: 0 m .. L)       ' ∫₀ᴸ … dx
φ := derivative(w(x), x: L/2)                    ' d/dx w(x) v bodě x = L/2
κ := derivative(w(x), x: L/2, order: 2)          ' druhá derivace
y := derivative(sin(x), x: 0, order: 5)          ' vyšší řády derivací vzorce, do 10
S := sum(1/k², k: 1 .. 100)                      ' Σ přes k
```

- **Proměnná je vlastní** (jako v Calcpadu): `x` uvnitř volání nečte ani nemění `x` listu. Jméno proměnné se pozná, i když zní jako jednotka: v `integral(3·t², t: 0 s .. 2 s)` je `t` čas, ne tuna.
- **Jednotky** (jako v EngineeringPaper.xyz): integrál má jednotku integrandu krát proměnnou (`∫ q dx` z kN/m a m dá kN), derivace jednotku výrazu lomeno proměnnou (mm/m, u druhé mm/m²). Meze integrálu musí mít stejný rozměr.
- **Integrál:** adaptivní Gauss–Kronrod 7–15 (jako `$Area` v Calcpadu), relativní přesnost 10⁻¹⁰. Zvládá i slabé singularity v krajích (∫₀¹ 1/√x dx = 2). Silnou mocninnou singularitu na kraji (x^−0,999, kde skoro celá plocha leží blíž ke kraji, než může ležet jakýkoli bod) pozná z hodnot f ve vzdálenostech 10⁻⁸, 10⁻¹⁰ a 10⁻¹² intervalu (f ≈ C·d^p): kousek u kraje přičte přesně, C·δ^(p+1)/(p+1), zbytek integruje po desetinných úsecích; pro p ≤ −1 (∫₀¹ 1/x) je to chyba `E-INTEGRAL-DIVERGES` (od 0.7). Když přesnosti nedosáhne jinak (nespojitost), dá odhad s varováním `W-CALCULUS-ACCURACY`. Vrchol užší, než jsou rozestupy bodů pravidla (šířka 10⁻⁴ na intervalu 0 .. 1), může propadnout: rozdělte interval u něj. Opačné meze dají opačné znaménko.
- **Derivace:** centrální diference s Riddersovou (Richardsonovou) extrapolací (jako `$Slope` v Calcpadu), řád 1 nebo 2 (`order: 2`). Funkce musí být v okolí bodu spojitá a hladká.
- **Součet** `sum(f(k), k: a .. b)` přes celá čísla; `sum(řada)` zůstává.
- **Tisk:** ∫ s mezemi a dx, d/dx s bodem (|ₓ₌ₐ), Σ s indexem. V řádku dosazení se dosadí hodnoty (meze, q, L…), proměnná zůstane symbolem.
- Chyby: chybí proměnná nebo rozsah (`E-CALCULUS-FORM`), rozsah `a .. b` mimo proměnnou (`E-RANGE-PLACE`), meze s různou jednotkou (`E-UNIT-MISMATCH`), řád derivace jiný než 1 nebo 2 (`E-DOMAIN`).

**Kořeny a extrémy (2026-10-05):**

```text
r := roots(x^3 - 6·x^2 + 11·x - 6, x)           ' [1; 2; 3]
ω := roots(k - m·ω_0^2, ω_0)                     ' [−10; 10] Hz, jednotka z koeficientů
x_max := maximize(M(x), x: 0 m .. L)             ' kde je M největší: 2,5 m
M_max := M(x_max)
```

- **`roots(p, x)`** dá všechny kořeny mnohočlenu v `x` (nejvýš 20. stupně) jako řadu, i komplexní (`[1; 2j; −2j]`), reálné napřed a vzestupně. Koeficienty program najde z výrazu sám, jednotku `x` z nich (všechny členy musí mít stejný rozměr). Výpočet: Durand–Kernerova iterace a zpřesnění Newtonem. Jsou-li koeficienty přesné (celá čísla, zlomky, desetinná čísla, jak jsou zapsaná), dolaďuje se Newtonem na přesném mnohočlenu ve zlomcích (Wilkinsonův mnohočlen dá 1 … 20 přesně) a kořeny blízko u sebe se rozloží na činitele bez opakovaných kořenů (Yunův algoritmus): (x − 1)⁵ dá 1 pětkrát, (x − 1,1)² dvakrát 1,1, ne 1,1 ± 5·10⁻⁹ j. Z koeficientů jen zaokrouhlených (√2) dostanou blízké kořeny varování `W-ROOTS-CLOSE` (od 0.7). Co není mnohočlen, je chyba `E-ROOTS-POLYNOMIAL`.
- **`minimize(f(x), x: a .. b)`** a **`maximize`** dají místo v intervalu, kde je `f` nejmenší (největší), s jednotkou intervalu; hodnota je pak `f(x_min)`. Hledá se celý interval (400 bodů, pak zlatý řez kolem nejlepšího), takže se najde globální extrém v intervalu, ne nejbližší lokální. V tisku arg min / arg max s intervalem pod ním.

### 7.1d Matice a vektory

```text
K := [12 kN/m, 6 kN | 6 kN, 4 kN·m]      ' řádky oddělené |, prvky čárkou (česky středníkem)
F := [1 kN | 0 kN·m]                      ' sloupec: prvky s různými jednotkami
x := lsolve(K, F)                          ' x = [u; φ] = [0,3333 m; −0,5]
A := [4, -2 | -2, 4] kN/m                  ' jednotka za závorkou platí pro všechny prvky
A[1, 2]                                    ' prvek: řádek, sloupec (od 1)
ω² := eigenvals(K_s, M_s)                  ' vlastní kmitání: K·φ = ω²·M·φ
```

- **Zápis** jako v Calcpadu: řádky oddělené `|`. Matice s jedním řádkem je obyčejná řada `[a, b, c]`. **Jednotky po prvcích** (jako v EngineeringPaper.xyz): matice tuhosti může mít kN/m, kN i kN·m; jednotka za závorkou platí pro všechny prvky; `| kN` převede všechny prvky.
- **Operace:** `+` a `−` po prvcích (stejné rozměry), `·` a `/` číslem po prvcích, `A·B` a `A·v` jako maticový součin (jednotky v každém součtu musí souhlasit), `v·A` bere řadu jako řádek, `A^n`, `A^-1`. Řada se řadou se dál násobí po prvcích (peněžní toky); skalární součin je `dot(a, b)`.
- **Funkce** (modul „Matice a vektory“ v nápovědě F1): `transpose`, `det`, `inverse`, `lsolve(A, b)` (LU rozklad s výběrem hlavního prvku, `b` může být i matice), `identity(n)`, `rows`, `cols`, `row(A, i)`, `col(A, j)`, `diag`, `trace`, `dot`, `cross`, `norm`, `eigenvals(A)` / `eigenvals(K, M)` (Jacobiho rotace, zobecněná úloha přes Choleského rozklad M), `eigenvecs` (sloupce, největší prvek 1).
- **Přesnost (2026-11-09):** `cond` matice ve smíšených jednotkách (kN/m vedle kN·m) se počítá po přeškálování řádků a sloupců, jak ji řeší `lsolve`; v číslech SI by závisela na volbě jednotek o řády. Nad 10¹⁵ varuje W-COND-BEYOND-DOUBLE; `inverse` a `lsolve` rozliší singulární matici (E-MATRIX-SINGULAR) od téměř singulární (E-MATRIX-NEAR-SINGULAR); determinant mimo rozsah čísel varuje W-DET-OUT-OF-RANGE. Mocnina s exponentem od 10⁶ a základem, který není celé číslo, varuje W-POWER-PRECISION s počtem platných číslic, které zbývají ((1 + 1/n)ⁿ pro n = 10¹⁵ jich nemá žádnou); `exp` a `erfc` pod rozsahem čísel varují W-UNDERFLOW. Rovnice, kterou „splní“ jen podtečení (`solve x: exp(x) == 0`), je chyba E-SOLVE-UNDERFLOW, ne řešení. Ve složené jednotce jsou °C, Δ°C a K stejně velké a navzájem se krátí: `0.5 W/(m·°C)·15 Δ°C/(0.2 m)` je 37,5 W/m², `2 °C/m·3 m` je 6 Δ°C.
- **Jednotky výsledků:** `det`, `inverse` a `lsolve` potřebují matici, jejíž jednotky mají tvar *jednotka řádku × jednotka sloupce* (matice tuhosti ho má). Z ní plynou jednotky výsledku: řešení K·x = F má u posunu m a u pootočení žádnou jednotku. Vlastní čísla potřebují jednu jednotku pro celou matici; `eigenvals(K, M)` z N/m a kg dá 1/s² (ω²).
- **Řada má jeden rozměr** (kvůli financím a součtům); vektor s různými jednotkami se píše jako sloupec `[1 kN | 0 kN·m]`. Výsledek s různými jednotkami (řešení soustavy) se v tisku ukáže s jednotkou u každého prvku.
- **Tisk:** matice jako tabulka v hranatých závorkách, společná jednotka za závorkou; zapsaná matice (jen čísla) se ukáže jednou, jako zadaná hodnota.
- **Stavba matice (2026-11-05):** `matrix(f(i, j), i: 1 .. n, j: 1 .. m)` a `vector(f(i), i: 1 .. n)` z indexů položek. `sum(…, e: 1 .. m)` sčítá i matice a řady po položkách. `scatter(K_e, místa, n)` dá matici prvku na jejích místech v celku n×n (nebo sloupec zatížení); `0` mezi místy je pevný stupeň volnosti a vynechá se, místo uvedené dvakrát se sečte. Tuhost konstrukce je tedy `K := sum(scatter(k(e), místa(e), n), e: 1 .. m)`. Nuly z `scatter`, `matrix` a `sum` neurčují jednotku řádku ani sloupce, takže `lsolve` a `det` zvládnou i kN/m s kN·m. Řádek krát sloupec je číslo, řada před řádkem je sloupec (`b·transpose(b)`). Matice větší než 12×12 se v tisku zkrátí na rohy a rozměr.
- Chyby: nesouhlasí rozměry (`E-MATRIX-SHAPE`), není čtvercová (`E-MATRIX-SQUARE`), jednotky nemají tvar řádek × sloupec (`E-MATRIX-UNITS`), singulární matice (`E-MATRIX-SINGULAR`), vlastní čísla nesymetrické matice (`E-MATRIX-SYMMETRIC`).

### 7.1e Grafy

```text
M(x) := q·x·(L − x)/2
plot(M(x), x: 0 m .. L) | kN·m                     ' průběh funkce, jednotka osy y
plot(M(x), M_pl(x), x: 0 m .. L, title: "Momenty") ' více křivek na jedné ose, s popisem „Obr. n“
plot(v, x: t, kind: "points")                       ' naměřená data: y pro každý prvek řady x
plot(Vyroba.E, x: Vyroba.datum, kind: "bar")        ' sloupce tabulky, osa x s daty
plot(CF, kind: "bar", title: "Peněžní toky")        ' řada proti pořadí 1, 2, 3, …
plot(y(x), x: -3 .. 2, ylim: -20 .. 20)             ' osa y od .. do, co je mimo, se ořízne
plot(y(x), x: -3 .. 2, roots: true)                 ' kořeny křivky vyznačené na ose x
plot(y(x), x: -3 .. 2, symmetry: true)              ' osa souměrnosti (u paraboly x = −b/(2·a))
plot(y(x), x: -3 .. 2, extremes: true)              ' vrcholy (maxima, minima) se souřadnicemi [x; y]
plot(y(x), x: -3 .. 2, inflections: true)           ' inflexní body (y″ mění znaménko)
plot(y(x), x: -4 .. 4, area: x_2 .. x_1)            ' vyšrafovaná plocha pod křivkou a S = ∫ y dx
plot(y(x), x: -4 .. 4, tangent: 3)                  ' tečna v x = 3: k = y′(3), úhel α od osy x
plot(y(x), x: -4 .. 4, labels: "s=10,-20")          ' popisky posunuté myší (zapisuje program)
```

- **Graf mimo definiční obor svých částí (2026-10-13):** šrafování, body, tečna a rozsah osy y jsou nepovinné části grafu. Když některou nejde spočítat (posuvníkem do D < 0: kořeny nejsou reálné, plocha S mezi nimi neexistuje), graf ji vynechá s varováním (`W-PLOT-NO-AREA` …) a kreslí dál křivku, vrchol i tečnu; jakmile to jde, ukáže ji zase. Rozsah osy y, který by křivku skryl (méně než 5 % bodů v něm), se dočasně nepoužije (`W-PLOT-YLIM-HIDES`). Chybou zůstává jen špatně zapsaná část (`area: 1`). Kořeny x_1, x_2, které nejsou reálné, existují bez hodnoty: řádky s nimi se nespočítají, ale nejsou chybou.
- **Graf smí stát kdekoli (2026-10-13):** i nad tím, co kreslí (třeba hned pod vstupy s posuvníky); takový graf se nakreslí, až je spočtený celý list. `area: S` a `points: V` tam znamenají jména listu, i když zní jako jednotka (siemens, volt).
- **Graf je samostatný řádek** `plot(…)` (jako v Mathcadu a SMath oblast grafu, zápisem blíž Calcpadu `$Plot`). Přepočítá se s výpočtem; do proměnné ani do výrazu ho přiřadit nejde (`E-PLOT-PLACE`).
- **Proměnná je vlastní** jako u integrálu: `x` v `plot(M(x), x: 0 m .. L)` nečte `x` listu, a jméno se pozná, i když zní jako jednotka (`t`).
- **Rozsah** `x: a .. b` se rozdělí na 201 bodů (u `points` a `bar` na 11); jinak `samples: n` (2 až 2001). **Řada** `x: t` dá body v jejích prvcích; výraz, který na `x` nezávisí a je řadou stejné délky (sloupec tabulky), dá své prvky v pořadí. Bez proměnné je osa x pořadí prvků.
- **Jednotky:** osa x má jednotku rozsahu (`0 mm .. 5000 mm` → mm), osa y jednotku za `|`, jinak jednotku první hodnoty. **Graf má jednu osu y:** křivky různých rozměrů jsou chyba (`E-PLOT-UNITS`) s radou nakreslit dva grafy (dvě osy y svádějí ke klamnému čtení). Data na ose x se píší jako data.
- **Body bez hodnoty** (1/x v nule, odmocnina ze záporného čísla) jsou v křivce mezerou, graf se kvůli nim nezahodí. Chybějící proměnná nebo chybný zápis graf zastaví jako každý jiný řádek.
- **Druhy:** `kind: "line"` (výchozí; křivka s nejvýš 30 body ukáže i body), `"points"`, `"bar"`. Nejvýš 8 křivek (`E-PLOT-SERIES`).
- **Vzhled:** barvy v pevném pořadí ověřené pro barvoslepé, k tomu čárkování a tvary bodů, aby se křivky rozlišily i v černobílém tisku; legenda od dvou křivek, do čtyř křivek i jména na konci křivek. Osy s kulatými hodnotami (1, 2, 2,5, 5 × 10ⁿ), čísla podle jazyka tisku. Graf se kreslí jako SVG, ostrý v PDF i při zoomu.
- **V editoru** ukáže najetí myší svislou čáru a hodnoty všech křivek v nejbližším bodě. **Vložit → Graf** vloží graf poslední funkce jedné proměnné v listu (jinak ukázku `plot(sin(x), x: 0 .. 2·π)`).
- **Rozsah osy y (2026-10-12):** `ylim: -20 .. 20` (s jednotkou křivek, např. `ylim: 0 kN·m .. 50 kN·m`) nastaví osu y od .. do; bez něj osa sleduje hodnoty. Hodí se, když velké hodnoty na krajích zmenší důležitou část (průsečík s osou x). Co leží mimo, graf ořízne. V editoru pravé tlačítko na grafu → **Rozsah osy y…** (napsat `-20 .. 20` nebo `-20; 20`; prázdné = podle hodnot) a **Osa y podle hodnot**.
- **Kořeny v grafu (2026-10-12):** `roots: true` vyznačí, kde křivka protne osu x: kroužek v barvě křivky a nad ním hodnota `x = 1,07` (bez indexu, protože pořadí na ose nemusí odpovídat x₁, x₂ z výpočtu). Kořen se najde mezi body grafu se změnou znaménka a zpřesní se výpočtem funkce. Dotyk osy bez změny znaménka (dvojnásobný kořen) se vyznačí jen tehdy, když na něj padne bod grafu. V editoru pravé tlačítko na grafu → **Zobrazit kořeny**.
- **Osa souměrnosti (2026-10-12):** `symmetry: true` nakreslí čerchovaně svislou osu, podle které je křivka souměrná, s popiskem `x = −0,4`. Program ji hledá ve vrcholech křivky (u paraboly x = −b/(2·a)) a nakreslí ji jen tam, kde výpočet potvrdí, že křivka je na obou stranách stejná aspoň na pětině šířky grafu; u nesouměrné křivky (x³ − x) se neukáže nic. V editoru pravé tlačítko na grafu → **Zobrazit osu souměrnosti**.
- **Vrcholy v grafu (2026-10-12):** `extremes: true` vyznačí maxima a minima křivky (místa, kde je první derivace nulová, u paraboly její vrchol) kosočtvercem v barvě křivky se souřadnicemi `[−0,4; −10,8]`. Najdou se mezi body grafu a zpřesní výpočtem funkce. V editoru pravé tlačítko na grafu → **Zobrazit vrcholy (maxima a minima)**.
- **Plocha, tečna, inflexní body, popisky (2026-10-13):**
  - `area: a .. b` vyšrafuje plochu mezi první křivkou a osou x a napíše do ní `S = …` (absolutní hodnota integrálu; meze jako výraz, např. kořeny `x_2 .. x_1`).
  - `area: P` s integrálem listu (`P := abs(integral(y(x), x: x_2 .. x_1))`) vezme jeho meze i funkci pod integrálem a napíše jeho jméno a hodnotu z listu: `P = 14,91`. Stejně podle jména vzorce: `integral(y(x), x: -1 .. 2) {eq=Integral1}` a `area: Integral1` (`Integral1 = 27`). Integrál může stát nad grafem i pod ním; změna integrálu změní i šrafování.
  - `tangent: x₀` nakreslí tečnu první křivky v bodě x₀ a napíše `k = y′(x₀)` a úhel `α = arctg k` od osy x (v jednotkách os grafu). V editoru se bod tečny táhne myší po křivce: stojí na křivce ve stejném x jako ukazatel (nahoře i dole, bez přeskakování mezi větvemi); kde je křivka mimo osu y nastavenou rozsahem, zůstane na nejbližším viditelném místě; `tangent:` se přepisuje.
  - `inflections: true` vyznačí inflexní body, kde se mění prohnutí křivky (druhá derivace mění znaménko), kroužkem s křížkem a `[x; y]`.
  - `points: [x_v, y_v]` (česky `[x_v; y_v]`) vyznačí bod spočtený v listu tmavou tečkou se souřadnicemi; víc bodů po řádcích `[x₁, y₁ | x₂, y₂]`. V editoru pravé tlačítko na grafu → **Vyznačit bod z listu…**.
  - Plocha, která leží zčásti nad a zčásti pod osou x, se vyšrafuje dvojím šrafováním (pod osou červeně a opačně) a popisek ukáže integrál i obě části: `S = 29,33 (+29,54 / −0,2057)`; integrál je jejich rozdíl, plocha jejich součet.
  - Popisky bodů (kořeny, vrcholy, osa, inflexe, plocha, tečna) jdou v editoru přetáhnout myší jinam, aby neprotínaly křivku; posun se zapíše do `labels: "…"` (klíče `r0.1` druhý kořen první křivky, `e`, `a`, `i`, `s` plocha, `t` tečna) a platí i v tisku. Posunutý popisek vede tenká čára k jeho bodu. Popisky leží nad všemi značkami.
  - V editoru pravé tlačítko na grafu: **Vyšrafovat plochu pod křivkou** → **podle P := …** (integrály listu nad grafem), **Zadat meze od .. do…** (nabídne meze mezi kořeny), **Bez vyšrafované plochy**; **Tečna s úhlem od osy x**, **Zobrazit inflexní body**, **Popisky na původní místo**.
- **Umístění** jako u obrázku (11.1): `plot(M(x), x: 0 m .. L, place: "width=40% wrap=right dx=6% dy=8mm")`. Bez `place` má graf celou šířku. V editoru pravé tlačítko na grafu otevře menu obtékání a šířky, zúžený graf jde chytit myší a položit kamkoli na stránce (zápis `place` doplní program); klik bez tažení otevře řádek. `side=` je jen pro obrázky.
- Chyby: zápis (`E-PLOT-FORM`), druh (`E-PLOT-KIND`), rozsah pozpátku (`E-PLOT-RANGE`), počet bodů (`E-PLOT-SAMPLES`), řady různé délky (`E-PLOT-LENGTH`), umístění (`E-PLOT-POSITION`).

- **Úprava grafu myší a volby os (2026-11-03, podle LabPlotu 2):** všechno se zapisuje do řádku `plot(…)`, takže to platí i v tisku.
  - `xlim: 1 m .. 4 m` nastaví osu x od .. do; nad rozsahem `x: a .. b` se křivka spočítá znovu pro tento úsek (ostrá při jakémkoli přiblížení), rozsah v řádku zůstává, jak je napsaný. Nad řadou je to výřez osy.
  - **Shift + kolečko** přiblíží nad plochou obě osy kolem ukazatele, nad osou jen tuto osu; **Shift + tažení** posune, co graf ukazuje. Samotné kolečko dál posouvá stránku. Zapisuje `xlim` a `ylim`; pravé tlačítko → **Celý rozsah** je zase odebere. Neplatí pro sloupcové grafy, plochy a osu s daty.
  - `xlabel: "Poloha"`, `ylabel: "Moment"`: slova popisu osy místo jména; jednotku doplní program.
  - `xscale: "log"`, `yscale: "log"`: logaritmická osa, popisy na dekádách (u nejvýš dvou dekád i 2 a 5). Rozsah `x: a .. b` se vzorkuje stejně hustě v každé dekádě a musí začínat nad nulou (`E-PLOT-RANGE`). Nulu a záporné hodnoty ukázat nejde: v křivce jsou mezerou s varováním `W-PLOT-LOG-VALUES`.
  - `hline: M_Rd`, `vline: 2 m` (i řada `[1, 2] m`): čárkovaná vodorovná a svislá čára s popisem; osa y podle hodnot na vodorovnou dosáhne. Čára zapsaná číslem jde táhnout myší, čára zapsaná jménem drží jeho hodnotu.
  - `cursors: 1 m .. 3 m`: dvě místa osy x, která jdou táhnout; v grafu Δx a u každé křivky hodnoty v obou místech a Δ (jako kurzory v LabPlotu, ale vytiskne se to). Pravé tlačítko: **Měřit mezi dvěma místy…**
  - Chyby: osa jinak než od .. do nebo pozpátku (`E-PLOT-RANGE`), jiné měřítko než `log` a `linear` (`E-PLOT-KIND`), čára nebo meze v jiné jednotce než osa (`E-PLOT-UNITS`).

- **Poznámky a osy (2026-11-04):** poznámka v grafu je ve `style:` jako `n0.text=Maximum~zde n0.at=120,40` (`~` za mezeru, dále `n0.font`, `size`, `bold`, `italic`, `color`); přidává se pravým tlačítkem, přetahuje myší, klik otevře její okénko. Klik na osu nabízí `axis.xflip`, `axis.yflip` (obrácená osa), `axis.xstep=0.5`, `axis.ystep=10` (rozestup čísel) a `axis.zero` (čáry nulou).

- **Text grafu (2026-11-04):** `title: "…"` stojí pod grafem jako číslovaný popisek. Ve `style:` ho `title.place=top` přesune nad graf jako nadpis bez čísla, s vlastním `title.font`, `title.size`, `title.bold`, `title.italic`, `title.color` a `title.at`. V programu: klik na text grafu, Pod grafem / Nad grafem.

- **Vzhled po prvcích (2026-11-03):** klik na prvek grafu otevře **hned vedle něj malé okénko jen s tím, co ten prvek má**; změna je vidět hned a nic se nepotvrzuje (Esc nebo klik jinam zavře, Ctrl+Z vrátí). Popis osy: text, písmo, velikost, tučně, kurzíva, barva, u osy y vodorovně nebo svisle. Čísla na ose, legenda a názvy křivek: písmo, velikost, tučně, kurzíva, barva. Křivka: název, barva, tloušťka, čára, body. Klik na osu: barva a tloušťka. Dvojklik do plochy: mřížka, její barva a čára, pozadí, rámeček. Popisy os a legenda jdou přetáhnout myší. Proložená křivka otevírá dál své proložení. Vše se ukládá do `style:` řádku, takže to platí i v tisku: `yTitle.size=14 yTitle.bold yTitle.font=Times_New_Roman yTitle.color=#112233 yTitle.rotate=90 yTitle.at=10,-5`, `xTicks.…`, `yTicks.…`, `legend.…`, `names.…`, `axis.color`, `axis.width`, `grid.color`, `grid.width`, `grid.dash`, `plot.fill`, `s0.color`, `s0.width`, `s0.dash=solid|dash|dot|dashdot`, `s0.marker`, `s0.name=Název~křivky` (křivky se číslují od 0, v názvu `~` za mezeru, v písmu `_`).

- **Výška grafu (2026-10-12):** `place: "width=60% ratio=0.6"` dává poměr výšky k šířce (0,1–3). V editoru ho nastaví tažení za horní nebo dolní hranu vybraného grafu; boční hrany mění jen šířku, rohy obojí v poměru.
- **Implicitní křivka (2026-10-14):** rovnice místo funkce nakreslí křivku, na které platí: `plot(x^2 + y^2 == 25, x: -6 .. 6, y: -6 .. 6)` je kružnice. Potřebuje rozsah obou os; osy jdou přes celé zadané rozsahy a mají-li stejnou jednotku, graf dostane takovou výšku, aby měly stejné měřítko (kružnice je kulatá; tažení výšky to přepíše). Jde i vztah listu podle jména: `plot(Kruh, x: …, y: …)` (viz 9.2) a spolu s obyčejnými křivkami stejného rozměru: `plot(Kruh, y_p(x), x: -6 m .. 6 m, y: -6 m .. 6 m)`. Program hledá změnu znaménka levé minus pravé strany na mřížce 100 × 100 (marching squares) a úseky spojí do čar; přes pól (`y == 1/x` v nule) čáru nevede. Najetí myší ukáže souřadnice x a y. Kořeny, plocha a tečna platí jen pro obyčejné křivky. Chyba: chybí rozsah y nebo strany mají různé jednotky (`E-PLOT-IMPLICIT`).
- **Plocha nad x a y – mapa s vrstevnicemi (2026-10-19):** jeden výraz přes dva rozsahy (ne rovnice) nakreslí plochu z(x, y) jako barevnou mapu: `plot(w(x, y), x: 0 m .. a, y: 0 m .. b) | mm`. Hodnoty se počítají na mřížce 50 × 50 buněk (`samples: 30` jinak, nejvýš 200); kde výraz nemá hodnotu (`sqrt` záporného čísla, dělení nulou), zůstane v ploše díra. Barvy jdou plynule mezi body mřížky (bilineárně), přes ně vrstevnice s popsanými hodnotami a vpravo barevná škála s názvem a jednotkou. Vrstevnice jsou kulaté hodnoty uvnitř rozsahu, nebo `levels: [10, 20, 30] mm` (hodnoty v jednotce plochy), nebo `levels: 5` (kolik zhruba kulatých). `extremes: true` označí nejvyšší a nejnižší bod mřížky s hodnotou. Mají-li osy stejnou jednotku, mají i stejné měřítko (deska 4 × 2 m je dvakrát širší než vysoká). Barevná škála podle hodnot: jde-li plocha výrazně na obě strany nuly (momenty), modrá–bílá–červená se středem v nule, jinak od tmavé ke světlé; ve Vzhledu grafu i šedá (`style: "colormap=gray"`). Najetí myší ukáže x, y a z v tom místě. Chyby: špatné hodnoty vrstevnic (`E-PLOT-LEVELS`). Řezy a body: viz další odstavec.
- **Plocha ve 3D (2026-10-19):** `kind: "surface"` ukáže tutéž plochu prostorově: buňky mřížky jako stínované plošky (světlo zleva shora, kreslí se odzadu dopředu), v krabici se zadními stěnami a podlahou s mřížkou, popisy os na předních hranách, svislá osa z vlevo, barevná škála vedle. Pohled `view: "az=35 el=30"` (natočení kolem svislé osy −180 až 180°, výška pohledu 0 až 90°) zapisuje program sám: plocha se v editoru otáčí tažením myší a tisk ji ukáže tak, jak byla natočena. Pravé tlačítko: Plocha jako mapa / Plocha ve 3D, Pohled shora, Výchozí pohled. Mají-li osy x a y stejnou jednotku, mají i stejné měřítko; má-li ji i z (koule, elipsoid v metrech), je plocha ve skutečných proporcích (zploštělý elipsoid je plochý, vlny 0,2 m na 2 m jsou nízké); jen plocha mnohem nižší, než je široká (průhyb desky 4 cm na 4 m, výška pod 8 % půdorysu), se natáhne na čitelnou krabici, jinak by nebylo nic vidět. Bez společné jednotky se výška natáhne vždy. Počet popisků osy z se řídí její délkou. Do tisku se lépe hodí mapa (hodnoty se z ní odečtou), 3D je pro názor. Chyba: špatný pohled (`E-PLOT-VIEW`).
- **Vystředit rozsah x podle osy symetrie (2026-10-20):** `center: true` (pravé tlačítko na grafu: Vystředit rozsah x podle osy symetrie) posune rozsah x tak, aby osa symetrie první křivky byla uprostřed; šířka rozsahu zůstane, jak je napsaná, a řádek si napsaný rozsah ponechá (volbu jde vypnout). Osa se hledá i mimo rozsah (do dvojnásobku jeho šířky na každou stranu): vrchol paraboly 2·x² + 12·x + 5 v x = −3 dá z rozsahu 0 .. 10 rozsah −8 .. 2; z více os (kosinus) ta nejbližší středu. Křivka bez osy (přímka, lichá funkce) nechá rozsah a ohlásí `W-PLOT-NO-CENTER`.
- **Vložit → Graf… (2026-10-20):** dialog s druhem grafu: křivka funkce y(x) (i více funkcí v jednom grafu, kořeny, extrémy), body z naměřených dat, sloupcový graf, křivka z pojmenovaného vztahu, mapa s vrstevnicemi, plocha ve 3D. Nabízí jen druhy, pro které list něco má (funkci jedné či dvou proměnných, vztah {eq=…}, řadu čísel). Rozsahy os odhadne: funkci zkusí s jednotkami hodnot, které používá, a jako horní mez nabídne hodnotu listu té jednotky (deska: x: 0 m .. a, y: 0 m .. b); u vztahu ±1,5násobek jeho největší hodnoty. Popisek dá grafu číslo obrázku. Náhled ukazuje graf, jak se vytiskne; OK zapíše řádek plot(…) za řádek s kurzorem.
- **Řez plochou a body na ploše (2026-10-19):** `cut: y == 1 m` (nebo `cut: x == 2 m`) nakreslí na mapě i ve 3D čárkovanou čáru řezu s popisem „y = 1 m“ a pod grafem samostatný obrázek „Řez y = 1 m“ s průběhem z podél druhé osy (101 bodů, jako obyčejný graf, stejně široký jako plocha). Mají-li z a osa řezu stejnou jednotku (koule v metrech), jsou v grafu řezu ve stejném měřítku: řez koulí je půlkružnice, ne půlelipsa. Hodnota musí ležet v rozsahu osy, jinak `E-PLOT-CUT`. `points: [x_v, y_v]` (řádky `[x₁, y₁ | x₂, y₂]`) vyznačí body listu na ploše tečkou s hodnotou z v tom místě. Pravé tlačítko: Řez plochou… (píše se jako na papíře, „y = 1 m“), Zrušit řez.

### 7.1f Proložení naměřených bodů (2026-10-06)

```text
T_lin := fit(Mereni.T, x: Mereni.t)                     ' přímka (kind: "linear" je výchozí)
T_par := fit(Mereni.T, x: Mereni.t, kind: "poly2")      ' parabola
T_60 := T_par(60 s)                                      ' proložená křivka jako funkce
plot(Mereni.T, T_lin(x), T_par(x), x: Mereni.t)         ' body a křivky v jednom grafu
```

- **`fit(y, x: řada, kind: …)`** proloží body metodou nejmenších čtverců. Druhy: `linear` (a + b·x), `poly2` … `poly10`, `exp` (a·e^(b·x)), `power` (a·x^b), `log` (a + b·ln x); `exp`, `power` a `log` se prokládají na logaritmech a potřebují kladné hodnoty.
- **Postup jako na papíře (2026-10-15):** `fit(Mereni.T, x: Mereni.t, steps: true)` u přímky vytiskne metodu nejmenších čtverců: počet bodů n, součty Σt, ΣT, Σt², Σt·T, směrnici b₁ = (n·Σt·T − Σt·ΣT)/(n·Σt² − (Σt)²) a úsek b₀ = (ΣT − b₁·Σt)/n s dosazením. U polynomů (`poly2`, `poly3`, 2026-10-18) vytiskne součty Σx … Σx^(2·k), Σy … Σx^k·y, soustavu normálních rovnic n·b₀ + Σx·b₁ + Σx²·b₂ = Σy, … obecně i s čísly a nalezené koeficienty. U druhů prokládaných přes logaritmy (`exp`, `power`, `log`, 2026-10-23) nejdřív převod na přímku (ln y = b₀ + b₁·x, ln y = b₀ + b₁·ln x, y = b₀ + b₁·ln x), pak stejné součty z logaritmů (hodnot ve vlastní jednotce) a vzorce b₁, b₀ jako u přímky, u `exp` a `power` nakonec a = e^b₀. **Vlastní tvar křivky** (2026-10-23), jako `linfit` v Mathcadu: `Y := fit(D.y, x: D.t, form: [1, t, sin(ω·t)])` najde koeficienty kombinace c₀ + c₁·t + c₂·sin(ω·t) metodou nejmenších čtverců (nejvýš 10 funkcí, `E-FIT-FORM-SIZE`); funkce se píšou ve jménu sloupce x (`t` je tam jméno, ne tuna), každý koeficient dostane jednotku, se kterou je jeho člen v jednotce y, jména listu (ω) se v tisku dosadí. `kind` a `form` zároveň nejdou; postup (`steps`) u vlastního tvaru zatím ne. Konkurence (Mathcad `slope`/`intercept`/`linfit`, Excel `LINEST`) dává jen koeficienty; Calcpad a SMath regresi vestavěnou nemají.
- **Dialog Vložit → Proložit křivku… (2026-10-18):** vybere řady x a y (číselné sloupce tabulek a řady listu) a metodu ve dvou skupinách: *vystihnout body* (přímka, polynom stupně 2–10, exponenciála, mocnina, logaritmus: `fit`) a *projít všemi body* (lomená čára, kubický spline, pchip: funkce `jméno(x) := interp1/spline/pchip(…)`; polynom všemi body: `polyfit(x, y, n − 1)`). Metody, které se na body nehodí (málo bodů, nulové či záporné hodnoty pro logaritmus, x ve °C pro `power` a `log`), jsou zašedlé s vysvětlením. Volba „vypsat postup jako na papíře“ a **Graf**: nový graf bodů a křivky, *přidat do grafu* listu (křivka se zapíše nad něj a její volání do jeho řádku `plot(…)`, např. `plot(Body.y, P(x), L(x), y_pch(x), x: Body.x)`), nebo bez grafu. Vpravo náhled tisku spočtený jádrem s úpravami listu; OK je zapíše jako obyčejné řádky.
- **Úprava kliknutím na křivku (2026-10-18):** nad křivkou proloženou z bodů (řádek, jak ho píše dialog: `fit`, `polyfit`, `interp1`, `spline`, `pchip` nad řadami listu) se ukazatel změní na ručičku a údaje pod ním řeknou „Kliknutím na … upravíte proložení“. Kliknutí otevře týž dialog s jejím nastavením (Upravit proložení křivky); jméno zůstává, aby řádky, které křivku používají, platily dál, a OK přepíše její řádek na místě. Ostatní křivky se upravují v textu řádku.
- **Zkratky jako v MATLABu a NumPy (2026-10-18):** výpočet jako na papíře má přednost, ale kdo zná MATLAB, píše rovnou:

```text
P := polyfit(x, y, 3)                ' polynom 3. stupně (1 až 10); n + 1 bodů = polynom všemi body (Lagrange)
polyval(P, 2.5)                      ' totéž co P(2.5); polyval([1, 0, -2], 3) = 7 z koeficientů od nejvyšší mocniny
interp1(x, y, xi)                    ' lomená čára; 4. argument "nearest" | "spline" | "pchip", 5. "extrap"
spline(x, y, xi)                     ' kubický spline, konce not-a-knot (MATLAB spline, SciPy CubicSpline)
pchip(x, y, xi)                      ' kubika zachovávající tvar dat, nepřekmitne (SciPy PchipInterpolator)
```

  Rozdíly proti MATLABu: `polyfit` vrací funkci listu s jednotkami (ne holé koeficienty) a tiskne se jako `fit` (rovnice, R², s `steps: true` normální rovnice). `interp1` za krajními body nevrací NaN, ale chybu `E-INTERP-RANGE`, dokud se nedopíše `"extrap"`; `spline` a `pchip` pokračují jako v MATLABu. x se seřadí, opakované x je chyba (`E-INTERP-X`). Hodnoty ověřené proti NumPy a SciPy v `packages/core/tests/interpolation.test.ts`.
- **Výsledek je funkce** jedné proměnné, pojmenované po sloupci x (`t`), s koeficienty v jednotkách: `T_lin(t) = 20,7 °C + 0,428 Δ°C/s·t`. V tisku je pod voláním rovnice s čísly a **R²**.
- **x jako teplota ve °C (2026-10-18):** absolutní teplota (sloupec `T [°C]`, `37 °C`) se prokládá na **údaji teploměru**, od nuly své stupnice. Funkce je `P(T) = c₀ + c₁·(T − 0 °C) + c₂·(T − 0 °C)² + …`: T − 0 °C je rozdíl, takže `P(37 °C)` nehlásí `W-ABS-TEMP-MUL`, c₀ je hodnota při 0 °C a koeficienty v kΩ/°C, kΩ/°C² jsou tytéž, jaké dá `np.polyfit` na čísla 0 … 40. Tak se i vytisknou, čtenář dosadí 37. Volání v kelvinech dá totéž: `P(310.15 K) = P(37 °C)`. Stejně `exp` (a·e^(b·(T − 0 °C))). U °F je nula 0 °F. `log` a `power` logaritmují x a logaritmus údaje ve °C nedává smysl: chyba `E-FIT-ABS-X` s radou převést x na kelviny (`T_K := NTC.T | K`, pak je to termodynamická teplota bez příznaku absolutní). Kdo chce polynom v kelvinech, proloží také `T_K`.

```text
table NTC:
    | T [°C] | R [kΩ] |
    | 0 | 33.62 |
    | 10 | 20.17 |
    | 20 | 12.54 |
    | 30 | 8.037 |
    | 40 | 5.301 |
P := polyfit(NTC.T, NTC.R, 2)        ' P(T) = 33,2 kΩ − 1,389 kΩ/°C·(T − 0 °C) + 0,01754 kΩ/°C²·(T − 0 °C)²
R_37 := P(37 °C)                     ' 5,804 kΩ, bez varování
```

- **Graf:** když je osa x řada naměřených hodnot (`x: Mereni.t`), čárový graf nakreslí data jako **body** a funkci proměnné (`T_lin(x)`) jako **čáru** přes celý rozsah.
- Chyby: zápis (`E-FIT-FORM`), druh (`E-FIT-KIND`), málo bodů (`E-FIT-POINTS`), záporné hodnoty u logaritmických druhů (`E-FIT-POSITIVE`), body bez jednoznačné křivky (`E-FIT-SINGULAR`), logaritmus teploty ve °C (`E-FIT-ABS-X`).
- *Na později:* vlastní tvar s parametry (`fit(a + b·t + c·e^t, …)`), kosmetika tisku (osa podle sloupce, zápis záporných koeficientů).

### 7.2 Uživatelské funkce (F7)

```text
A_kruh(d) := π·d²/4
A := A_kruh(20 mm)          ' 314,2 mm²
σ(M, W) := M/W              ' česky: σ(M; W) := M/W
```

*Upřesněno při implementaci F7:*
- Funkce je hodnota listu. Při definici si zapamatuje hodnoty, které její tělo čte shora (např. `E`). Platí tak pravidlo „shora dolů“: funkce vidí jen to, co je nad ní, a nesmí volat sama sebe (chyba E-RECURSION).
- Když se změní hodnota, kterou funkce čte, nebo její tělo, přepočte se funkce i všechna volání.
- Parametry jsou v těle funkce jména, i když se píší jako jednotka (`m`, `t`, `s`, `d`). Mimo funkci je `m` zase metr.
- Jednotky se kontrolují až při volání: `A_kruh(20 mm)` dá mm², sečtení metrů a sekund v těle je chyba u volání.
- Funkci jde předat jako argument: `pouzij(g, x) := g(x)`.
- Jména vestavěných funkcí (`sqrt`, `pick`, …) jsou vyhrazená (E-RESERVED).
- V editoru napsané „=“ za hlavičkou nové funkce (`A_kruh(d) =`) se změní na „:=“.
- V tisku se definice ukáže jako vzorec bez dosazení a výsledku, hlavička česky s „;“: `σ(M; W)`.
- Celá mocnina zachová jednotku, se kterou hodnota přišla: `(20 mm)²` je 400 mm², ne 0,0004 m².

### 7.2a Znovupoužitelné bloky (F7)

Blok je hotový výpočet uložený v listu (`blocks/<Jméno>/`), například „prostý nosník“. Jeho vstupy se v textu bloku označí slovem `input`:

```text
# Prostý nosník                  ' text bloku
@version 1.2
input L := 5 m
input q := 12 kN/m
M_max := q·L²/8 | kN·m
```

V listu se blok volá jménem, vstupy se zadávají jménem a nezadané platí z bloku:

```text
N1 := Prosty_nosnik(L: 6 m; q: 10 kN/m)
M := N1.M_max                    ' 45 kN·m
```

- Výsledek volání nese všechny hodnoty bloku (`N1.M_max`, `N1.L`).
- Vstup musí mít stejný rozměr jako v bloku (E-BLOCK-INPUT). Neznámý vstup i nepojmenovaný argument je chyba.
- Blok smí použít jiný blok, ale ne sám sebe.
- Změna textu bloku nebo vstupu přepočte všechna místa, kde se blok volá.
- V tisku je u řádku odkaz „Výpočet bloku: Příloha C“. Každé použití bloku se vytiskne jako příloha s celým výpočtem pro zadané vstupy, aby kontrolor viděl, odkud výsledek je.
- V editoru: Vložit → Blok ze souboru… zkopíruje výpočet z jiného souboru do listu a vloží řádek s voláním a předvyplněnými vstupy. Bloky listu jsou vidět v panelu Vrstvy.

### 7.3 Podmíněná hodnota

```text
k := if(λ ≤ 0.2, 1.0, 0.8)
```

V tisku stojí jako na papíře pod složenou závorkou: hodnota a „pro λ ≤ 0,2“, poslední „jinak“; `if` v poslední větvi přidá další řádek závorky (2026-10-26). `floor(x)` a `ceil(x)` se tisknou ⌊x⌋ a ⌈x⌉.

Porovnává-li podmínka **řadu**, platí po prvcích (2026-10-23): `if(x > 0 m, x, 0 m)` dá řadu, v níž je každý prvek z větve, kterou jeho porovnání vybralo; větev řada dává svůj prvek (stejná délka), číslo samo sebe. Podmínky lze spojit `and`, `or`, `not`. S obyčejnou podmínkou se počítá jen vybraná větev jako dřív.

Plnohodnotné větvení a cykly (Calcpad `#if`, `#for`) **nejsou** v první verzi záměrně.
*Proč:* technický výpočet má být čitelný shora dolů. Složitější logika patří do tabulek, řešiče nebo zásuvných modulů.

---

## 8. Tabulky

### 8.1 Definice tabulky

Tabulky žijí v datové vrstvě listu (`tables/<Název>/schema.json` + `data.csv`). V textu výpočtu se na ně odkazuje jménem. Schéma:

```json
{
  "name": "Profily_IPE",
  "key": "oznaceni",
  "columns": [
    { "name": "oznaceni", "type": "text" },
    { "name": "h",  "type": "quantity", "unit": "mm" },
    { "name": "A",  "type": "quantity", "unit": "cm²" },
    { "name": "Iy", "type": "quantity", "unit": "cm⁴" },
    { "name": "Wy", "type": "quantity", "unit": "cm³" },
    { "name": "G",  "type": "quantity", "unit": "kg/m" }
  ],
  "image": "images/Profily_IPE/{oznaceni}.svg",
  "source": { "title": "Katalog výrobce XY", "retrieved": "2026-09-29" }
}
```

### 8.2 Práce s tabulkou

| Zápis | Význam | Fáze |
|---|---|---|
| `pick(T, "IPE 200")` | řádek podle klíčového sloupce. V editoru rozbalovací seznam s obrázkem. | F2 ✓ |
| `pick(T, G: 22.4 kg/m)` | řádek s přesnou hodnotou v libovolném sloupci | F2 ✓ |
| `profil.W_y` | hodnota sloupce, veličina s jednotkou ze schématu | F2 ✓ |
| `interpolate(T, λ: λ_rel)` | řádek **lineárně interpolovaný** podle sloupce λ (interpolují se všechny číselné sloupce); mimo rozsah extrapolace a varování. Stejná hodnota λ ve více řádcích (mřížka θ × n) je chyba, pro mřížku slouží `interpolate(T, θ: …, n: …)`; sloupec, který střídavě roste a klesá, zatímco tabulka je seřazená podle jiného, varuje W-TABLE-NOT-MONOTONIC (2026-11-09) | F2 ✓ |
| `interpolate(T, θ: 35 °C, n: 3)` | 2D (bilineární) interpolace v mřížce: tabulka má jeden řádek na bod (θ, n, k); chybí-li bod mřížky v okolí hodnoty, je to chyba | F9 ✓ |
| `find_min(T, by: G, where: …)` | řádek s nejmenším `G`, který splní podmínku | F2 ✓ |
| `find_max(T, by: …, where: …)` | obdobně | F2 ✓ |
| `filter(T, where: …)` | podmnožina řádků jako tabulka: `filter(Profily_IPE, where: r.W_y ≥ 300 cm³).G` je řada, na výsledek jdou `pick`, `find_min` i další `filter`; v tisku jsou vybrané řádky pod vzorcem (2026-10-11) | F10 ✓ |

*Upraveno při implementaci F2:* původně navržené `lookup(T, x: λ, y: χ)` nebylo jednoznačné (kde je zadaná hodnota?). Nově `interpolate(T, λ: 0.4)` vrací celý interpolovaný řádek a hodnota se čte stejně jako u `pick`: `interpolate(Krivka, λ: 0.4).χ`. Přesný odečet bez interpolace je `pick(T, λ: 0.4)`.

Prázdné buňky: čtení prázdné buňky je chyba `E-TABLE-EMPTY`. V `find_min`/`find_max` se řádky, kterým pro podmínku chybí hodnota, přeskočí a program ohlásí jejich počet (`W-TABLE-ROWS-SKIPPED`).

**`where` podmínka** se vyhodnotí pro každý řádek. Uvnitř podmínky se `r` odkazuje na zkoušený řádek (případná proměnná `r` z listu je uvnitř podmínky zastíněná):

```text
profil := find_min(Profily_IPE, by: G,
                   where: q·L²/8 / r.Wy ≤ material.fy)
```

*Proč:* uživatel nemusí přepisovat výpočet do jiné formy. Podmínka je běžný výraz.

### 8.3 Import tabulek

- **CSV** (oddělovač `;`, `,` nebo tabulátor se pozná automaticky, desetinná čárka i tečka).
- **Excel (.xlsx)** včetně výsledků vzorců. **Obrázek vložený v Excelu nad řádkem záznamu se stane obrázkem tohoto záznamu** (uloží se do `images/<Tabulka>/` a propojí přes sloupec `obrazek`).
- Jednotky se čtou z hlavičky: `Wy [cm³]`, `h (mm)`, i `cm3` → `cm³`. Neznámá jednotka se ohlásí (`W-TABLE-UNIT`), nikdy se nehádá.
- Číselný sloupec = všechny neprázdné buňky jsou čísla; jinak textový.
- Uvnitř listu se tabulka ukládá jako `schema.json` + `data.csv` s desetinnou tečkou.

**Inspirace:** Calcpad UI mode (`#UI` rozbalovací výběry) ukazuje, že výběr ze seznamu má smysl přímo ve výpočtu. U nás je ale **zdrojem výběru tabulka v listu**, ne pevný seznam v kódu.

---

### 8.4 Tabulka v listu (2026-10-06)

**Úprava v mřížce (2026-10-09):** klik na tabulku v listu ji otevře jako mřížku buněk (Enter dolů, na posledním řádku přidá řádek; Shift+Enter nahoru; Tab vpravo; Esc konec). Záhlaví se píše `název [jednotka] {formát}`. Zápis v textu se při tom zarovná do sloupců. Novou tabulku vloží Vložit → Tabulka v listu.

```text
table Mereni:
    | t [s] | T [°C] {0.0} | poznamka |
    | 0     | 20.1         | start    |
    | 10    | 25.3         |          |
```

- **Obecná tabulka přímo ve výpočtu** (naměřené body, vlastní data); katalogové tabulky (profily, materiály, průměry nýtů) zůstávají ve vrstvě Data. Řádek `table Jmeno:` a pod ním odsazené řádky `| … |` (v editoru Shift+Enter); první řádek je záhlaví: jméno sloupce, jednotka v `[ ]`, formát čísel v `{ }` (`{0.0}` jedno desetinné místo, `{0}` žádné).
- **Ve výpočtu** je to tabulka jako z vrstvy Data: `Mereni.T` je řada v °C, `Mereni.t[3]` jedna hodnota, fungují `pick`, `find_min`, `interpolate`. Sloupec samých čísel je číselný, sloupec samých dat (`2026-06-30`, `30. 6. 2026`) je datumový, jiný textový; prázdné řádky se přeskočí. Podle data jde vybírat (`pick(Kurzy, 2026-06-30)`), hledat (`find_max(Kurzy, by: datum)`), filtrovat i interpolovat; `Kurzy.datum` je řada dat (2026-11-11, i u tabulek z CSV a Excelu).
- **V tisku** tabulka se záhlavím a jednotkami, čísla podle formátu a vpravo.
- **Tabulka na šířku (2026-10-15):** `table Pavlik: {across}` vytiskne každý sloupec jako řádek: jméno a jednotka vlevo, hodnoty vedle sebe, jako tabulky naměřených hodnot ve sbírkách. Víc než 12 hodnot se zalomí do dalšího pásu pod ním. Pro výpočet je to stejná tabulka. V editoru pravé tlačítko na tabulce → **Tabulka na šířku (hodnoty vedle sebe)**.
- **Počítaný sloupec a součty (2026-10-10), např. rekapitulace zatížení:**

  ```text
  γ_G := 1.35
  table Stale:
      | polozka | h [mm] | ρ [kN/m³] | g_k [kN/m²] = h·ρ | g_d [kN/m²] = g_k·γ_G |
      | dlažba  | 10     | 22        |                   |                       |
      | beton   | 150    | 25        |                   |                       |
      | Celkem  |        |           | Σ                 | Σ                     |
  g := sum(Stale.g_d)
  ```

  - Vzorec stojí v záhlaví za `=`. Prázdné buňky sloupce se spočtou po řádcích ze sloupců téhož řádku a z hodnot listu nad tabulkou. Vyplněná buňka platí, jak je napsaná (ruční výjimka). Sloupce se počítají zleva, takže vzorec smí číst počítaný sloupec vlevo od sebe. Ve vzorci mají jména sloupců přednost před jednotkami (`h` je výška, ne hodina).
  - Výsledek se převede na jednotku záhlaví. Jiný rozměr je chyba `E-TABLE-FORMULA`.
  - Buňka `Σ` sečte sloupec od posledního řádku součtů, takže jde i o mezisoučty (stálé, proměnné). Řádek součtů nepatří mezi data: `sum(Stale.g_d)` sečte jen řádky položek.
  - V tisku je vzorec pod záhlavím sloupce a řádek součtů tučně s čarou nad ním. Jména sloupců se sázejí jako ve vzorcích (g_k s indexem).
- **Předchozí řádek a tabulka z rozsahu (2026-11-05), např. splátkový kalendář:**

  ```text
  table S: {rows=1..n}
      | k | i = prev(B, P)·r | B = prev(B, P)·(1 + r) - pay |
  ```

  - `{rows=1..n}` udělá řádek pro každé celé číslo a to číslo stojí v prvním sloupci, není-li počítaný. `{rows=n}` počítá od 1. Meze smějí číst jména nad tabulkou, nejvýš 100 000 řádků. Řádky napsané ručně jsou první z nich (začátek, výjimka), řádek součtů zůstává na konci.
  - `prev(B)` je buňka sloupce `B` o řádek výš. Počítá se po řádcích zleva, takže se smí číst i sloupec vpravo. V prvním řádku platí `prev(B, P)` nebo ručně vyplněná buňka; jinak `E-PREV-START`. Argument musí být jméno sloupce a `prev` mimo vzorec sloupce je chyba `E-PREV-PLACE`.
- *Na později (kosmetika):* úprava v mřížce přímo v listu, formáty jako v Excelu (procenta, vědecký zápis, zarovnání, tučně, pozadí) z nabídky pravého tlačítka.

### 8.4b Soustavy diferenciálních rovnic a hledané číslo (2026-11-05)

```text
solve (a(t), b(t)): a′ == -k_1·a + k_2·b, b′ == k_1·a - k_2·b in 0 s .. 60 s
    a(0 s) == 1 mol/l
    b(0 s) == 0 mol/l

solve w(x), P: E·I·w″ + P·w == 0 in 0 m .. L
    w(0 m) == 0 m, w(L) == 0 m, w′(0 m) == 0.01
    guess P = 800 kN
```

- Víc křivek téže proměnné se píše do závorky, čísla hledaná spolu s nimi za ně. Každá rovnice je lineární v nejvyšších derivacích, ty se smějí míchat (`L_1·i_1′ + M·i_2′ == u`).
- Podmínek je tolik, kolik je derivací všech křivek dohromady, plus jedna na každé hledané číslo. U kritické síly tak přibývá podmínka velikosti tvaru (`w′(0 m) == 0.01`), jinak by nulová křivka vyhověla každému `P`.
- Hledané číslo musí mít odhad `guess`, a právě ten rozhoduje, který tvar vyjde: u prutu `P ≈ π²EI/L²` první, `4π²EI/L²` druhý.
- Výsledkem jsou funkce `a(t)`, `b(t)`, `w(x)` s derivacemi a číslo `P`. Osamělá síla a vnitřní podpora se řeší jinak, přes nosníky.

### 8.4c Nosníky, rámy a průřezy (2026-11-05)

```text
N := beam(L: 10 m, EI: 20 MN·m^2, pins: [0 m, 6 m], fixed: [10 m], hinges: [8 m], q: 5 kN/m, at: [3 m], F: [20 kN])
M_max := N.M_max
plot(beam_M(N, x), x: 0 m .. 10 m)
```

- Deformační metoda, přesná v uzlech a bez sítě: víc polí, vetknutí, klouby, převisy, osamělé síly a momenty, `q` jako číslo nebo funkce. Dolů a s tahem dole je kladně, `dM/dx = V`.
- Výsledek je záznam: `N.R` reakce nahoru v pořadí podpor (místa `N.R_at`), `N.R_M`, `N.M_max`, `N.M_min`, `N.V_max`, `N.w_max`; křivky `beam_M(N, x)`, `beam_V`, `beam_w`, `beam_slope`.
- `frame(nodes: U, members: P)` počítá rovinný rám nebo příhradovinu ze dvou tabulek, `i_section(h, b, t_w, t_f, r)` průřezové charakteristiky profilu I.
- **V tisku:** na rozdíl od vzorců se tu postup nedá ověřit očima, proto tisk ukáže reakce u řádku a rovnováha celku se kontroluje (`W-BEAM-EQUILIBRIUM`). Nezávislou kontrolu dává vrstva Python.

### 8.4d Speciální funkce, náhoda, grafy statistiky (2026-11-05)

- `integral(f(x), x: 0 .. ∞)`, také `inf` a `-∞`. Co neubývá dost rychle, je chyba `E-INTEGRAL-DIVERGES`, ne číslo.
- `gamma`, `lgamma`, `beta`, `erf`, `erfc`, `besselj`; rozdělení s parametry `normpdf`, `normcdf(x, μ, σ)`, `norminv(p, μ, σ)`, `exppdf`, `expcdf`, `wblpdf`, `wblcdf`, `lognpdf`, `logncdf`, `gampdf`, `gamcdf`, `hygepdf`, `hygecdf`.
- `minimize(s(a, b), a: 500, b: 1e-4)` hledá od odhadů přes víc proměnných a vrátí řadu poloh; `maximize` stejně.
- `rnd(n, semínko, a, b)` a `rndn(n, semínko, μ, σ)`: náhodná čísla, opakovatelná semínkem. Výpočet je tak stále ověřitelný.
- `plot(v, kind: "hist", bins: 10)`, `plot(a, b, kind: "box")`, `plot(y, x: t, kind: "points", errors: e)`; `hist_counts`, `hist_centers`, `box_values` dají čísla grafu.

### 8.4a Buňky: řádky vedle sebe (2026-10-12)

Řádek stránky může mít víc buněk: text a vedle něj definici, dva výsledky, krátké výpočty ve sloupcích. Každá buňka je obyčejný řádek zápisu.

```text
"Zatěžující síla"
F := 1600 N {beside}
```

- V editoru: **Tab** na konci otevřeného řádku přidá vpravo novou buňku; pravé tlačítko na řádku → **Dát vedle předchozího řádku** / **Na samostatný řádek**; prázdná buňka zmizí Backspacem.
- Značku `{beside}` na konci řádku píše program; ručně ji psát není třeba. Řádek se značkou stojí vedle řádku nad sebou, a tak dál, dokud řádky značku mají.
- V tisku i v editoru stojí buňky vedle sebe na jedné stránce; poslední buňka zabere zbytek šířky.

### 8.5 Pozice výpočtu (2026-10-11)

Statický výpočet se člení na pozice (německá „Positionsstatik“): Pos. 1 Stropní deska, Pos. 2 Průvlak… Každá pozice počítá se svými jmény, reakce jedné pozice je zatížením další.

```text
## Stropní deska {pos}          ' v tisku: Pos. 1  Stropní deska
q := 5 kN/m
L := 4 m
A := q·L/2
## Průvlak {pos}                ' Pos. 2
F := Pos1.A                     ' reakce stropu; v tisku A (Pos. 1)
L := 6 m                        ' L smí znovu: jména Pos. 1 skončila s ní
A := F/2
## Sloup {pos=7}                ' číslo podle projektu; {pos=3a} pro vloženou pozici
N := Pos2.A + Pos1.A
```

- `{pos}` za nadpisem (v editoru pravé tlačítko na nadpisu → Začíná pozici výpočtu) otevře pozici. Čísluje se 1, 2, 3; zadané číslo (`{pos=7}`) číslování posune, označení jako `3a` ne.
- Jména definovaná v pozici platí do začátku další pozice. Potom jsou hodnotami pozice: `Pos1.A`. Jména nad první pozicí (materiály, součinitele) platí všude.
- Poslední pozice svá jména drží až do konce listu, takže je vidí i ostatní vrstvy a živé hodnoty plátna.
- **Číslování stran po oddílech (2026-10-11):** Vlastnosti výpočtu → Číslování stran → Po oddílech. Každá pozice (bez pozic nadpis nejvyšší opakované úrovně, např. `##`) a každá příloha začne na nové straně; strany pozice 2 jsou Strana 2.1, 2.2 (v závorce pořadí v celém tisku), přílohy A.1, A.2, strany před prvním oddílem 1, 2. V záhlaví je vedle názvu listu i název oddílu (Pos. 2 Průvlak).

### 8.6 Varianty výpočtu (2026-10-25)

Více variant téhož výpočtu (průřezy, materiály, rozpětí) v jednom listu: varianty jsou řádky tabulky, list počítá se zvolenou a `compare` je porovná vedle sebe.

```text
table Varianty: {variants=B}
    | varianta | b [mm] | h [mm] |
    | A        | 200    | 300    |
    | B        | 250    | 400    |
    | C        | 300    | 500    |
M := 120 kN·m
W := b·h^2/6 | mm^3
σ := M/W | MPa
check "Ohyb": σ ≤ 20 MPa
porovnani := compare(Varianty, W, σ)
```

- `{variants}` za hlavičkou tabulky z ní dělá tabulku variant. První sloupec jmenuje varianty, ostatní sloupce jsou **vstupy listu**: `b` a `h` mají hodnotu ze zvoleného řádku a jinde v listu se už nedefinují (to je `E-REDEFINED`). Zvolená varianta je `{variants=B}`, bez `=B` první řádek. Neznámá varianta je `E-VARIANT-UNKNOWN`.
- Celý list (text, dosazení, posudky) se tiskne pro zvolenou variantu. V tisku je její řádek tabulky zvýrazněný a pod tabulkou věta „Výpočet pokračuje s variantou B.“
- `compare(Varianty, W, σ)` spočítá list znovu pro každou variantu a vytiskne tabulku: varianta, zadané hodnoty, největší využití posudků `η_max` a `✓` / `✗`, zda vyhoví všechny posudky. Řádek zvolené varianty je zvýrazněný. Jména mohou být kdekoli v listu, i pod řádkem `compare`. Varianta, kterou nejde spočítat celou, má prázdné buňky a varování `W-COMPARE-FAILED`.
- `compare` je samostatný řádek (definice nebo jen výraz). Ve výrazu je to `E-COMPARE-PLACE`, první argument musí být tabulka variant (`E-COMPARE-TABLE`), ostatní jména hodnot (`E-COMPARE-ARG`). Výsledkem je tabulka, takže `porovnani.σ` je řada a funguje `find_min(porovnani, by: σ, …)`.
- V editoru pravé tlačítko na tabulce → **Varianty výpočtu (sloupce jsou vstupy)** a **Počítat s variantou A / B / C**. Přepočet je přírůstkový: každá varianta má svůj výpočet a při změně se přepočítá jen to, co se změnilo.
- *Proč ne více listů nebo vrstev:* kontrolor vidí v jednom tisku jak zvolenou variantu se všemi kroky, tak srovnání ostatních. Varianty, které se liší jen čísly, nepotřebují kopii celého výpočtu.

## 9. Řešič rovnic (F8)

```text
solve x:  x² + 2·x == 8          in 0 .. 10
solve (I_1, I_2):
    U_1 == R_1·I_1 + R_3·(I_1 - I_2)
    U_2 == R_2·I_2 + R_3·(I_2 - I_1)
    guess I_1 = 1 A, I_2 = 1 A
```

- Jedna neznámá s intervalem: **ohraničená metoda** (bisekce + Anderson–Björck, **převzato z Calcpadu `$Root`**). Spolehlivá, vždy najde kořen, pokud v intervalu je.
- Soustava: Newton-Raphson s numerickým Jakobiánem a počátečním odhadem `guess` (**inspirace EPX „system cell“ s guess hodnotami**, ale bez symbolického SymPy).
- Jednotky se hlídají i v řešiči.
- Nenalezené řešení je **chyba s vysvětlením**, ne tiché NaN.
- **Soustava bez odhadu (2026-10-05):** když Newton z výchozích hodnot nedokonverguje, program zkusí neznámé bez vlastního odhadu znovu z jiných velikostí a znamének (každou trochu jinak, aby Jakobián nezůstal singulární). Jednotky neznámých soustavy dál dává `guess`.

*Upřesněno při implementaci F8:*
- Rovnice soustavy stojí na odsazených řádcích pod `solve` (v editoru Shift+Enter), nebo na jednom řádku oddělené čárkou (česky středníkem): `solve (x; y): x² + y² == 25; y == x + 1 guess x = 1; y = 1`.
- Neznámá dostane jednotku z intervalu (`in 0 s .. 10 s`) nebo z odhadu (`guess I_1 = 1 A`). Bez nich je bezrozměrná a začíná na 1.
- **Rovnice proti nule:** `solve (X_1, X_2): δ_10 + δ_11·X_1 == 0, …` – nula zapsaná bez jednotky má jednotku druhé strany (jako v součtu a porovnání); jiné číslo bez jednotky je dál chyba `E-UNIT-MISMATCH` (2026-10-26).
- **Jednotka výsledku:** `solve M_b: Trimoment | kN·m` ukáže neznámou v kN·m (z rovnice by moment vyšel v J) a v té jednotce se dosazuje i do řádků pod ním; jednotka jiné dimenze je chyba `E-TARGET-UNIT` (2026-10-26).
- Neznámé jsou od řádku `solve` obyčejné hodnoty listu (i když se píší jako jednotka, např. `t`). Nad ním je použít nejde (E-DEFINED-LATER) a nesmí být definované dřív (E-REDEFINED).
- Když konce intervalu nemají opačné znaménko, řešič hledá změnu znaménka uvnitř intervalu (najde kořen nejblíž dolní mezi). Body, kde rovnice nemá hodnotu (dělení nulou, mimo definiční obor), přeskočí.
- Chyby: jiný počet rovnic než neznámých (E-SOLVE-COUNT), bez kořene v intervalu (E-SOLVE-NO-ROOT), Newton nekonverguje (E-SOLVE-NO-CONVERGENCE, zkuste jiný odhad), rovnice na sobě závisí (E-SOLVE-SINGULAR), strany rovnice s jinou jednotkou (E-UNIT-MISMATCH).
- V tisku jsou rovnice se znakem „=“, u jedné neznámé i interval („0 ≤ x ≤ 10“) a pod nimi nalezené hodnoty.
- Pozor na zápis `2 m/s²·t²`: za číslem vyhrávají jednotky, takže `t` je tu tuna. Správně je `(2 m/s²)·t²`.
- **Vyjádření vzorcem (2026-10-05):** jednu neznámou program nejdřív vyjádří vzorcem: `solve L: M_Ed == q·L²/8` dá `L = √(8·M_Ed/q)`, `solve d: τ_dov == 16·M_k/(π·d³)` dá `d = ∛(16·M_k/(τ_dov·π))`. Umí to s `+ − · /`, mocninou s pevným exponentem, `√ ∛`, `exp`, `ln`, `log10`, `sin`, `cos`, `tan`, `abs`, a s neznámou zapsanou víckrát, když je rovnice lineární nebo kvadratická. Neznámá dostane jednotku ze vzorce, interval ani odhad nejsou potřeba. Kde vzorec najít nejde (`x·exp(x) == 3`, soustavy), řeší se numericky jako dřív.
- **Víc kořenů:** každý se dosadí zpět do rovnice. Vybere interval (kořen nejblíž dolní mezi), jinak odhad `guess` (nejbližší), jinak jediný kladný. Dva kladné bez intervalu jsou chyba `E-SOLVE-ROOTS`, která oba vypíše.
- **V tisku** je pod rovnicí vyjádřený vzorec, dosazení a výsledek (vzorec ze samých čísel se vynechá). V editoru pravé tlačítko na řádku `solve` nabídne **Vložit vzorec jako definici**: řádek se nahradí definicí `L := sqrt(8·M_Ed/q)` s komentářem, z jaké rovnice vznikla.
- **Derivace funkce listu v rovnici (2026-10-12):** `solve x_v: y′(x_v) == 0` (vrchol paraboly `y(x) := a·x^2 + b·x + c`) napíše derivaci jako na papíře: `y′(x_v) = 0`, `2·a·x_v + b = 0`, `x_v = −b/(2·a) = −4/(2·5) = −0,4`; pak `y_v := y(x_v)` dá −10,8. Derivaci program sestaví podle pravidel (součet, součin, podíl, mocnina, √, sin, cos, tan, exp, ln); co takto zderivovat nejde, řeší numericky jako dřív. Funkce listu se v `solve` rozepíše i bez derivace (`y(x) == 0` → `a·x² + b·x + c = 0`).
- **Podmínky řešení (2026-10-12):** `solve x ∈ ℝ, x > 0: a·x² + b·x + c == 0` řeší jako na papíře. Obor `∈ ℝ` (jen reálné kořeny) nebo `∈ ℂ` (i komplexní), `∈ ℕ` (přirozená 1, 2, …), `∈ ℕ₀` (i nula; psáno též `ℕ_0`) nebo `∈ ℤ` (celá; kořen jen bezrozměrný, s jednotkou se vyřadí; ASCII `R`, `C`, `N`, `N0`, `Z`), za ním čárkou (česky středníkem) podmínky, které kořen musí splnit (`x > 0`, `x ≠ 1`, `x ≤ 10 m`); interval `in a .. b` platí jako další podmínka. Program najde všechny kořeny a každý ponechá nebo vyřadí. Kvadratickou rovnici tiskne s diskriminantem: `D = b² − 4·a·c = 4² − 4·5·(−10) = 216`, `x₁,₂ = (−b ± √D)/(2·a) = (−4 ± √216)/(2·5)`, `x₁ = 1,07`, `x₂ = −1,87 — nevyhovuje podmínce x > 0`, `⇒ x = 1,07`. Při `D < 0` a oboru ℝ napíše „D < 0: rovnice nemá v ℝ řešení“ a neznámá nemá hodnotu (není to chyba listu); v ℂ dá `x₁,₂ = −0,4 ± 1,356j`. Tisk kvadratické rovnice končí vrcholem paraboly `V = [−b/(2·a); −D/(4·a)]` s dosazením (2026-10-13). Ryze kvadratická rovnice (bez členu s x: `5·x² − 20 = 0`, `x² + y² = r²` pro y) se tiskne bez diskriminantu a vrcholu, jako na papíře: `y₁,₂ = ±√(r² − x²) = ±√(5² − 3²)` (2026-10-14). Ponechaný kořen je hodnota neznámé, ponechané kořeny jsou řada (`x[1]`, `x[2]`). Kořeny, jak je tisk čísluje, jsou i jména pro další výpočet: `x_1`, `x_2` (také kořen vyřazený podmínkou; komplexní jen v ℂ; jméno, které list definuje sám, zůstává jeho). Plocha mezi křivkou a osou x mezi kořeny: `S := abs(integral(y(x), x: x_2 .. x_1))`. Jen jedna neznámá a jedna rovnice (`E-SOLVE-CONDITIONS`). Znaky `±`, `∈`, `ℝ`, `ℂ` jsou na liště Operátory; místo `ℝ`, `ℂ` jde psát `R`, `C`. Bez podmínek zůstává `solve x:` jako dřív (jeden kořen: z intervalu, odhadu nebo jediný kladný). Obecnou rovnici jde zapsat jako funkci listu a řešit jejím jménem: `y(x) := a·x^2 + b·x + c`, `solve x ∈ ℝ, x > 0: y(x) == 0`; tisk ji rozepíše (`a·x² + b·x + c = 0`, pak s čísly `5·x² + 4·x − 10 = 0`) a pokračuje diskriminantem. Graf téže funkce: `plot(y(x), x: -3 .. 2)`.
- **Nerovnice (2026-10-06):** `solve d: S_min ≤ π·d²/4` (také `<`, `>`, `≥`, `<=`, `>=`) najde hranici neznámé jako u rovnice a zkouškou těsně nad ní a pod ní určí, na které straně leží řešení; znaménko se tak otočí samo i při dělení záporným číslem (`-2·x ≤ 4` dá `x ≥ −2`). V tisku jako ve sbírce: `S_min ≤ π·d²/4 ⇒ d ≥ √(4·S_min/π) = … = 5,473 mm`. Neznámá dostane hodnotu hranice (nejmenší, či největší přípustnou). Jen jedna neznámá a jedna nerovnice (`E-SOLVE-INEQUALITY`); kde nerovnice platí na obou stranách hranice nebo na žádné (`x² ≥ 0`), chyba `E-SOLVE-SIDE`.

### 9.0a Diferenciální rovnice s okrajovými podmínkami (2026-10-11)

Ohybová čára nosníku bez tabulkových vzorců:

```text
q := 10 kN/m
L := 6 m
E := 210 GPa
I := 8360 cm^4
M(x) := q·x·(L − x)/2
solve w(x): E·I·w″ == −M(x) in 0 m .. L
    w(0 m) == 0 m
    w(L) == 0 m
w_max := w(L/2) | mm                 ' 9,612 mm = 5·q·L⁴/(384·E·I)
φ_A := w′(0 m)                       ' natočení v podpoře
plot(w(x), x: 0 m .. L) | mm         ' průhybová čára
```

- `solve w(x): …` hledá funkci. Derivace se píší jako v knize: `w′ w″ w‴ w⁗` (tlačítka ′ a ″ v liště Operátory; obyčejný apostrof je komentář). Interval `in a .. b` je povinný.
- Rovnice řádu n potřebuje n okrajových podmínek na funkci nebo její derivace v libovolných bodech intervalu: podpora `w(0 m) == 0 m`, vetknutí navíc `w′(0 m) == 0`, volný konec konzoly `w″(L) == 0 m^-1` a `w‴(L) == 0 m^-2`. Jednotka funkce plyne z podmínek. Jde i 4. řád (`E·I·w⁗ == q`) a 1. řád (`y′ == −y/τ`, `y(0 s) == 1`).
- **`solve` jako hodnota:** `solve h: a == b in od .. do` nebo `solve(a == b, h: od .. do)`, s odhadem `solve(a == b, h: 0.02)`, stojí kdekoli ve vzorci, v těle funkce i ve sloupci tabulky: `λ(Re) := solve l: 1/sqrt(l) == 2·log10(Re·sqrt(l)) - 0.8 in 0.005 .. 0.1`. Jedna rovnice, jedna neznámá; neznámá platí jen uvnitř. Kde kořen není, graf bod vynechá.
- **`first(podmínka, n: od .. do)`:** nejmenší celé číslo v rozsahu, pro které podmínka platí, např. kdy se vyplatí výměna: `first(C <= S·1.01^t, t: 1 .. 20)`.
- Rovnice se řeší pro nejvyšší derivaci (bere se, že je v ní lineární), integruje se metodou Dormanda a Prince 5(4) s řízeným krokem (od 0.7; dřív Runge–Kutta 4. řádu na síti 200 až 3200 kroků). Chyba každého kroku se odhadne a drží pod 10⁻¹⁰ největší dosavadní hodnoty každé složky; krok nikdy není delší než 1/200 intervalu, kratší je tam, kde to křivka chce (skok zatížení, rychlý kmit). Skok pravé strany se projde krokem tak krátkým, jak to jde. Kde křivka cestou nemá hodnotu (√h pod nulou, dělení nulou) nebo kroky klesnou k nule, řešení tam končí: E-ODE-SINGULAR (pól jako y′ = y², vyprázdněná nádrž). Kde kroky drží stabilita (vlastní číslo ∂f/∂y se zápornou reálnou částí, h·|Re λ| > 1,5) a při tomto tempu by zbývalo přes 2000 kroků, je rovnice tuhá a od toho bodu pokračuje Rosenbrockova metoda 4. řádu (Shampine, lineárně implicitní: v každém kroku jedna Jacobiho matice a rozklad LU, bez Newtonových iterací; tolerance 10⁻⁸). Tak se vyřeší Van der Pol s μ = 100 i 1000, Robertsonova kinetika, Oregonátor i E5 (ověřeno proti SciPy Radau a LSODA). Body sítě si pamatují, kterou metodou byly dosaženy, aby střelba na pevné síti počítala stejně. Kde ani po 50 000 krocích křivka nedojde na konec intervalu, je to E-ODE-STIFF (i metoda pro tuhé rovnice) nebo E-ODE-STEPS (křivka kmitá rychleji, než kroky stačí sledovat). Stejně se chovají soustavy (8.4b). Podmínky všechny v jednom bodě (i na konci intervalu) dají křivku přímo, jde z toho bodu oběma směry; jinak hodnoty na začátku, které podmínky nechávají otevřené, dopočte metoda střelby (Newton na bodech, které vybralo řízení kroku, a pak ještě jednou na bodech pro nalezené hodnoty; pro lineární rovnici přesně v jednom kroku).
- Výsledek je funkce: `w(x)`, `w′(x)`, `w″(x)` (mezi body sítě Hermiteovou interpolací), mimo interval chyba `E-DOMAIN`. `w′(bod)` u obyčejné funkce listu spočte derivaci numericky (řád 1 a 2).
- Chyby: chybí interval (`E-ODE-RANGE`), rovnice bez derivace nebo nelineární v nejvyšší (`E-ODE-FORM`), podmínka v jiném tvaru (`E-ODE-CONDITION`), počet nebo nezávislost podmínek (`E-ODE-CONDITIONS`), bod mimo interval (`E-ODE-POINT`).

### 9.1 Odvození (řetěz rovností s kontrolou)

- **Odvození funkce (2026-10-09):** `dV(z) := 2·ε_xx(z) + ε_zz == −ρ·g/E·(3·h − 2·z − a)`. Parametr se při kontrole mění jako symbol v rozměru, se kterým mají všechny členy hodnotu; funkce se počítá z posledního členu. Funkce listu se při kontrole rozvinou do svých vzorců.

```text
y := M/(E·I) == F·l^3/(3·E·I)                      ' odvození končí definicí: y z posledního členu
M_Ed := q·L²/8 == 12 kN/m·(5 m)²/8 == 37.5 kN·m      ' i s dosazením čísel
derive M_mp := l^3·F/3                              ' značka teorie, bez hodnot
derive w := M_mp/(E·I) == (l^3·F/3)/(E·I) == F·l^3/(3·E·I)
derive E·integral(y^2, dS) == integral(E·y^2, dS)  ' odvození samo, nic nedefinuje
```

- **Zápis jako v učebnici:** členy spojené `==` (v odvození stačí i `=`). Za `:=` je to odvození, které končí definicí veličiny: hodnota se spočítá z posledního členu. Samotné `derive a == b == c` jen ověří kroky.
- **Každý krok se ověří obecně**, ne jen pro čísla výpočtu: všechna jména dostanou v pěti bodech náhodné hodnoty (veličiny výpočtu si ponechají jednotku) a obě strany kroku musí vyjít stejně, hodnotou i rozměrem. Úprava, která platí jen pro jedno číslo (`x² == 2·x`), neprojde. **Krok s dosazenými čísly** (strana bez jmen, `== 12 kN/m·(5 m)²/8`) platí jen pro hodnoty výpočtu, proto se ověří s nimi.
- **Rovná se po zaokrouhlení (2026-10-10):** `d := sqrt(4·S/π) == 5.47 ≐ 5.5 mm`. Krok `≐` (stejně `≈`) platí, liší-li se členy nejvýš o 1 %; `==` zůstává přesné. Hodnota je z posledního členu. Znak vloží tlačítko ≐ v nástrojové liště Operátory; převod vzorců z PDF ho zachová.
- **Přiblížení pro malé hodnoty:** krok `≐` mezi značkami teorie, který pro běžné hodnoty neplatí, se ověří ještě se značkami zmenšenými (všemi, nebo jednou z nich): `derive sin(γ) ≐ γ` projde, `derive γ ≐ 2·γ` ne. Vztah, kterým kniha veličinu zavádí (zkos z geometrie tg γ = Δl/l), je třeba napsat jako definici: `derive γ := atan(Δl/l)` a pod ní `derive γ ≐ tg(γ) == Δl/l`.
- **Funkce jako v českých knihách:** `tg(x)` a `cotg(x)` (stejné jako `tan`, `cot`). Převod vzorců z PDF doplní závorky, které kniha vynechá (`tg γ` → `tg(γ)`).
- **Vypočtená veličina zastupuje svůj vzorec:** je-li výše `M := q·L²/8`, mění se v ověření jen `q` a `L` a `M` s nimi drží vztah. Veličina odvozená až k číslu zastupuje svůj první člen.
- **Volná jména:** v odvození je nedefinované jméno značkou, i když zní jako jednotka (`F`, `l`, `E`). Jednotky se tu píší jen za čísly (`5 m`) nebo v hranatých závorkách. `derive M_mp := l^3·F/3` zavede značku teorie: hodnotu nemá a neohlásí chybu, ale odvození pod ní s ní počítají jako se vzorcem.
- **Dva členy:** `y := a == b` je odvození, když jde o hodnoty. Porovnáním (pravda/nepravda) zůstane, obsahuje-li text, `true`/`false`, `and`/`or`/`not`, `<` nebo `≠`, nebo když obě strany vyjdou jako text či logická hodnota: `ok := m.trida == "S235"`.
- **Σ a ∫ bez mezí** jsou zápis teorie: `sum(ΔS·y^2)` → Σ ΔS·y², `sum(F_i·a_i, i)` → Σᵢ F_i·a_i, `integral(y^2, dS)` → ∫ y² dS. V odvození se chovají lineárně (pořadí uvnitř, konstanta před), spočítat bez mezí nejdou (`E-NO-BOUNDS`). `sum(řada)` dál sečte řadu.
- **V tisku:** y = první člen = další členy = dosazení = **výsledek**, v úsporném stylu na jednom řádku se zalomením na rovnítku. Pod odvozením, jehož všechny kroky platí, je značka „✓ odvození ověřeno“.
- **Chyby:** krok neplatí (`E-DERIVE-STEP`), strany kroku mají různé jednotky (`E-DERIVE-UNITS`). Hodnota z posledního členu se i tak spočítá, aby se zbytek výpočtu nerozpadl. Krok, který pro zkusmé hodnoty nemá hodnotu, je varování (`W-DERIVE-UNVERIFIED`).
- **V editoru:** panel Funkce, tlačítko a=b vloží řádek `derive`.

### 9.2 Vztahy (2026-10-14)

```text
relation dV - dV_0 == (2·ε_xx + ε_zz)·dV_0 {eq=3}     ' vztah z teorie: rovnice, která platí
derive (dV - dV_0)/dV_0 == 2·ε_xx + ε_zz              ' ✓ odvození ověřeno ze vztahu (3)
derive dV == dV_0·(1 + 2·ε_xx + ε_zz)

relation x^2 + y^2 == r^2 {eq=Kruh}                     ' implicitní rovnice
x := 3
r := 5
solve y ∈ ℝ, y > 0: Kruh                                ' y = 4, postup jako na papíře
plot(Kruh, x: -6 .. 6, y: -6 .. 6)                      ' kružnice
```

- **Vztah** je rovnice, která platí podle teorie nebo zadání: není to totožnost (to je `derive`), definice (`:=`) ani porovnání (holý řádek `a == b` dává pravda/nepravda a tak zůstává). Program ho neověřuje; jména bez hodnoty jsou značky teorie, chybou nejsou. V tisku je to rovnice; pojmenovaný `{eq=…}` dostane číslo rovnice.
- **Odvození ze vztahu:** krok `derive`, který obecně neplatí, se zkusí znovu v bodech, kde platí vztahy nad ním (ty, které s krokem sdílejí jméno): v každém bodě se jedna veličina vztahu (nejdřív ta z kroku) dopočte numericky a krok musí vyjít. V tisku „✓ odvození ověřeno ze vztahu (3)“. Tak jde zapsat i diferenciály z knihy (dV, dV₀ jako značky teorie). Značky vztahu dostanou rozměr, se kterým má vztah smysl (x, y v `x² + y² = r²` s r v metrech jsou délky). Krok, který ze vztahu neplyne, zůstává chybou `E-DERIVE-STEP`.
- **Řešení podle vztahu:** `solve y: Kruh` (i s podmínkami `∈ ℝ, y > 0`) řeší rovnici vztahu toho jména; v tisku je rovnice vztahu a postup jako u jiné rovnice. Jméno, které není vztahem, je chyba `E-SOLVE-RELATION`. Je-li vztah vytištěný výš, tisk ho neopakuje a napíše „Z rovnice (1):“ s jeho číslem (2026-10-26).
- **Graf:** viz 7.1e, implicitní křivka.

---

## 10. Podmínky (posudky)

**Souhrn posudků (2026-10-09):** tabulka všech posudků nahoře na první stránce je generovaná, nepíše se. Klik na posudek v ní otevře jeho řádek `check` k úpravě (tam jde i smazat). Pravé tlačítko na souhrnu nebo Vlastnosti výpočtu: souhrn nahoře / na konci / nezobrazovat (`layout.json`, `summary`). Výsledek posudku slovem podle Vlastností výpočtu: VYHOVUJE / NEVYHOVUJE (výchozí), VYHOVÍ / NEVYHOVÍ, nebo jen ✓ / ✗ (`verdict`).

```text
check "Ohyb": σ ≤ material.fy        source "EN 1993-1-1, 6.2.5"
check "Rozpočet": N_celk ≤ 2_500_000 CZK   source "zadání investora"
```

- Výsledek: ✓ / ✗, **využití** = levá strana / pravá strana (u `≤`, `<`), případně obráceně (u `≥`, `>`).
- Využití se počítá jen pro jedno porovnání kladných hodnot. Podmínka typu `a and b` nebo s absolutními teplotami jen vyhoví / nevyhoví.
- Popisek (`"Ohyb":`) i `source` jsou volitelné. `check` a `source` jsou vyhrazená slova.
- Podmínka, kterou nešlo vyhodnotit (chyba ve vstupech), se v souhrnu vede jako **nevyhodnocená a nevyhovující**, aby nemohla zapadnout.
- **Dohledání původu** (`kalketa trace list.cc σ`): strom vzorců a vstupů až k řádkům tabulek a jejich zdrojům. Řádky, které `find_min` jen zkoušel, se za zdroj nepovažují, jen vybraný řádek.
- `source` je volitelný text nebo odkaz do tabulky zdrojů listu.
- **Zdroj i u definice (2026-10-11):** `M_Ed := 1.35·G_k + 1.5·Q_k | kN·m  source "EN 1990, 6.10"`. V tisku je za vzorcem v hranatých závorkách jako u posudku, ve stylu se sloupci v levém sloupci.
- **Styl se sloupci (2026-10-11)**, Vlastnosti výpočtu → Styl výpočtu → Se sloupci: britský výpočtový list. Vlevo odkaz (`source` definice a posudku, citace textu `[T1]`, zdroj tabulky u `pick`), uprostřed vzorec a dosazení, vpravo výsledek se jménem (M_Ed = 54 kN·m) a u posudku využití a verdikt. Nadpisy, obrázky a grafy jsou přes celou šířku. Na každé stránce je nahoře záhlaví Odkaz / Výpočet / Výsledek. Kontrolor čte pravý sloupec a ke každému číslu najde vlevo, odkud je.
- Program z podmínek sestaví souhrnnou tabulku (viz filozofie, kap. 6.1).
- Nesplněná podmínka **není chyba výpočtu**. Výpočet proběhne a v tisku je výrazně označená.

---

## 11. Řízení tisku

Řídí to hlavně nastavení tiskové vrstvy (`layout.json`), ale jednotlivé řádky jde upravit přímo v textu (**inspirace Calcpad `#nosub`, `#hide`, `#Round`**):

| Zápis | Význam |
|---|---|
| `@sub` / `@nosub` | vzorec s dosazením / bez dosazení |
| `@result` | jen výsledek (`a = 5 m`) |
| `@hide` | spočítat, ale netisknout (pomocné výpočty) |
| `@digits 3` | počet platných číslic pro tento a další řádky |
| `{decimals=2}` / `{digits=3}` na konci řádku (před komentářem) | jen tento výsledek: desetinná místa / platné číslice; platí i pro dosazení této veličiny ve všech vzorcích níže. Výpočet běží dál s přesnou hodnotou, ledaže řádek má i `rounded` (`{decimals=2 rounded}`): pak řádky níže počítají se zaokrouhlenou hodnotou, takže součet zobrazených hodnot je zobrazený součet. V editoru pravé tlačítko na řádku → Výsledek na celé číslo / na 1–4 desetinná místa (s ukázkou výsledku) a zaškrtnutí „Počítat dále se zaokrouhlenou hodnotou“; platné číslice jen zápisem v textu (2026-10-09). Desetinná místa platí i u velkých čísel (`1 234 567 890,50`), dokud číslo nepotřebuje víc než 15 platných číslic, které výpočet drží; dál je zapsané s mocninou deseti a všemi 15 číslicemi a řádek dostane poznámku I-DECIMALS-PRECISION. Celé číslo, které výpočet zná přesně (přesný tvar do 10³⁰, např. `factorial` do 27!), se zapíše celé: `factorial(23) {decimals=0}` = 25 852 016 738 884 976 640 000 (2026-11-09) |
| `{exact}` na konci řádku, `@exact` … `@noexact` pro více řádků | výsledek i přesně jako zlomek nebo odmocnina před číslem: `Ω = 49/9 s⁻² ≐ 5,444 s⁻²`, `c = 2√3 m ≐ 3,464 m`, `√2/2 ≐ 0,7071`. Přesný tvar se nese výpočtem vedle čísla (desetinná čísla zápisu jako zlomky: 0,1 = 1/10; +, −, ·, /, celé mocniny, `sqrt` a `^0.5`, převody jednotek, kořeny kvadratických rovnic v `solve`); kde ho výpočet ztratí (π, sin, integrál, součet různých odmocnin) nebo kde desetinné číslo končí (37,5), ukáže se jen číslo. Počítá se dál vždy s číslem. V editoru pravé tlačítko na řádku → „Přesně: zlomky a odmocniny“ (2026-10-25) |
| `{box}` na konci řádku | výsledek v rámečku, jak se na papíře označuje konečný výsledek. V editoru pravé tlačítko na řádku → „Výsledek v rámečku“. Tamtéž „Kopírovat jako LaTeX“ dá celý řádek (vzorec, dosazení, výsledek) jako LaTeX pro editor rovnic ve Wordu nebo pro diplomku (2026-10-26) |
| `{slider=-5..5}` (také `{slider=-5..5..0.5}` s krokem) na řádku vstupu s číslem (`a := -2 {slider=-5..5}`) | v editoru posuvník pod hodnotou: tažením myší nebo šipkami se mění číslo v řádku a celý list se přepočítá; v tisku se neukáže. Posuvníky vstupů, na kterých graf závisí (i přes funkce a mezivýsledky: `y(x)` na a, b, c), stojí v editoru i přímo pod grafem, takže je vidět, jak se křivka mění. Pravé tlačítko na řádku → **Posuvník pro hodnotu…** (2026-10-13) |
| `{size=12 font=serif italic bold}` na konci textového řádku | velikost písma (6–48 pt), písmo podle druhu (`serif` patkové, `sans` bezpatkové, `mono` neproporcionální) nebo písmo systému jménem s `_` místo mezery (`font=Times_New_Roman`; kde chybí, nastoupí bezpatkové), kurzíva, tučné, `align=left|center|right|justify`, `color=gray|blue|red|green` nebo libovolná `color=#c00000`; platí i pro nadpisy (`## Zadání {color=blue}`). Uvnitř textu `*kurzíva*` a `**tučné**` jako v Markdownu a barva části textu `{red}slova{/}` nebo `{#7030a0}slova{/}`. V editoru je celá paleta jako ve Wordu (barvy motivu s odstíny, standardní, čitelné i v černobílém tisku, naposledy použité, Další barvy…). V editoru se text upravuje naformátovaný jako ve Wordu: uvozovky a značky jsou skryté a program je zapíše sám. Tučné, kurzívu (Ctrl+B, Ctrl+I) i barvu lze dát označené části textu; bez označení platí barva pro celý řádek. Písmo, velikost, barva, styl odstavce (Normální, Nadpis 1–3; Ctrl+Alt+0–3) a zarovnání (Ctrl+L/E/R/J) se nastaví v menu Formát nebo v panelu Vlastnosti nahoře v postranním panelu. „Upravit jako zápis“ otevře řádek se značkami. Napsaná `"` se mění na typografické „ “. Pravé tlačítko nabídne totéž; na označeném řádku platí volba pro všechny označené (2026-10-09, 2026-10-12) |
| `{eq}` / `{noeq}` / `{eq=hooke}` na konci řádku | číslo rovnice vpravo (1), (2) … ano / ne bez ohledu na nastavení; `{eq=hooke}` rovnici pojmenuje a text `(#hooke)` se vysází jejím číslem. Co se čísluje samo, určují Vlastnosti výpočtu → Čísla rovnic (nečíslovat / vzorce a odvození / všechny výsledky); knižní styl (vzorce na střed) čísluje vzorce, dokud se nenastaví jinak; v editoru pravé tlačítko na řádku (2026-10-09) |
| `{example}` na konci řádku | příkladná hodnota vložená z knihovny vzorců (Vložit → Vzorec z knihovny…): řádek má varování `W-EXAMPLE-VALUE`, dokud uživatel hodnotu nepřepíše svou. Úprava hodnoty nebo vzorce řádku v editoru značku sama smaže, úprava komentáře ne. Když příkladná hodnota platí, stačí `{example}` smazat (2026-11-07) |
| `@page` | zalomení stránky |
| `@clear` | konec obtékání: další řádky začnou pod obtékaným obrázkem (Vložit → Konec obtékání) |

Výchozí zobrazení pro tisk je **vzorec → dosazení → výsledek** (standard technických výpočtů, převzato z Calcpadu i UzonCalc). Pomocné výpočty jde přesunout do pracovní vrstvy, a pak se netisknou vůbec.

### 11.1 Obrázky v listu

Obrázek je v listu samostatný řádek zapsaný jako v Markdownu (stejně jako v poznámkách):

```
![Schéma nosníku](images/sheet/schema-nosniku.png){width=60%}
```

- Popis v hranatých závorkách je nepovinný. Obrázek s popisem se v tisku čísluje: **Obr. 1: Schéma nosníku**.
- `{width=60%}` je šířka v procentech šířky textu, obrázek je vycentrovaný. Bez ní má obrázek svou velikost (nejvýš šířku textu).
- Soubor obrázku je uložený **uvnitř souboru výpočtu** (`images/sheet/…`, u vrstev `layers/<id>/images/…`). Výpočet tak jde předat jako jeden soubor.
- **Vložení:** přetažením souboru na list (obrázek se vloží za řádek pod myší), Ctrl+V (zkopírovaný obrázek, snímek obrazovky, nebo soubor obrázku zkopírovaný v Průzkumníku či ve správci souborů v Linuxu) a Vložit → Obrázek…
- Snímek obrazovky dostane šířku podle své velikosti na obrazovce (96 dpi), nejvýš celou šířku textu. **Velikost se mění tažením za roh** vybraného obrázku; řádek se upraví sám.
- **Obrázek vedle textu:** `{width=40% side=right}` (nebo `side=left`) postaví obrázek vpravo (vlevo) vedle řádků, které za ním následují, až po nejbližší prázdný řádek, nadpis, další obrázek nebo `@page`. Řádky a obrázek tvoří dva sloupce, které zůstanou na jedné stránce. Je-li skupina vyšší než stránka, obrázek se vrátí doprostřed nad řádky. Šířka je podíl sloupce s obrázkem (nejvýš 70 % při tažení).
- **Obtékání:** `{width=35% wrap=right}` (nebo `wrap=left`) postaví obrázek na okraj a následující řádky jdou vedle něj až do jeho spodního okraje, pod ním v plné šířce. Obtéká se po celých řádcích výpočtu, vzorec se nikdy nerozdělí; řádek, který se vedle obrázku nevejde, se zúží. Obtékání jde ukončit na zvoleném řádku řádkem `@clear`, u obrázku zrušit v nabídce položkou **Zrušit obtékání** (obrázek zůstane na své straně, jen bez obtékání).
- **Volné umístění:** `{width=35% wrap=right dx=20% dy=15mm}` posune obtékaný obrázek (i plátno) o `dx` procent šířky textu od jeho okraje a o `dy` milimetrů pod řádek, ke kterému patří; řádky výpočtu ho obtékají z širší strany a nad ním zůstávají v plné šířce. V editoru se obrázek i plátno chytí myší a za kurzorem jde jeho průsvitný náhled; kde se pustí, tam zůstane (jako na snímku v prezentaci). Program sám určí řádek, ke kterému patří (modrá čára), stranu obtékání (širší strana) a obě odsazení. Obrázek široký jako text se jen přesune mezi řádky. `dx` a `dy` bez `wrap` jsou chyba.
- **Bez obtékání:** `{wrap=none}` (s `align=left|right` nebo na střed) text nikdy neobtéká: obrázek stojí sám na svých řádcích a tažením se přesouvá mezi řádky a ke kraji nebo na střed podle místa puštění. Pravé tlačítko na obrázku či plátně otevře menu obtékání: podle umístění, bez obtékání, vpravo, vlevo, ke kraji (zrušit odsazení), zarovnání.
- **Zarovnání bez obtékání:** `{width=35% align=right}` (nebo `align=left`) postaví obrázek k pravému (levému) okraji, řádky zůstanou pod ním; bez `align` je obrázek uprostřed. `side`, `wrap` a `align` se navzájem vylučují. Umístění se volí pro každý obrázek zvlášť (Umístění), takže soubor vypadá všude stejně.
- **Přesun:** obrázek se chytne myší a přetáhne mezi jiné řádky; modrá čára ukazuje, kam přistane.
- **Myší:** klik na obrázek ho vybere (úchyty ve čtyřech rozích) a otevře nabídku vedle něj: Popisek, Šířka, Umístění (na střed / vpravo / vlevo vedle textu), Nahradit obrázek, Upravit zápis, Odstranit. Pravé tlačítko otevře nabídku u kurzoru, dvojklik otevře zápis řádku.
- Chybný zápis hlásí `E-PICTURE-SYNTAX`, chybějící soubor se v tisku ukáže jako červený rámeček s cestou.

### 11.2 Plátno (grafické okno)

Plátno je kresba s volně umístěnými prvky, jako snímek v PowerPointu. V listu se chová jako obrázek: `![Schéma](canvases/platno-1.json){width=90%}`. Má tedy stejné umístění, obtékání, změnu velikosti, přesun a číslování „Obr.“ jako obrázky. Grafika je tak oddělená od výpočtu: výpočet zůstává řádek po řádku, kresba žije ve svém okně.

- **Vložit → Plátno…** vloží prázdné plátno (90 % šířky textu) a hned ho otevře k úpravě. **Dvojklik** na plátno nebo **Upravit plátno…** v jeho nabídce ho otevře znovu.
- **Úprava přímo v listu (výchozí):** kresba zůstane na svém místě ve stránce, nad listem se objeví lišta nástrojů. Klik mimo plátno, Esc nebo **Hotovo** úpravu uloží a ukončí. Tlačítko **⤢ Zvětšit do okna** (nebo **Upravit plátno v okně…** v nabídce) přenese úpravu do velkého okna pro jemnou práci. Co dělá dvojklik, se volí v **Nástroje → Nastavení → Plátno upravovat** (přímo v listu / ve velkém okně); je to nastavení programu, na soubor ani tisk nemá vliv.
- **Nástroje:** Výběr a posun (V), Text (T), Čára (L), Šipka (A), Obdélník (R), Elipsa (E), Obrázek (také Ctrl+V a přetažení souboru). Barva, tloušťka čáry, výplň a velikost písma platí pro nový prvek i pro vybraný.
- **Myší:** tažením se prvek posune, za rohy se mění velikost (obrázek drží poměr stran), u čáry a šipky se tahají konce; mřížka po 0,5 mm (Alt ji vypne). Pravý dolní roh plochy mění velikost plátna. Dvojklik na text ho upraví.
- **Klávesy:** Delete smaže, šipky posunou o 0,5 mm (se Shiftem o 5 mm), Ctrl+Z / Ctrl+Y, Esc zruší výběr; potom v listu úpravu uloží a ukončí, ve velkém okně ho zavře bez uložení (Storno). **Hotovo** uloží.
- **Uložení:** scéna je v souboru výpočtu jako `canvases/<jméno>.json` (rozměry v milimetrech), obrázky plátna v `canvases/<jméno>/`. Pro editor i tisk se kreslí jako SVG, ostré při každém zoomu i v PDF.
- **Další krok:** živé hodnoty z výpočtu v textu plátna (např. `{L}` → „5 m“), kóty a tvary.

---

## 12. Chyby a varování

Každá diagnostika má: **kód**, **závažnost** (chyba / varování / info), **místo** (řádek, sloupec, rozsah), **parametry** a volitelně **nápovědu**.

**Jádro nevrací text zprávy, jen kód a parametry.** Text vzniká až v UI podle jazyka, který si uživatel zvolil v nastavení (viz kap. 15).

| Kód | Příklad |
|---|---|
| `E-UNIT-MISMATCH` | `5 m + 2 s` — nelze sčítat délku a čas |
| `E-UNDEFINED` | proměnná použitá před definicí |
| `E-REDEFINED` | druhá definice téhož jména |
| `E-CYCLE` | cyklická závislost (s výpisem cesty) |
| `E-ABS-TEMP` | sčítání absolutních teplot |
| `E-TABLE-KEY` | `pick` nenašel klíč |
| `E-TABLE-EMPTY` | chybějící hodnota v tabulce |
| `E-SOLVE` | řešič nenašel řešení |
| `W-EXTRAPOLATION` | `lookup` mimo rozsah tabulky |
| `I-AMBIGUOUS-UNIT` | jméno za číslem je jednotka i proměnná (jednou za list) |
| `W-ABS-TEMP-MUL` | absolutní teplota v součinu |
| `W-IMPLICIT-MUL` | podezřelé implicitní násobení |
| `E-CITATION` | `"…" [Ohybové napětí]` — za textem smí stát jen citace číslem oddílu, `[T6]` nebo `[PP:T3]` (2026-11-07) |
| `W-EXAMPLE-VALUE` | `σ := 160 MPa {example}` — příkladná hodnota z knihovny vzorců, dokud ji uživatel nezmění |

Program **pokračuje ve výpočtu** i po chybě tam, kde to jde (nezávislé části listu se spočítají), a chyba se zobrazí v místě vzniku.

---

## 13. Co jsme z konkurence záměrně nepřevzali

| Co | Kde | Proč ne |
|---|---|---|
| Zápis v LaTeXu | EPX | Pro uživatele těžké, nečitelné v textovém souboru |
| Nativní Python jako jazyk výpočtu | UzonCalc | Uživatel má psát jako inženýr, ne jako programátor |
| Přepisování proměnných | Calcpad | Rozbíjí dohledatelnost |
| `#if`, `#for`, `#while` v textu výpočtu | Calcpad | Snižuje čitelnost. Patří do řešiče, tabulek, zásuvných modulů. |
| Symbolické výpočty (SymPy) | EPX | Těžké (Pyodide ~ desítky MB). Není pro MVP potřeba. |
| Jedna společná dimenze pro všechny vlastní jednotky | Calcpad | Nerozliší měnu od bitů |

---

## 14. Otevřené otázky jazyka

1. Víceřádkové výrazy: pokračování řádku `_` (Calcpad), nebo automaticky při neuzavřené závorce? Návrh: obojí.
2. Oddělovač tisíců v zápisu (`2 500 000`): povolit mezeru? Kolidovalo by to s implicitním násobením číslo·číslo. Návrh: povolit jen úzkou mezeru, nebo `_` (`2_500_000`).

---

## 15. Jazyk programu a lokalizace

**Rozhodnuto 2026-09-29.**

- **Soubor listu je jazykově neutrální.** Klíčová slova (`check`, `source`, `solve`, `pick` …) a názvy vestavěných funkcí jsou **anglicky**. List vytvořený v češtině jde otevřít v libovolném jiném jazyce.
- **Uživatel si v nastavení zvolí jazyk programu** (libovolný jazyk, pro který existuje překlad). Podle něj se překládá:
  - celé UI (menu, dialogy, nápověda),
  - hlášení chyb a varování (jádro vrací jen kód + parametry, viz kap. 12),
  - tisková vrstva: popisky jako „Posouzení“, „využití“, „Zdroj“, souhrn podmínek,
  - formát čísel a dat (desetinná čárka/tečka, oddělovač tisíců) podle zvyklostí jazyka, pokud ho list nepřepíše.
- **Jazyk tisku je vlastnost listu**, ne programu. Kolega v Německu otevře český výpočet v německém UI, ale tisk zůstane česky, dokud ho sám nezmění.
- **Co se nepřekládá:** jména proměnných, názvy tabulek a sloupců, texty a komentáře napsané uživatelem, značky jednotek (SI je mezinárodní).
- **Editor může klíčová slova zobrazovat přeložená** (např. `check` jako „posudek“), v souboru ale zůstává anglický tvar.
- Kód programu včetně komentářů je v angličtině.
- Překlady jsou v samostatných katalozích zpráv (`i18n/<jazyk>.json`). Začneme češtinou a angličtinou, další jazyk je jen další katalog bez změny kódu.
