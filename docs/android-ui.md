# Android · vizuální a interakční přejímka

Větev `rockfield/android-ui` vychází z [rozhraní v1](api.md). Vstupem je stejný klient jako v Android WebView. Katalog po instalaci začíná prázdný. Bez ověřených podkladů zůstane plocha bez mapy, nákresu či fotografie. Zkušební vstupy jsou vyhrazeny automatickým testům mimo APK. Uživatel při přejímce zůstává bez účtu.

## Plán a očekávaný výsledek

1. **Mapa a spodní panel.** Otevřít aplikaci na šířce 390 dp. Bez dat se nesmí ukázat žádná značka ani náhradní terén. U ověřených poloh zkontrolovat stoh překrývajících se značek, čitelný stav přístupu a vstup do seznamu. Posun a změna měřítka před potvrzením nemění výběr. Tlačítka umožní ovládání bez gesta. Bez ověřeného výškového modelu zůstává 3D nedostupné.
2. **Skály a filtrování.** Bez diakritiky vyhledat položku. Porovnat původní zápis se znaménkem i bez něj. Vybrat dvojici, otevřít detail a vrátit se. Ověřit stejné podmínky, výřez a kontext. Bez polohy hledat v seznamu.
3. **Průvodcovský list.** Varování je před topem. Odlišit zdroj, kontrolu a stažení. Zastaralá, rozporná či nedostupná data zachovají omezení jako neověřená. Zkusit nepovolený snímek a nesouvisející linii, potom prohlížení ověřeného zákresu, výběr, krytí, zoom, zámek posunu a zavření.
4. **Bez signálu.** Otevřít Offline bez oprávnění k poloze. Odlišit chybějící či starou kopii od prázdného výsledku hledání. Automatika je vypnutá a o polohu při prvním spuštění nežádá.
5. **Soukromí a výjezd.** Otevřít deník, přidat lokální zápis, připravit výběr, vyzkoušet pořadí a úkoly. Soukromá poznámka se neobjeví v náhledu sdílení.
6. **Vzhled.** Porovnat s [mapou](../nahledy/od-mapy-k-ceste.png), [výjezdem](../nahledy/na-vyjezdu.png) a [režimy](../nahledy/rezimy-zobrazeni.png). Ověřit šířku 320 dp, běžnou velikost 390 × 844 dp, zvětšené písmo, přístupné názvy, fokus, barevné motivy a tisk bez ovládacích prvků.

## Hranice

Test v prohlížeči nezaručuje chování systémového tlačítka Zpět, TalkBacku, snímače polohy, tiskové služby ani dotyku v rukavicích. Pro ně je potřeba samostatná kontrola v Androidu. Systémová písma zastupují nedostupné řezy návrhové tabule.
