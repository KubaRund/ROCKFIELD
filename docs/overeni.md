# Přejímka místních sestavení

Vyzkoušeno 27. prosince 2026. Testy používají dočasné účty a oddělené databáze. Veřejný lezecký katalog je prázdný. Testovací balíčky ani soukromé soubory nejsou součástí repozitáře.

| Verze APK | Výchozí bod kontroly | Automatické testy | Co se ověřilo navíc |
| --- | --- | --- | --- |
| 0.1.0 | `56c097c` | 120 | Výchozí sestavení zůstalo beze změny. |
| 0.2.0 | `de6b064` | 221 | Instalace přes 0.1.0, skutečný výřez mapy a 3D terén, přepínač do terénu. |
| 0.3.0 | `312bd09` | 244 | Instalace přes 0.2.0, zachování adresy serveru a prázdná nabídka oblastí. |
| 0.4.0 | `eda10f2` | 271 | Instalace přes 0.3.0, verze APK v profilu, připojení ke stávající službě a otevření formuláře pro nový zápis bez účtu. |
| 0.5.0 | `9a0671d` | 315 | Aktualizace z 0.4.0, mobilní rejstřík se skutečnými názvy z otevřeného zdroje, oprávnění k polím, vratné sloučení, dávkové převody a tisk do PDF. |

Počty ve sloupci zahrnují průchody v prohlížeči. U verze 0.4.0 se navíc ověřily dvě integrace D05, podepsané APK a samostatná [zkouška skutečné mapy](mapy.md). Kompletní postup je v [návodu pro testování](testovani.md).

## Co skutečně prošlo

- V odděleném prohlížeči bylo možné vydat výběr cest, změnit pořadí, zobrazit ho v mobilním rozhraní a ověřit odvolání. Převod údaje bez nového schválení se do katalogu nedostal.
- Ztráta sítě při synchronizaci nevrátila řádek určený jen pro online použití. Předvolba s nedostupným polem nerozšířila výběr na všechny cesty.
- Osobní text lze přenést výběrově. Při souběžné změně server odmítl výmaz podle starého náhledu. Přenos nepřidal osobní fotografii.
- Dva moderátoři nemohli současně převzít stejnou revizi. Převzetí samo nepovolilo obrazovou přílohu. Po odvolání oprávnění se další čtení zablokovalo.
- Jeden ručně zadaný výřez [ČÚZK](https://ags.cuzk.gov.cz/opendata/) prošel přepnutím 2D a 3D, uložením, opětovným zobrazením bez sítě a smazáním v testovacím prohlížeči. Test nečte polohu uživatele.
- APK 0.4.0 obsahuje 17 povolených souborů klienta shodných se zdroji. Kontrola ověřila podpis v3, spouštěcí aktivitu a absenci testovacích dat, databází, serveru, redakce i oprávnění k poloze na pozadí.

## Identifikace místního APK 0.4.0

- Soubor `ROCKFIELD-0.4.0.apk` má 79 356 bajtů. Balíček `cz.rockfield.guide` má kód 4 a označení `0.4.0-test`.
- SHA-256 tohoto konkrétního testovacího souboru je `906B7FE5BF9F500BD1DC45CBD741FDBF044F4756893D219DAE416BE287F93F3E`. Nový místní podpis při samostatném sestavení vytvoří jiný otisk.
- Závěrečný běh na revizi `eda10f2` prošel bez přeskočených testů. Nezávislá kontrola porovnala všech 17 klientských souborů a 24 položek archivu. Ověřila také zamítnutí použitého dokladu před přenosem přílohy a znepřístupnění odvolaného textu i v pohledu moderátora.

## Identifikace místního APK 0.5.0

- Soubor `ROCKFIELD-0.5.0.apk` má 87 609 bajtů. Balíček `cz.rockfield.guide` má kód 5 a označení `0.5.0-test`. SHA-256 tohoto souboru je `8CE60E640072B830D00B9C84941FBAA911BAC8EF7C232B7BA2255267081EF9A2`.
- První souhrnná zkouška odhalila dotaz na vypnutou službu rejstříku. Po opravě telefon vyžaduje příznak z kompaktní synchronizace. Prošly cílené zkoušky obou režimů, znovu všech 315 testů bez přeskočení, dvě integrace D05 a kontrola podepsaného APK. Sestavení, testy a ověření výsledného souboru byly při opakování spuštěny odděleně.
- Nezávislá kontrola porovnala všech 18 klientských souborů se zdroji `9a0671d`, 25 položek archivu, oprávnění a podpis v3. APK neobsahuje záznamy místního rejstříku, fotografie, testovací data, redakci ani databáze. Předchozí APK mají původní kontrolní součty.
- Aktualizace na vyhrazeném emulátoru Androidu 16 zachovala připojení ke stejnému místnímu serveru. Z karty **Skály** bylo možné zobrazit [samostatný rejstřík](rejstrik.md), hledat bez diakritiky, rozbalit skupinu, otevřít zdroj nástupu a přečíst verzi, čas změny a identifikátor sady změn. Chybějící lokalita měla pouze adresu externího zdroje. Po odpojení místního portu a návratu do aplikace rejstřík zmizel. Po opětovném připojení a obnovení katalogu byl znovu dostupný. Názvy se porovnávaly s mapovou databází, bez ověření v terénu.
- Mobilní Chrome při odpojení zavřel výběr. Rejstřík se neobjevil v katalogu, místní kopii ani tisku. Redakce třikrát odmítla příjem samostatných podkladů bez nezávislého schválení. Po zkoušce zůstaly návrhy i vydání bez položek.
- Testy přihlášení ověřily časové kódy, odmítnutí opakovaného kódu a ukončení relací. Obnova zálohy začala pozastavená a bez nového ověření dokladů nešla uvolnit. V Chromu vznikl [strukturovaný textový list A4](tisk.md). Systémový tisk Androidu se nezkoušel.

## Omezení

[Stav všech 40 voleb](stav.md) odlišuje průchody s interními testovacími hodnotami od živých podkladů. Emulátor Androidu 16 nenahrazuje zkoušku na fyzickém telefonu v terénu. Zkoušky nepokrývají skutečné správce a jejich doklady ani provoz veřejného serveru. Nové APK instaluje uživatel samostatně.
