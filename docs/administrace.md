# ROCKFIELD · Správa průvodce

**D13 / Stage Zero · STATICKÝ NÁVRH / DEMO**  
Doplněk k [finálnímu návrhu ROCKFIELD](navrh.md). Všechny názvy lokalit, údaje, zdroje, doklady, případy a stavy v této studii jsou smyšlené. Kresby jsou vlastní schémata bez navigační hodnoty. Tlačítka nic neprovádějí. Nevznikla aplikace, databáze ani skutečné účty.

[Otevřít celou návrhovou tabuli](../nahledy/administrace.png) · 3 240 × 3 500 px

| Samostatná obrazovka | Co na ní správce řeší |
|---|---|
| 01 Přehled oblasti | Které změny potřebují zásah dnes a co chybí v katalogu |
| 02 Strom a detail | Doplnění délky jedné cesty bez zásahu do jištění nebo stupně |
| 03 Omezení a telefon | Rozpor v datech ukončení zákazu a varování ve starší kopii |
| 04 Moderace | Oddělení pozorování z terénu od zveřejněného údaje |
| 05 Editor topa | Nová linie vedle ověřené, vazba na cestu a práva k podkladu |
| 06 Import | Výběr dvou návrhů ze šesti řádků vlastní databáze |

**Princip správy.** Oprávněný správce obslouží z formulářů celý veřejný katalog, jeho vzhled v průvodci, zdroje, číselníky, kontroly a vydávání balíčků. Každá změna má svůj rozsah, autora, podklad a cestu zpět. Uživatel zůstává jediným běžným správcem svého soukromého obsahu. Níže popsané pravomoci, stavy a kontrolní kroky jsou návrhem k rozhodnutí před vývojem.

## 1. Pracovní plocha a orientace

Horní volič omezuje práci na přidělenou oblast. Hledání podle ID, názvu bez diakritiky, aliasu a zdroje vrací jen dostupné výsledky. Po návratu z detailu se obnoví výběr, filtry, rozbalení stromu a pozice. Při změně oblasti s rozpracovaným formulářem nabídnout uložení návrhu, zahození s potvrzením nebo návrat.

**Přehled** má tři vstupy do front. Hlášení, rozpory a návrhy se mohou vztahovat ke stejné cestě, proto se počty nesčítají. Řadit podle dopadu a termínu. Nejvýše dát nejasná omezení, podněty k jištění a končící oprávnění. Přepínače ukážou vlastní úkoly, nepřiřazené případy a čekání na zdroj. Úkol má odpovědnou roli, termín, prioritu, stav a odkaz na dotčené pole. Po termínu vznikne upozornění přidělenému správci.

**Pokrytí** uvádí počet různých aktivních cest splňujících podmínku z celkového počtu vydaných cest ve výběru. Na tabuli má z 42 cest 38 doložený původ stupně, 26 alespoň jednu publikovatelnou ověřenou linii a 18 dostupný text v aktuálním povoleném balíčku. Podrobnosti rozliší polohu, přístup, pravidla, fotografie, mapu a důvody mezer. Kliknutí otevře chybějící položky. Nula v základu znamená „Žádné vydané cesty“. Pokrytí nevypovídá o přístupnosti lokality.

## 2. Katalog bez zásahu do kódu

**Ručně přidat** → zvolit druh položky a rodiče → zadat název a původ → projít možné shody → doplnit údaje a zdroje → uložit neveřejný návrh → zkontrolovat změny včetně náhledu telefonu → předat k posouzení. Chybí-li rodič, lze jej založit ve stejném návrhu. Potomka vydat až s platným rodičem. Každá položka má stabilní interní ID nezávislé na názvu a pořadí.

| Úroveň | Editovatelné údaje a vazby |
|---|---|
| Oblast | Název, alternativní názvy, popis, vymezení, sektory, obecné informace, zdroje, odpovědnost a pořadí |
| Sektor | Nadřazená oblast, nástupy, přístupové úseky, terén, orientace, seznam skal, vlastní pravidla a výjimky |
| Skála | Sektor, hornina, výška a šířka s jednotkou, orientace stěny, sklon, povrch a svah u paty, sestup, body, fotky, topo a pořadí cest |
| Cesta | Skála, jméno, původní zápis obtížnosti, stupnice, délka v m, případné délky úseků, orientace, typ lezení, způsob a počet jištění, popis, nástup, sestup, zdroje a vazby na linie |

