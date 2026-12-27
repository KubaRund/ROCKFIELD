# Vratné sloučení duplicit

## Postup pro vlastníka

1. V administraci otevřete **Duplicity**. Vyberte původní záznam a hlavní záznam, který bude v běžném seznamu cest na prvním místě. Slučovat lze dva vydané záznamy stejného typu se stejným rodičem. Oblasti mohou mít obě prázdného rodiče.
2. Zvolte **Porovnat záznamy**. Uvidíte obě ID, revize, odlišná pole, shodná pole a počty dotčených potomků, linií topo, kolekcí, oblastních balíčků, úkolů, návrhů a hlášení. Počty zahrnují odkazy uložené v posledních revizích kolekcí a vydaných balíčcích dané verze. Neurčují jejich aktuální dostupnost. Soukromé zápisy se při kontrole nečtou.
3. Rozdílné názvy, aliasy, pořadí, veřejné citace, ID, revize a časy lze posoudit jednotlivě. Rozdílné věcné údaje, práva, omezení, podklady nebo souřadnice včetně skrytých zastaví předání. Rozpor řešte v katalogu novým doloženým návrhem. Stejný název sám o sobě shodu nedokazuje.
4. Zadejte důvod a zvolte **Předat ke schválení**. V historii rozbalte **Identifikace pro nezávislou kontrolu**. Odpovědná osoba musí ověřit skutečnou shodu, podklady a oprávnění a zajistit samostatný doklad podle pravidel níže.
5. Druhý vlastník otevře **Porovnat návrh**, ověří oba záznamy a dopady, uvede důvod a vybere **Potvrdit sloučení** nebo **Zamítnout návrh**. Autor nemůže potvrdit vlastní návrh. Více původních záznamů může odkazovat na tentýž hlavní záznam. Řetězení a cykly jsou zakázány.
6. **Zrušit sloučení** s důvodem lze i při výpadku registru. Původní záznamy se zobrazí samostatně. Dříve odvolanou vazbu nelze obnovit starým dokladem. Nový návrh má vlastní ID. Historii ukazuje stránka **Duplicity** a audit v **Historii změn**.

## Nezávislé schválení

Platí všechny kontroly [D05](../data-quality/README.md). K nim je potřeba další soubor mimo repozitář a veřejný adresář, jehož cestu určuje `RF_MERGE_APPROVALS`. Webová redakce do něj nemůže zapisovat. Bez souboru lze dvojici porovnat a předat, zveřejnění vazby zůstane zablokované.

Soubor je pole JSON o velikosti nejvýše 2 MiB. Pro každou shodu obsahuje jeden objekt. Duplicitní ID zneplatní soubor. Při změně souboru zachovejte stále platné doklady ostatních vazeb. Ověřený správce registru musí sám posoudit skutečný původ a totožnost záznamů.

| Pole | Podmínka |
| --- | --- |
| `id`, `source`, `target`, `version`, `fingerprint` | Přesné údaje z identifikace návrhu. Otisk váže verzi, původní záznamy a jejich revize, externí oprávnění i dotčené kolekce a oblastní balíčky. |
| `reviewer` | Identifikátor druhého vlastníka, který schvaluje vazbu. Oba vlastníci musí mít nadále platné oprávnění. |
| `evidence` | Neveřejný odkaz na doložené posouzení shody. |
| `checkedAt`, `until` | Čas kontroly nejdříve při založení návrhu a nejpozději nyní. Konec platnosti v budoucnosti. Oba časy v UTC podle D05. |
| `approved`, `authentic`, `offline` | První dvě hodnoty vyžadují výslovné potvrzení skutečnosti. Poslední je samostatné rozhodnutí o možnosti uložit vazbu v zařízení. |

Při změně verze katalogu, otisku oprávnění, dotčených kolekcí či balíčků nebo ztrátě dokladu se vazba nezobrazuje. Dočasnou nedostupnost lze odstranit obnovením totožných platných podkladů. Při změně podkladu zrušte starou vazbu a projděte porovnání znovu. Do dat jednotlivých položek se nic nepřepisuje. Přenos údajů do jiného záznamu vyžaduje samostatný návrh a nové schválení všech dotčených revizí.

## Staré odkazy a telefon

Původní odkaz otevře původní položku. V detailu cesty lze přejít na hlavní záznam i zpět. Seznam seskupí shodné cesty pod **Další záznamy**, pokud obě odpovídají výběru. Hledání původního názvu stále najde původní cestu. U oblastí, sektorů a skal vede vazba v detailu na samostatný výběr cest protějšku. Strom, topo, mapa, deník, oblíbené, hlášení, úkoly i kolekce si zachovávají vlastní ID a vazby.

Vlastník používá `GET` a `POST /api/v1/admin/merges` pro přehled a akce `preview`, `submit`, `approve`, `reject`, `revoke`. Zápis a audit tvoří jedinou transakci. Číslo revize návrhu zabraňuje přepsání novějšího rozhodnutí.

Veřejné `GET /api/v1/sync` vrací při každém spojení úplný seznam použitelných vazeb v `merges`. Chybějící seznam znamená, že žádná vazba neplatí. Každá obsahuje původní a hlavní ID, jejich revize a mez platnosti. Nezávisle se ověřuje `offline.merges`, kde je otisk seznamu svázaný s otiskem cílového katalogu. Zařízení smí použít vazbu offline jen při povolení obou záznamů, jejich rodičů i vazby samotné. Oblastní výběr vyžaduje přítomnost obou ID. Odvolání se projeví při dalším úspěšném spojení, i pokud se číslo katalogu nezměnilo. Bez spojení použití končí nejpozději expirací.

## Plán D13 a způsob ověření

Cílem je vybrat hlavní záznam, potvrdit shodu nezávisle a ponechat původní ID i všechny odkazy. Platí [správa katalogu](administrace.md) a [nezávislá kontrola podkladů](../data-quality/README.md). Node.js 24 a SQLite uloží pouze vazbu s historií. Průvodce obdrží seznam právě použitelných vazeb odděleně od původních údajů.

- [x] V `server/merges.test.mjs` zavolat skutečné HTTP rozhraní nad oddělenou testovací databází. Ověřit volbu cíle, rozdíly a dopady, práva vlastníků, nezávislost, souběh, konflikty, změnu vydání, odvolání práv, přímé odkazy a návrat. Po očekávaném selhání doplnit `server/merges.mjs`, `server/db.mjs`, `server/main.mjs` a `server/distribution.mjs`. Spustit `node --test server/merges.test.mjs` a uložit změny.
- [x] Prověřit shodu verzí, omezení úložiště, expiraci, podvržený otisk a stažení vazby při stejné verzi. V `mobile/offline.mjs` zapojit kontrolu při příjmu i obnově bez sítě. Zopakovat cílené testy.
- [x] V místním prohlížeči reprodukovat chybějící ovládání. Doplnit `admin/app.mjs` a `mobile/app.mjs`, ověřit dvě oddělená přihlášení, otevření původního odkazu, přechod na hlavní záznam, odpojení a odvolání. Spustit celou sadu s Playwrightem. Uložit změny s návodem.
