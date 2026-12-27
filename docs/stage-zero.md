# Stage Zero

[ROCKFIELD](../README.md) / Návrhová studie z 27. prosince 2026

**Výsledek studie** je sjednocený návrh devíti obrazovek pro mobilní formát 390 × 844 dp včetně ukázky tiskového výstupu. Veřejná ukázka zachycuje první tři obrazovky. Ostatní popisujeme slovně, aby nebylo nutné přebírat další údaje o cestách.

## Jak návrh vznikl

| Studie | Zkoumaná otázka | Co se promítlo do výsledku |
| --- | --- | --- |
| D01 · Mapa | Kde začít při hledání skály? | Výběr přímo v mapě a cesta z bodu na detail. |
| D02 · Karty do terénu | Co má být vidět na první pohled? | Krátké karty pro skálu a cestu se snadným návratem. |
| D03 · Topo | Jak propojit pohled na stěnu se seznamem? | Obrazový přehled a výběr konkrétní cesty. |
| D04 · Jednoduché hledání | Jak omezit počet kroků? | Přímý přechod z přehledu do čitelného detailu. |
| D05 · Zdroje a pilot | Co lze doložit u jednotlivých údajů? | Zdroj u položky, samostatné datum kontroly a přiznané mezery v datech. |
| D06–D09 | Jak sladit mapu, sektory, detail a vzhled? | [Volby pro jednotlivé obrazovky](rozhodnuti.md) a společná typografie. |
| D10–D12 | Jak mají ovládací prvky fungovat napříč průvodcem? | Výběr z 60 variant komponent, 16 vizuálních stylů a [48 funkcí](funkce.md). |

## Pět karet v návrhu

1. **Mapa** otevře 2D pohled. Klepnutí na stoh značek rozbalí seznam. Posun mapy změní výsledky až po volbě „Hledat zde“.
2. **Skály** zachovají vybrané místo i filtry. Ze seznamu lze přejít na fotokarty nebo porovnat dvě cesty. Položka bez známé polohy zůstane v seznamu.
3. **Offline** ukáže, co je skutečně v telefonu, kolik to zabírá místa a které přílohy chybí. Kontrolu lze zkusit bez připojení.
4. **Deník** oddělí pokus, přelez a poznámku. Vlastní profil nabídne zálohu a volitelnou synchronizaci. Deník půjde vést i bez účtu.
5. **Výjezd** spojí vlastní pořadí cest, úkoly a hlasování pozvaných. Pořadí vyjadřuje plán skupiny. Neurčuje trasu v terénu.

## Co má ukázat první průchod

V [ukázce](../nahledy/od-mapy-k-ceste.png) se z mapy dostanete ke dvěma řádkům. Vyberete přesný zápis obtížnosti a otevřete detail. Upozornění na neověřená omezení uvidíte ještě před ilustrací. Po návratu mají zůstat zachované výřez mapy, pozice v seznamu, filtry i výběr.

Tento průchod je zatím nakreslený. Ovládání na telefonu, čitelnost na slunci i chování bez signálu čekají na [ověření](roadmap.md).
