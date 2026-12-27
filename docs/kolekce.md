# Redakční kolekce cest

## Vlastník v administraci

1. Otevřete **Kolekce**. Pokud nejsou žádné ověřené cesty nebo nelze ověřit platné vydání, nový výběr se nenabídne. Existující vydání je možné odvolat i při výpadku registru.
2. V části **Nová kolekce** zvolte způsob výběru. Při ručním řazení přidávejte cesty ze seznamu, pořadí upravte tlačítky **Nahoru** a **Dolů**. Volič oblasti v záhlaví omezuje seznam pro přidávání. Při novém výběru podle podmínek předvyplní oblast. Při úpravě již vydané kolekce se vychází z jejích uložených podmínek.
3. V režimu **Podle podmínek** zvolte oblast, sektor, skálu, přesný stupeň se stupnicí či typ lezení. Stačí jedna shoda v každé zvolené skupině. Mezi skupinami se bere průnik. Neznámý údaj má zvláštní volbu, pokud se v katalogu vyskytuje. Výsledek se seřadí podle ID cesty. Vlastní pořadí zvolíte v ručním režimu.
4. Stiskněte **Připravit náhled**. Zkontrolujte původní a nový počet cest, přidané, odebrané i přesunuté položky a náhled seznamu pro telefon. Prázdný výsledek nelze vydat. Při změně výběru je třeba náhled zopakovat.
5. Zadejte **Důvod změny kolekce** a potvrďte **Vydat kolekci**. Nová kolekce dostane číslo. Tlačítko **Upravit kolekci** připraví novou revizi. Při souběžné úpravě obnovte přehled a zkontrolujte rozdíly znovu.
6. **Odvolat kolekci** vyžaduje důvod a potvrzení. Odebere výběr z nabídky. Samotné cesty zůstávají v katalogu podle svých vlastních práv. Při problému s podkladem je nutné odebrat jeho schválení v registru nebo zastavit distribuci katalogu.

## Průvodce

Po načtení katalogu otevřete **Skály → Redakční kolekce**. Klepnutím na cestu se dostanete do detailu s informacemi o původu a omezeních. Zařazení do kolekce neznamená povolený přístup. Názvy, stupně a skály se čtou výhradně z ověřeného katalogu telefonu. Předvolby, záložky a osobní seznamy zůstanou beze změny. Pro otevření detailu platí běžné nastavení historie.

Kolekce se načítají online bez trvalého ukládání. Otevřený seznam se ověřuje při synchronizaci, ručním obnovení i před přechodem na cestu. Pokud se mezitím změní revize, vyberte cestu znovu. Bez spojení, při chybě načtení či neshodě verze se obsah kolekcí skryje. V prázdném katalogu zůstává původní úvodní obrazovka.

## Kontrola vydání a rozhraní

| Operace | Výsledek |
| --- | --- |
| `GET /api/v1/admin/collections` | Vlastník uvidí aktuální verzi, možnosti výběru a poslední revize včetně stavu. |
| `POST /api/v1/admin/collections` | Vlastník zadá `action`, `version`, `id` a `revision`. Nová kolekce má na vstupu ID a revizi nula. Pro `preview` zadá `selection` s polem `ids` nebo objektem `conditions`. Pro `publish` zopakuje výběr a přidá `hash` z náhledu a `reason`. Pro `revoke` předá vedle povinných údajů pouze `reason`. |
| `GET /api/v1/collections` | Veřejný objekt s `version` katalogu a polem `collections`. Položka obsahuje pouze číslo `id`, revizi `revision` a seřazené pole `ids` povolených cest. |

Podmínky používají pole `areaIds`, `sectorIds`, `rockIds`, `grades` a `routeTypes`. Každý prvek `grades` je dvojice stupnice a původního zápisu stupně. Obě neznámé hodnoty představuje dvojice `[null,null]`.

Server ukládá revize a audit vydání i odvolání v jedné transakci. Při čtení sestaví výběr znovu a porovná údaj o verzi, nezávislá schválení a přesné pořadí ID. Změna verze kdekoliv v katalogu vyžaduje nový náhled a výslovné vydání. Při chybě registru nebo změně otisku schválení se výběr nezobrazuje. Pro redakční zvýraznění jsou preventivně vyloučeny i cesty s výslovně skrytou polohou v řetězci rodičů. Toto pravidlo se týká pouze kolekcí.

## Plán implementace a ověření D13

Cílem je odkazovat jen na aktuální, schválené cesty ve zvoleném pořadí podle [specifikace správy](administrace.md). Server Node.js 24 se SQLite čte nezávislý registr D05. Mobil otevře kolekce pouze online, bez zápisu do předvoleb a úložiště.

- [x] V `server/collections.test.mjs` ověřit přes skutečné HTTP a dočasnou databázi, že před vydáním není nic veřejné, schválení předků platí při každém čtení, výběr se nezamění mezi náhledem a vydáním a souběžná změna neprojde. Ověřit více hodnot jednoho filtru i průnik různých filtrů, prázdný výsledek, audit, pozastavení a odvolání. Po očekávaném selhání chybějícího rozhraní doplnit `server/collections.mjs`, směrování v `server/main.mjs` a historii revizí v `server/db.mjs`. Zopakovat `node --test server/collections.test.mjs` a uložit změny.
- [x] Doplnit test v místním prohlížeči od výběru cest přes mobilní náhled a zveřejnění po odvolání. Po ověření selhání doplnit redakční formulář v `admin/app.mjs`. V `mobile/app.mjs` přidat online seznam s otevřením cesty. Ověřit zúžené zobrazení, nedostupný server, neměnnost vlastních předvoleb, stažení bez změny verze a opakovat všechny testy s Playwrightem. Uložit změny s návodem.