**Formulář.** U každého věcného pole je dostupná volba „Bez údaje“, zdroj, stav ověření, historie a důvod opravy. Rozlišit neznámou hodnotu, doložené „žádné“, „nevztahuje se“ a spor více tvrzení. Prázdné jištění nikdy neznamená nulový počet bodů. Záporné délky a neslučitelné jednotky blokovat. Délku cesty nedopočítávat z výšky skály. Rozporná tvrzení zachovat vedle sebe. Bez názvu, příslušnosti, původu a práv k zamýšlenému použití nelze položku vydat.

**Obtížnost.** Zachovat přesný text včetně znamének a samostatné ID původní stupnice u konkrétní cesty. Chybějící stupnici nedoplní sousední cesta. Přesná volba porovnává zápis v dané stupnici. Rozsah vyžaduje ověřené pořadí stupňů uvnitř jedné stupnice. Nekonvertovat, nezaokrouhlovat. Neznámé stupně mají samostatný filtr.

**Body a přístup.** V záložce Skála → Upravit skálu a body vybrat typ (skála, parkování, rozcestí, nástup, sestup), vlastníka vazby a způsob zadání. Zadat šířku a délku WGS 84 ručně nebo posunout bod na povoleném podkladu. Ukázat předchozí polohu, přesnost, metodu, datum měření, zdroj, práva a viditelnost přesná / přibližná / skrytá. Zkontrolovat obě souřadnice společně, rozsahy ±90° a ±180°, záměnu os, vzdálenost od oblasti a možné duplicity. Odchylku vyžadující ověření označit, nic tiše nepřesouvat. Bez polohy nezakládat značku. Zástupné schéma na 02 pouze ukazuje ovládání.

Přístup se skládá ze seřazených úseků s počátkem, koncem, popisem, druhem terénu, převýšením, dobou, sezónností, dotčenými pravidly a zdroji. U citlivého bodu se stejná míra skrytí promítá do mapy, hledání, textu, metadat, tisku, sdílení i balíčků. Soukromý bod návratu se zde nenabízí.

**Přesun, pořadí a viditelnost.** Přetáhnout nebo použít Nahoru / Dolů / Přesunout pod. Zabránit cyklu, neplatnému typu rodiče a přesunu mimo oprávnění. Před potvrzením vypsat potomky, rozdíl omezení, vazby na topo, kolekce a balíčky. Přesun mezi oblastmi vyžaduje oprávnění a kontrolu na obou stranách. Přejmenování zachová ID a může přidat alias. Sloučení shod vyžaduje výběr cíle, porovnání po polích a zachování odkazů na původní ID.

- **Skrýt** vyřadí položku z veřejných výstupů, včetně přímých odkazů. U rodiče výslovně ukázat dopad na potomky. Zbylé dotčené položky nesmějí přijít o platné varování.
- **Archivovat** přesune po zadání důvodu položku i vybrané závislosti do neveřejného archivu. Neumožnit osiřelé veřejné potomky. Soukromý deník si ponechá vlastní zápis a odkaz může hlásit nedostupný cíl.
- **Obnovit** vytvoří návrh se znovu prověřenými právy, názvem, rodičem a omezeními. Běžné rozhraní nenabízí okamžité trvalé smazání katalogu. Odstranění nepovolených materiálů a výmaz soukromých dat mají samostatný postup.

### Číselníky, filtry a kolekce

Pod Číselníky jsou záložky **Hodnoty, Stupnice, Filtry, Kolekce, Texty**. Globální nastavení spravuje vlastník, pověřený správce lokální výběr. Upravit lze název, vysvětlení, alternativní text, ikonu ze sady, pořadí, viditelnost, platnost a vazbu na typ položky. U stupnice také původ a doložené řazení. Přidat lze vlastní pole z připravených typů text, číslo s jednotkou, datum, volba, více voleb nebo odkaz na zdroj. Uvést, kde se pole smí zobrazit a filtrovat. Změna typu vyžaduje náhled převodu a vyřešení ztrát.

Filtr má popisek, pole, povolený způsob porovnání, pořadí a výchozí stav. Více hodnot stejného filtru platí jako „nebo“, různé filtry společně jako „a“. Kolekce může být ručně řazená nebo sestavená uloženými podmínkami. Před vydáním ukázat členy, změnu počtu, prázdný výsledek a mobilní náhled. Skryté či nepovolené položky vždy odfiltrovat. Používanou hodnotu vyřadit až po kontrole odkazů, nabídnout nástupce a zachovat původní historii. Redakční výběr nezasahuje do osobních sbírek a předvoleb. Texty upraví úvody, popisky a nápovědu. Povinné varování nelze vypnout nastavením vzhledu.


