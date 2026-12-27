# Číselníky a další údaje

## Nastavení vlastníka a pověřených pracovníků

Vlastník spravuje globální definice i pole konkrétní vydané oblasti. Na stránce **Číselníky** může výslovně pověřit editora nebo kontrolora správou polí v jeho přidělené oblasti. Vybere pracovníka, uvede důvod a znovu ověří vlastní přístup heslem a novým jednorázovým kódem. Pověření se odebírá stejným postupem. Změna role či oblasti pověření ruší. Po skončení platnosti přístupu už pracovník nemůže pokračovat. Pověření nepřidává právo schválit vlastní návrh ani zveřejnit obsah.

1. Ve správě otevřete **Číselníky**. Zadejte trvalé ID začínající písmenem, popisek, platnost pole a úroveň katalogu. Zvolte text, nezáporné číslo s jednotkou, datum, jednu volbu, více voleb nebo veřejný odkaz HTTPS. Globální stupnice obtížnosti spravuje pouze vlastník. Zapnutím **Použít ve filtrech** povolíte přesné vyhledávání podle hodnoty. Uložení vyžaduje důvod.
2. Do voleb zadejte každou hodnotu na vlastní řádek. U stupnice pro cesty uveďte veřejnou citaci a doložené pořadí stupňů od nejnižšího, včetně původních znamének. ID se používá jako identifikátor stupnice v průvodci. Neprovádí se žádný převod.
3. Použitá definice je uzamčená. Pro opravu nejprve založte nové ID, převeďte odkazy v návrzích a vydejte opravy položek. Potom lze staré ID trvale vyřadit. Současné změny z jiné relace vyžadují načtení aktuální revize. Historie správy zaznamená aktéra, ID, akci, revizi a důvod.

## Vložení a kontrola údaje

V **Katalogu** vyberte položku a **Přidat údaj**. Prázdné pole vynechte, případně je odeberte z návrhu. Nula je výslovná hodnota. Doplňte veřejnou citaci, datum kontroly v UTC a potvrďte ověření. U odkazu použijte veřejnou adresu HTTPS bez přihlašovacích údajů, dotazu a fragmentu. Zobrazuje se jako text. Datum kontroly hodnoty nesmí být pozdější než kontrola celé položky.

Stupnici zvolte pomocí **Použít** a vyberte přesný stupeň. Při ručním vyplnění ID registrované stupnice server kontroluje tutéž shodu stupně, zdroje a pořadí. Starší zápis bez číselníku zůstává samostatný a stále vyžaduje schválení jeho přesné podoby.

Každý údaj musí být doložen stejnou citací a stejným rozsahem oprávnění jako zbytek položky. Pokud podklad vyžaduje jinou licenci, platnost nebo schválení, údaj vynechte. Uložení definice samo žádná práva neuděluje. Veřejná revize nese celé pole `attributes` včetně použitých voleb, proto i ty musí být veřejně použitelné. Kontrola celé skupiny údajů, kontrola otisku v nezávislém registru a odvolání práv fungují stejně jako u [ostatních údajů](testovani.md).

V detailu cesty se údaje zobrazí s názvem příslušné oblasti, sektoru, skály nebo cesty. Filtr na rodiči omezí všechny cesty pod ním. Více hodnot stejného pole znamená „nebo“, více polí znamená „a“. Neaktuální dodatečné hodnoty se skryjí. Odpojené zařízení se o odvolání práv dozví až po spojení.

## Změna typu nebo rozsahu

1. Připravte nové ID stejné úrovně v **Číselnících**. Každé ID je jedinečné napříč oblastmi. Místní pole lze použít jen v jedné oblasti. Výběr pro položku vychází z jejích skutečných rodičů.
2. Otevřete vydanou položku v **Katalogu**, u původního údaje vyberte **Nové ID** a **Převést údaj**. Novou hodnotu vyplníte ručně podle podkladu. Editor znovu vyžádá ověření, citaci, čas kontroly a doklad. Převod se týká jednoho údaje. Stupně, stupnice, přílohy a další věcné změny zpracujte odděleně.
3. V **Náhledu převodu** porovnejte původní a nový zápis. Zkontrolujte jednotku, typ, hodnoty, jejich pořadí a možnost filtrování. Uvedené rozdíly vyřešte podle zdroje, popište postup a převod výslovně potvrďte. Bez doloženého řešení návrh neukládejte. Po změně hodnoty, po novém náhledu téhož autora nebo po 15 minutách je nutné náhled zopakovat.
4. **Potvrdit a uložit návrh** vytvoří neveřejný návrh. Rozdíly a jejich řešení uvidí kontrolor. Do průvodce se změna dostane teprve po kontrole jinou osobou, samostatném schválení přesné nové revize v registru a vydání. Původní definice zůstane ve správě, dokud ji výslovně nevyřadíte.

## Rozhraní správy

Pod `/api/v1/admin` platí původní `POST /definitions`. Globální definice nemá `areaId`, místní nese ID vydané oblasti. Pole `definitions` v `GET /state` respektuje oprávnění a `definitionManager` určuje dostupnost správy. Přehled `definitionDelegates` je pouze pro vlastníka.

| Operace | Vstup a výsledek |
|---|---|
| `POST /definitions/delegate` | `username, areaId, enabled, reason, password, otp`. Vlastník pověří pracovníka nebo pověření zruší. |
| `POST /definitions/for` | `itemId`. Server vrátí definice vhodné pro úroveň položky, globální a místní podle skutečných předků. |
| `POST /definitions/preview` | `id, revision, from, attribute, checkedAt`. Porovná původní údaj s ručně zadaným, vrátí `before, after, losses, stamp`. |
| `POST /drafts` | Při výměně ID doplňte k položce a důvodu `conversion` s jednorázovým `stamp`, `confirmed: true` a při rozdílech `resolution`. Při nesouladu předlohy, revize nebo autora server návrh odmítne. |

## Ověření D13

Vlastník připraví globální definice v oddělené části správy. Zveřejnit se smí jen hodnoty v rámci konkrétní kontrolované revize katalogu. Zkoušky používají Node.js 24, SQLite a místní prohlížeč, výhradně izolovaná testovací data.

- [x] Odmítnutí přístupu bez oprávnění, zastaralé revize a změny použité definice.
- [x] Odmítnutí chybného typu, neplatného data, chybějícího ověření, rozporu stupnice, neveřejného pole a změny otisku. Kontrola distribuce při odvolání práv.
- [x] Vytvoření definice a vyplnění hodnoty ve formuláři až po detail cesty a filtr v mobilním prohlížeči.

Spusťte `node --test --test-concurrency=1 tests/ciselniky.test.mjs tests/local-fields.test.mjs tests/field-conversion.test.mjs tests/policy-browser.test.mjs` s [nastaveným prohlížečem](admin-use.md). Bez něj se zkoušky uživatelského rozhraní přeskočí.
