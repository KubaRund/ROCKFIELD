# Místní zkouška ROCKFIELD

## Spuštění

Z kořene repozitáře spusťte v Node.js 24 příkaz `node server/main.mjs`. Server používá vestavěnou SQLite, nic se nemusí doinstalovat. [Průvodce](http://127.0.0.1:8787/) a [správa](http://127.0.0.1:8787/admin/) jsou dostupné jen na místním počítači. Server ukončíte pomocí Ctrl+C. Pracovní databáze v `.local/rockfield.sqlite` zůstane zachovaná.

V průvodci otevřete **Deník → Nový zápis**. Bez přihlášení lze zapsat pokus, přelez nebo poznámku i bez vybrané cesty. Vyzkoušejte změnu zápisu a opětovné otevření průvodce. Pod profilem můžete změnit kontrast nebo vytvořit místní zálohu. Každá adresa serveru má oddělené místní zápisy, při návratu k téže adrese se znovu zobrazí. Přenos vybraných záznamů vyžaduje samostatné potvrzení. Osobní fotografie zůstávají na zařízení.

Pro správu založte v další konzoli dva oddělené testovací přístupy pomocí `node server/manage.mjs create JMENO owner`. Za JMENO pokaždé dosaďte jiný identifikátor. Jednorázový kód pro vstup vydá `node server/manage.mjs otp JMENO`. Heslo ani kód nepatří do hlášení, snímků nebo historie projektu. Jde o konzolové ověření pro místní provoz. Pro časové kódy je k dispozici [registrace ověřovací aplikace](bezpecnost.md). Skuteční správci musí mít samostatně ověřené identity.

## Jak projde záznam do telefonu

1. Autor v [redakci](admin-use.md) uloží návrh se zdrojem, dokladem, rozsahem oprávnění, datem kontroly a expirací. Jiný správce zkontroluje změny, případně vybere přípustnou skupinu polí.
2. V náhledu **JSON pro nezávislou kontrolu** je přesná podoba budoucí revize. Nezávislý správce podkladů musí ověřit pravost zdroje, rozsah a práva. [Požadavky na registr](../data-quality/README.md) zahrnují otisk této revize. Identita kontrolora musí odpovídat schválení v redakci, odkaz na doklad poli evidence. Schválení musí pokrýt celou platnost záznamu. Aplikace sama neumí pravost tvrzení zjistit.
3. Provozovatel určí při spuštění proměnnou `RF_APPROVALS` s cestou k samostatnému soukromému souboru JSON mimo projekt a veřejné složky. Tento registr nespravuje web. Bez něj se neprázdný katalog nevydá. Přijetí podkladů vyžaduje oprávnění předem. Žádné skutečné podklady ani schválení nejsou přiložené.
4. Vydání zkontroluje před zápisem celou sadu v transakci. Další čtení kontroluje oprávnění znovu. Při chybě registru se pozastaví celá dotčená sada. Offline telefon se o odvolání dozví až po spojení. Zastaralé informace nejsou potvrzením přístupu.
5. Při otevření, návratu do aplikace a přibližně po minutě v popředí si telefon vyžádá změněné položky a ID stažených záznamů. Způsobilá místní kopie prochází kontrolou verze a otisků. Nastavení přenosu okolí je v kartě **Offline**. Obsah a číslo APK mají oddělené verze. Aktualizaci APK musí uživatel nainstalovat.

Import a přijetí snímků vyžadují zvláštní [souhlasy v registru](server.md) ještě před uložením návrhů. Náhled CSV sám nic neimportuje. Textový export vlastníka vyžaduje nový kód a práva pro celý řetězec. Syntetické vstupy jsou vyhrazeny automatickým testům s oddělenou databází. Bez reálného katalogu lze po připojení vyzkoušet [mapu ČÚZK](mapy.md) a [soukromý deník](offline.md).

Volitelný [místní rejstřík názvů](rejstrik.md) má vlastní kontrolu podkladů. Při zkoušce běžné instalace i automatických testech ponechte `RF_NAMES_REGISTRY` nenastavenou.

## Android

Pro sestavení použijte Node.js 24, JDK 17, Android SDK Platform 36 a Build Tools 36.0.0. Nastavte `JAVA_HOME` a `ANDROID_HOME`. Alternativně lze přímo určit adresáře `RF_PLATFORM` s android.jar a `RF_BUILD_TOOLS` s aapt2. Z kořene spusťte `node android/build.mjs`. Výstup je `build/ROCKFIELD-0.5.0.apk`, minimální Android 10, cílový Android 16. Testovací podpis se vytvoří v `.local`. Pro aktualizace na stejném zařízení jej ponechte místně. Nezveřejňujte klíč a nepoužívejte jej k produkčnímu vydání.

Pro emulátor použijte v **Nastavit server** adresu `http://10.0.2.2:8787`. Pro telefon připojený k vývojovému počítači lze použít `adb reverse tcp:8787 tcp:8787` a nastavit `http://127.0.0.1:8787`. Bez propojení se serverem zůstanou dostupné místní zápisy. Server neotevírejte do veřejné sítě.

## Přejímka

- `node --test` spustí automatické testy. Bez Playwrightu se testy v prohlížeči přeskočí.
- `node data-quality/tests/integration.mjs` ověří prázdné vydání a aplikaci změn bez zápisu do běžné databáze.
- Pro kompletní kontrolu nainstalujte mimo repozitář Playwright Core 1.55.0 a Chrome. Nastavte `RF_PLAYWRIGHT` na absolutní cestu k souboru index.js balíčku a `RF_CHROME` na spustitelný soubor prohlížeče. Se sestavovacími nástroji Android spusťte **`node tests/acceptance.mjs`**. Zahrnuje dočasné testovací databáze, samostatné relace redakce a mobilní průvodce, kontrolu D05 a nové sestavení s kontrolou obsahu a podpisu APK.
- Instalaci na určené testovací zařízení ověřte přes `adb install -r build/ROCKFIELD-0.5.0.apk`. V prázdném katalogu zkontrolujte přepnutí serveru, deník bez účtu, návrat z profilu a vypnutý automatický okruh. Ověření balíčku samo o sobě neověří displej, GPS ani chování v terénu.