## 3. Omezení, zdroje a aktuálnost

Pravidlo má ID, cílové objekty a úseky, dotčenou činnost (přístup, lezení, sestup či jinou), věcný obsah, výjimky, čas, podklady, kontrolora a odpovědnou osobu pro další ověření. Rozlišit zákaz, podmínku, upozornění a doložené zrušení konkrétního pravidla. Vybrat **jen tento objekt**, **vyjmenované položky** nebo **výslovně doložené celé území**. Náhled vypíše zasažené i vynechané položky a důvod. Výjimka musí mít vlastní doklad.

Oblast, sektor, skálu, cestu a přístupový úsek ukázat v detailu samostatně. Pravidlo oblasti může být důležité pro návštěvníka bez potvrzení jeho přesného dopadu na cestu. V tom případě uvést obecné upozornění a u cesty „Neověřeno“. Užší pravidlo ani novější záznam samočinně neruší širší. Pokud platí více slučitelných podmínek, ukázat všechny.

| Časový údaj | Význam a kontrola |
|---|---|
| Platí od / do | Dočasné pravidlo má doložené meze. Datum „do včetně“ končí začátkem dalšího místního dne. U přesného času se ukládá výslovná hranice a pásmo. Konec před začátkem je chyba. |
| Trvalé / dočasné / nejasné | Trvalé vyžaduje doloženou dobu bez konce a další kontrolu. Neznámý konec zůstává nejasný. Sezónní opakování musí být doslovně podloženo, s náhledem konkrétních intervalů. |
| Změna zdroje | Datum uvedené vydavatelem. Chybí-li, uvést „Bez údaje“. |
| Kontrola zdroje | Kdy, kdo, kterou verzi a pro jaké pole ověřil, s jakým výsledkem. Nedostupnost evidovat jako neúspěšný pokus. |
| Další kontrola | Nejzazší termín opětovného posouzení. Nové otevření stránky ani stažení kopie ho neposune. |
| Vydání / stažení / expirace | Čas zveřejnění verze v katalogu, pořízení lokální kopie a mez její aktuálnosti jsou různé události. |

**Karta zdroje** nese interní ID, druh, název, vydavatele nebo původ, odkaz či identifikaci interního dokladu, verzi, odkaz na konkrétní místo v podkladu, dotčená pole, časové údaje a licenci. Originál uchovat jen při doloženém oprávnění. Veřejnost uvidí povolenou citaci, odkaz a údaje o aktuálnosti. Interní doklady a poznámky zůstanou v omezeném prostoru. K novému tvrzení se přidá nová verze podkladu.

| Situace | Zobrazení a další krok |
|---|---|
| Ověřená shoda rozsahu i času | Uvést konkrétní omezení, podmínky, termín a zdroj. Budoucí pravidlo označit „Od …“. |
| Rozpor, výpadek, nejasný rozsah, prošlá kontrola nebo chybějící podklad | Ihned označit dotčený stav „Neověřeno“, zachovat doložená varování, ukázat rozpor a založit kontrolu. Zastavit vydání sporné hodnoty a dotčenou distribuci. |
| Konec intervalu nebo doložené odvolání | Uzavřít historii daného pravidla, prověřit ostatní podmínky a nástupnický zdroj. Samotné uplynutí času neznamená otevřeno. |
| Žádné evidované pravidlo | „Omezení neověřena“ s možností ověřit u zdroje. Nikdy z toho neodvozovat bezpečnost ani průchodnost. |

**Příklad 03.** Z–08 uvádí 31. prosince, Z–12 uvádí 15. ledna. Správce vidí oba konce a může vyžádat ověření. V detailu před obrázkem zůstává „Přístup neověřen“ a informace o doloženém zákazu na nástupu. Zpráva se vztahuje k přístupu. Zákaz lezení by vyžadoval vlastní podklad. Náhled telefonu simuluje již známý rozpor ve starší kopii. Odpojený telefon se o novém rozporu nedozví před spojením.

## 4. Od návrhu k vydání

Každá úprava vytváří změnový záznam s ID objektu a pole, původní verzí, dvojicí před / po, zdroji, platností, právy pro jednotlivé výstupy, odůvodněním a autorem. Zvlášť se ukládá **stav práce** (návrh, v kontrole, vráceno, schváleno, vydáno, staženo), **ověření údaje** a **viditelnost**. Uložení formuláře ani schválení samo o sobě nepublikuje.

