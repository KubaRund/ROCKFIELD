# Server a redakční rozhraní v1

Node 24. Spustit v kořeni pomocí `node server/main.mjs`. Výchozí úložiště je `.local/rockfield.sqlite`. Nový server startuje s prázdným katalogem. Testovací záznamy existují pouze v izolovaných testech. Server odmítne otevřít testovací databázi v běžném režimu.

Pro lokální zkoušku správce vytvoří obsluha z důvěryhodné konzole příkazem `node server/manage.mjs create jmeno owner` nebo `node server/manage.mjs create jmeno editor oblastID`. Náhodné heslo se ukáže jednou. Druhý krok pro test poskytuje `node server/manage.mjs otp jmeno`. Jednorázový šestimístný kód má platnost dvě minuty. Konzole musí zůstat oddělená od klienta. Místo konzolových kódů lze zapnout [samostatnou ověřovací aplikaci](bezpecnost.md). Tentýž návod popisuje změnu hesla, odhlášení dalších relací a zálohu do nové databáze přes `RF_DB_PATH`. Před nasazením zůstává potřeba ověřit skutečné identity a zajistit jejich správu.

## Povinná kontrola vydání

Běžný server načítá registr podle `RF_APPROVALS`. Pravidla jsou v [D05](../data-quality/README.md) a postup v [návodu pro testování](testovani.md). Bez nezávislého registru lze vést návrhy, ale nelze vydat položku. Import, fotografie a linie potřebují dodatečné schválení před uložením. Textový export vyžaduje samostatné oprávnění. Tyto podmínky platí i pro vlastníka. Reálné podklady ani schválení nejsou součástí programu.

## JSON pod /api/v1/admin

