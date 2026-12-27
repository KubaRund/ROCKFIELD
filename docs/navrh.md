# ROCKFIELD · sjednocený návrh

**Stage Zero · NÁVRH / DEMO** · Samostatný český lezecký průvodce. Statické makety pro 390 × 844 dp. Neproběhl vývoj, import, přenos osobních dat ani nasazení.

[01 Od mapy k cestě](../nahledy/od-mapy-k-ceste.png) · [02 Na výjezdu](../nahledy/na-vyjezdu.png) · [03 Režimy zobrazení](../nahledy/rezimy-zobrazeni.png)

## Kudy uživatel projde

Navržená spodní lišta má pět stálých karet. Bez účtu lze otevřít průvodce, stáhnout povolené podklady a vést soukromý deník. Z mapy i seznamu vede klepnutí na název cesty přímo na její detail. Návrat obnoví výřez, filtry, výběr i místo v seznamu.

| Karta | Výchozí obsah a další volby |
|---|---|
| **Mapa** | D06 A + C. Výchozí 2D mapa, pod ní vysouvací seznam. Stoh otevře skupinu, značku skály doplní její cesty. I sbalený panel ukazuje nejistotu přístupu. Posun nemění výsledky do volby „Hledat zde“. D06 B zapne 3D okolí, jen pokud je povolený výškový podklad. |
| **Skály** | D07 A. Kompaktní řádky pod názvem skály, aktivní filtry a stupeň vlevo. B přepne na karty s fotografiemi, C porovná dvě cesty podle stejných polí. Bez fotek či polohy zůstává položka v seznamu. |
| **Offline** | Obsah telefonu po balíčcích, ruční výběr, volitelné stahování okolí, zkouška bez sítě a správa místa. |
| **Deník** | Soukromé zápisy, oblíbené, sezóna. Ikona profilu otevře účet, synchronizaci, zálohu a nastavení vzhledu. |
| **Výjezd** | Vlastní pořadí a úkoly, náhled sdílení, hlasování pozvaných a oddělená hlášení z terénu. Pořadí nevyznačuje trasu. |

### Detail cesty · D08 B + C

Nahoře je návrat do sektoru, přepínač skály, záložka, název a původní stupeň se stupnicí. **Omezení jsou vidět před obrázkem.** Rozbalení oddělí oblast, skálu a cestu včetně zdrojů. Vedle úzkého topa jsou rozbalitelné údaje o přístupu, jištění a délce. Následují galerie, původ dat, návrh opravy a plovoucí zápis do deníku. Bez ověřené linie se zákres skryje. V maketách je pouze ilustrační kresba.

## Vzhled a ovládání

Výchozí **Lesní světlo** (D09 A, S01) používá krémové pozadí `#F8F8F1`, inkoust `#163A32`, zelenou `#14604A` a okrová upozornění. Nadpisy jsou v Georgii, text v Segoe UI Variable, stupně v tučném Arialu. **Skalní tisk** (D09 C, S03) určuje číselný sloupec, mřížku a kontrast. S05 seskupuje řádky a zaobluje ovládání. Z S08 přebíráme jen měkký stín s pevným obrysem.

**Břidlice** (D09 B) je volitelný tmavý vzhled s měděnými akcenty. Volí se nezávisle na 3D. S12 zvětšuje cíle a používá žlutou na černé. S11 tiskne černobílý list se zdroji, daty a upozorněním bez ovládání. Čitelnost na slunci a ovládání v rukavicích zbývá vyzkoušet na zařízení.

| Volby z [D10](rozhodnuti.md) | Dohodnuté chování |
|---|---|
| C01 A+B+C, C02 C, C03 A, C04 A+B+C | Volné hledání s našeptávačem a rozsahem sektoru. Každou aktivní podmínku lze odebrat. Více přesných stupňů funguje jako „nebo“. Režim Vybrat ukáže políčka, počet, společnou akci a odebrání jednotlivých položek. |
| C05 A, C06 C, C07 A+C, C08 A+C | Lišta s názvy, plovoucí hlavní akce, výsuvný panel a rozbalení v řádku. Přímý návrat k nadřazené položce a změna skály bez návratu na začátek. |
| C09 C, C10 B+C, C11 A+B, C12 A | Popisky a stohy, plovoucí legenda s podrobnostmi, řádky i karty s kontextem. Stav vždy spojuje plochu, symbol a text. |
| C13 A, C14 A+B, C15 A+B+C, C16 A | Pás náhledů, přepínač vrstvy a krytí, plus/minus, návrat na celek, posuvník a celá obrazovka. Jemné linkové ikony. |
| C17–C20 vždy A+B+C | Ruční stažení, průběh s pauzou, čekání a opakování. Záložka → sbírka → možnost vrátit. Rychlý zápis → typ → poznámka a datum. Prázdný výsledek nabídne vymazání filtrů, chybějící kopie návrat k seznamu a chyba přenosu opakování. |

## Offline, soukromí a komunita

