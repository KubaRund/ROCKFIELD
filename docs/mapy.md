# Mapa a terén v testovací verzi 0.2.0

V připojené aplikaci je **Mapa ČR a terén** na kartě Mapa dostupná i s prázdným katalogem. U vydaných poloh otevřete **Vrstvy**. Souřadnice WGS 84 zadejte ručně nebo si je nechte vyplnit ze zařízení. Střed i přibližnou šířku zkontrolujte před potvrzením. Volba 3D přidá načtení skutečných výšek. Bez nich zbude 2D mapa. Průvodce polohy skal z mapy neodvozuje.

Volba **Načíst výřez ČÚZK** předá střed a rozsah nastavenému serveru. Ten vyžádá právě tento výřez od poskytovatele. Neposílá účet, deník ani identifikátory skal. Do paměti telefonu se dá výslovně uložit poslední výřez včetně středu. Je oddělený od balíčků skal a jejich limitu. V nabídce mapy jej lze znovu otevřít a smazat. Uložení má místní kapacitní limit. Tento snímek se neobnovuje automaticky. V terénu uvádíme čas stažení, nikoli datum měření.

## Původ a zpracování

© Český úřad zeměměřický a katastrální. [Otevřená data Zeměměřického úřadu](https://ags.cuzk.gov.cz/opendata/) pod [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Poskytovatel není partnerem projektu. Aplikace využívá jednotlivé výřezy [ZTM 10](https://ags.cuzk.gov.cz/arcgis1/rest/services/ZTM/ZTM10/MapServer) a [ZTM 50](https://ags.cuzk.gov.cz/arcgis1/rest/services/ZTM/ZTM50/MapServer) a volitelně [DMR 5G](https://ags.cuzk.gov.cz/arcgis2/rest/services/dmr5g/ImageServer).

ROCKFIELD žádá projekci EPSG 3857, zobrazuje rastr o straně 512 pixelů a volitelně jej promítne na trojúhelníky podle 33 × 33 vzorků modelu reliéfu. Vodorovné měřítko je místně upravené podle zeměpisné šířky. Změna náklonu nebo směru pohledu probíhá v zařízení. Jde o orientační tvar okolí. Nelze z něj odečítat průchodnost, sklon stěny, linii lezení ani aktuální omezení. Neúplný výškový rastr se nezobrazuje.

[Pravidla veřejných rastrových dlaždic OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) vylučují předzásobení pro offline použití. ROCKFIELD z této služby žádné dlaždice nečte. Neprovádí sběr ani přípravu map pro celý region.

## Kontrola

Běžné testy v tests/maps.test.mjs nepřistupují k poskytovateli. Samostatná kontrola jednoho výřezu vyžaduje nastavený prohlížeč podle [návodu](testovani.md), proměnnou RF_LIVE_MAP s hodnotou 1 a příkaz `node --test tests/live-map.mjs`. Spustí čerstvý lokální server a dočasný profil, ručně zadá veřejný výřez, zkontroluje změnu z 2D na 3D i návrat, uložení a odstranění výřezu bez spojení. Úspěch tohoto testu nezaručuje dostupnost externí služby v jiném čase nebo místě.
