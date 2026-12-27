# D12 · Katalog funkcí

[ROCKFIELD](../README.md) / Stage Zero

Z 48 posouzených položek je **40 zařazeno do návrhu**. Výběr neurčuje pořadí vývoje. [Stav implementace a omezení testovacího sestavení](stav.md) jsou vedeny samostatně.

## Vybrané funkce

| Kód | Návrh | Jak má fungovat |
| --- | --- | --- |
| F01 | Shluky na mapě | Stoh rozbalí právě seskupené položky. |
| F02 | Spodní panel | Tažení i tlačítko mění výšku. Varování zůstane vidět. |
| F03 | Hledání bez diakritiky | Výsledek zachová původní pravopis a uvede sektor. |
| F04 | Mapa a seznam | Oba pohledy sdílejí filtry a výběr. |
| F05 | Hledání ve výřezu | Posun potvrdí uživatel volbou „Hledat zde“. |
| F06 | Nedávno otevřené | Místní historii prohlížení lze vypnout a vymazat. |
| F07 | Přístup | Karta oddělí výchozí místo, přístup, omezení a zdroj. |
| F08 | Balíček do telefonu | Předem ukáže obsah, velikost a chybějící přílohy. |
| F09 | Zkouška bez sítě | Zkusí otevřít místní kopie a vypíše nedostupné soubory. |
| F10 | Správa místa | Umožní odebrat vybrané přílohy průvodce bez zásahu do deníku. |
| F11 | Obnovení stahování | Na povolené síti naváže na dokončené části. |
| F12 | Bod návratu | Soukromý bod lze ručně připnout a smazat. Bez trasování. |
| F13 | Přesné filtry | Při výběru stupně záleží i na znaménku. |
| F14 | Stupnice | Každá cesta má vlastní doloženou stupnici nebo označení „Stupnice neověřena“. |
| F15 | Rozsah obtížností | Jen v jedné ověřené stupnici se známým pořadím. Bez převodu. |
| F16 | Porovnání dvojice | Stejná pole vedle sebe zachovají i chybějící hodnoty. |
| F17 | Předvolba | Uložený filtr při použití ukáže také nedostupné podmínky. |
| F19 | Vrstvy topa | Podklad lze prohlédnout samostatně nebo s doloženým zákresem. |
| F20 | Zvětšení | Gesto i tlačítka umožní přiblížení a návrat na celek. |
| F21 | Linie a řádek | Obousměrný výběr jen při ověřeném přiřazení. |
| F22 | Legenda | Číslo a vzor se opakují u linie i v seznamu. |
| F23 | Původ snímku | Ukázat autora, oprávnění a známé datum pořízení. |
| F24 | Vlastní album | Osobní snímek patří k zápisu. Poloha se automaticky nepřidává. |
| F25 | Soukromý deník | Pokus, přelez nebo poznámku zadává lezec. |
| F26 | Oblíbené | Záložku lze vrátit. Stažení souborů se spouští zvlášť. |
| F27 | Historie projektu | Pokusy na cestě se řadí podle data, nedatované zůstanou zvlášť. |
| F28 | Vlastní štítky | Osobní označení slouží k hledání v deníku. |
| F29 | Sezónní souhrn | Počítat zvlášť dny, pokusy a přelezy. Uvést i počet zápisů bez data. |
| F30 | Záloha deníku | Před obnovou nabídnout kontrolu obsahu a duplicit. |
| F31 | Stáří údajů | Rozlišit změnu u zdroje, kontrolu a stažení. |
| F32 | Rozsah omezení | Ukázat odděleně informace k oblasti, skále a cestě. |
| F33 | Přehled změn | Porovnat dvě doložená vydání, pokud jsou obě k dispozici. |
| F34 | Hlášení z terénu | Moderovaný příspěvek má čas pozorování i vložení. Zůstává oddělený od pravidel správce. |
| F37 | Rukavice a slunce | Zvětšit ovládací prvky, rozestupy a kontrast. |
| F42 | Zámek posunu | Uzamknout jen výřez obrázku s viditelným odemknutím. |
| F43 | Plán výjezdu | Změnit pořadí tažením nebo šipkami. |
| F44 | Sdílení výběru | Po náhledu předat jen zvolené veřejné odkazy a vlastní text. |
| F45 | Návrh opravy | Označit pole, důvod a zdroj. O změně rozhodne moderátor. |
| F46 | Hlasování | Přístup pouze pozvaným, s možností odvolat pozvánku. |
| F47 | Vlastní seznam úkolů | Zkopírovat přípravu na další výjezd s prázdnými políčky. |

## Osm položek bez samostatného rozšíření

**F18, F35, F36, F38–F41 a F48** nemají vlastní rozšíření. Prázdný výsledek má dál nabídnout úpravu filtrů. Chybějící pole má říkat „Bez údaje“, rozporné tvrzení „Neověřeno“. Oba zdroje mají zůstat dohledatelné.

Základní ovládání počítá se systémovým zvětšením písma, čtečkou obrazovky, textovými alternativami a tlačítky ke gestům. Dlouhé názvy se zalomí tak, aby nezmizelo znaménko stupně ani varování.

## Dvě doplnění mimo původních 48 položek

1. **Automatické stažení okolí** se aktivuje až na přání. Uživatel nastaví okruh, limit úložiště a síť včetně volby pouze přes Wi-Fi.
2. **Vlastní profil** nabídne samostatnou volbu synchronizace soukromého deníku. Průvodce i místní zápisy zůstanou dostupné bez účtu.

[Chování při výpadku, nedostatku místa a konfliktu zápisů](architektura.md)