1. **Autor** uloží návrh. Porovnání oddělí přidané, změněné, odebrané a nezměněné hodnoty. Explicitní „Vymazat hodnotu“ vyžaduje důvod.
2. **Jiný pověřený kontrolor** u každého pole vidí předchozí hodnotu, zdroj, práva, dopad na další objekty a výsledný veřejný náhled. Může schválit, vrátit s důvodem, vyžádat ověření nebo zamítnout. Úprava schváleného pole nebo jeho zdroje ruší příslušný souhlas. Autor se neschvaluje sám ani při kombinaci rolí.
3. **Vydavatel v daném rozsahu** výslovně vybere schválená pole. Společně se vydávají souřadnicový pár, stupeň se stupnicí, pravidlo s rozsahem a časy, obraz s potřebnými právy a linie s přesnou verzí podkladu. Neúplný celek zůstane stranou. Zobrazit dotčené mapy, seznamy, balíčky a počet položek k opětovné kontrole.
4. **Těsně před vydáním** znovu prověřit oprávnění, aktuální verzi, licenci, zdroj, termíny a případné skrytí. Při souběhu otevřít „Výchozí / nyní vydané / můj návrh“. Změněné pole nelze přepsat posledním uložením. Vyřešený rozdíl znovu projde kontrolou.
5. **Vydat výběr** jako konzistentní verzi, zapsat výsledek, obnovit veřejné výstupy a označit dotčené balíčky. Pokud vydání selže, ponechat poslední přípustnou verzi a nabídnout opakování. Při ztrátě práv či důvěry má přednost skrytí nebo varování.

**Příklad 02.** C–04 může přejít z „Bez údaje“ na 18 m podle Z–17. Neznámé jištění zůstane beze změny. Spor o přístup dál viditelně trvá. Žádné společné tlačítko nesmí současně schválit novou délku, otevřenost a neověřenou linii.

**Historie a obnova.** Filtry podle času, oblasti, položky, pole, případu, dávky a jednající role. V každém záznamu interní identifikátor jednajícího, čas, rozsah, důvod, verze před / po, rozhodnutí, zdroje, použitá práva a výsledek. Zaznamenat i změny rolí, stažení, výjimečný přístup, export a neúspěšný pokus o privilegovanou operaci. Historii nelze běžně upravit ani vymazat. Neukládat do ní hesla, tajné údaje, přílohy ani soukromé zápisy.

„Obnovit z verze“ nabídne pole či celé vydání, ukáže pozdější zásahy a vytvoří nový opravný návrh. U dávky seskupí jen její změny, ochrání pozdější ruční opravy a vypíše konflikty. Opakovaně prověří současná omezení a práva. Zaniklou licenci ani odvolané varování nelze oživit obnovením staré kopie. Při naléhavém problému může pověřený správce okamžitě pozastavit konkrétní výstup s důvodem a následnou kontrolou. Obnovení dostupnosti vyžaduje nové schválení.

## 5. Moderace oprav a hlášení

**F34 / F45.** Hlášení o situaci v terénu a návrh opravy pole mají vlastní fronty, společný detail případu a oddělené výsledky. U opravy se vybere objekt, pole, dnes zobrazená hodnota a navržená změna. U pozorování místo v katalogu a druh problému. U obou vyžádat důvod, zdroj či označení vlastního pozorování, čas pozorování nebo „Bez údaje“ a náhled před odesláním. Čas vložení se eviduje zvlášť. Uživatel výslovně vybere přílohu a účel použití. Žádné automatické přiložení deníku, polohy nebo alba.

**Nové → převzato → čeká na podklady / předáno správci → vyřešeno.** Nabídnout přidělení, spojení souvisejících případů bez ztráty původu, vrácení k doplnění, zamítnutí s důvodem a znovuotevření. Výsledek pro oznamovatele oddělit od interních poznámek. Rozlišit „Přijato k ověření“ a „Oprava vydána“. Zakrýt nepotřebné identifikátory. Podezřelou přílohu izolovat, nepodložené tvrzení nevkládat do veřejného textu.

**H–24 na 04.** Zpráva o pohybu bodu dostane vysokou prioritu. Moderátor převezme případ, prověří rozsah, zdroj a duplicitu, zaznamená důvod a předá přidělenému správci oblasti pro tuto skálu. Správce může samostatně pozastavit zavádějící údaj a vyžádat odbornou kontrolu. Počet bodů nevyjadřuje jejich stav. Zpráva sama nezmění počet, nevytvoří oficiální zákaz ani veřejné ujištění. Případná oprava vznikne jako propojený návrh podle oddílu 4.


