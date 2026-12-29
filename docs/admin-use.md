# Správa ROCKFIELD v místním prostředí

Ve Windows postupujte podle [návodu k prvnímu spuštění](spusteni-spravy.md) nebo spusťte [server](server.md). Pro samostatnou přípravu obsahu stačí jeden vlastník. Pro první vydání jsou potřeba dvě oddělená přihlášení vlastníků, protože nová oblast ještě nemá přiděleného kontrolora. Po vydání oblasti lze v konzoli přidávat pracovníky s omezeným rozsahem. Hesla a jednorázové kódy neukládejte do repozitáře. Konzolové ověření slouží pouze místní zkoušce.

Otevřete [správu](http://127.0.0.1:8787/admin/) v moderním prohlížeči. Přístup je oddělený od průvodce, token zůstává jen v paměti stránky. Obnovení celé stránky vyžaduje nové přihlášení. Tlačítko **Obnovit** načte změny i bez odhlášení. Rozpracovaná pole se automaticky neukládají. Relace končí nejpozději po osmi hodinách nebo po 15 minutách bez požadavku na server. Při delším vyplňování počítejte s tím, že psaní do formuláře samo relaci neprodlouží.

## Samostatná příprava v pracovním katalogu

1. V přehledu vyberte **Založit oblast**. Vlastní záznamy najdete také přes **Pracovní katalog**. U vydané položky otevřete přímo její řádek ve stromu. Nad názvem a údaji je uvedeno, zda jde o vydaný záznam, pracovní kopii nebo změnu vyžadující porovnání.
2. Vyplňte jméno, veřejnou citaci, čas kontroly v UTC, interní odkaz na doklad a potvrďte ověření původu a oprávnění k zobrazení. Přepisujte jen skutečné podklady. Neznámé hodnoty nechte prázdné. Údaj o změně zdroje a čas kontroly mají odlišný význam. Případná omezení uveďte přímo ve formuláři se zdrojem a platností. Datum expirace můžete doplnit později, před předáním návrhu je povinné.
3. Vyberte **Uložit rozpracované** a doplňte důvod. V uložené oblasti zvolte **Přidat sektor**, v sektoru **Přidat skálu** a u skály **Přidat cestu**. Po každé změně kopii znovu uložte. V přehledu vás **Pokračovat v práci** vrátí k poslední rozpracované položce. Další záznamy najdete ve stromu nebo vyhledáváním. Kopie zůstávají v místní databázi, nejsou součástí průvodce, balíčků, exportu ani fronty kontrolorů.
4. **Vytvořit návrh pro redakci** předá přesně uloženou verzi do sekce **Návrhy a vydání**. Zde ji teprve předáváte ke kontrole. Začněte oblastí. U potomka lze vytvořit návrh, až jsou jeho předci vydaní a bez rozpracovaných odlišností. Další úpravy kopie nemění předaný návrh. Fotky a topo spravujte samostatně u vydané skály. Pracovní kopie nemění přílohy.
5. **Odstranit pracovní kopii** odebere pouze váš pracovní záznam. Kopie bez vydaných rodičů odebírejte od cest směrem k oblasti. Shodnou vydanou kopii můžete odebrat a začít další úpravu. Tlačítko **Obnovit** načte poslední uložený stav a po potvrzení zahodí rozepsané změny.
6. Když někdo mezitím vydá změnu nadřazené položky, přejděte na její řádek **Nutné porovnání**. Zkontrolujte hodnoty **Vydaná verze** a **Moje kopie**. Chcete-li nahradit právě tuto kopii aktuální vydanou verzí, zvolte **Převzít vydanou verzi a zachovat potomky** a doplňte důvod. Vlastní neodeslané změny této položky tím ztratíte. Všechny podřízené kopie zůstanou uložené. Volba se zobrazí jen při ověřitelné návaznosti verzí. Při nejasné vazbě nebo archivaci ověřte předky od oblasti směrem k cestě.

## Přímé návrhy a vydání

1. V prázdném katalogu otevřete **Přidat položku**. Začněte oblastí. Další úrovně přidávejte pod již vydané rodiče. Hierarchie pokračuje sektorem, skálou a cestou.
2. Vyplňte název, veřejnou citaci, kontrolu v UTC, interní odkaz na doklad a jednotlivá oprávnění. Přijímejte pouze doložené, skutečné údaje. Za ověření podkladu a práv odpovídají autor a kontrolor. Formulář jejich správnost nemůže potvrdit. Neznámá volitelná pole nechte prázdná.
3. Po **Uložit návrh** doplňte důvod. V části **Návrhy a vydání** zkontrolujte rozdíly a zvolte **Předat ke kontrole**. Návrh neovlivní veřejný průvodce.
4. Jiný správce se přihlásí v samostatné kartě. Návrh schválí nebo vrátí s důvodem. Vydavatel potvrdí **Vydat**. Při souběžné úpravě ověřte rozdíly proti aktuálnímu vydání a vytvořte nový návrh. U nového záznamu nebo při změně původu a práv se vydává celý záznam. U ostatních změn kontrolor vybere jednotlivá pole nebo propojené skupiny. Vydavatel vybírá podmnožinu schválených změn. Nevybrané změny vyžadují nový návrh.
5. Archivací se pozastaví celý podstrom. Pro obnovu projděte archiv od rodiče k potomkům, znovu doložte práva a předejte nové návrhy ke kontrole. Obrazové podklady se automaticky neobnoví.

## Ověření před vydáním

U skutečných položek je povinná expirace. V části **Kontrola obsahu** rozbalte **JSON pro nezávislou kontrolu**. Náhled výběru obsahuje příští číslo revize a veřejná pole bez interního dokladu. Každý jiný výběr mění obsah k ověření. Před vydáním je nutné nezávislé schválení každé konkrétní verze v [samostatném registru](../data-quality/README.md) mimo repozitář. Server kontroluje celou cílovou sadu včetně práv, časů a totožnosti kontrolora. Samotné schválení v rozhraní nestačí.

Bez příslušného souhlasu v registru zůstává přenos zablokovaný. Rozhraní umožňuje místní porovnání CSV. Zobrazení tlačítka pro přenos znamená jen dostupnost této činnosti pro roli. Server při každé operaci znovu prověří konkrétní vstupy a výstupy.

## Import a textový export

1. **Import** smí připravit vlastník. Předem ověřte právo k příjmu i zpracování. Vlastní soubor CSV v UTF-8 může mít nejvýše 100 datových řádků a 1 MiB. Stejný limit velikosti platí pro odeslanou dávku včetně podkladů. Použijte jména polí z části **Formát souboru** nebo příslušné české popisky. Vyberte oddělovač, desetinnou značku a jednotku délky. Vyplňte citaci, kontrolu, expiraci a pouze doložená oprávnění.
2. Překontrolujte náhled prvních tří řádků a přiřaďte sloupce nebo vyberte **Vynechat**. Každé cílové pole použijte jen jednou, včetně povinného ID. Změna oddělovače obnoví výběr. **Porovnat s katalogem** ukáže rozdíly, chybná pole a možné shody podle názvu, aliasu či blízkosti. Proveďte párování jen po věcném ověření. Po změně párování znovu vyberte řádky. Prázdné pole ponechá dosavadní hodnotu. Při změně zdroje, rozsahu práv nebo u záznamu s fotografií použijte ruční úpravu.
3. **Zobrazit podklad pro registr** připraví pouze vybrané řádky. **Interní JSON obsahuje neveřejné doklady.** Patří výhradně oprávněnému kontrolorovi v odděleném zabezpečeném prostředí. Pro každý řádek zvlášť má registr obsahovat `intakeSha256` přesného interního návrhu se stávající revizí a `sha256` veřejného textu příští revize. Otisky zobrazené editorem slouží k porovnání. Kontrolor musí nezávisle posoudit zdroj, obsah, doklad i použití a ověřit otisky.
4. Po doplnění registru stiskněte **Ověřit oprávnění dávky**. Zadáním důvodu a volbou **Vytvořit vybrané návrhy** uložíte neveřejné návrhy. Chybná položka zastaví celou dávku. Než zopakujete přerušený zápis, zkontrolujte seznam návrhů. Při opakování nezměněné dávky zachovejte stejné ID i celý obsah. Každý návrh musí projít redakční kontrolou a vydáním.
5. **Export** je samostatné oprávnění. Vlastník vybere nejvýše 500 položek a zadá účel, heslo a nový kód. JSON obsahuje veřejné textové údaje a zdroje bez snímků a interních dokladů. Oprávnění musí platit i pro všechny předky. Stažený soubor uchovávejte mimo repozitář.

## Fotky a topo

Pracujte jen s autentickým, ověřeným snímkem, jehož zpracování a úpravy jsou povolené. Registr s platným záznamem obsahujícím `media` zpřístupní editor oprávněným pracovníkům. Prázdné pole `media: []` neuděluje souhlas s příjmem žádného snímku.

1. V části **Fotky a topo** zvolte skálu a ověřte také ochranu osob a citlivých míst. Před výběrem souboru zadejte autora, podporovanou licenci, citaci, doklad a práva včetně zobrazení. Potvrďte pravost a oprávnění ke zpracování. Prohlížeč přijme místní PNG nebo JPEG do 6 MiB a 24 megapixelů. Vytvoří kopii JPEG s delší stranou nejvýše 1 500 pixelů, bez původního názvu a popisných metadat. Ověřte čitelnost i pravdivost výsledné kopie.
2. Doplňte popis snímku. Zkontrolujte autora, licenci, citaci a oprávnění. Oprávnění nesmějí přesahovat práva skály. V citaci uveďte i autora přesně jako samostatnou část oddělenou pomocí ` · `. Při změně dokladů nebo práv je třeba ověření zopakovat. Zkontrolujte také platnost skály, sektoru i oblasti. Pokud přílohy nelze zobrazit, uložte text do pracovního katalogu. Změna textu je nesmí nechtěně odstranit.
3. Linie patří k vydaným cestám na této skále. Přidejte alespoň dva rozdílné body klepnutím na snímek nebo zadáním obou souřadnic v procentech od levého horního rohu. Editor žádný bod nepředvyplní. Změna bodů ruší ověření. Před odesláním vyžaduje každá linie věcnou kontrolu.
4. **Zobrazit podklad pro registr** připraví interní návrh. Vedle otisků vstupu a textu zkontrolujte zvlášť každý snímek bez interního dokladu a pole linií s konkrétními revizemi cest. Registr vyžaduje vlastní schválení snímku včetně `privacyChecked`. Pro zákres také `topoAuthentic`, `topoApproved`, `topoEvidence` a `topoSha256`. Ponechte v registru i schválení dosavadní vydané verze. Po nezávislé kontrole použijte **Uložit návrh**.

## Omezení, hlášení a přístup

- **Omezení** pracují s přesnými okamžiky v UTC. U dočasného omezení zadejte začátek i konec. Okamžik konce už do intervalu nepatří. Trvalé omezení vyberte výslovně jen podle podkladu. Pokud dobu trvání neznáte, ponechte **Neurčeno**. K ověření je potřeba zdroj, začátek, datum kontroly i příští kontrola. Změna pravidla, podkladu nebo rozpor zruší předchozí ověření. Náhled označí chybějící ověření, rozpor nebo uplynulý interval. Chybějící omezení nepotvrzuje volný přístup.
- **Moderace** porovnává hlášení s vydanou hodnotou. Po zadání důvodu se změní stav a revize případu. Souběžná změna vyžaduje nové posouzení. Opravu katalogu proveďte samostatným návrhem.
- **Role a přístup** umožňují vlastníkovi s novým ověřením upravit existující účet. Místní pracovník potřebuje oblast, volitelně lze vyplnit konec pověření v UTC. Změna role ukončí dosavadní relace. **Historie změn** umožňuje vlastníkovi vyhledávat podle aktéra, činnosti, cíle a důvodu. Soukromé deníky jsou oddělené.

## Offline balíčky

Vlastník vidí číslo verze, počet položek, velikost JSON a samostatně příloh, další kontrolu, otisk a až 200 posledních změn. **Prověřit balíček** ověří sestavení proti registru. **Pozastavit distribuci** zasáhne celý katalog včetně online čtení bez ohledu na vybranou oblast. **Obnovit distribuci** vyžaduje platná schválení. Každý zásah vyžaduje důvod a aktuální verzi. Oprávnění jednotlivé položky k uložení samo nepotvrzuje její přítomnost v balíčku. Odpojené zařízení se o odvolání dozví při příštím spojení.

## Úkoly

Vlastník přiřadí položce kontrolované pole, prioritu, zadání, termín v UTC a případně správce se správným rozsahem. Správce vidí své úkoly a může zaznamenat čekání na zdroj nebo zpracování. Vlastník může úkol předat, znovu otevřít či uzavřít. Při změně role se neuzavřené úkoly uvolní k předání. Upozornění na uplynulý termín se zobrazí při načtení přehledu. Změny mají vlastní revize a audit. Zpracování úkolu nemění katalog ani souhlasy k vydání.

## Ověření a zbývající rozsah

Pro izolované průchody v prohlížeči nastavte `RF_PLAYWRIGHT` na cestu k lokálnímu vstupnímu modulu Playwright a volitelně `RF_CHROME` na spustitelný soubor Chrome. Spusťte `node --test --test-concurrency=1 admin/*.test.mjs tests/policy-browser.test.mjs`. Testy používají dočasnou databázi, vlastní přihlášení, syntetické vstupy výhradně v testech a skutečné místní API. Bez nastaveného Playwright se průchody v prohlížeči přeskočí.

Verze 0.3 přidává [číselníky a vlastní pole](ciselniky.md), [hromadnou obnovu a návrat importu](obnova.md) a [samostatná vydání vybraných oblastí a vrstev](regions.md). V každém případě se kontroluje přesná revize a příslušná oprávnění. Mapový výřez se ukládá samostatně.

Ve verzi 0.4 lze správu místních definic samostatně svěřit konkrétní osobě pro jednu oblast. Převod údaje na jiné pole vyžaduje náhled ztrát a nové schválení. [Redakční kolekce](kolekce.md) umožňují sestavit výběr cest a ověřit jej před publikací. [Moderace](moderace.md) odděluje odpověď oznamovateli od poznámek správce a evidence práv k neveřejné příloze.

## Redakce ve verzi 0.5

- [Duplicity](slucovani.md) se propojí až po porovnání, souhlasu dalšího vlastníka a nezávislém doložení shody. Vazbu lze odvolat. Každé ID zůstává dohledatelné.
- [Přístup k polím](opravneni.md) může vlastník zúžit podle oblasti a role. Změnu provede po novém ověření. V režimu omezených polí zůstává dostupné vlastní zabezpečení.
- [Dávkový převod](davkove-prevody.md) pracuje až se 100 položkami. Vyžaduje ruční kontrolu cílových hodnot a nové schválení každého návrhu.
- [Zabezpečení a zálohy](bezpecnost.md) popisují změnu hesla, ověřovací aplikaci, ukončení ostatních relací a obnovu obsahu do oddělené pozastavené databáze.
- Při ovládání klávesnicí lze přeskočit navigaci, přejít na nadpis stránky a vrátit se z chyby k poli. Ověření pokrývá [test klávesnice](../tests/admin-keyboard.test.mjs).

Před ostrým provozem zbývá ověřit identity správců, nastavit provozní postupy obnovy a zajistit oprávněnou kontrolu zdrojů. Nezávislé posouzení dokladů nelze nahradit vyplněním formuláře.
