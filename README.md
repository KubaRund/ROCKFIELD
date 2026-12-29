# ROCKFIELD

**Android a web · místní testovací verze 0.5.0**

ROCKFIELD je nezávislý český lezecký průvodce ve vývoji. Soukromý deník a seznam úkolů můžete používat i bez účtu. Správci připravují katalog ve webové redakci. Vydané změny se do klienta přenášejí samostatně, bez nového APK.

> **Katalog začíná prázdný.** V instalaci nejsou lokality, souřadnice, snímky ani nákresy. Vydání vyžaduje samostatné doložení původu a oprávnění včetně kontroly každého snímku a zákresu. Aplikace neposkytuje navigaci ani potvrzení bezpečnosti nebo přístupu.

## Správa katalogu ve Windows

Otevřete [Spustit-spravu.cmd](Spustit-spravu.cmd) a postupujte podle [návodu k prvnímu přihlášení](docs/spusteni-spravy.md). V přehledu zvolte **Založit oblast**. V [pracovním katalogu](docs/admin-use.md) připravíte všechny čtyři úrovně i bez veřejného vydání. Pracovní kopie jsou přístupné pouze pod vaším účtem.

## Vyzkoušení na počítači

V kořeni projektu s Node.js 24 spusťte `node server/main.mjs`. Otevřete [průvodce](http://127.0.0.1:8787/) nebo [administraci](http://127.0.0.1:8787/admin/). V průvodci si můžete rovnou zkusit vytvořit a upravit zápis v deníku. Pro redakci je třeba samostatné místní přihlášení.

| Chci | Kde začít |
| --- | --- |
| Sestavit APK, připojit klienta a spustit testy | [Postup pro Android a místní server](docs/testovani.md) |
| Načíst výřez ČÚZK a otočit 3D terén | [Mapa bez účtu i bez vydaných skal](docs/mapy.md) |
| Vyzkoušet okolí, terénní režim a volitelný přenos zápisů | [Offline a soukromí](docs/offline.md) |
| Zadat položku, projít kontrolu a vydat změnu | [Návod pro správce](docs/admin-use.md) |
| Nastavit vlastní údaje, vydat oblast nebo vrátit dávku | [Číselníky](docs/ciselniky.md), [oblastní balíčky](docs/regions.md) a [obnova](docs/obnova.md) |
| Seřadit výběr cest nebo vyřídit hlášení | [Redakční kolekce](docs/kolekce.md) a [moderace](docs/moderace.md) |
| Porovnat a vrátit duplicitu, vymezit oprávnění nebo převést pole | [Sloučení](docs/slucovani.md), [přístup k polím](docs/opravneni.md) a [dávkové převody](docs/davkove-prevody.md) |
| Nastavit ověřovací aplikaci, obnovit katalog nebo vytisknout cestu | [Přihlášení a zálohy](docs/bezpecnost.md) a [tisk](docs/tisk.md) |
| Porovnat samostatný jmenný výběr OpenStreetMap | [Místní rejstřík bez navigace](docs/rejstrik.md) |
| Zkontrolovat původ, oprávnění a platnost | [Nezávislý registr D05](data-quality/README.md) |
| Porozumět synchronizaci a uživatelským údajům | [Rozhraní v1](docs/api.md) a [server](docs/server.md) |
| Rozlišit hotové části od dalších plánů | [Stav funkcí a omezení](docs/stav.md) |
| Porovnat průběh zkoušek a ověřit konkrétní APK | [Přejímka sestavení a kontrolní součet](docs/overeni.md) |

## Stav projektu

Testovací sestavení je určené pro místní provoz. Neproběhlo produkční nasazení ani vydání v obchodě. [Původní návrh](docs/navrh.md), [studie administrace](docs/administrace.md) a [katalog funkcí](docs/funkce.md) popisují požadovaný rozsah. Historické návrhové tabule jsou samostatnou studií a do APK se nebalí.

## Licence

Vlastní programový kód je pod [MIT](LICENSE). Vlastní dokumentace a vizuální návrhy jsou pod [CC BY 4.0](LICENSE-DOCS.md). Práva k případným podkladům třetích stran se posuzují jednotlivě.
