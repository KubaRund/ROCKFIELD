# Místní číselníky a změna typu v D13

**Cíl** je omezit místní nastavení na pověřenou oblast a umožnit kontrolovaný převod jedné hodnoty bez změny použité definice nebo stupnice. Vycházíme z [D13](../../administrace.md), společného API a nezávislé kontroly D05.

**Architektura.** Volitelné `areaId` definice je součástí ověřeného obsahu. Server odvodí oblast z rodičů položky, kontrola D05 zopakuje výpočet nad celou sadou. Převod je změna pole `attributes` v běžném návrhu s novým ID definice. Editor začne bez předvyplněné hodnoty. Potvrzení patří přesnému náhledu autora a jedné revizi.

**Technologie.** Node.js 24, SQLite, stávající webový klient a místní Playwright. Žádné skutečné podklady. Testovací záznamy jsou pouze v izolovaných testech.

## Kontrolní kroky

- [ ] V `tests/local-fields.test.mjs` ověřit dědění z oblasti, nepovolený zápis, chybnou větev při přímém volání API, zastaralou revizi a ztrátu pověření po změně role.
- [ ] V `server/definitions.mjs`, `server/admin.mjs`, `server/db.mjs`, `server/catalog.mjs` a `data-quality/catalog.mjs` zavést správu rozsahu a kontrolu rodičů. Spustit `node --test tests/local-fields.test.mjs tests/ciselniky.test.mjs`.
- [ ] Ověřit pokusy převést hodnoty bez náhledu, s cizím potvrzením, s nezpracovanou ztrátou, neodpovídajícím dokladem a změnou stupnice. Zkontrolovat revizi a nový otisk v registru.
- [ ] V `server/conversion.mjs` a `server/admin.mjs` vydávat jednorázový náhled před uložením návrhu. V `admin/app.mjs` a `admin/form.mjs` nabídnout správu pověření, výběr oblasti a výslovné zadání a porovnání hodnot.
- [ ] Ověřit průchod webovým formulářem se dvěma oblastmi a původním API. Spustit cílené testy s prohlížečem a kompletní sadu `node --test`. Aktualizovat [návod](../../ciselniky.md).
