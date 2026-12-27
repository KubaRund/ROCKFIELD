# Přejímka místních sestavení

Vyzkoušeno 27. prosince 2026. Testy používají dočasné účty a oddělené databáze. Veřejný lezecký katalog je prázdný. Testovací balíčky ani soukromé soubory nejsou součástí repozitáře.

| Verze APK | Výchozí bod kontroly | Automatické testy | Co se ověřilo navíc |
| --- | --- | --- | --- |
| 0.1.0 | `56c097c` | 120 | Výchozí sestavení zůstalo beze změny. |
| 0.2.0 | `de6b064` | 221 | Instalace přes 0.1.0, skutečný výřez mapy a 3D terén, přepínač do terénu. |
| 0.3.0 | `312bd09` | 244 | Instalace přes 0.2.0, zachování adresy serveru a prázdná nabídka oblastí. |
| 0.4.0 | `eda10f2` | 271 | Instalace přes 0.3.0, verze APK v profilu, připojení ke stávající službě a otevření formuláře pro nový zápis bez účtu. |

Počty ve sloupci zahrnují průchody v prohlížeči. U verze 0.4.0 se navíc ověřily dvě integrace D05, podepsané APK a samostatná [zkouška skutečné mapy](mapy.md). Kompletní postup je v [návodu pro testování](testovani.md).

## Co skutečně prošlo

- V odděleném prohlížeči bylo možné vydat výběr cest, změnit pořadí, zobrazit ho v mobilním rozhraní a ověřit odvolání. Převod údaje bez nového schválení se do katalogu nedostal.
- Ztráta sítě při synchronizaci nevrátila řádek určený jen pro online použití. Předvolba s nedostupným polem nerozšířila výběr na všechny cesty.
- Osobní text lze přenést výběrově. Při souběžné změně server odmítl výmaz podle starého náhledu. Přenos nepřidal osobní fotografii.
- Dva moderátoři nemohli současně převzít stejnou revizi. Převzetí samo nepovolilo obrazovou přílohu. Po odvolání oprávnění se další čtení zablokovalo.
- Jeden ručně zadaný výřez [ČÚZK](https://ags.cuzk.gov.cz/opendata/) prošel přepnutím 2D a 3D, uložením, opětovným zobrazením bez sítě a smazáním v testovacím prohlížeči. Test nečte polohu uživatele.
- APK obsahuje 17 povolených souborů klienta shodných se zdroji. Kontrola ověřila podpis v3, spouštěcí aktivitu a absenci testovacích dat, databází, serveru, redakce i oprávnění k poloze na pozadí.

## Identifikace místního APK 0.4.0

- Soubor `ROCKFIELD-0.4.0.apk` má 79 356 bajtů. Balíček `cz.rockfield.guide` má kód 4 a označení `0.4.0-test`.
- SHA-256 tohoto konkrétního testovacího souboru je `906B7FE5BF9F500BD1DC45CBD741FDBF044F4756893D219DAE416BE287F93F3E`. Nový místní podpis při samostatném sestavení vytvoří jiný otisk.
- Závěrečný běh na revizi `eda10f2` prošel bez přeskočených testů. Nezávislá kontrola porovnala všech 17 klientských souborů a 24 položek archivu. Ověřila také zamítnutí použitého dokladu před přenosem přílohy a znepřístupnění odvolaného textu i v pohledu moderátora.

## Omezení

[Stav všech 40 voleb](stav.md) odlišuje průchody s interními testovacími hodnotami od živých podkladů. Emulátor Androidu 16 nenahrazuje zkoušku na fyzickém telefonu v terénu. Zkoušky nepokrývají skutečné správce a jejich doklady ani provoz veřejného serveru. Nové APK instaluje uživatel samostatně.
