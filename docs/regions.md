# Oblastní balíčky

## Práce v redakci

1. Jako vlastník otevřete **Offline balíčky**. V části **Oblastní balíčky** vyberte jednu či více oblastí. Pro výběr napříč katalogem nechte nahoře **Všechny oblasti**. Bez vydané oblasti s právem offline nelze sestavit žádný balíček.
2. Zvolte text a pravidla, připojte schválené fotografie nebo přidejte i ověřené linie topo. Volba příloh vyžaduje alespoň jeden způsobilý snímek, volba topo také použitelnou linii. Zadejte důvod a klikněte na **Sestavit výběr**.
3. V neveřejném náhledu ověřte názvy oblastí, počty položek, fotografií a linií, vynechaný obsah, velikosti, termín kontroly a otisk. Chybějící údaje o omezeních neznamenají povolení vstupu. Mapové dlaždice se do balíčku neukládají.
4. Zadejte důvod, zvolte **Vydat výběr** a potvrďte. Při změně katalogu, zdroje nebo schválení načtěte přehled znovu a připravte nový výběr. Obnovení celkové distribuce mění verzi, předchozí oblastní vydání zůstanou nedostupná.
5. **Odvolat vydání** stáhne pouze tento balíček z nabídky. Vyžaduje důvod a funguje i při chybě registru. Při problému se samotným obsahem je třeba také zastavit jeho schválení v registru nebo **Pozastavit distribuci** celého katalogu. Odpojené zařízení se o změně dozví až po spojení.

## Rozhraní

| Operace | Výsledek |
| --- | --- |
| `GET /api/v1/admin/packages` | Vlastník získá vedle souhrnu katalogu také historii `regions`. Stavy jsou `prepared`, `issued`, `blocked`, `stale` a `revoked`. |
| `POST /api/v1/admin/packages/regions` | Vlastník zadá `action`, aktuální `version` katalogu a `reason`. Pro `prepare` doplní pole jedinečných `areaIds` a dvojici logických hodnot `withMedia`, `withTopo`. Pro `issue` a `revoke` předá vrácené `id` a `hash`. Akce se zapisují do historie změn. |
| `GET /api/v1/packages` | Veřejný objekt s aktuální `version` a polem `packages`. Každé dostupné vydání obsahuje `id`, `name`, `areaIds`, `version`, `withMedia`, `withTopo`, `count`, `bytes`, `mediaBytes`, `hash` a `reviewAt`. |
| `GET /api/v1/packages/:id` | Úplný objekt `manifest` a `sync` od verze nula. Nedostupné vydání vrací 404. |

`bytes` měří JSON v UTF-8. `mediaBytes` je zvlášť součet velikostí schválených příloh ve formátu přenášeném průvodcem. Manifest uvádí metadata bez obrazových dat. Pouze text vynechává klíč `photos`, fotografie bez topo mají prázdné pole `lines`. Součástí vydání jsou jen položky s offline oprávněním v celém řetězci rodičů. Linie směřují jen na zahrnuté cesty. Hodnota `hash` odpovídá `manifest.targetHash`. Při ověřování přílohy je třeba porovnat také její vlastní otisk.

Databáze ukládá výběr, stav, čas přípravy, termín kontroly a otisky. Při vydání i každém veřejném čtení server znovu ověří úplný živý registr, vazby, oprávnění a platnost. Porovná i otisk externích schválení ve vybraných oblastech včetně verzí zdrojů. Výpadek nebo změna dokladu zabrání čtení, dokud není obnoven totožný platný podklad nebo vydán nový výběr. Odvolané vydání nelze obnovit. Změna verze kdekoliv v katalogu znepřístupní všechna starší oblastní vydání.

## Plán ověření D13

Cílem je vybrat jednu či více vydaných oblastí, prověřit jejich aktuální oprávnění a teprve po potvrzení nabídnout konkrétní verzi. Server Node.js 24 se SQLite uchová výběr a otisky. Při každém čtení sestaví obsah znovu z aktuálního katalogu a nezávislého registru. Platí [návrh správy, oddíl 8](administrace.md) a pravidla [D05](../data-quality/README.md).

- [x] V `server/regions.test.mjs` prověřit skrytou přípravu, výběr oblastí, oprávnění vlastníka, odvolání, pozastavení, neaktuální verzi i náhradu externího dokladu. Před implementací má volání veřejného seznamu selhat. V `server/db.mjs`, `server/main.mjs` a `server/distribution.mjs` doplnit záznamy vydání a rozhraní `GET /api/v1/packages`, `GET /api/v1/packages/:id`, `POST /api/v1/admin/packages/regions`. Ověřit příkazem `node --test server/regions.test.mjs`.
- [x] Na izolované testovací příloze ověřit, že text neobsahuje snímek, varianta bez topo nepřenáší linie a neplatné schválení zastaví čtení. Porovnat otisky manifestu s obsahem. Stejným příkazem zopakovat test po doplnění projekce.
- [x] V prohlížeči ověřit přípravu, výslovné vydání a stažení z nabídky v `admin/app.mjs` na stránce Offline balíčky. Ověřit i úzké zobrazení a spustit celou sadu `node --test` s nastaveným Playwrightem.
