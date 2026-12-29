# Přístup k jednotlivým polím v redakci

## Nastavení vlastníkem

1. V **Role a přístup → Oprávnění podle polí** vyberte pracovníka. Zkontrolujte roli a ID přidělené oblasti. Každé omezení platí pro celou tuto oblast včetně sektorů, skal a cest. Přesun položky uvnitř oblasti nemění její režim.
2. Vyberte, co pracovník smí číst, upravit nebo schválit. Úprava i schvalování vyžadují zaškrtnuté čtení stejného pole. Prázdný výběr ponechá pouze identifikátory, druh položky, rodiče a revizi. Pracovníkovi se zpřístupní jen vybraná pole existujících položek.
3. Doplňte důvod, znovu ověřte vlastní přístup a potvrďte změnu. Aktivní relace pracovníka skončí. Oprávnění i ukončení relací se mění v jedné transakci. V historii je dohledatelný účet, rozsah, verze pravidla, výběr a důvod. Dříve zobrazené údaje nelze ze zařízení vzít zpět.
4. Výchozí režim obnovíte zaškrtnutím **Zrušit omezení a obnovit výchozí oprávnění role**, novým ověřením a potvrzením. Odškrtnutí všech polí samo přístup neobnoví.

Výchozí oprávnění [rolí](server.md) zůstávají platná pro pracovníky bez pravidla. Omezení nemůže přidělit další oblast, změnit roli, prodloužit platnost ani přidat vývoz nebo práva k médiím. Při neshodě aktuální role či oblasti s uloženým pravidlem zůstanou v nové oblasti jen strukturální údaje, dokud vlastník nastavení neupraví. Vlastníka nelze takto omezit.

| Role s omezením | Dostupné úkony v přidělené oblasti |
|---|---|
| Editor | Čtení výběru a vytvoření návrhu změny povolených polí |
| Kontrolor | Stejné možnosti jako editor a schválení vybraných polí cizího návrhu |
| Vydavatel | Čtení a schvalování v rozsahu výběru. Konečné vydání vyžaduje oprávněného pracovníka bez omezení. |
| Moderátor | Výběr ze způsobilých veřejných hodnot. Interní doklad zůstává skrytý. |

## Oprava a kontrola

V **Katalogu** vyberte položku, změňte povolený údaj, zvolte **Uložit návrh** a doplňte důvod. Na kartě **Návrhy** jej předejte ke kontrole. Server převezme jen určené změny nad právě vydanou revizí. Původní neviditelné hodnoty zachová. U stupně se společně kontroluje stupnice a pořadí, u polohy obě souřadnice a viditelnost.

Jiný kontrolor otevře **Návrhy**, porovná zobrazené hodnoty a výslovně vybere změny ke schválení. Při výběru části změn je pro zbytek potřeba nový návrh. Vydání znovu ověří oprávnění autora i kontrolora k vybraným změnám a vyžaduje příslušné [nezávislé schválení](testovani.md) přesné nové revize včetně skrytých polí. Schválení v redakci nestačí k vydání bez registru.

### Kdy přizvat pracovníka s plným přístupem

- Změnu zdroje, dokladu, oprávnění nebo termínů ověření musí připravit a posoudit pracovník s odpovídající rolí bez omezení. Tyto údaje lze v omezeném režimu povolit pouze ke čtení.
- U položek s médii se neposílají dílčí změny. Redakce omezenému účtu nevydá přílohy, pravidla, vlastní strukturovaná pole ani kombinovaný náhled. Nové záznamy, přesuny, obnova, převody, změny číselníků, archivace, import, export, správa kolekcí a balíčků jsou nedostupné.
- Úkoly, hlášení, archiv, plná historie, důvody a poznámky mohou obsahovat neveřejné údaje mimo výběr. Omezený účet je nedostane ani přímo z API. Úkoly pracovníka před omezením předejte jinému oprávněnému pracovníkovi.
- Prohlížení omezeného výběru neslouží k ověření aktuálních podmínek ani přístupu ke skalám. Pravidlo řídí pouze pracovní přístup v redakci. Údaje již schválené pro veřejný katalog jsou dostupné veřejně podle příslušných oprávnění a platnosti.

## Rozhraní pod `/api/v1/admin`

| Operace | Smlouva |
|---|---|
| `GET /state` vlastníka | `fieldColumns` uvádí povolené názvy a svázané skupiny. `fieldPolicies` obsahuje nastavení a revizi každého změněného účtu. Po obnovení výchozího režimu je `policy` rovno `null`. |
| `POST /field-access` | Vlastník pošle `username, areaId, role, revision, read, write, review, reason, password, otp`. Pro první nastavení je revize 0. Tři výběry jsou seznamy jedinečných klíčů z `fieldColumns`. Při obnovení použije namísto tří seznamů `reset: true`. Současnou změnu nelze přepsat starší revizí. |
| `GET /state` omezeného účtu | `fieldPolicy`, `fieldGroups`, povolená pole v `items` a dostupné rozpracované `drafts`. Návrh ukazuje pouze povolenou část původní a nové hodnoty. |
| `POST /drafts` omezeného účtu | `item` obsahuje přesně ID a výchozí revizi, `changes` jen měněné povolené klíče, dále je povinný `reason`. Výchozí plné rozhraní zůstává pro ostatní účty stejné. |
| `POST /drafts/:id/approve` | Vyžaduje výslovný neprázdný seznam `fields` z povolených změn `reviewable`. Nelze rozdělit související změny ani schválit vlastní návrh. |

Cílená zkouška v Node.js 24 se spouští příkazem `node --test --test-concurrency=1 server/field-access.test.mjs admin/field-access.test.mjs` s [nastaveným prohlížečem](admin-use.md). Záznamy a účty jsou pouze v izolovaných testech.
