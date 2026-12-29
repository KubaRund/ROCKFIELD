# Android · vizuální a interakční přejímka

Větev `rockfield/android-ui` vychází z [rozhraní v1](api.md). Vstupem je stejný klient jako v Android WebView. Katalog po instalaci začíná prázdný. Bez ověřených podkladů zůstane plocha bez mapy, nákresu či fotografie. Zkušební vstupy jsou vyhrazeny automatickým testům mimo APK. Uživatel při přejímce zůstává bez účtu.

## Plán a očekávaný výsledek

1. **Mapa a spodní panel.** Otevřít aplikaci na šířce 390 dp. Bez dat se nesmí ukázat žádná značka ani náhradní terén. U ověřených poloh zkontrolovat stoh překrývajících se značek, čitelný stav přístupu a vstup do seznamu. Posun a změna měřítka před potvrzením nemění výběr. Tlačítka umožní ovládání bez gesta. Bez ověřeného výškového modelu zůstává 3D nedostupné.
2. **Skály a filtrování.** Bez diakritiky vyhledat položku. Porovnat původní zápis se znaménkem i bez něj. Vybrat dvojici, otevřít detail a vrátit se. Ověřit stejné podmínky, výřez a kontext. Bez polohy hledat v seznamu.
3. **Průvodcovský list.** Varování je před topem. Odlišit zdroj, kontrolu a stažení. Zastaralá, rozporná či nedostupná data zachovají omezení jako neověřená. Zkusit nepovolený snímek a nesouvisející linii, potom prohlížení ověřeného zákresu, výběr, krytí, zoom, zámek posunu a zavření.
4. **Bez signálu.** Otevřít Offline bez oprávnění k poloze. Odlišit chybějící či starou kopii od prázdného výsledku hledání. Automatika je vypnutá a o polohu při prvním spuštění nežádá.
5. **Soukromí a výjezd.** Otevřít deník, přidat lokální zápis, připravit výběr, vyzkoušet pořadí a úkoly. Soukromá poznámka se neobjeví v náhledu sdílení.
6. **Vzhled.** Porovnat s [mapou](../nahledy/od-mapy-k-ceste.png), [výjezdem](../nahledy/na-vyjezdu.png) a [režimy](../nahledy/rezimy-zobrazeni.png). Ověřit šířku 320 dp, běžnou velikost 390 × 844 dp, zvětšené písmo, přístupné názvy, fokus, barevné motivy a tisk bez ovládacích prvků.

## Opakování kontroly

1. Připravte prostředí podle [místní zkoušky](testovani.md). Příkaz `node tests/acceptance.mjs` zahrnuje i testy mobilního vstupu. Vyžadují proměnné `RF_PLAYWRIGHT` a `RF_CHROME`. První cesta přes prohlížeč používá čistou dočasnou databázi, druhá dodává interní data jen přes izolovanou testovací odpověď. Kontrola topa pracuje odděleně od distribuce.
2. S proměnnou `ROCKFIELD_SHOTS=1` uloží test prázdného katalogu snímky z Chromu do `.local/screens/`. Vznikají před pořízením osobních zápisů. Obě šířky se kontrolují i na vodorovné přetečení.
3. Do samostatného čistého emulátoru Androidu s rozměry 390 × 844 dp nainstalujte lokálně podepsané testovací APK. V PowerShellu 7 spusťte `./tests/android-ui.ps1 -Serial emulator-5554` s identifikátorem konkrétního emulátoru. Při nestandardní konfiguraci použijte i `-Port` a `-Adb`. Kontrola spustí skutečnou aktivitu, přečte přístupné ovládací prvky, otevře deník, nový zápis, plán a Offline. Systémovým tlačítkem Zpět zavře formulář bez uložení a následně se vrátí na mapu. Předpokládá telefon bez nastaveného serveru.

## Hranice

Android chrání obsah okna proti snímání. Snímky z Chromu proto zachycují rozhraní bez systémových lišt telefonu. TalkBack, snímač polohy, tisková služba a dotyk v rukavicích vyžadují další kontrolu na telefonu. Systémová písma zastupují nedostupné řezy návrhové tabule. Od sestavení 0.2.0 jsou fotografie a topo podmíněny [nezávislým schválením](server.md). [Mapa a 3D terén](mapy.md) se načítají na žádost i bez katalogu.
