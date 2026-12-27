# Správa ROCKFIELD v místním prostředí

Spusťte [server](server.md). Pro první vydání jsou potřeba dvě oddělená přihlášení vlastníků, protože nová oblast ještě nemá přiděleného kontrolora. Po vydání oblasti lze v konzoli přidávat pracovníky s omezeným rozsahem. Hesla a jednorázové kódy neukládejte do repozitáře. Konzolové ověření slouží pouze místní zkoušce.

Otevřete [správu](http://127.0.0.1:8787/admin/) v moderním prohlížeči. Přístup je oddělený od průvodce, token zůstává jen v paměti stránky. Obnovení celé stránky vyžaduje nové přihlášení. Tlačítko **Obnovit** načte změny i bez odhlášení. Zatím neexistuje automatické ukládání rozpracovaných polí. Před odchodem ze stránky uložte návrh.

## První položka a vydání

1. V prázdném katalogu otevřete **Přidat položku**. Začněte oblastí. Další úrovně přidávejte pod již vydané rodiče. Hierarchie pokračuje sektorem, skálou a cestou.
2. Vyplňte název, veřejnou citaci, kontrolu v UTC, interní odkaz na doklad a jednotlivá oprávnění. Přijímejte pouze doložené, skutečné údaje. Za ověření podkladu a práv odpovídají autor a kontrolor. Formulář jejich správnost nemůže potvrdit. Neznámá volitelná pole nechte prázdná.
3. Po **Uložit návrh** doplňte důvod. V části **Návrhy a vydání** zkontrolujte rozdíly a zvolte **Předat ke kontrole**. Návrh neovlivní veřejný průvodce.
4. Jiný správce se přihlásí v samostatné kartě. Návrh schválí nebo vrátí s důvodem. Vydavatel potvrdí **Vydat**. Při souběžné úpravě ověřte rozdíly proti aktuálnímu vydání a vytvořte nový návrh. U nového záznamu nebo při změně původu a práv se vydává celý záznam. U ostatních změn kontrolor vybere jednotlivá pole nebo propojené skupiny. Vydavatel vybírá podmnožinu schválených změn. Nevybrané změny vyžadují nový návrh.
5. Archivací se pozastaví celý podstrom. Pro obnovu projděte archiv od rodiče k potomkům, znovu doložte práva a předejte nové návrhy ke kontrole. Obrazové podklady se automaticky neobnoví.

## Ověření před vydáním

U skutečných položek je povinná expirace. V části **Kontrola obsahu** rozbalte **JSON pro nezávislou kontrolu**. Náhled výběru obsahuje příští číslo revize a veřejná pole bez interního dokladu. Každý jiný výběr mění obsah k ověření. Před vydáním je nutné nezávislé schválení každé konkrétní verze v [samostatném registru](../data-quality/README.md) mimo repozitář. Server kontroluje celou cílovou sadu včetně práv, časů a totožnosti kontrolora. Samotné schválení v rozhraní nestačí.

V běžném provozu je **příjem fotografií a top, import do databáze i export zablokovaný**. CSV lze pouze porovnat místně. Další funkce popsané níže pro izolované testy nepoužívejte k práci s reálnými podklady.

## Další nástroje

- **Omezení** se vztahují k vybrané položce. Časové hranice jsou přesné okamžiky v UTC. U ověřeného omezení doplňte kontrolu i pozdější termín příští kontroly. Rozpor nesmí být současně označen jako ověřený.
- **Fotky a topo** v izolovaných testech pracují se skálou a jejími vydanými cestami. Před výběrem snímku potvrďte oprávnění ke zpracování. Snímky procházejí novým kódováním v prohlížeči. Před předáním zkontrolujte citlivá místa i rozpoznatelné osoby. Zadejte autora, licenci, popis a interní doklad. Klepněte na snímek nebo upravte souřadnice bodů v procentech. Každá změna bodů zruší ověření linie.
- **Moderace** odděluje hlášení a opravy od katalogu. Změna stavu případu nemění vydanou hodnotu. Pro opravu je nutné vytvořit návrh.
- **Import** přijímá vlastní CSV v UTF-8. Povolené hlavičky jsou ve formuláři. Vstup může obsahovat nejvýše 100 řádků a 1 MB. Pouze v izolovaných testech může vybraná dávka založit návrhy. Při opakování nezměněné dávky zachovejte stejné ID, výběr, zdroj, doklad a čas kontroly.
- **Export** v izolovaných testech vyžaduje oprávnění vlastníka, účel, heslo a nový kód. Výstup JSON obsahuje pouze vybrané veřejné položky s výslovným oprávněním k exportu i u rodičovských záznamů, bez fotografií a interních dokladů.
- **Role a přístup** umožňují vlastníkovi změnu oprávnění existujícího správce s novým ověřením. **Historie změn** zobrazuje audit vlastníka. Přístup do soukromých deníků tu není.

## Ověření a zbývající rozsah

Jednotkové testy spustíte přes `node --test admin/admin.test.mjs`. Pro izolovaný průchod v prohlížeči nastavte `RF_PLAYWRIGHT` na cestu k lokálnímu vstupnímu modulu Playwright a volitelně `RF_CHROME` na spustitelný soubor Chrome. Spusťte `node --test admin/browser.test.mjs`. Test používá dočasnou databázi, vlastní přihlášení a skutečné místní API. Bez nastaveného Playwright se přeskočí.

Oproti úplné studii D13 zbývá řízení úkolů a termínů, globální číselníky a vlastní typy, hromadná obnova, jemnější pravidla rozsahu a licencí, pokročilé párování importu, provozní oprávnění pro přenos sad, přílohy hlášení a nezávislé provozní ověření identity. Offline přehled zobrazuje oprávnění jednotlivých položek. Samostatnou správu sestavení balíčků teprve doplníme.
