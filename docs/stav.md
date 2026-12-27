# Stav testovací verze 0.1.0

K 27. prosinci 2026 lze lokálně spustit Android, webového klienta, administraci i API se SQLite. Nejde o produkční vydání. Tabulka používá označení ze [schváleného návrhu](funkce.md). U funkcí závislých na obsahu popisuje chování ověřené na oddělených testovacích datech. Běžný katalog je prázdný.

| Funkce | Co je v sestavení | Hranice |
| --- | --- | --- |
| F01–06 | Skupiny bodů, vysouvací panel, hledání bez diakritiky, sdílený výběr, potvrzení výřezu a historie. | Zobrazení ověřených bodů v souřadnicové síti s volbou popisků a mřížky. Bez mapových dlaždic a 3D terénu. |
| F07 | Detail přístupu ukazuje dostupné údaje odděleně od omezení. | Chybějící údaje se nedoplňují odhadem. |
| F08–12 | Místní kopie povolených textů, výběr skal, test čitelnosti, velikost, odebrání příloh, soukromý bod návratu. | Přenos se obnovuje po položkách. Textový katalog se aktualizuje nezávisle na dodatečných balíčcích. Nejde o obnovu uprostřed souboru. |
| F13–17 | Přesné stupně, oddělené stupnice, rozsah s doloženým řazením, porovnání dvou cest a předvolby. | Bez převodů mezi stupnicemi. |
| F19–23 a F42 | V izolovaných testech funguje galerie, vrstvy, zvětšení, vazba linií, číslování, původ a zámek posunu. | Publikace fotografií a topa je blokovaná. Nelze použít na skutečné podklady. |
| F24–30 | Osobní snímek u zápisu, pokusy, přelezy, poznámky, záložky, historie, štítky, sezóna a záloha s náhledem konfliktů. | Fotografie u zápisu se zmenší na nejvýše 800 px na delší straně. Místní kapacitu omezuje úložiště WebView. |
| F31–34 a F45 | Zdroj a stáří, omezení po úrovních, přehled změn, podání hlášení a oprav s oddělenou moderací. | Zveřejnění vyžaduje samostatný návrh, kontrolu a oprávnění. Připojování důkazních souborů k hlášení není hotové. |
| F37 | Režim se zvýšeným kontrastem a většími tlačítky. | Čitelnost na slunci a ovládání v rukavicích čekají na terénní zkoušku. |
| F43–44, F46–47 | Plán s pořadím, náhled sdílení, soukromé hlasování a kopírování úkolů. | Hlasování potřebuje účty a připojení. Odkazy na místní server fungují jen tam, kde je dostupný. |
| Okolí | Automatický výběr podle polohy až po zapnutí. Lze měnit okruh, limit i požadavek na Wi-Fi. | Pouze při používání aplikace. Bez povolení k poloze na pozadí. Bez povolených příloh není co stahovat navíc. |
| Profil | Volitelný účet, přenos vybraných zápisů po potvrzení, zachování konfliktů, odpojení a výmaz. | Synchronizace je ruční. Fotografie se nepřenášejí. |
| D13 | Strom, formuláře, skupiny polí, oddělená kontrola a publikace, archiv, obnova návrhem, role, audit a moderace. | [Rozsah a mezery administrace](admin-use.md). Příjem obrazů, topa, import a export zůstávají uzavřené. |

## Jak číst výsledky

Automatická přejímka prochází přes samostatná přihlášení správce a kontrolora, vydání se soukromým zkušebním registrem, stažení změny i odebrání oprávnění. Kontroluje také prázdný start, základní oddělení účtů a změny bez sítě. Nevypovídá o pravosti žádné lokality.

Před skutečným provozem je třeba zajistit odpovědné správce, autentické podklady, ověření práv, trvalou službu se správou přístupů, zásady uchování dat, kontrolu bezpečnosti a testování na fyzických zařízeních. Žádné takové nasazení není součástí tohoto sestavení.