- POST /login {username,password,otp} → {username,role,token,areaId,expiresAt}. Přidávat Authorization Bearer, POST /logout {}. Chyby mají {error} včetně chyb 401/403/409/422. Všechny další POST vracejí alespoň {ok:true}. Po úspěchu znovu načíst stav.
- GET /state → {version,items:Item[],archived:Item[],drafts:Draft[],reports:Report[],audit:Event[],users:User[]}. Jen povolený rozsah. User = {username,role,areaId,expiresAt} kde owner má areaId null. Role owner, editor (návrhy), reviewer (návrhy a kontrola), publisher (kontrola a vydání), moderator (pouze hlášení a veřejné hodnoty), disabled. Owner má všechny činnosti kromě sebekontroly. Uživatelé a audit jen pro owner.
- GET /workspace → {items:[{item,version,updatedAt,baseRevision,stale,published,hasMedia,draftId?,reconcileRevision?}]}. Vlastník vidí pouze své textové kopie. Nejsou obsažené v /state, synchronizaci ani výdeji souborů. Při shodě s vydáním zůstává kopie do odebrání označená jako vydaná. Při konfliktu vyžaduje ruční porovnání.
- Při konfliktu rodiče s ověřenou návazností může vlastník po porovnání předat /workspace/remove také přesnou hodnotu reconcileRevision. Server opět zkontroluje novou vydanou revizi, verzi kopie a návaznost potomků. Pouze při shodě odebere zastaralou kopii rodiče a zachová soukromé podřízené položky. Bez výslovného potvrzení se verze neslučují.
- POST /workspace {item,version,reason} uloží textovou kopii pod vydaným nebo vlastním rozpracovaným rodičem. První verze požadavku je 0, dále použijte hodnotu vrácenou serverem. POST /workspace/remove {id,version,reason} odebere pouze vlastní kopii. Při souběžné změně server odmítne zápis. Fotografie a linie se do pracovní kopie neukládají. Společný audit obsahuje druh akce a číslo verze, bez textu kopie a důvodu.
- POST /drafts {item:Item,reason:string,workspaceVersion?:number} → {ok:true,id}. Celý nový obsah včetně číselné revision (0 pro nové). ID text ASCII písmena, číslice, pomlčka, podtržítko. Odeslat ke kontrole samostatně. Při předání z pracovního katalogu server zkontroluje vlastníka, přesnou uloženou verzi včetně platnosti, vydané předky a nezměněné původní přílohy. Opakování stejného předání vrátí ID již aktivního návrhu. Předání nenahrazuje nezávislé schválení.
- Draft = {id,item,before:Item|null,reason,author,status,reviewer,comment}. status draft, submitted, approved, returned, published. POST /drafts/:id/submit {} (autor), /drafts/:id/approve {} nebo /drafts/:id/return {reason} (jiný kontrolor), /drafts/:id/publish {} (vydavatel). Oprava jako nový návrh. DELETE /drafts/:id vlastní nevydaný návrh ve stavu draft nebo returned.
- POST /archive {id,revision,reason} (owner nebo publisher) pozastaví celý podstrom. Obnovit přes nový návrh z archivované položky s novou kontrolou.
- POST /import {batchId:string,reason:string,confirmed:true,items:Item[]} → {ok:true,ids:string[]}. Pouze vlastník. Nejvýše 100 položek a 1 MiB v kompaktním JSON. Celá dávka se uloží atomicky jako návrhy, bez automatického zveřejnění. Nelze přesouvat položky, přepsat archiv ani nahradit existující obrazové podklady. Opakování shodného batchId a obsahu vrátí stejná ID.
- POST /export {ids:string[],reason:string,password:string,otp:string} → {version,items,omitted}. Při platném registru smí vlastník po novém ověření vybrat 1 až 500 ID a uvést účel. Formát je pouze JSON bez obrazů a neveřejných dokladů. Vyžaduje se výslovné rights.export u položky i všech rodičů, platné ověření a oprávnění k zobrazení. Chybějící svolení znamená vynechání. Audit eviduje verzi, rozsah, účel a počet položek.
- Report = {id,itemId,type,field,value,reason,source,observedAt,createdAt,status,comment,revision,updatedAt,affectedBy}. Před první reakcí může chybět revize, což odpovídá hodnotě 0. POST /reports/:id {status,comment,revision} kde status new, assigned, waiting, forwarded, resolved, rejected. Owner a moderator. Zastaralá revize vrátí 409. Úspěch zvýší revizi a uloží čas a identitu pracovníka.
- Event = {id,at,actor,action,target,reason}. POST /roles {username,role,areaId,reason,password,otp,expiresAt} jen owner s novým kódem a vlastním heslem, pouze změna role existujícího správce (založení konzolí). Volitelné `expiresAt` je budoucí okamžik v UTC pro oblastní role. Po vypršení nelze pokračovat ani v otevřené relaci nebo na základě čekajícího schválení pracovníka.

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
- Před veřejným provozem je nutné ověřit identity, připravit obnovu přístupu ke druhému faktoru, omezení provozu, revokaci a dobu uchování včetně záloh a bezpečný přenos. Tento testovací server nepřipojujte přímo k veřejné síti.

Automatické testy spustíte příkazem `node --test server/*.test.mjs`. Testy oprávnění používají izolované simulace v `server/registry.test.mjs` a `server/control.test.mjs`.

## Samostatné schválení příjmu a výdeje

Právo soubory vůbec přijmout, zkontrolovat, upravovat a uchovávat musí odpovědná osoba doložit **před zpracováním**. Jednotlivé doklady zůstávají mimo projekt. Server načítá soukromý registr za běhu jako JSON do 8 MiB. Obsluha jej nahrazuje jako celek. Nezávislé ověření původu ovládá držitel registru, redakční HTTP rozhraní k němu nemá zápis.

1. Pro každou revizi připravte schválení podle [D05](../data-quality/README.md). Stejné ID smí být v registru pro aktuální a připravovanou revizi současně. Dvojice `id` a `sha256` musí být jedinečná. `sha256` pokrývá budoucí veřejnou textovou podobu včetně navýšené revize, po skrytí neveřejných údajů, bez `photos` a `proof`. Záporné `rights.export` se vynechá. Čas a kontrolor musejí odpovídat konkrétní revizi.
2. U importu a každého návrhu s fotografií doplňte do registru `intakeSha256`. Je to `digest(item)` z D05 nad přesným interním návrhem **před** zvýšením revize, včetně referencí na důkazy a případných příloh. U dávky se kontroluje každý jednotlivý řádek. Nesoulad odmítne celou dávku ještě před uložením. Přehled v prohlížeči ani samotný otisk pravost neprokazují.
3. Pro výdej textu musí záznam i všichni jeho rodiče obsahovat `rights.export: true` a tento příznak musí povolit také každé příslušné schválení. Při odebrání práv k aktuální sadě se zastaví i export. Přístup k dávkám, výdeji, médiím a balíčkům rozhraní hlásí v `GET /state` přes `capabilities.import`, `export`, `media` a `packages`. Tyto příznaky řídí zobrazení nástrojů. Každý požadavek znovu podléhá kontrole.

