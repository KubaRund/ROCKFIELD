# Jak otevřít místní správu na Windows

1. V hlavní složce projektu otevřete dvojklikem **[Spustit-spravu.cmd](../Spustit-spravu.cmd)**. Potřebujete Node.js řady 24 od verze 24.2. Skript nic neinstaluje, nemění systémovou cestu a nevyžaduje práva správce Windows.
2. Pokud ještě neexistuje pracovní účet, v soukromé konzoli zvolte své přihlašovací jméno a dvakrát zadejte heslo o 12 až 128 znacích. Při psaní se nezobrazují žádné znaky. Vypněte sdílení obrazovky a záznam terminálu.
3. Na telefonu otevřete ověřovací aplikaci. Přidejte účet ROCKFIELD ručním zadáním právě zobrazeného klíče. Vyberte časový kód TOTP, SHA-1, šest číslic a interval 30 sekund. Klíč nepatří do adresy, poznámek v projektu ani do chatu. Zajistěte si bezpečný způsob obnovy ověřovače. Správa nemá samoobslužný reset.
4. Do konzole přepište aktuální šestimístný kód. Až po jeho přijetí se první vlastník uloží. Pokud potvrzení selže, odstraňte nedokončený záznam v ověřovací aplikaci a spusťte postup znovu.
5. Otevře se [správa průvodce](http://127.0.0.1:8787/admin/). Použijte své jméno, heslo a **další kód** z aplikace. Každý kód je jednorázový. Když se okno prohlížeče neotevře, po úspěšném startu použijte adresu z konzole.
6. Při dalším spuštění stačí stejný soubor. Nechte okno konzole otevřené po dobu práce. Na konci se odhlaste, zavřete kartu a ukončete server v konzoli pomocí Ctrl+C.

Pokud už máte účet vlastníka s konzolovými kódy, při spuštění můžete zadat jeho jméno a heslo a přidat ověřovač. Prázdné jméno zachová [dosavadní postup](bezpecnost.md). Spouštěč nepřidává další účty a nemění stávající hesla. Při hlášení o obsazeném portu 8787 nejdřív ověřte, co na něm běží. Spouštěč jinou službu nezastaví a nepředá jí přihlášení.

## Jiný port nebo spuštění bez otevření prohlížeče

Výchozí port je 8787. Pro oddělené místní spuštění na portu 8788 bez automatického otevření prohlížeče zadejte v novém okně PowerShellu v hlavní složce projektu následující příkazy. Příklad používá vlastní databázi, která při prvním spuštění začne prázdná.

```powershell
$env:RF_PORT = '8788'
$env:RF_DB_PATH = '.local/rockfield-8788.sqlite'
$env:RF_NO_BROWSER = '1'
.\Spustit-spravu.cmd
```

Po úspěšném spuštění použijte adresu z konzole. Hodnota `RF_NO_BROWSER=1` vypíná otevření prohlížeče. Přihlášení i případné prvotní nastavení zůstávají povinné. `RF_PORT` přijímá celá čísla 1024 až 65535 bez úvodních nul. Obsazený port spouštěč oznámí a skončí. Pro dvě nezávislé instance zvolte také dva různé soubory v `RF_DB_PATH`. Pouhá změna portu nemění výběr databáze. Nastavení příkladu platí jen v daném okně PowerShellu a jeho podřízených procesech.

## Kde zůstává práce

Běžná databáze je v souboru `.local/rockfield.sqlite` v hlavní složce. Proměnná `RF_DB_PATH` může před spuštěním určit jiný soubor. Relativní cesty se při dvojkliku vyhodnocují od hlavní složky projektu. Pro stávající databázi z jiné pracovní kopie použijte její úplnou cestu. Uchovávejte data a zálohy v chráněném umístění mimo veřejné soubory.

Nová databáze začíná prázdná. [Správa katalogu](admin-use.md) dovoluje připravit vlastní návrhy. Pro veřejné vydání zůstává nutná kontrola jiným oprávněným člověkem a platné [schválení původu a práv](server.md). Spouštěč nepřidává žádný obsah, obrázky ani schválení.
