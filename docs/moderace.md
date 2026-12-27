# Hlášení z terénu a opravy

V detailu cesty vyberte **Hlášení z terénu** nebo **Navrhnout opravu**. Odeslání a pozdější přístup k odpovědím vyžadují přihlášení. Samotné čtení průvodce zůstává bez účtu.

- U pozorování vyberte druh problému a uveďte čas nebo výslovně zvolte **Čas není znám**. Podněty k bezpečnosti mají přednost. Čas přijetí zapisuje server zvlášť.
- U opravy označte sporné pole, novou hodnotu, zdroj a důvod. V náhledu porovnejte výchozí hodnotu. Pokud se mezitím změnila revize, otevřete záznam znovu.
- **Profil a nastavení → Moje hlášení** načte vlastní případy, stav a poslední zprávu od moderace. Ve stavu **Čeká na doplnění** můžete text doplnit. Změny načtěte přes **Aktualizovat stav**. Hlášení nikoho samo neupozorní na naléhavou situaci.

## Ve správě

**Moderace** nabízí samostatné filtry pozorování, oprav a stavů. Moderátor vidí v přidělené oblasti stručný přehled volných případů a podrobnosti svých případů. Vlastník může případ přidělit sobě, jinému vlastníkovi nebo aktivnímu moderátorovi dané oblasti. Při změně role se přidělení i přístup ke snímku ruší. Identita oznamovatele se nepředává.

1. Převezměte případ. Porovnejte podklady s katalogem. Propojit lze případy téže položky, každé podání si zachovává vlastní obsah i rozhodnutí.
2. Vyplňte **Odůvodnění** pro interní potřebu. Do **Zprávy oznamovateli** napište zvlášť to, co má oznamovatel obdržet. Při zamítnutí je důvod ve zprávě povinný. Do žádného pole nevkládejte osobní údaje.
3. Vyžádejte doplnění, předejte případ k posouzení nebo rozhodněte. Aktualizaci starší revize server odmítne. Uzavřený případ můžete znovu otevřít.
4. Moderace nemění katalog. Případnou opravu zpracujte běžným redakčním [postupem](admin-use.md). Potvrzení **Oprava vydána** lze připojit k vyřízení jen pro konkrétní pozdější vydanou revizi téže položky a podporovaného pole, jehož vydaná hodnota souhlasí s návrhem. Vyřízení bez této vazby zobrazuje pouze stav případu.

## Příloha pouze pro konkrétní případ

Bez samostatného registru je volba fotografie vypnutá. Server umí přijmout pouze zmenšenou kopii vlastní autentické fotografie. Původní JPEG či PNG do 8 MiB zpracuje telefon místně, nejvýše 24 milionů pixelů a delší strana kopie nejvýše 640 pixelů. Přenášejí se jen neprůhledné barevné body RGB. Název souboru, EXIF, poloha ani původní obrazový soubor se neodesílají. Uživatel zkontroluje i samotný obraz, zejména osoby a citlivá místa. Deník a album nejsou zdrojem automatických příloh.

**Správce místního serveru** může nastavit `RF_REPORT_APPROVALS` na chráněný soubor mimo repozitář a veřejné složky. Tento registr je oddělený od katalogu. Zápis do něj není přes HTTP možný. Prázdné pole JSON umožní zobrazit místní náhled a otisk, žádný obraz tím ještě není schválený. Před odesláním vyžaduje každý snímek vlastní nezávislé posouzení mimo aplikaci.

Každý řádek registru musí obsahovat následující údaje.

| Pole | Význam |
| --- | --- |
| `subject`, `itemId` | Náhodný identifikátor účtu pro ověření a ID položky z podkladů v náhledu. |
| `sha256` | SHA-256 nad textem UTF-8 složeným z šířky, malého x, výšky, znaku dvojtečky a kanonického Base64 řádkově uložených RGB trojic. Výsledek tvoří 64 malých hexadecimálních znaků. |
| `proof` | Jednorázový odkaz na doložení práv. Uživatel jej zadá jako kód dokladu. |
| `verifiedBy`, `from`, `until` | Odlišný ověřovatel a časové meze v UTC. |
| `purpose` | Výhradně `case-only`. |
| `approved`, `authentic`, `privacyChecked` | Všechny tři hodnoty musí být výslovně `true`. |

Otisk potvrzuje shodu dat. Původ, oprávnění k úpravě a použití i ochranu osob musí nezávisle prověřit člověk. Bez možnosti takové kontroly ponechte přílohy vypnuté. Před odesláním uživatel zvlášť potvrzuje autorství, soukromí i účel. Klient nejdřív předá pouze ID položky, kód dokladu a otisk. Po úspěchu odešle hlášení s body. Server znovu ověří oprávnění, přesný obsah, rozměry a souhlasy a nepřijme další pole ani opakované použití dokladu. Neúspěch neuloží ani text. Přes **Upravit** lze odeslat text samostatně.

**Čtení a odstranění.** Příloha má samostatnou neveřejnou tabulku SQLite. Vlastník musí ke konkrétnímu případu přiřadit pracovníka a výslovně mu povolit přístup. Vybraný pracovník musí při každém otevření uvést účel. Kontrola případu, aktuální role, oblasti, revize, oprávnění a registru probíhá na serveru. Snímek v administraci zmizí při přepnutí stránky nebo nejpozději za 45 sekund. Odvolání souhlasu zablokuje další čtení, již doručenou kopii nelze na dálku vzít zpět.

Výmaz provede oznamovatel v **Moje hlášení**, pověřená moderace u případu nebo server při uzavření, výmazu účtu či expiraci. Čtení končí nejpozději po sedmi dnech nebo s koncem schválení. Server kontroluje prošlé přílohy při spuštění, každou minutu provozu a při načtení vlastních hlášení. Audit sleduje přidělení přístupu, otevření s účelem a výmaz bez obrazových dat. Po odstranění zůstane do výmazu účtu otisk použitého kódu pro zamezení jeho opakovanému použití. Provozní pravidla záloh, evidence u ověřovatele a ochrany samotného databázového souboru vyžadují samostatné řešení. Žádné oprávnění k publikaci tím nevzniká.

## Rozhraní a ověření

- Přihlášený uživatel používá `GET` a `POST /api/v1/reports`, `POST /api/v1/reports/{id}/supplement` a `DELETE /api/v1/reports/{id}/photo`. Pro přílohy slouží `GET /api/v1/reports/options` a `POST /api/v1/reports/photo-check`. Starší případy bez ověřené vazby na účet zůstanou jen ve správě.
- Správa používá `POST /api/v1/admin/reports/{id}` a pro samostatné čtení či smazání `POST` nebo `DELETE /api/v1/admin/reports/{id}/photo`. Důvod čtení je `verify-source` nebo `assess-safety`, důvod výmazu `privacy` nebo `no-longer-needed`.
- Izolované testy včetně prohlížeče spustíte s nastavenými RF_PLAYWRIGHT a RF_CHROME přes `node --test server/moderation.test.mjs server/report-photo.test.mjs tests/moderation.test.mjs`. Nepracují s reálným obsahem ani s produkčním registrem.