### Fotografie a zákresy

V registru položky lze uvést `media: []` pro přípravu práce s médii. Prázdné pole samo žádný obrázek nepovoluje. Příjem vyžaduje samostatné schválení pro každý skutečný soubor, nejvýše 12 na skálu. Každé schválení v poli `media` má náležitosti D05 a navíc následující kontroly.

| Údaj | Význam |
| --- | --- |
| `id`, `sha256` | ID fotografie a `digest` veřejného snímku. Obsahuje přesný řetězec `src` i pole `lines`, bez interního `proof` a před doplněním přenosových polí `bytes` a `sha256`. |
| `privacyChecked` | Povinné výslovné potvrzení kontroly soukromí včetně osob, citlivých míst a metadat. |
| `source`, `license`, `evidence` | Stejná veřejná citace, licence a odkaz na doklad jako u fotografie. Citace musí uvádět i autora. Kontrolor a oblast se shodují s položkou. Přidělená práva fotografie nesmějí převyšovat práva položky a její platnost musí být krytá. |
| `topoApproved`, `topoAuthentic`, `topoEvidence` | U linií dvě výslovná potvrzení a reference na samostatný důkaz. Tento profil vyžaduje společnou licenci a citaci snímku i zákresu. Při jiném původu zákres nepřipojujte. |
| `topoSha256` | U linií `digest(photo.lines.map(l => ({...l,revision:route.revision})))`, přičemž každé `route` je aktuálně vydaná cesta podle `l.routeId` na stejné skále. Změna bodů nebo revize cesty vyžaduje nové ověření vazeb. |

Server připouští pouze omezený obrazový formát. U JPEG kontroluje základní jednoprůchodovou strukturu bez vloženého náhledu, komentářů a dalších metadat. U PNG přijímá 8bitové RGB nebo RGBA bez prokládání, jen IHDR, IDAT a IEND, kontroluje velikost, kontrolní součty i rozbalená data. Limit je 24 milionů pixelů a 2 MiB na celý datový řetězec. JPEG se na serveru plně nedekóduje.

`GET /api/v1/sync?lite=1&compact=1` přenáší u schválených příloh pouze popis s počtem bajtů a SHA-256 řetězce `src` v UTF-8. Přímý dotaz `GET /api/v1/items/:id` znovu ověří oprávnění a přidá data. Offline otisk pokrývá i povolené popisy a linie. Samostatná kontrola souboru je nutná před použitím.

## Správa společného balíčku

Vlastník může přes `GET /api/v1/admin/packages` zobrazit verzi, stav pozastavení, stažení, počet položek, velikost JSON a zvlášť příloh, nejbližší kontrolu, cílový otisk a posledních 200 změn položek. `POST /api/v1/admin/packages` přijímá `action`, `version` a `reason`.

- `verify` kontroluje aktuální sadu, sestaví ji a ověří výsledek. Zapsaný audit obsahuje důvod i otisk.
- `pause` pozastaví celý veřejný katalog, přímá stažení i textový export. Zůstává dostupné i při chybném registru.
- `resume` obnoví přenos po nové kontrole. Pozastavení mění verzi distribuce. Revize obsahu se tím nemění.

Po odvolání práv server při další synchronizaci vrátí `withdrawn: true` a prázdnou sadu. Klient zneplatní staré kopie a po návratu oprávnění začíná s `since=0`. Změna registru se na odpojeném telefonu projeví až při spojení. Odvolání neprovádí fyzický výmaz původních souborů z historie, databáze nebo záloh. Provozní pravidla výmazu zůstávají otevřená. [Oblastní vydání](regions.md) dovolují vybrat oblast i vrstvy a pozastavit konkrétní výběr vyřazením z nabídky.
