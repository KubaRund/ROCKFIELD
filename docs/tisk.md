# Tisk průvodce · S11

Otevřete v průvodci konkrétní cestu a použijte **Tisk**. Tlačítko lze vybrat klávesou Tab a spustit Enterem. Průvodce před předáním listu tiskové službě potřebuje připojení. Běžný tisk z nabídky prohlížeče nebo klávesovou zkratkou nechává obsah aplikace prázdný.

List uvádí vydání, čas přípravy, oblast, sektor, skálu, cestu a přehled omezení na všech čtyřech úrovních. Uvádí obtížnost s původním znaménkem, stupnici, délku, jištění, výchozí místo, přístup, popis a sestup, pokud jsou k dispozici. Závěr obsahuje veřejné citace, revize, čas kontroly a konec platnosti. Chybějící údaje mají vlastní text. **Chybějící omezení neznamená povolení vstupu.** Před cestou ověřte aktuální stav znovu.

## Rozsah a ochrana

- Tisk používá samostatný textový list. Nezahrnuje obrázky, topo, mapy, souřadnicová pole, vlastní pole katalogu, ovládání, deník, poznámky, soukromé fotografie ani profil.
- Po každém výběru se přímo ze serveru vyžádá aktuální textové vydání bez obrazových dat. Požadavek je anonymní, bez použití mezipaměti a nezávislý na pravidelné synchronizaci. Získá celý text katalogu a kompaktní manifest pro kontrolu. Server při čtení ověří zveřejnění a registr schválení podle [D05](../data-quality/README.md).
- Kontrola porovná verzi vydání, manifest offline části, vazby na předky, obsah a revize všech čtyř položek. Pro každou musí platit oprávnění k online zobrazení i tisku, kontrola zdroje, ověření a neukončená platnost. Neověřená, sporná nebo dosud neúčinná časová pravidla tisk zablokují. Rozdíl mezi časem telefonu a okamžikem vytvoření odpovědi nesmí přesáhnout minutu.
- Při odvolání práv, změně vydání, chybě připojení či neúplném ověření se tisk nezahájí. Zkontrolujte připojení, hodiny zařízení a obnovte katalog. Opuštění detailu zruší probíhající přípravu.
- Připravený list zmizí po události ukončení tisku, při překreslení obrazovky nebo opuštění stránky, nejpozději po 30 sekundách nebo s koncem platnosti. Tento limit pokrývá také asynchronní předání na Androidu. Již předanou úlohu a uložený soubor spravuje uživatel a tisková služba. Prohlížeč může přidat vlastní záhlaví s adresou stránky.

## Ověření

V testovacím prostředí nastavte `RF_PLAYWRIGHT` na místní modul Playwright a `RF_CHROME` na spustitelný soubor Chromu. Spusťte `node --test tests/print.test.mjs`. Bez Playwrightu se sada přeskočí.

Test založí dočasnou izolovanou databázi, registr a syntetické položky. Projde zveřejněním přes dva oddělené účty. V samostatném Chromu ověří tiskové styly, ovládání klávesnicí, nadpisy, kontrast, velikost písma, vynechání soukromých údajů a obrázků i výstup do strukturovaného PDF A4 v paměti. Dále odebere schválení každé úrovni zvlášť, vyzkouší změnu podkladu, chybu spojení i odchod z detailu během kontroly. Volání systémového dialogu při testu nahrazuje čítač. Skutečná tisková služba Androidu, čtečka obrazovky a fyzická tiskárna vyžadují další ověření na zařízení.
