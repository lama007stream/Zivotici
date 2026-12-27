# Životíci – kompletní edice 🏠

Česká mobilní browserová hra o domácnosti **v3.0.3 – malovaná grafika** (generovaný malovaný 2.5D dům v řezu, velké malované postavičky a mazlíčci jako sprity, portréty z postav, stíny, den/noc a teplé světlo lamp). Vlastní 2D hra inspirovaná mechanikami životních simulátorů typu The Sims — bez zkopírovaného obsahu, assetů, loga ani textů z The Sims. Čistý HTML/CSS/JavaScript, žádné závislosti, vlastní obrázkové assety vložené v `assets.js`, funguje offline jako PWA.

Poctivě: není to 3D hra a neobsahuje přesný obsah The Sims ani jeho rozšíření. Je to co nejúplnější funkční 2D obdoba jejich systémů v jednom balíčku — dům, město, rodina a generace, kariéry, podnikání, mazlíčci, roční období, nadpřirozeno a příběhy.

## Databáze v číslech

| Oblast | Počet |
|---|---:|
| Katalog nákupu a stavby | **304 položek v 19 kategoriích** |
| Příběhové události | **165** českých, s podmínkami a volbami |
| Recepty | **102** (snídaně, obědy, večeře, dezerty, nápoje) |
| Sociální interakce | **96** v 6 kategoriích |
| Vlastnosti postaviček | **72** (výběr 3) |
| Sbírky | **72** předmětů v 6 kategoriích |
| Místa a světy | **30** |
| Dovednosti | **28** |
| Kariérní dráhy | **24** |
| Kouzla a elixíry | **24** |
| Životní cíle / aspirace | **36** s milníky |
| Rostliny do zahrady | **36** |
| Sousedské domácnosti | **18** |
| Brigády a zakázky | **18** |
| Večírky a oslavy | **12** |
| Kluby a spolky | **12** |

Každá katalogová položka jde koupit, umístit do domu, použít, přesunout, otočit a prodat; má cenu, pohodlí, kvalitu, barvu a reálný účinek na potřeby a dovednosti.

## Systémy

- **Výchozí rodina**: 2 dospělí partneři a jejich šestiletá dcera (jméno Elena, jde přepsat tlačítkem ✏️ Upravit jméno a vzhled). Rozehraný save s původní trojicí dospělých se na rodinu převede jednorázově bez ztráty peněz, mazlíčků a postupu.

- **Dům na canvasu**: malovaný 2.5D řez domem (kuchyň, ložnice, chodba, obývák, koupelna, zahrada) s velkými malovanými postavičkami a mazlíčky, jmenovkami, bublinami, zvýrazněním klepnutého nábytku, den/noc tónováním, světlem lamp, počasím nad zahradou, umístěným katalogovým nábytkem, bazénem a záhony. Když se obrázek nenačte, hra se vrátí k původnímu kreslenému domu a nespadne.
- **Stavba**: 10 šablon domů/pozemků a stěhování, podlahy, tapety a barvy stěn, střechy, okna, dveře, bazén, zahrada, plot, termostat. Vyhledávání a filtr v katalogu, detail položky.
- **Postavičky a CAS**: domácnost až 8 členů, přidání a odstěhování, věkové fáze miminko → batole → dítě → teenager → mladý dospělý → dospělý → senior, pleť, účes a barva vlasů, oblečení pro každodenní/formální/sport/spánek/plavky/zimu, hlas, chůze, 3 vlastnosti, aspirace s milníky, oblíbené/neoblíbené, strachy, přání a emoce.
- **Potřeby a autonomie**: hlad, energie, hygiena, WC, zábava, společnost, nálada, fronta akcí, autonomní řešení potřeb, práce, školy i péče o děti a mazlíčky.
- **Životní cyklus**: stárnutí a narozeniny, škola, univerzita a titul, důchod s penzí, smrt stářím nebo nehodou (šetrně), duch v domě, rodokmen, generace a legacy body, partnerství, svatba, rozvod, adopce, těhotenství a dítě.
- **Dovednosti**: vaření, zahradničení, rybaření, malování, hudba, programování, fitness, charisma, logika, řemesla, psaní, fotografie, tanec, zpěv, herectví, věda, magie, upíří a vlkodlačí schopnosti a další — celkem 28, s úrovněmi 0–10.
- **Kariéry a peníze**: 24 drah s úrovněmi, platem, požadavky a povýšením, brigády a freelance zakázky, vlastní podnik nebo restaurace (investice, zaměstnanci, denní tržba), sláva, pověst, kluby, účty, daně, půjčka a splátky, inventář a prodej výtvorů a sbírek, cheaty jako vlastní kódy (`penize`, `potreby`, `dovednosti`, `slava`, `mladi`).
- **Jídlo a zahrada**: 102 receptů, nákup surovin, zásoby v lednici, kvalita podle dovednosti, 36 rostlin, záhony, sklizeň a prodej úrody, rybaření a hledání pokladů do sbírek.
- **Vztahy**: přátelství a romantika zvlášť, 96 sociálních interakcí, sentimenty, emoce, pověst, návštěvy sousedů.
- **Město a světy**: park, kavárna, restaurace, obchod, knihovna, posilovna, škola, univerzita, nemocnice, pláž, les, hory, poušť, ostrov, město, vesnice a dovolenkové destinace. Cestování trvá čas, stojí peníze, trénuje dovednost a může přinést nález. 18 sousedských rodin, večírky a oslavy, kalendář svátků a tradic.
- **Roční období a počasí**: jaro/léto/podzim/zima, déšť, sníh, bouřka, horko, mlha a vítr, termostat a účty podle nastavení.
- **Mazlíčci**: pes, kočka, kůň, králík, křeček, papoušek a rybičky (limit 5), potřeby, krmení, hraní, hlazení, venčení, kočičí WC, koupání, veterinář, výcvik, kartáčování, jízda na koni, vztahy k postavičkám.
- **Nadpřirozeno s vypínačem**: upír, vlkodlak, čaroděj/ka, mimozemšťan, mořská panna/muž a duch, zvláštní potřeby a schopnosti, 24 kouzel a elixírů, proměna i léčení.
- **Příběhy**: 165 českých událostí s podmínkami (věk, vlastnost, kariéra, roční období, mazlíček, vztah, svátek, nadpřirozeno), volbami a dopady, deník, vzpomínky, úspěchy, výzvy a scénáře.
- **Uložení**: autosave do prohlížeče, **save z v1, v2.0 i v2.1 se migruje na v2.2** bez ztráty domácnosti, peněz, vztahů a mazlíčků, export/import kódu, nová hra s potvrzením. Android Back zavře panel nebo událost. PWA offline, relativní cesty pro podcestu `/Zivotici/`.

