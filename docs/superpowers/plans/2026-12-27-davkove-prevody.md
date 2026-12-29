# D13 – plán dávkových převodů vlastních údajů

**Cíl**

Rozšířit [převod jednoho údaje](../../ciselniky.md) o řízený výběr položek nebo oblasti podle [D13](../../administrace.md).

**Architektura**

Node 24, SQLite, HTTP v1, webová správa a místní Playwright. Vlastník vybere dvě definice stejné úrovně mimo stupnice. Server sestaví porovnání ze skutečných revizí, kontroluje převod jednotlivých hodnot a uchová jen otisk a platnost náhledu. Zápis ve společné transakci vytvoří jednotlivé neveřejné návrhy. Každý projde stávající kontrolou jinou osobou a schválením přesné vydávané revize v D05. Testy mají vlastní syntetická data, dočasnou databázi a registr.

## Kroky

- [x] V server/batch-conversion.test.mjs ověřit rozsah a vlastníka, nepřenositelné hodnoty, změny jednotek, souběh, opakování, zákaz vedlejších změn a nezávislé vydání. Spustit `node --test server/batch-conversion.test.mjs`, očekávat nedostupné operace.
- [x] V server/batch-conversion.mjs zavést náhled i zápis. V server/conversion.mjs sdílet kontrolu hodnot, v server/db.mjs přidat otisky a v server/main.mjs směrování. Prověřit přímo přes HTTP i původní převody a uložit dílčí změnu.
- [x] V tests/batch-conversion.test.mjs ověřit skutečné formuláře přes místní prohlížeč, nejprve potvrdit chybějící ovládání. V admin/app.mjs zpřístupnit převody v Číselnících. Zkontrolovat změnu výběru a vazbu na návrhy.
- [x] Spustit cílenou sadu včetně tests/field-conversion.test.mjs a tests/local-fields.test.mjs. Zdokumentovat rozsah v docs/davkove-prevody.md a uložit jen související soubory.

## Rizikové vstupy

Nepřípustné jsou převody stupnic, cizích a neveřejných údajů, souběžná změna cílové definice i vynucení jiných práv. Nula je hodnota. Změny jednotky nebo pořadí nelze odhadovat. Při konfliktu vybrané položky se neuloží ani zbytek výběru. Chybějící souhlas v registru nesmí obnovit staré oprávnění.
