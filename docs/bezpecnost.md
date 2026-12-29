# Místní přihlášení a záloha katalogu

## Správce

Po vytvoření účtu v [konzoli](server.md) se můžete přihlásit heslem a jednorázovým kódem z téže konzole. Tento režim je určen pro místní zkoušky. Pro samostatný ověřovací přístroj proveďte následující kroky.

1. V soukromé konzoli spusťte `node server/manage.mjs enroll JMENO`. Heslo zadejte až po výzvě. Skript zobrazí nový klíč jen při registraci. Chraňte také záznam obrazovky a historii výstupu terminálu.
2. Do ověřovací aplikace zadejte klíč ručně. Zvolte časový kód TOTP, SHA-1, šest číslic a krok 30 sekund podle [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238.html). Kód z aplikace potvrďte v konzoli. Zařízení musí mít správný čas.
3. Po aktivaci skončí všechny relace účtu a konzolové kódy pro něj přestanou fungovat. Přihlaste se s následujícím kódem. Pro další ověření vyčkejte na nový časový krok. Server nepřijme předchozí ani budoucí krok.
4. V redakci otevřete **Zabezpečení**. Uvidíte počet aktivních relací, nejzazší konec stávající relace a způsob ověření. Po zadání hesla a kódu můžete odhlásit ostatní relace nebo nastavit jiné heslo o 12 až 128 znacích. Změna hesla ukončí všechny relace včetně stávající. Nastavení aplikace pro časové kódy zůstane stejné.

Při ztrátě ověřovače není k dispozici náhradní kód ani samoobslužný reset. Před aktivací zajistěte jiný oprávněný přístup ke správě. Správce s přístupem k souborům počítače je nadále důvěryhodnou osobou. Tento postup neřeší ověření identity nových pracovníků ani provoz veřejné služby.

Rozhraní pod `/api/v1/admin` poskytuje `GET /security`, `POST /security/revoke` a `POST /security/password`. Operace pracují výhradně s právě přihlášeným správcem. Oba zápisy vyžadují `password` a `otp`, druhý také `newPassword`. Kontrolu pokrývá [test identity](../server/identity.test.mjs).

## Co chrání záloha

Příkazy níže pracují se souborem určeným proměnnou `RF_DB_PATH`, jinak s běžnou místní SQLite. Archiv obsahuje aktivní vydané položky **včetně interních dokladů a případných příloh**, identifikátory autorů a kontrolorů vydání a nejnovější definice polí. Použijte ho jen pro podklady, jejichž podmínky dovolují pořízení a uchování zálohy. Záloha sama nedává souhlas k dalšímu použití.

Archiv neobsahuje přihlašovací údaje, účty, deníky, hlášení, rozpracované návrhy, starší revize, archivované položky, původní audit, role, kolekce, oblastní balíčky ani vazby duplicit. Samostatné registry nejsou součástí souboru. Jde o obnovu obsahu, nikoli celé instalace.

1. Zvolte chráněnou složku mimo veřejně dostupné soubory. Spusťte `node server/backup.mjs create obsah.rfbackup`. Samostatné heslo o 16 až 256 znacích zadejte dvakrát až po výzvě. Nepoužívejte heslo správce. Příkaz nepřepisuje soubory.
2. Ověřte čitelnost pomocí `node server/backup.mjs inspect obsah.rfbackup`. Uvidíte počty, verzi a čas. Při ztrátě hesla není náhradní přístup.
3. Vyzkoušejte obnovu do nového souboru příkazem `node server/backup.mjs restore obsah.rfbackup nova.sqlite`. Zkontrolujte počty a původní verzi. Výstupní databáze má zvýšenou verzi, událost obnovy a **pozastavené vydávání**.
4. Novou databázi zkoušejte samostatně. Nastavte `RF_DB_PATH` na novou cestu pro konzoli i server. Připravte nové účty, znovu ověřte registry a práva. Obnovu vydávání potvrdí vlastník až po úspěšné kontrole. Dříve připojené klienty nepřesměrovávejte na starší stav se stejnou adresou a překrývajícími se čísly verzí.

Archiv má limit 128 MiB. Šifrování používá scrypt a AES-256-GCM z [Node.js](https://nodejs.org/api/crypto.html) se samostatnou náhodnou solí a jednorázovou hodnotou. Běžný soubor SQLite tím není zašifrován. Plánování záloh, řízení přístupu k adresářům, oddělené uložení hesla a včasné odstranění všech kopií zůstává na provozovateli. Testy pokrývají [poškození a výběr obsahu](../server/backup.test.mjs) i [odmítnutí vydání bez dokladů](../server/registry.test.mjs).
