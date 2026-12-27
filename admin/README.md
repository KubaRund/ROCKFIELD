# ROCKFIELD · webová administrace v1

Klient pro lokální prostředí [návrhu D13](../docs/administrace.md). Vyžaduje společný server v1 ve vedlejší složce `server/` a kontrolní moduly `data-quality/` v témže repozitáři. Větev mění pouze `admin/`. Soubory se spouštějí přímo, bez sestavení nebo instalace balíčků. Pokud je v integrační větvi již jiná implementace stejné cesty, je třeba nejprve porovnat oba klienty. Nenasazovat oba do téhož adresáře.

**Běžný server používá externí registr ověření.** Bez platného dokladu pro přesnou vydávanou verzi včetně citace, práv, nezávislého kontrolora a konce platnosti server vydání odmítne. Registr se spravuje odděleně podle dokumentace data-quality. Webová správa neuděluje oprávnění v registru. Při chybějícím či neplatném oprávnění se veřejná data mohou stáhnout z nabídky, i když původní záznam zůstává v redakčním přehledu.

Běžný server blokuje import, export, fotografie i topo. Tyto panely klient skryje. Popsané funkce pro dávky a média se ověřují pouze v izolovaných testech se zvláštním oprávněním serveru. Podle aktuálních možností kontroly dat jsou v běžném editoru skryté také údaje o pořadí, šířce, sklonu, povrchu, terénu a typu lezení. Pro pravidla je při vydání vyžadován doložený interval a shodný zdroj s položkou.

## První přístup

1. V integrovaném checkoutu s Node 24 spustit z kořene `node server/main.mjs`. Server v1 používá lokální SQLite a při prvním spuštění vrátí prázdný katalog.
2. Oprávněná obsluha v oddělené konzoli vytvoří vlastníka příkazem `node server/manage.mjs create JMENO owner`. Pro prvotní vydání oblasti je nutný druhý samostatný správce s právem kontroly celého katalogu. Založení dalších účtů a jejich rozsah upravuje docs/server.md integrační větve.
3. Pro daný účet získat jednorázový kód přes `node server/manage.mjs otp JMENO`. Otevřít [správu](http://127.0.0.1:8787/admin/) a zadat jméno, heslo a kód. Kód z místní konzole slouží k lokálnímu ověření toku. Pro veřejný provoz je nutný skutečně oddělený druhý faktor.
4. **Katalog → + Oblast**. Vyplnit pravý název, veřejnou citaci, neveřejný doklad, čas kontroly v UTC a skutečný rozsah práv. Nevkládat zkušební údaje. Bez podkladu zůstane katalog prázdný. Další úrovně přidávat pod vydané rodiče.
5. **Porovnat změny → Uložit návrh → Předat ke kontrole**. Jiný správce návrh prověří a schválí nebo vrátí. Vydavatel potvrdí „Vydat“. Teprve poté se údaj dostane do synchronizace. Vypuštěná hodnota se do návrhu nezahrne. Při kontrole i vydání lze dále omezit výběr změněných polí. Poloha, stupeň a změna rodiče se souvisejícím obsahem tvoří vždy ucelené skupiny. Nové položky a změna původu či práv vyžadují souhlas s celkem. Vydáním se verze uzavře.
6. **Archivovat podstrom** vyžaduje důvod a potvrzení všech dotčených položek. Obnovu zahájit od rodiče. Doplnit nové oprávnění a doklad, projít původní hodnoty i časovou platnost a předat znovu ke kontrole.

## Rozhraní a hranice

| Část | Chování |
|---|---|
| Přehled a katalog | Počty, chybějící údaje, termíny, hledání, řazení, přesun v rámci oblasti, úprava všech podporovaných polí, ruční souřadnice a viditelnost. |
| Omezení | Editor pravidel konkrétní položky. Uvést rozsah činnosti v textu. Časy UTC, konec intervalu výlučný. Trvalost se zaznamená výslovným označením v textu. Rozpor nikdy neznamená otevřeno. Neověřený obsah nesmí k vydání. |
| Fotografie a topo | PNG nebo JPEG. Doklad, práva a ověření před načtením snímku. Místní očištění kopie, přiřazení cesty na stejné skále, editace bodů, vrácení kroku, přiblížení a kontrola linií. Nový podklad vyžaduje nové ověření. Bez obrázkových náhrad a mapových dlaždic. |
| Revize a historie | Výběr změn před vytvořením návrhu, srovnání verzí, nezávislá kontrola, explicitní vydání, vrácení, odstranění vlastního neodeslaného návrhu a převzetí dřívějších hodnot do nové revize. Starší práva a historická média se neobnovují. |
| Import vlastníka | CSV v UTF-8 do 1 MiB a 100 řádků. Stabilní ID, pro nové položky také druh, jméno a vydaný rodič kromě oblasti. Doklad a práva se zadávají samostatně. Bez předvýběru. Přesná opakování úspěšné dávky používají stejné ID. |
| Export vlastníka | Výběr ID, účel a nové ověření. JSON bez fotografií a interních dokladů. Kontrola práv u položky a všech rodičů. V běžném prostředí zablokováno. |
| Moderace | Případy lze převzít, vrátit k doplnění, předat, zamítnout nebo znovu otevřít. Rozhodnutí nemění katalog. |
| Role | Vlastník mění pracovní role a oblast s novým ověřením. Editor připravuje návrhy, kontrolor kontroluje cizí návrhy, vydavatel kontroluje a vydává. Moderátor má oddělenou frontu. Konečné rozhodnutí o každém požadavku náleží serveru. Klient nemá přístup do osobního prostoru. |

Přihlašovací token zůstává jen v paměti. Relace končí odhlášením, vypršením nebo při další odpovědi 401. Po obnovení záložky je třeba se přihlásit znovu. Rozpracované změny před uložením nejsou zálohované. Při výpadku před opakováním zkontrolujte seznam návrhů.

**Omezení v1 vůči D13.** Ověření pravosti je věcná práce autora a kontrolora. Klient neověřuje obsah dokladu u vydavatele. Server musí samostatně kontrolovat oprávnění i platnost všech výstupů. API má jednu citaci a kontrolu na verzi položky a samostatné podklady pro pravidla a média. V1 neobsluhuje správu vlastních číselníků, kolekcí, dynamických filtrů, samostatná vydání offline balíčků, slučování položek, přesuny mezi oblastmi, hromadný návrat dávky ani přidělování úkolů s termíny. Přístupová pravidla po jednotlivých úsecích a role s libovolnou kombinací oprávnění potřebují další podporu serveru. Archivace není fyzický výmaz starých médií. Bez auditu vydávání dat, revokace, správy identit a přenosu není tato sestava určena k veřejnému provozu.

## Testy

- [Plán přejímky](PLAN.md) a automatické testy z kořene přes `node --test admin/admin.test.mjs admin/tests/*.test.mjs`.
- Volitelný průchod skutečnou cestou `/admin/` spustí `node --test admin/tests/browser.mjs`. Vyžaduje vývojové prostředí s dostupným Playwrightem a Chromiem. Proměnná `CHROMIUM_PATH` může určit místní spustitelný soubor. `ROCKFIELD_SERVER_DIR` může určit adresář serveru G00 v jiném checkoutu. Test zkopíruje moduly do nové dočasné složky, vytvoří vlastní databázi, jednorázové účty a syntetické vstupy, zkontroluje veřejnou odpověď a složku po testu odstraní.
- Distribuční soubory jsou pouze `index.html`, `admin.css`, `app.mjs`, `api.mjs` a `form.mjs`. Testovací data nejsou zdrojem katalogu a testovací soubory nesmí server nabízet.
