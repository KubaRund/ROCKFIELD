# ROCKFIELD · v1 · integrační rozhraní

Lokální test na http://127.0.0.1:8787, mobilní klient v /, správa v /admin/. Node 24, ES moduly, vestavěná SQLite, bez balíčků. Server server/main.mjs exportuje createServer({dbPath,seed}) vracející http.Server a při přímém spuštění poslouchá na loopback. Staticky pouze explicitní veřejné soubory mobile/ a admin/. Výchozí databáze i APK jsou prázdné. Parametr seed je vyhrazený automatickým testům. Syntetické vstupy nesmějí do katalogu.

## JSON pod /api/v1

Chyby jsou HTTP 4xx/5xx s {error:string}. Authorization: Bearer, oprávnění správy oddělená od běžného účtu. Nikdy nedávat klíče do URL. Základní těla a odpovědi níže. Změny rozhraní sladit i s testy.

- GET /sync?since=0 → {version:number,items:Item[],deleted:string[]}. Nula vrací úplný veřejný snímek, jinak poslední stav změněných ID a stažení od kurzoru. Při neplatném kurzoru 409. Vydání je atomické.
- V běžném režimu přibývá objekt offline s manifestem a schválenou podmnožinou podle [D05](../data-quality/README.md). Telefon používá `&lite=1&compact=1`. Místo opakování nezměněných textů dostane seznam ID s příznakem přítomnosti pole photos. Z vydaných položek sestaví v přesném pořadí obsah pro kontrolu otisků. Při neshodě kopii zneplatní. Příznak withdrawn znamená pozastavení celé sady a nutnost úplného obnovení.
- GET /packages a GET /packages/:id poskytují [výběry podle území a rozsahu příloh](regions.md) pro aktuální ověřenou verzi.
- GET /collections vrací [redakční kolekce](kolekce.md) s číslem verze, ID a pořadím dostupných cest. Obsah se znovu ověřuje i při otevření v průvodci.
- GET /items/:id znovu prověří oprávnění. Připojení mobilní aplikace k jinému serveru oddělí místní deník a výběry.
- POST /register nebo /login {username,password} → {token,username,role}. POST /logout prázdný objekt. GET /journal → {version,entries:array}. PUT /journal {version,entries} → stejný formát, 409 při konfliktu. DELETE /journal a DELETE /account {password}. Verze roste i po výmazu.
- PUT /journal přijímá nejvýše 2 000 jedinečných záznamů. Přijímá textová pole id, note, routeId, date, tags a type. Nelze jím odstranit dřívější zápis ani uložit přílohu. DELETE /journal {password,version,ids} odstraní pouze uvedené položky při přesné shodě verze. Starší volání jen s heslem maže celý vzdálený deník. [Postup v telefonu](offline.md).
- POST /reports {itemId,type:"report"|"correction",field,value,reason,source,observedAt} → {id}. U hlášení bez času je nutné unknownTime=true. Nový případ vyžaduje aktuálně dostupnou položku. GET /reports vrací pouze vlastní případy bez interních poznámek. [Moderace](moderace.md) sama nemění pravidla ani katalog.
- POST /polls {title,options:string[],invitees:string[]} → {id}. GET /polls → {polls:[{id,title,options,invitees,owner,votes}]}, votes je objekt uživatelských jmen na vybranou možnost. PUT /polls/:id {vote:string} nebo {invitees:string[]}, DELETE /polls/:id. Soukromé, pouze s účtem.
- POST /admin/login {username,password,otp} → {token,username,role}. Podrobná rozhraní správy v dokumentaci serveru.
- POST /admin/tasks {itemId,field,priority,due,assignee,reason} založí pracovní kontrolu. POST /admin/tasks/:id přijímá revision a status. Vlastník přidává důvod a může upravit assignee a due. Stavové hodnoty jsou open, waiting, done, closed. Úkoly jsou pouze v oprávněném /admin/state.
- POST /map {lat,lon,span,terrain} žádá [jeden výřez ČÚZK](mapy.md) bez přihlášení. Parametr span udává stranu v projekci EPSG 3857, přípustné hodnoty jsou 800, 1600, 3200, 6400 a 12800. Volitelná vrstva výšek je bez platných dat null.

## Item

Povinná pole id, kind (area, sector, rock, route), parentId (null pro oblast), name, source (veřejná citace), rights ({online:boolean,offline:boolean,print:boolean,share:boolean}), demo:false, verified:true, checkedAt, neveřejný doklad proof, revision (číslo). ID jsou textová, čísla konečná, čas ISO UTC. Volitelná pole jsou nepřítomná nebo null. Neznámá hodnota neznamená nulu.

- description, access, approach, descent, aliases:string[], orientation, material, height, length, protection, grade, scale, gradeOrder:string[] (jen doložené pořadí), lat, lon, visibility (exact/approximate/hidden), checkedAt, changedAt, expiresAt. Souřadnice jen u skály, stažený obsah smí používat pouze povolené údaje.
- Volitelná pole `attributes` zahrnují [definici, hodnotu a ověření](ciselniky.md) pro stejný zdroj a práva jako položka.
- restrictions:[{text,source,from,until,checkedAt,reviewAt,verified:boolean,conflict:boolean}]. Každá položka patří vlastnímu objektu. Neznámo, rozpor, konec intervalu nebo výpadek vždy zachovají text a „Neověřeno“.
- photos:[{id,src,author,license,takenAt,alt,rights,lines:[{routeId,points:[[x,y]],verified:boolean}]}] na skále. Souřadnice 0 až 1, src je sanitizovaný datový obrázek PNG nebo JPEG. Výstupy musí respektovat konkrétní práva. Bez ověření původu a oprávnění se fotografie nezobrazí.

## Mobilní rozhraní

Modul `mobile/transport.mjs` nabízí request(path, {method,body,token}={}) → Promise JSON (path např. /login, body objekt, error.status), setBase(url), getBase(), locate() → Promise<{lat,lon}>, isWifi() → boolean, share(text), saveFile(name,text), printPage(). Android zabalí pouze mobilní soubory. URL serveru je volitelná, web používá vlastní původ.

Modul `mobile/offline.mjs` nabízí loadGuide() → {version,items,downloadedAt,changes,online}, refreshGuide() → Promise stejného objektu, offlineView(container,guide,selectedIds,onChange) pro celou kartu Offline včetně vlastní polohy a automatického okruhu, autoDownload(guide) → Promise. changes je string[] popisů, downloadedAt ISO UTC. Mobilní klient volá refreshGuide při startu a při návratu a periodicky, autoDownload po úspěchu. onChange() žádá nové vykreslení. Offline se použijí jen povolené místní kopie. Tlačítka ke gestům, bezpečný text, žádné externí knihovny ani vykonávání dat.