## 6. Fotografie, topo a oprávnění

1. **Založit podklad** z vlastní tvorby nebo doloženého povolení. Uložit ID, původ, autora a držitele práv, požadované označení, doklad a jeho verzi, časový a územní rozsah, účel, datum pořízení, popis, alternativní text a vazbu na skálu. Historie zachová jednotlivé verze a změny souhlasu v dovoleném rozsahu.
2. **Posoudit jednotlivá použití.** Odděleně evidovat příjem a uložení, úpravu, výřez a zákres, online zobrazení, offline kopii, tisk, sdílení a export. Každé má stav povoleno / nepovoleno / nedoloženo a případné podmínky. Nedoložené použití je zablokované. Totéž platí pro data, mapové a výškové podklady. Odkaz na zdroj sám o sobě nedokládá práva.
3. **Připravit veřejnou kopii.** Ověřit typ a bezpečnost souboru, vyřadit nepotřebná metadata včetně polohy, prověřit rozpoznatelné osoby a citlivá místa. Originál nepoužívat jako automatickou veřejnou přílohu. Nastavit pořadí galerie, titulní snímek a případné skrytí. Bez povoleného obrazu zůstává textový detail.
4. **Nakreslit linii.** Vybrat přesnou verzi podkladu a ID cesty na této skále. Přidat, přesunout, vložit nebo odebrat bod, vrátit krok, uzamknout posun, měnit přiblížení a krytí. Souřadnice bodů vztáhnout k ploše původního obrazu, nezávisle na zvětšení. Číslo, vzor a textová legenda propojí zákres s řádkem. K dispozici je i seznam bodů s klávesnicovým posunem a řazením.
5. **Ověřit zvlášť.** Kontrolor porovná zdroj linie, identitu cesty, průběh, začátek a konec, překrytí a mobilní náhled. Uloží výsledek, doklad a čas. Bez potvrzené vazby se nezobrazí ani domnělá část linie. Na 05 je čára č. 2 pouze v editoru. Výměna, ořez či otočení obrazu vyžadují novou kontrolu všech dotčených linií. Žádné automatické přenesení.
6. **Při odvolání práv** okamžitě zastavit dotčené použití včetně odvozených kopií, dohledat vydání a balíčky, vyřadit materiál, zaznamenat důvod a vyžádat náhradu. Je-li nutné odstranit soubor, samotná archivace nestačí. Historie smí podržet jen přípustné údaje o zásahu.

## 7. Vlastní databáze a bezpečný hromadný import

**Zdrojové sady** mají vlastníka, původ, rozsah položek, povolené operace, doklad, dobu platnosti, verze a odpovědnou roli. Ruční záznam i import procházejí stejnými kontrolami. Chybí-li právo data vůbec přijmout a zpracovat, zastavit postup před nahráním. Bez automatického stahování z cizích katalogů, načítání vložených odkazů či dalšího šíření.

| Krok v průvodci | Co musí být vidět a co brání pokračování |
|---|---|
| 1 · Soubor a práva | Vybrat povolenou sadu, oblast, doklad a lokální soubor. Pro první verzi navržen CSV v UTF‑8. Ověřit skutečný typ, velikost, počty řádků a polí. Neprovádět vzorce, příkazy ani aktivní obsah. Oddělit dočasné podklady od katalogu. Nepřijímat osobní sloupce nebo soukromé záznamy. |
| 2 · Přiřazení polí | Vybrat oddělovač, záhlaví, jazyk čísel, jednotky, stupnice, rodiče, zdroje a význam sloupců. Neznámé sloupce nezahrnout. Prázdná buňka ponechá stávající hodnotu. Neznámou hodnotu a výslovné odstranění rozlišit. |
| 3 · Porovnání | Vedle sebe ukázat ID, pole, nyní vydáno, dodáno, zdroj, práva, chybu a přijaté rozhodnutí. Výchozí výběr je prázdný. Filtrovat nové, změny, možné duplicity, rozpory, chyby a shody. Souhrn ukáže řádky i počet polí k zápisu. |
| 4 · Kontrola návrhů | Po výslovném potvrzení vytvořit pouze vybrané platné návrhy. Znovu ověřit role, verze, práva a závislosti. Žádná přímá publikace. Protokol rozliší přijaté, vynechané a blokované řádky, čísla polí, důvod a další krok. |

