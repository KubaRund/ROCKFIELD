# Kontrola katalogu ROCKFIELD v1

Tento nástroj pro Node 24 kontroluje místní JSON a sestavuje změny pro rozhraní v1. Neprovádí sběr, zápis do databáze ani nasazení. **Výchozí katalog je prázdný.** Distribuovat lze pouze zdrojový kód nástroje bez adresáře `tests/`. Do APK nepatří žádná část tohoto adresáře.

## Spuštění z kořene repozitáře

```powershell
node --test
$at = [DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
'[]' | node data-quality/cli.mjs seed $at
```

Po spojení se serverem a mobilem spusťte `node data-quality/tests/integration.mjs`. Případně za příkaz doplňte po řadě kořeny důvěryhodných pracovních kopií serveru a mobilu. Test ověří skutečný první požadavek na `/api/v1/sync?since=0` s prázdnou databází v paměti. Druhá část používá syntetická data pouze v paměti testu. Nikdy z nich nezakládejte veřejný katalog.

Příkaz `node data-quality/cli.mjs <operace> <čas UTC> [registr.json výstup]` čte jeden JSON ze standardního vstupu. JSON i samostatný registr mají každý limit 8 MiB v UTF-8. Úspěch vrací JSON, chyba nenulový kód bez výpisu vstupních hodnot. Čas poskytuje důvěryhodný volající, pro skutečnou kontrolu použijte aktuální hodiny serveru. Historický čas slouží jen reprodukci testu.

| Operace | Vstup | Výsledek |
|---|---|---|
| `seed` | pouze `[]` | Počet 0. Kontroluje dodané pole, obsah APK musí ověřit také sestavovací proces. |
| `inspect` | pole veřejných položek | Struktura, vazby a počet položek s neověřenými omezeními. Bez posouzení práv. |
| `check` | pole veřejných položek | Kontrola práv, původu, revizí a aktuálnosti. Vrací počet, ID s neověřenými omezeními a nejbližší kontrolu. |
| `build` | `{base,target}` | Dva **úplné** schválené snímky → `{manifest,sync}`. Nepřítomnost ID v cíli znamená stažení. Nepoužívat částečný import. |
| `apply` | `{base,pkg}` | Znovu ověří výsledek proti aktuálním právům a vrátí nový snímek. Původní nemění. |

Poslední tři operace vyžadují soubor schválení pro celý cílový stav a konkrétní výstup `online`, `offline`, `print` či `share`. Registr patří mimo repozitář a mimo dosah dodavatele vstupů. Oprávnění data vůbec přijmout a zpracovat musí být vyřešeno před předáním nástroji.

## Původ a oprávnění

[Validátor](catalog.mjs) kontroluje veřejnou textovou část Item v1. Každý záznam má `id, kind, parentId, name, revision, source, rights, checkedAt, demo:false, verified:true`. Neveřejný doklad `proof` zůstává u správce, jeho referenci nese pouze `evidence` v registru. Nelze přidávat soukromá pole. Samostatný textový profil nepřijímá fotografie ani topo. [Server](../docs/server.md) ověřuje snímky a linie samostatně, před připojením k již ověřenému textu. Textová licence sama k přenosu obrazu nestačí. Neznámé hodnoty ponechte jako `null` nebo vynechte. Souřadnice lze doložit pouze v páru u skály s výslovnou viditelností. Stupeň se nepřevádí, pořadí vyžaduje stupnici.

Registr CLI je pole objektů, jedno schválení na každou konkrétní verzi položky. [Rozšíření registru serveru](../docs/server.md#samostatné-schválení-příjmu-a-výdeje) s dalšími revizemi, `intakeSha256` a `media` zpracovává pouze server, který do kontroly D05 předává jen příslušná textová schválení. Schválení pokrývá všechna její pole včetně omezení jedním zdrojem. Smíšený původ vyžaduje samostatnou kontrolu mimo tento profil.

| Pole registru | Význam |
|---|---|
| `id, scope, sha256` | ID položky, ID její oblasti a otisk přesné veřejné podoby vytvořený funkcí `digest` nad UTF-8 `JSON.stringify`. Změna obsahu i pořadí klíčů vyžaduje nové schválení. |
| `source, sourceVersion, locator` | Shodná veřejná citace, verze zdroje a konkrétní místo v podkladu. |
| `authentic, approved, reviewer, checkedAt` | Dvě výslovná potvrzení `true`, identifikátor nezávislého kontrolora a čas prověření dané verze. Nesmí předcházet kontrole položky nebo pravidla. |
| `holder, license, evidence, from, until` | Držitel, podporované označení práv, interní odkaz na doklad a časové okno interního schválení. |
| `rights` | Čtyři výslovné logické příznaky. Pro textový export navíc volitelné logické pole `export` u záznamu i schválení. Položka nesmí nabídnout více práv, než je schváleno. Po stažení či odvolání oprávnění odeberte schválení. |
| `creator, title, sourceUrl, changes` | Pro CC BY povinný autor, název, veřejná HTTPS adresa a označení úprav včetně sdělení o nezměněném obsahu. |

V citaci `source` oddělte jednotlivé údaje řetězcem ` · `. Pro [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) nástroj vyžaduje označení a držitele pro dohledatelnost. Pro [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.cs) navíc vyžaduje čtyři údaje z posledního řádku a `https://creativecommons.org/licenses/by/4.0/`. Další podmínky, pravost obsahu, identitu kontrolora a oprávnění musí posoudit člověk. Nástroj nevytváří schválení z dodaných dat a neověřuje pravdivost dokladů. Jiné licence zatím nepřijímá.

## Čas, omezení a změny

Časy jsou UTC s koncovým `Z`, v sekundách nebo s třemi místy milisekund. Změna zdroje `changedAt` může chybět. Pro vydání je nutné datum kontroly i `expiresAt`. Intervaly zahrnují začátek a vylučují konec. Okamžik příští kontroly určuje nejbližší změna režimu pravidla, konec kontroly či oprávnění. Posouzení se týká jednotlivých objektů bez domýšlení dopadu na potomky. Chybějící pravidla znamenají neověřený stav. Rozpor, neznámý interval nebo prošlé varování brání novému vydání sporné položky. [Posouzení uložené kopie](time.mjs) zachová přípustná upozornění a nikde neodvozuje otevřenost či bezpečnost.

[Snímky](sync.mjs) mají tvar `{version,items}`. Výchozí stav je `{"version":0,"items":[]}`. Rozhraní v1 spotřebovává `pkg.sync` s poli `version,items,deleted`. Manifest ukládá výstup, čas sestavení, termín kontroly, výchozí verzi a otisky snímků i změn. Otisk zjišťuje nesoulad, původ balíčku musí garantovat důvěryhodný přenos. Při chybě neprovádět částečný zápis. Při ztrátě práv musí klient dotčený obsah skrýt i při neúspěšné aktualizaci.

Kód včetně testů podléhá [MIT](../LICENSE), dokumentace [CC BY 4.0](../LICENSE-DOCS.md). Testovací údaje a jejich simulovaná schválení jsou výhradně v `tests/`. Žádný skutečný zdrojový katalog ani schválení zde nejsou.
