# Správa ROCKFIELD v místním prostředí

Spusťte [server](server.md). Pro první vydání jsou potřeba dvě oddělená přihlášení vlastníků, protože nová oblast ještě nemá přiděleného kontrolora. Po vydání oblasti lze v konzoli přidávat pracovníky s omezeným rozsahem. Hesla a jednorázové kódy neukládejte do repozitáře. Konzolové ověření slouží pouze místní zkoušce.

Otevřete [správu](http://127.0.0.1:8787/admin/) v moderním prohlížeči. Přístup je oddělený od průvodce, token zůstává jen v paměti stránky. Obnovení celé stránky vyžaduje nové přihlášení. Tlačítko **Obnovit** načte změny i bez odhlášení. Zatím neexistuje automatické ukládání rozpracovaných polí. Před odchodem ze stránky uložte návrh.

## První položka a vydání

1. V prázdném katalogu otevřete **Přidat položku**. Začněte oblastí. Další úrovně přidávejte pod již vydané rodiče. Hierarchie pokračuje sektorem, skálou a cestou.
2. Vyplňte název, veřejnou citaci, kontrolu v UTC, interní odkaz na doklad a jednotlivá oprávnění. Přijímejte pouze doložené, skutečné údaje. Za ověření podkladu a práv odpovídají autor a kontrolor. Formulář jejich správnost nemůže potvrdit. Neznámá volitelná pole nechte prázdná.
3. Po **Uložit návrh** doplňte důvod. V části **Návrhy a vydání** zkontrolujte rozdíly a zvolte **Předat ke kontrole**. Návrh neovlivní veřejný průvodce.
4. Jiný správce se přihlásí v samostatné kartě. Návrh schválí nebo vrátí s důvodem. Vydavatel potvrdí **Vydat**. Při souběžné úpravě ověřte rozdíly proti aktuálnímu vydání a vytvořte nový návrh. Vydává se celý záznam.
5. Archivací se pozastaví celý podstrom. Pro obnovu projděte archiv od rodiče k potomkům, znovu doložte práva a předejte nové návrhy ke kontrole. Obrazové podklady se automaticky neobnoví.

## Další nástroje

- **Omezení** se vztahují k vybrané položce. Časové hranice jsou přesné okamžiky v UTC. U ověřeného omezení doplňte kontrolu i pozdější termín příští kontroly. Rozpor nesmí být současně označen jako ověřený.
- **Fotky a topo** pracují se skálou a jejími vydanými cestami. Před výběrem snímku potvrďte oprávnění ke zpracování. Snímky procházejí novým kódováním v prohlížeči. Před předáním zkontrolujte citlivá místa i rozpoznatelné osoby. Zadejte autora, licenci, popis a interní doklad. Klepněte na snímek nebo upravte souřadnice bodů v procentech. Každá změna bodů zruší ověření linie.
- **Moderace** odděluje hlášení a opravy od katalogu. Změna stavu případu nemění vydanou hodnotu. Pro opravu je nutné vytvořit návrh.
- **Import** přijímá vlastní CSV v UTF-8. Povolené hlavičky jsou ve formuláři. Vstup může obsahovat nejvýše 100 řádků a 1 MB. Vybraná dávka založí pouze návrhy. Při opakování nezměněné dávky zachovejte stejné ID, výběr, zdroj, doklad a čas kontroly.
- **Role a přístup** umožňují vlastníkovi změnu oprávnění existujícího správce s novým ověřením. **Historie změn** zobrazuje audit vlastníka. Přístup do soukromých deníků tu není.

## Ověření a zbývající rozsah

Jednotkové testy spustíte přes `node --test admin/admin.test.mjs`. Pro izolovaný průchod v prohlížeči nastavte `RF_PLAYWRIGHT` na cestu k lokálnímu vstupnímu modulu Playwright a volitelně `RF_CHROME` na spustitelný soubor Chrome. Spusťte `node --test admin/browser.test.mjs`. Test používá dočasnou databázi, vlastní přihlášení a skutečné místní API. Bez nastaveného Playwright se přeskočí.

Oproti úplné studii D13 zbývá samostatné schvalování po polích, řízení úkolů a termínů, globální číselníky a vlastní typy, hromadná obnova, jemnější pravidla rozsahu a licencí, pokročilé párování importu, řízený export, přílohy hlášení a nezávislé provozní ověření identity. Offline přehled zobrazuje oprávnění jednotlivých položek. Samostatnou správu sestavení balíčků teprve doplníme.
