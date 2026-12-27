# Dávkový převod vlastních údajů

Vlastník může připravit výměnu ID jednoho vlastního pole u více vydaných položek. Každá položka dostane samostatný návrh. Až do vydání zůstává původní hodnota beze změny. Místní pověření ke správě číselníků samo o sobě k dávkovému převodu nestačí.

## Postup v administraci

1. V [Číselnících](ciselniky.md) založte cílové pole s jiným ID na stejné úrovni katalogu. Zkontrolujte typ, popisek, pořadí voleb, jednotku, filtrování a případné omezení na oblast. Stupnice obtížnosti nelze vybrat.
2. Rozbalte **Dávkový převod údajů**. Vyberte původní a nové ID. Pro celou oblast vyberte oblast a nechte ID položek prázdná. Pro jednotlivé položky zadejte jejich ID oddělená čárkou nebo mezerou. Při zvolené oblasti musí každá položka patřit právě do ní. Horní výběr oblasti omezuje i tento formulář.
3. **Načíst položky dávky** porovná definice a zobrazí původní hodnoty, citace a revize. Pokud je v oblasti více než 100 dotčených položek, zadejte menší výběr ID.
4. U každé položky určené k porovnání vyplňte novou hodnotu podle doloženého zdroje, stejnou veřejnou citaci jako u položky, kontrolu v UTC a interní odkaz na doklad. Zkontrolujte i zbývající obsah položky a její stávající oprávnění. Poté zaškrtněte **Ověřit převod**. Čas se vztahuje k hodnotě i celé položce a nesmí předcházet dosavadní kontrole.
5. Vyberte **Porovnat vyplněné řádky**. Upravte případné chyby a náhled zopakujte. Jakákoli změna vstupu odstraní dosavadní porovnání z formuláře. Zkontrolujte zejména ztracené nebo nové hodnoty, pořadí, změnu jednotek a dopad na filtry. Pokud rozdíly nelze doložit, řádek vynechte.
6. V náhledu zaškrtněte **Převést** pouze u požadovaných řádků. U každého rozdílu vysvětlete, jak jste ho vyřešili. Uveďte důvod dávky bez interních dokladů nebo osobních údajů. Potvrďte výběr a zvolte **Vytvořit vybrané návrhy převodu**.
7. V části **Návrhy a vydání** najdete u každého návrhu ID dávky, rozdíly a jejich řešení. Postupujte podle [redakční kontroly](admin-use.md). Každý návrh musí posoudit jiná osoba a před vydáním musí být schválena jeho přesná nová revize v [nezávislém registru](server.md). Vydání jednotlivých změn může proběhnout postupně.

## Hodnoty a konflikty

- Text, číslo s jednotkou, datum, jednu volbu, více voleb a veřejný odkaz HTTPS vyplňuje správce výslovně. U více voleb zapište každou na vlastní řádek v ověřeném pořadí. Číslo vyžaduje údaj v cílové jednotce. Aplikace jednotky nepřepočítává. Prázdné pole neznamená nulu ani výmaz.
- Odlišná citace, chybějící ověření, neplatná volba nebo nepřípustná hodnota vyžadují opravu vstupu. Ostatní platné řádky lze vybrat samostatně.
- Už vyplněné cílové pole se nepřepíše. Přílohy, neodpovídající oblast, chybějící původní údaj nebo jiný rozpracovaný návrh téže revize vyžadují samostatné řešení. Převod nemění stupně, pravidla, polohu, média, soukromé záznamy, rozsah práv ani jejich platnost.
- Při změně vydání, definice, souběžné úpravě nebo po vypršení platnosti obnovte porovnání. Všechny vybrané návrhy a jejich audit se uloží společně, nebo se neuloží žádný. Při výpadku spojení nejprve ověřte seznam návrhů. Stejná potvrzená žádost vrátí původní ID bez vytváření dalších kopií.

## Rozhraní pro správu

Oba požadavky jsou pod `/api/v1/admin`. Maximální velikost vstupu po kompaktním zakódování v JSON je 1 MiB. Server v běžném provozu odmítne zásah i při pozastavení distribuce nebo neplatném schválení aktuálního vydání.

| Operace | Obsah |
| --- | --- |
| `POST /definitions/batch/preview` | `from`, `to` a alespoň jedno z `areaId`, `ids`. Vrací obě definice, verzi katalogu a řádky s revizemi. |
| Stejná operace s návrhem hodnot | K rozsahu přidejte `version`, `fromRevision`, `toRevision` a `entries`. Každý záznam obsahuje `id`, `revision`, `value`, `source`, `checkedAt`, `proof` a `verified: true`. Výsledkem je porovnání nebo konflikt pro každý řádek. Pro platné řádky obdržíte společné `stamp` a `expires`. |
| `POST /definitions/batch` | Pošlete přesný předchozí požadavek s hodnotami v `proposal`, dále `stamp`, `confirmed: true`, `reason` a `selected` s ID a vysvětlením v `resolution`. Výstup obsahuje ID návrhů v pořadí výběru. |

Náhled platí nejvýše 15 minut a pouze pro jeho autora. Nový dávkový náhled stejného autora ruší předchozí nepotvrzený náhled. Potvrzovací identifikátor se po uložení stane ID dávky. Opakování musí zachovat stejné údaje i pořadí polí JSON. Audit obsahuje ID dávky, objektů a návrhů, zdrojové revize a důvod. Interní doklady zůstávají v redakčním návrhu, do průvodce se nedostanou.

Izolované testy s [nastaveným prohlížečem](admin-use.md) spustíte přes `node --test server/batch-conversion.test.mjs tests/batch-conversion.test.mjs tests/field-conversion.test.mjs tests/local-fields.test.mjs`.
