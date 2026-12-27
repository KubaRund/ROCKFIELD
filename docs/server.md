# Server a redakční rozhraní v1

Node 24. Spustit v kořeni pomocí `node server/main.mjs`. Výchozí úložiště je `.local/rockfield.sqlite`. Nový server startuje s prázdným katalogem. Testovací záznamy existují pouze v izolovaných testech. Server odmítne otevřít testovací databázi v běžném režimu.

Pro lokální zkoušku správce vytvoří obsluha z důvěryhodné konzole příkazem `node server/manage.mjs create jmeno owner` nebo `node server/manage.mjs create jmeno editor oblastID`. Náhodné heslo se ukáže jednou. Druhý krok pro test poskytuje `node server/manage.mjs otp jmeno`. Jednorázový šestimístný kód má platnost dvě minuty. Konzole musí zůstat oddělená od klienta. Před nasazením je nezbytné zavést skutečný nezávislý druhý faktor a správu identit.

## Povinná kontrola vydání

Běžný server načítá registr podle `RF_APPROVALS`. Pravidla jsou v [D05](../data-quality/README.md) a postup v [návodu pro testování](testovani.md). Bez nezávislého registru lze vést návrhy, ale nelze vydat položku. Do běžné verze nevstupují obrázky, topa, CSV import ani export. Tato omezení se kontrolují na serveru i pro vlastníka.

## JSON pod /api/v1/admin

- POST /login {username,password,otp} → {username,role,token,areaId}. Přidávat Authorization Bearer, POST /logout {}. Chyby mají {error} včetně chyb 401/403/409/422. Všechny další POST vracejí alespoň {ok:true}. Po úspěchu znovu načíst stav.
- GET /state → {version,items:Item[],archived:Item[],drafts:Draft[],reports:Report[],audit:Event[],users:User[]}. Jen povolený rozsah. User = {username,role,areaId} kde owner má areaId null. Role owner, editor (návrhy), reviewer (návrhy a kontrola), publisher (kontrola a vydání), moderator (pouze hlášení a veřejné hodnoty), disabled. Owner má všechny činnosti kromě sebekontroly. Uživatelé a audit jen pro owner.
- POST /drafts {item:Item,reason:string} → {ok:true,id}. Celý nový obsah včetně číselné revision (0 pro nové). ID text ASCII písmena, číslice, pomlčka, podtržítko. Nové položky od editorů pod již vydaným rodičem. Odeslat ke kontrole samostatně.
- Draft = {id,item,before:Item|null,reason,author,status,reviewer,comment}. status draft, submitted, approved, returned, published. POST /drafts/:id/submit {} (autor), /drafts/:id/approve {} nebo /drafts/:id/return {reason} (jiný kontrolor), /drafts/:id/publish {} (vydavatel). Oprava jako nový návrh. DELETE /drafts/:id vlastní nevydaný návrh ve stavu draft nebo returned.
- POST /archive {id,revision,reason} (owner nebo publisher) pozastaví celý podstrom. Obnovit přes nový návrh z archivované položky s novou kontrolou.
- POST /import {batchId:string,reason:string,confirmed:true,items:Item[]} → {ok:true,ids:string[]}. Pouze v izolovaných testech pro vlastníka. Nejvýše 100 položek, celá dávka atomicky jako návrhy. Opakování shodného batchId a obsahu vrátí stejná ID.
- POST /export {ids:string[],reason:string,password:string,otp:string} → {version,items,omitted}. V běžném provozu jej blokuje kontrola práv. V oddělené zkoušce smí vlastník po novém ověření vybrat 1 až 500 ID a uvést účel. Formát je pouze JSON bez obrazů a neveřejných dokladů. Vyžaduje se výslovné rights.export u položky i všech rodičů, platné ověření a oprávnění k zobrazení. Chybějící svolení znamená vynechání. Audit eviduje verzi, rozsah, účel a počet položek.
- Report = {id,itemId,type,field,value,reason,source,observedAt,createdAt,status,comment}. POST /reports/:id {status,comment} kde status new, assigned, waiting, forwarded, resolved, rejected. Owner a moderator.
- Event = {id,at,actor,action,target,reason}. POST /roles {username,role,areaId,reason,password,otp} jen owner s novým kódem a vlastním heslem, pouze změna role existujícího správce (založení konzolí).

Položky podle [společného kontraktu](api.md). Navíc width, inclination, surface, terrain, routeType, order (číslo). Nový záznam musí mít demo:false, verified:true, veřejnou citaci source, datum checkedAt, privátní referenci proof a čtyři příznaky práv online, offline, print a share. Snímky mají vlastní ověření, doklad, licenci a autora. Datum ani zaškrtnutí nenahrazuje nezávislou věcnou kontrolu. Používejte pouze podklady s doloženým oprávněním k uložení a publikaci. Převzaté soubory bez očisty a kontroly do systému nepatří. Přístup do soukromého deníku správa nemá.

## Schválení po polích

Pro změnu existujícího záznamu přijímají operace approve i publish volitelné pole `fields` se seznamem změněných klíčů. Bez něj se schválí všechny změny, případně vydá vše schválené. Vydavatel smí použít jen podmnožinu schválených klíčů. Prázdný výběr, duplicity, přidaná pole a rozdělení nedělitelných změn vrátí 422. Výchozí revize musí být stále platná, jinak server vrátí 409.

| Změna | Co zůstává pohromadě |
|---|---|
| Nový záznam nebo změna zdroje, důkazu, ověření, práv či doby platnosti | Celý návrh |
| Stupeň | grade, scale, gradeOrder |
| Poloha | lat, lon, visibility |
| Přesun a související podklady | parentId, photos, restrictions |

Například při současné změně délky a názvu je možné schválit obě pole a vydat jen `{"fields":["length"]}`. Návrh eviduje approvedFields a publishedFields. Audit zachová příslušný seznam u každého rozhodnutí. Vydáním se verze uzavře. Zbývající změny je nutné předložit znovu proti právě vydané verzi.

## Omezení lokální verze

- Server poslouchá na loopback portu 8787. Přenáší JSON, nejvýše 10 MiB na žádost. Snímky PNG/JPEG do 2 MiB včetně kódování. Kontroluje základní strukturu a blokuje vybrané části se soukromými metadaty. Úplná validace a dekódování každého souboru nejsou součástí tohoto serveru.
- Převod mezi oblastmi, sloučení objektů a vlastní číselníky se nenabízejí. Archivace odpojuje podstrom a ruší připojené linie a oprávnění. Soubory ve starších revizích přitom zůstávají uložené.
- Lokální úložiště vyžaduje soukromý adresář a ochranu disku. Synchronizovaný deník není koncově šifrovaný. Účet i deník lze odstranit po novém ověření heslem. Server nevytváří zálohy. Změny na odpojeném zařízení mohou být zastaralé.
- Před veřejným provozem je nutné vyřešit identitu, samostatný druhý faktor, omezení provozu, revokaci a dobu uchování včetně záloh a bezpečný přenos. Tento testovací server nepřipojujte přímo k veřejné síti.

Automatické testy se spouštějí příkazem `node --test server/api.test.mjs server/private.test.mjs server/review.test.mjs`.
