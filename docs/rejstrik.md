# Místní rejstřík názvů

Tento volitelný nástroj umožňuje porovnat jména z konkrétního snímku OpenStreetMap na telefonu. **Je dostupný jen při spojení s místním serverem.** Standardní instalace nepřibaluje žádná jména, soubory registru ani výřezy databáze. Pro vydání skutečného průvodce dál platí [nezávislá kontrola obsahu](../data-quality/README.md).

## Co lze přečíst

Na kartě **Skály** otevřete **Místní rejstřík skal**. Tlačítko se objeví pouze po ověření samostatného místního výběru. Vyhledávejte i bez diakritiky. Rozbalením skalní skupiny zobrazíte pojmenované nástupy. Ve zdroji každého názvu je odkaz, verze, datum změny a identifikátor sady změn. Samostatný externí odkaz u dosud nepokrytého dotazu nepřidává záznam do mapových dat. Android zobrazuje adresy ke zkopírování, web otevírá odkazy až výběrem uživatele.

Počty vyjadřují rozsah tohoto výběru. Uzel označený `route_bottom` dokládá pojmenování v mapové databázi. Z něj nelze určit průběh ani jedinečnou identitu cesty. Chybějící údaje o poloze, obtížnosti, délce, jištění, přístupu a omezeních se nedopočítávají. Rejstřík neobsahuje totožnosti přispěvatelů, poznámky, fotografie, zákresy ani navigaci.

Na serveru s povoleným rejstříkem nese kompaktní odpověď synchronizace pouze příznak `hasLocalIndex`. Ten nevstupuje do uložené kopie. Běžný server bez nastavení příznak neposílá a telefon se na rejstřík nedotazuje.

## Kontrola před spuštěním

1. V odděleném soukromém adresáři připravte oprávněně získaný snímek Overpass JSON se značkami, členstvím ve vztazích, časem a verzemi. Program nic nestahuje. Vyžaduje samostatnou věcnou kontrolu názvů, členství, původu, datum snímku a kontrolu oprávnění k danému užití.
2. Nezávisle porovnejte jména a vazby s původními záznamy. Vylučte neurčité, soukromé a sporné názvy. Výběr je pole objektů se sloupci v pořadí `osm_id, kind, parent_osm_id, name, source_url, version, last_changeset, last_edit` seřazené podle `osm_id` vzestupně v binárním pořadí. Kořen má rodiče null. Pro kontrolu použijte SHA-256 z UTF-8 výstupu `JSON.stringify` bez odsazení, BOM a odřádkování. Výběr smí obsahovat pouze relace area a crag a uzly route_bottom s jediným přímým rodičem.
3. Soukromý soubor registru je objekt JSON. Obsahuje `use` rovné `local-osm-name-index-v1`, `license` rovné `ODbL-1.0`, `source` rovné `https://www.openstreetmap.org/copyright`, čas snímku `snapshotAt`, čas kontroly `checkedAt` a termín další kontroly `until` do 30 dnů od kontroly, vše UTC. Dále počet řádků `count` do 5 000, otisk projekce `snapshotSha256`, nezávisle získaný otisk `reviewSha256` a pole `references` s případnými externími odkazy pouze jako `query` a `url`. Otisky kontrolují shodu obsahu. Neověřují identitu správce. Zápis do souborů musí být omezený mimo aplikaci.
4. Spusťte `node server/prepare-names.mjs SNIMEK REGISTR`. Případná vyloučená ID přidejte jako jednotlivé argumenty za cestu registru. Příkaz odmítne nesoulad a nepřepisuje soubory. Výstup `names.odbl.json` do 2 MiB patří vedle registru. Uchovejte také atribuci a licenci.
5. Nastavte `RF_NAMES_REGISTRY` na cestu k soukromému registru. Ověřte počty přes `node server/names.mjs` a spusťte `node server/main.mjs`. Při startu bez této proměnné je funkce vypnutá. Server používejte jen na vlastním počítači, bez veřejné adresy, tunelu do internetu či proxy. Místní procesy s přístupem k portu mohou číst i tento výběr.

## Oddělení od vydání a licencí

Každé čtení přes `GET /api/v1/names` i souhrn `?summary=1` ověřuje soubor, otisky, typy, vazby a dobu platnosti. Výběr nemá rozhraní k zápisu. Nedostává se do administrace, katalogu, synchronizace, tisku, offline balíčků, historie hledání ani deníku. Po zjištěném výpadku, skrytí aplikace nebo vypršení platnosti se zobrazení uzavře. Změna registru se zjistí při dalším čtení nebo kontrole v popředí. [Automatické testy](../server/names.test.mjs) používají jen izolované vstupy.

Výběr a uspořádání názvů a vztahů z mapové databáze zůstávají pod [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). MIT se vztahuje na program, CC BY 4.0 na vlastní dokumentaci. Repozitář žádnou odvozenou databázi nešíří. Před širším zpřístupněním je nutné samostatně posoudit a splnit podmínky další distribuce.
