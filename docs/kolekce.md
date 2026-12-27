# Redakční kolekce cest

## Plán implementace a ověření D13

Cílem je odkazovat jen na aktuální, schválené cesty ve zvoleném pořadí podle [specifikace správy](administrace.md). Server Node.js 24 se SQLite čte nezávislý registr D05. Mobil otevře kolekce pouze online, bez zápisu do předvoleb a úložiště.

- [ ] V `server/collections.test.mjs` ověřit přes skutečné HTTP a dočasnou databázi, že před vydáním není nic veřejné, schválení předků platí při každém čtení, výběr se nezamění mezi náhledem a vydáním a souběžná změna neprojde. Ověřit více hodnot jednoho filtru i průnik různých filtrů, prázdný výsledek, audit, pozastavení a odvolání. Po očekávaném selhání chybějícího rozhraní doplnit `server/collections.mjs`, směrování v `server/main.mjs` a historii revizí v `server/db.mjs`. Zopakovat `node --test server/collections.test.mjs` a uložit změny.
- [ ] Doplnit test v místním prohlížeči od výběru cest přes mobilní náhled a zveřejnění po odvolání. Po ověření selhání doplnit redakční formulář v `admin/app.mjs`. V `mobile/app.mjs` přidat online seznam s otevřením cesty. Ověřit zúžené zobrazení, nedostupný server, neměnnost vlastních předvoleb, stažení bez změny verze a opakovat všechny testy s Playwrightem. Uložit změny s návodem.
