# Navržená architektura

[ROCKFIELD](../README.md) / Stage Zero

Studie popisuje chování budoucí aplikace. Technologie, poskytovatel map, služba synchronizace ani provoz moderace zatím nejsou vybrané.

## Tři oddělené části

| Část | Obsah | Hranice |
| --- | --- | --- |
| Průvodce | Oblast → sektor → skála → cesta. Jednotlivé údaje mají vlastní zdroj a stav ověření. | Mapový bod, fotografie a linie topa jsou volitelné. Bez nich funguje textový seznam. |
| Offline balíčky | Verze, velikost, dostupnost a datum stažení povolených podkladů. | Vyčištění balíčku smí odstranit jen vybrané kopie průvodce. |
| Osobní prostor | Vlastní profil, zápisy, fotografie, záložky, plány a předvolby. | Výchozí uložení v telefonu. Zápis do deníku nemění údaje průvodce. |

Mapa, seznam a detail mají sdílet stejný výběr. Při návratu se obnoví výřez, filtry i pozice v seznamu. Chybějící poloha vyřadí položku jen z mapy.

## Stažení v okolí

Ruční výběr má fungovat bez přístupu k poloze. Automatické stahování je ve výchozím stavu vypnuté. Po zapnutí uživatel zvolí poloměr, limit úložiště a druh sítě včetně možnosti **jen přes Wi-Fi**. Teprve tehdy se zobrazí žádost o polohu. Bez povolení na pozadí se okruh obnoví při otevření. Historie pohybu se neukládá.

Před přenosem má být vidět velikost a dostupnost jednotlivých částí. Při naplnění limitu se stahování pozastaví. Po výpadku má pokračovat jen na povolené síti. Předchozí kopie zůstane označená datem až do dokončení náhrady. Zkouška bez sítě ověřuje, které soubory jdou otevřít. Aktuálnost obsahu se posuzuje [zvlášť](zdroje.md).

## Deník a sdílení

Průvodce, stažené podklady a soukromý deník mají fungovat **bez účtu**. Přihlášení do vlastního profilu samo nespustí přenos. Synchronizace se zapíná zvlášť pro vybraný obsah. Při konfliktu se zachovají obě verze k rozhodnutí. Obnova zálohy vyžaduje kontrolu duplicit.

Předání výběru má vlastní náhled a potvrzení. Do sdíleného seznamu patří vybrané veřejné odkazy a vlastní text. Deník, souřadnice, osobní poznámky a chráněné přílohy zůstávají mimo něj. Hlášení a opravy čekají na moderaci.