**Párování.** Přednost má interní ID ověřené v dané oblasti nebo evidovaná dvojice zdrojová sada + ID záznamu. Podobný název bez diakritiky, alias, shodný rodič nebo blízkost bodů jsou jen vodítka. Porovnat také duplicity uvnitř souboru a archivu. Ručně zvolit existující položku, potvrdit samostatnou s důvodem nebo vynechat. Rozpor mezi ID, rodičem a polohou pozastaví řádek. Chybějící řádek v souboru nic nemaže.

**Příklad 06.** Ze šesti řádků už správce vybral 01 a 02. Vzniknou dva návrhy. U 01 jde pouze o šířku stěny. Řádek 03 čeká na rozlišení jmen, 04 nemá licenci k uvedené fotografii (soubor fotografie se nenačte), 05 má chybnou polohu a 06 souhlasí. Opakování stejné dávky po výpadku nabídne pokračování bez zdvojení. Při změně katalogu od náhledu vyžádat nové porovnání. Zrušení před potvrzením nezanechá změnu katalogu. Dočasné soubory odstranit po zrušení či uplynutí určené lhůty.

**Export katalogu** má vlastní oprávnění. Předem ukázat rozsah, účel, počet řádků, vynechaná pole a povinné označení autorů. Vydat pouze povolené verze a formáty bez interních dokladů, citlivých bodů a osobních dat. U tabulkových výstupů ošetřit hodnoty interpretovatelné jako vzorce. Zaznamenat rozsah exportu.

## 8. Offline balíčky a vypršení platnosti

**Správce** vybere území, verzi katalogu a samostatné vrstvy seznam, pravidla, mapa, fotografie a topo. Náhled ukáže velikost, pokrytí, nejbližší termín kontroly, konec práv, vynechané soubory a důvody. Každá součást má ID, verzi, rozsah, údaj o aktuálnosti a podmínky užití. Nepovolená mapa nebrání přípustnému textovému seznamu. Chybějící varování nesmí vést k dojmu volného přístupu.

1. **Sestavit a prověřit** jen z vydaných položek. Ověřit vazby, zobrazení zdrojů, čitelnost bez sítě a úplnost souborů. Schválit konkrétní verzi pro nabídku ke stažení.
2. **Nastavit samostatné meze.** Aktuálnost pravidla končí nejpozději při nejbližší důležité změně intervalu, termínu kontroly nebo konci povoleného stáří kopie. Právo zobrazit přílohu má vlastní konec. U časově omezených práv, jejichž podmínky nelze bez spojení dodržet, offline kopii nenabízet.
3. **Bez sítě** zobrazit poslední známou verzi, čas stažení, kontroly a expiraci. Po expiraci, při nejasném čase zařízení či neúplném podkladu přepnout na „Neověřeno“, ponechat přípustná doložená varování a nabídnout ověření po připojení. Nepovolenou přílohu skrýt. Neprodloužit platnost pouhým otevřením.
4. **Při změně** pozastavit dotčenou verzi, evidovat důvod, připravit opravu a označit nahrazené součásti. Při dalším spojení nejdřív načíst informace o stažení a změnách práv, následně aktualizaci podle uživatelovy volby sítě. Okamžité odvolání na odpojeném zařízení nelze slíbit.
5. **Při výpadku** navázat na povolené síti. Starou přípustnou kopii vyměnit teprve po kontrole nové. Vadnou vrátit k opravě. Odebrání balíčku se nikdy nedotkne deníku ani osobního alba.

Administrace vidí vydání, stav sestavení a pokrytí katalogu. Nevidí historii pohybu, soukromý výběr cest ani osobní obsah zařízení. Volba automatického okolí zůstává v telefonu ve výchozím stavu vypnutá.


## 9. Role, přihlášení a hranice přístupu

V **Role a přístup** vidí správce vlastní rozsah a dobu oprávnění. Vlastník navíc může pozvat pracovníka, vybrat roli, oblast, konkrétní činnosti a platnost, zkontrolovat výsledná oprávnění, pozastavit nebo odvolat přístup. Rozšíření vyžaduje důvod, nové ověření a audit. Zobrazit dopad revokace na otevřené úkoly a nabídnout jejich předání. Pracovník nemůže sám zvýšit svá práva.