- **Skály v okolí jsou vypnuté.** Po zapnutí uživatel zvolí okruh, limit úložiště a síť včetně režimu jen přes Wi-Fi. 10 km a 500 MB jsou příklady. Polohu vyžádat až pro tuto volbu. Při zamítnutí zůstává ruční stažení. Bez povolení k poloze na pozadí se okolí přepočítá při otevření aplikace. Historii pohybu neukládat.
- **Balíček** předem vypíše velikost a dostupnost seznamu, mapy, topa a fotek. Při dosažení limitu pozastavit automatiku a nabídnout správu místa. Po výpadku navázat jen na povolené síti. Starou kopii označit a nahradit až po dokončení nové. Zkouška bez sítě ověřuje čitelnost souborů. Odebrání příloh nikdy nesmaže deník ani osobní fotografie.
- **Účet je volitelný.** Přihlášení samo nespustí synchronizaci. Deník ukládá lokálně pokus, přelez nebo poznámku. Teprve samostatný souhlas zapne přenos vybraného obsahu. Při konfliktu ponechat obě verze k rozhodnutí. Zálohu a obnovu potvrdit po náhledu duplicit. Osobní fotky bez automatického přidávání polohy. Záložka neznamená stažený balíček.
- **Sdílení** předá až po potvrzení vybrané veřejné odkazy a vlastní text. Vynechat deník, souřadnice, soukromé poznámky a chráněné přílohy. Pozvánku do hlasování lze zrušit. Hlášení uživatele oddělit od pravidel správce a uvést čas pozorování i vložení. **F45** vyžaduje sporné pole, důvod, zdroj, náhled před odesláním a rozhodnutí moderátora. Bez moderace se nic nezveřejní ani nepřepíše.

## Původ a hranice údajů

Veřejné tabule používají pouze fiktivní příklady: Mlhory, Šeroles a Jiskrovy a smyšlené názvy cest. Známou stupnici i skutečný údaj v budoucnu doložit jednotlivě, nepřebírat je ze sousední cesty. Datum kontroly v maketách je syntetické.

**Datum kontroly a změny zdroje jsou oddělené údaje; makety nenahrazují skutečná ověření.** Stažení, kontrola a změna jsou tři různé události. Při výpadku, zastaralé kopii, rozporu nebo chybějícím podkladu zůstává aktuální stav „Neověřeno“. Zachovat doložená varování a odkazy, neskrývat rozpor, nepřebírat plošně pravidlo oblasti pro konkrétní cestu. Neodvozovat otevřenost, průchodnost ani bezpečnost. Neznámé pole zobrazit jako „Bez údaje“.

Mapy a kresby jsou vlastní **schémata bez navigace**. Nastavení, zápisy a stavy zařízení jsou ukázkové. Pro skutečný obsah doložit původ a oprávnění zvlášť pro zobrazení, offline kopii, tisk či sdílení. Oprávnění k převzetí externích podkladů je nutné doložit. Žádný plošný import, cizí fotografie, topa ani mapové dlaždice bez příslušného oprávnění.

## Rozsah po výběru všech 48 funkcí

**40 zahrnutých funkcí** podle [katalogu D12](funkce.md). Obě nové volby, automatické okolí a volitelný účet se synchronizací, doplňují tento výběr.

| Kódy | Rozsah |
|---|---|
| F01–06 | Shluky, panel, hledání bez diakritiky, mapa a seznam, hledání ve výřezu, vypnutelná a smazatelná historie otevření. |
| F07–12 | Přístup se zdrojem, balíček, test bez sítě, správa místa, obnova přenosu, soukromý bod návratu bez trasování. |
| F13–17 | Přesné filtry, stupnice u položky, rozsah jen v ověřené stupnici se známým pořadím, porovnání dvojice, uložená předvolba. Bez převodu stupnic. |
| F19–24 | Vrstvy, zvětšení, ověřená vazba linie a řádku, čísla a vzory v legendě, autor a původ snímku, soukromé album. |
| F25–30 | Deník, oblíbené, historie projektu, štítky, sezónní souhrn s nedatovanými zápisy zvlášť, záloha. |
| F31–34 | Stáří, rozsah omezení, změny mezi doloženými verzemi, moderovaná hlášení. |
| F37, F42–47 | Rukavice a slunce, zámek posunu obrázku, plán, sdílení, moderované opravy, soukromé hlasování, kopírovatelný seznam úkolů. |

**Bez samostatného rozšíření** zůstávají F18, F35, F36, F38–41 a F48. Základ zachovává prázdné a chybové stavy, označení rozporu, systémové zvětšení textu, čtečku, textové alternativy a tlačítka ke gestům. Dlouhé názvy se zalamují, znaménka i varování zůstávají celá.

**Doporučené pořadí vývoje** je mobilní Android jako první s otevřenou možností iOS. Technologie, poskytovatel map, licencování dat a provoz synchronizace či moderace čekají na rozhodnutí. Tato studie žádnou technologii neschvaluje.