## Ovládání

- Klepni na **nábytek, umístěné věci, postavičku nebo mazlíčka** v domě.
- Dole vybíráš postavičku v portrétech, vidíš potřeby a frontu akcí (✕ ruší).
- Záložky: **Domov / Město / Lidé / Stavba / Příběhy / Více**.
- Nahoře peníze, čas, počasí a rychlost ⏸ ▶ ⏩. Tlačítko **?** otevře nápovědu; při prvním spuštění se ukáže krátký úvod ve 3 krocích.

## Nasazení na GitHub Pages

Repo zatím zakládá Lama; hra je připravená v této složce k pushi do `lamanet007-cmd/Zivotici`.

1. Vytvoř veřejné repo `Zivotici` a nahraj do něj všechny soubory z této složky (včetně `.nojekyll` a `tests/`).
2. V repu: **Settings → Pages → Source: Deploy from a branch**, větev **`main`**, složka **`/ (root)`** → Save.
3. Hra poběží na `https://lamanet007-cmd.github.io/Zivotici/`. Všechny cesty jsou relativní, takže podcesta nevadí.
4. Na mobilu lze přes nabídku prohlížeče přidat na plochu (PWA, offline).

## Android 17 / Chrome – instalace na plochu

Hra je PWA pro Android 17 a Chrome: `viewport-fit=cover`, safe-area insets pro výřez i gestovou lištu, theme-color, manifest se standalone režimem a ikonami 192/512 px, offline service worker, dotykové ovládání bez hoveru a Android Back pro zavření panelů a událostí.

1. Otevři hru v **Chrome** na Androidu.
2. Klepni na menu **⋮** vpravo nahoře.
3. Vyber **Instalovat aplikaci** (nebo **Přidat na plochu**, podle verze Chrome) a potvrď.
4. Životíci se objeví na ploše jako aplikace a po prvním načtení fungují offline. Uložení zůstává v telefonu v prohlížeči/aplikaci.

## Vývoj a ověření

```bash
npm run check              # node --check pro data.js, core.js, app.js, sw.js
npm test                   # node --test tests/*.test.js (30 testů)
node tests/runtime-sim.js  # runtime simulace app.js: 30+ herních dní při 3×
python3 -m http.server 8000  # lokální náhled
```

Struktura: `index.html`, `styles.css`, `data.js` (databáze), `core.js` (čistá logika, testovatelná v Node), `app.js` (UI + simulace + kreslení), `sw.js` + `manifest.webmanifest` (PWA), `tests/`.
- **Hratelnost v3.0.3:** autonomie doplňuje potřeby s předstihem a neopakuje akce, dítě má režim škola–úkoly–hraní–spánek ve 20:30, rodiče se sami starají o dítě a mazlíčky, klepnutí na podlahu pošle postavičku na místo, klepnutí na dítě otevře společné akce (pohádka, hraní, úkoly, večeře), obsazený nábytek počká ve frontě, celá fronta jde zrušit jedním tlačítkem, denní cíl domácnosti 🎯 dává odměnu, přání po splnění hned nahradí nové a večer přijde varování před účty.