| Role | Povolený rozsah | Hranice |
|---|---|---|
| Vlastník / superadmin | Role, globální číselníky, provozní volby, přehled práv, audit a pověření vydavatelů. Může pracovat s katalogem v určeném rozsahu. | Žádná výjimka z kontroly vlastního návrhu, podmínek licence nebo soukromí. |
| Správce oblasti | Přidělený strom a zdroje, místní nastavení, kontrola cizích změn, pozastavení rizikového výstupu. Moderace, import, schvalování práv, vydání nebo export jen při výslovném přidělení dané činnosti. | Bez globálních rolí a zásahů mimo svěřená místa. Na maketách má přidělenu také moderaci a přípravu importu. |
| Editor | Tvoří a opravuje svěřené položky, kreslí návrhy linií, přikládá podklady a předává ke kontrole. | Bez vydání, potvrzení vlastních práv, přidělování rolí nebo hromadného exportu. |
| Omezený moderátor | Vidí přidělenou frontu, nutnou část hlášení a veřejnou hodnotu. Třídí, žádá doplnění, zamítá s důvodem nebo předává případ. | Bez přímých úprav katalogu, procházení identity oznamovatelů a exportu fronty. |
| Běžný uživatel | Veřejný průvodce, odeslání hlášení a správa vlastního obsahu. | Bez vstupu do administrace. Čtení průvodce a místní deník fungují v návrhu i bez účtu. |

**Samostatný vstup pro správu.** Privilegované přihlášení vyžaduje druhý faktor (2FA) a oddělenou relaci. Po nečinnosti relaci ukončit, při odebrání role ji zneplatnit. Opakované ověření pro citlivé změny rolí, vývozy a obnovu přístupu. Žádné přihlášení za jiného uživatele, čtení hesel ani zobrazení tajných přihlašovacích údajů. Náhled průvodce používá publikovatelná pole bez převzetí cizí identity.

**Kontrola na serveru** při každém čtení, zápisu, hledání, stažení přílohy, obnovení verze i spuštění či dokončení dávky. Posuzuje činnost, oblast, objekt, pole, aktuální pověření, účel a konkrétní výstup. Bez výslovného oprávnění přístup odepřít. Stejné omezení platí pro počty, našeptávač, historii, přímé odkazy a soubory. Skrytí tlačítka slouží orientaci.

### Soukromá data jsou mimo katalog

- **Oddělené prostory.** Veřejný katalog, neveřejné doklady a pracovní návrhy, moderační fronta a soukromé záznamy mají samostatná úložiště či přístupové hranice. Do veřejného GitHubu nepatří uživatelská data, provozní exporty, skutečné účty, doklady, přílohy, zálohy ani přístupové údaje. Veřejná dokumentace může používat samostatně prověřené syntetické ukázky.
- **Deník a osobní fotky** nejsou položky administrace. Standardní role včetně vlastníka nemají prohlížeč deníků ani alb. Pro řešení konkrétní žádosti má přednost příloha, kterou uživatel sám vybere a odešle. Případná nezbytná výjimka vyžaduje konkrétní oprávněný účel, samostatné doložené povolení, přesný rozsah, schválení, časový limit a audit. Bez těchto podmínek přístup odmítnout. Přijetí přílohy k hlášení nezakládá právo publikovat ji.
- **Účet a přenos.** Přihlášení samo nespouští synchronizaci. Uživatel vybírá obsah, cíl, zapnutí a vypnutí přenosu. Náhled exportu oddělí zápisy a vlastní média od chráněných příloh průvodce. Nabídnout přenositelná strukturovaná data a vlastní soubory. Při obnově zobrazit duplicity, při konfliktu ponechat obě verze k rozhodnutí.
- **Výmaz ovládá uživatel.** Samostatně zvolí místní data, synchronizované kopie, jednotlivé přílohy nebo celý účet. Před potvrzením ukázat dopad, možnost exportu a lhůty záloh. Pro vzdálený výmaz znovu ověřit identitu, zastavit přenos, zneplatnit odkazy, potvrdit přijetí a následně výsledek. Zabránit návratu smazaných dat ze starší zálohy či zařízení při příští synchronizaci. Odpojené kopie a dříve stažené vlastní exporty popsat zvlášť. Archivace katalogu nenahrazuje výmaz osobních údajů.

## 10. Vizuální a responzivní pravidla

Samostatné PNG zachycují pracovní plochu **1 500 × 960** v dvojnásobném rozlišení. Náhled v 03 je zkrácený výřez veřejného detailu pro kontrolu hierarchie sdělení. Vlastní mobilní aplikace se řídí rozměry a navigací finálního návrhu.

- **Lesní světlo** používá pozadí `#F8F8F1`, inkoust `#163A32`, primární zelenou `#14604A` a okrová varování. **Skalní tisk** určuje tabulky, zarovnání stupňů a výrazná čísla. Georgia pro nadpisy, Segoe UI pro ovládání, Consolas pro ID. Stav má text a symbol nebo vzor. Červená je vyhrazena riziku, blokaci a závažným akcím.
- **Od 1 280 px** jsou strom, formulář a kontext vedle sebe. **Od 900 do 1 279 px** se navigace sbalí, kontext se otevře v panelu. **Pod 900 px** jeden sloupec, cesta zpět do stromu, dvojice před / po pod sebou, odpovědná akce u spodního okraje. Dávka se mění na karty s jednotlivými poli. Při úzkém výřezu topa nabídnout celou plochu a seznam bodů. Stejná oprávnění a kontroly na všech šířkách.
- Pořadí klávesnice odpovídá čtení. Viditelný fokus, pojmenovaná tlačítka, alternativa k přetažení, zvětšení textu, mobilní cíle alespoň 44 × 44 a souhrn chyb s odkazy k polím. Dlouhé názvy a znaménka se nezkracují na úkor významu. Při výpadku uložit rozpracované změny jen v povoleném pracovním prostoru, ukázat skutečný stav uložení a před opakováním ověřit verzi. Bez spojení nevydávat.

## 11. Co ověřit při budoucí přejímce

| Zkouška s DEMO daty | Očekávaný výsledek |
|---|---|
| Přidat cestu bez jištění, polohy a fotky | Cesta může po kontrole do seznamu, neznámé položky zůstanou „Bez údaje“, nevznikne značka ani náhradní linie. |
| Vydat délku při souběžné úpravě téhož pole | Zobrazí se tři verze, nic se tiše nepřepíše. |
| Změnit skálu u cesty s pravidlem a linií | Předem se ukáže dopad, původní linie se bez nového ověření nepřenese. |
| Nechat vypršet omezení bez sítě | Zůstane zdroj, stáří a varování „Neověřeno“. Žádný stav „Otevřeno“. |
| Odvolat offline právo a obnovit starou verzi | Další stažení se zablokuje. Obnova nevrátí zaniklé právo. |
| Dvakrát vložit dávku I–09 | Nejvýše dva vybrané návrhy, bez dvojího založení a bez automatického vydání. |
| Pokusit se jako moderátor změnit jištění nebo číst cizí případ přes přímý odkaz | Server odmítne nepovolený zásah i čtení mimo rozsah. |
| Vymazat vlastní synchronizovaný deník a připojit staré zařízení | Smazané položky se neobnoví, katalog a cizí obsah zůstanou nedotčené. |

Jde o scénáře pro budoucí vývoj. V této fázi lze posoudit pouze statické rozvržení a popsané chování.

## 12. Rozhodnutí před vývojem

1. **Kdo smí vydávat a zastupovat kontrolora?** Určit odpovědnost za každou oblast, minimální obsazení nezávislé kontroly, ověřování linií, licencí a postup při naléhavém hlášení mimo službu.
2. **Které sady lze použít a kde?** Potvrdit původ vlastní databáze, přijatelné doklady, poskytovatele map a povolení pro každý výstup. Rozhodnout o citlivých lokalitách a přesnosti polohy. Do vyjasnění má být dané použití blokované.
3. **Jak dlouho jsou podklady aktuální?** Stanovit lhůty podle druhu pravidla a zdroje, způsob řešení rozporů, reakční časy, chování při expiraci a mezní stáří offline kopií.
4. **Jaká data přijímat?** Schválit číselníky, stupnice, povinná pole, ukázkovou šablonu importu, stabilní identifikátory a limity dávek. Vybrat pilotní oblast a odpovědné osoby bez předčasného převzetí dat.
5. **Kdo provozuje správu a chrání soukromí?** Zvolit správu identit a druhého faktoru, obnovu přístupu, oddělení úložišť, dobu uchování hlášení, auditů a záloh, pravidla výmazu a volitelnou synchronizaci.
6. **Jak ověřit ovladatelnost?** Vyzkoušet se správci ruční založení, kontrolu jednoho pole, čitelnost na menším displeji, klávesnicové ovládání a návrat po konfliktu. Zkoušky na zařízení i volba technologie zůstávají otevřené.

---

D13 končí návrhem. Neproběhlo převzetí cizího obsahu, skutečný import, implementace, sestavení APK ani nasazení. Zveřejněna je pouze statická návrhová studie.
