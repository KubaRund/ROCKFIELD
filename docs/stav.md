# Stav místní testovací verze 0.5.0

Android, mobilní web, redakce a server se SQLite běží místně. **Vydaný katalog zůstává prázdný.** Volitelný [místní rejstřík názvů](rejstrik.md) odděluje výběr z OpenStreetMap od vydaných dat. Neobsahuje parametry tras, souřadnice, obrázky ani zákresy. ČÚZK poskytuje na vyžádání skutečný topografický výřez a výškový model. Nejde o potvrzení přístupu.

[Přejímka sestavení](overeni.md) shrnuje kontroly na Androidu, v prohlížeči a nad místním rozhraním včetně shody souborů APK se zdroji.

## Jednotlivé volby

Tabulka hodnotí [40 vybraných funkcí](funkce.md). Každý řádek uvádí konkrétní chování a místo, kde ho lze zkontrolovat. Průchody vyžadující katalog používají výhradně interní testovací vstupy mimo APK a běžný server. Úspěch automatického testu nedokládá pravost lokality. Názvy kontrol bez cesty odkazují na soubory ve složce [tests](../tests) s příponou `.test.mjs`.

| Kód | Chování a hranice | Kontrola |
| --- | --- | --- |
| F01 | Překrývající se značky tvoří stoh s výběrem členů. Bez povolených souřadnic se značka nezobrazí. | viewport, geo |
| F02 | Panel lze táhnout i otevřít tlačítkem. Varování má vlastní řádek mimo posouvaný seznam. | guide-entry |
| F03 | Hledání rozpozná název bez diakritiky, zachová původní zápis, skálu a sektor. | guide-entry, mobile/guide |
| F04 | Mapa a seznam drží společné filtry a výběr cest. | guide-entry |
| F05 | Posun mění zobrazení. Až Hledat zde omezí výsledky na výřez. | guide-entry, viewport |
| F06 | Posledních deset otevřených cest lze vymazat a další ukládání vypnout. | guide-entry |
| F07 | Výchozí místo a přístup mají vlastní řádky se zdrojem. Přístup při nejistotě zůstává neověřený. | guide-entry, visible-guide |
| F08 | Výběr ukáže odhad prostoru, počty snímků a linií po skalách. Oblastní vydání může mít jen text, také fotografie nebo i zákresy. | mobile-media, qa, region-mobile, server/registry |
| F09 | Zkouška čte místní kopii, ověřuje otisky, otevírá snímky a vypisuje chybějící údaje. | mobile-media, server/registry |
| F10 | Přílohy lze odebrat po skalách. Deník zůstane beze změny. | qa |
| F11 | Fronta přežije restart a naváže po dokončených skalách. Přerušený soubor se přenese znovu. | mobile-media |
| F12 | Ručně připnutý bod návratu zůstane v zařízení a lze jej smazat. Bez trasování. | guide-entry, simulovaná poloha |
| F13 | Přesná volba zohlední znaménko. | guide-entry, mobile/guide |
| F14 | Neznámá stupnice se označí přímo u stupně. | mobile/guide, mobile/app |
| F15 | Rozmezí vyžaduje doložené pořadí stejné stupnice. Převody se neprovádějí. | mobile/guide |
| F16 | Porovnání dvou cest vedle sebe zachová nejistotu a mezery. | guide-entry |
| F17 | Předvolba zachová filtr a vypíše nedostupné podmínky i po nové revizi. | guide-entry, ciselniky |
| F19 | Podklad lze zobrazit samostatně nebo s ověřeným topem. | topo, server/registry |
| F20 | Zvětšení a návrat na celek tlačítky i dotykem. | topo |
| F21 | Výběr linie a řádku je propojený jen u ověřené vazby na cestu téže skály. | topo, server/registry |
| F22 | Linie i odpovídající položka nesou číslo a vzor. | topo |
| F23 | Původ zahrnuje citaci, autora, licenci a dostupné datum snímku. | topo, admin/operations |
| F24 | Vlastní snímek u zápisu se zmenší a nově zakóduje. Nepřenáší se se synchronizací deníku. | mobile-private, mobile-sync |
| F25 | Pokus, přelez nebo poznámku lze vytvořit i bez účtu a bez cesty. | mobile-journey, mobile-private |
| F26 | Záložku lze vrátit. Nevyvolá stažení. | mobile-private |
| F27 | Historie projektu u cesty řadí vlastní zápisy podle data. | mobile-private |
| F28 | Deník filtruje podle vlastních štítků. | mobile-private |
| F29 | Souhrn rozlišuje dny, přelezy, pokusy a nedatované záznamy. | mobile-private |
| F30 | Obnově předchází kontrola duplicit a konfliktů. Místní záloha obsahuje i osobní snímky. Vzdálené texty lze jednotlivě obnovit, vyexportovat nebo po ověření smazat. | mobile-private, mobile-sync, server/private |
| F31 | Detail rozlišuje datum zdroje, kontroly a stažení. Chybějící datum se neodhaduje. | guide-entry |
| F32 | Přehled pro vyfiltrované cesty i detail uvádějí úroveň, zdroj, časy a stav. Při výpadku, rozporu či expiraci neslibují volný přístup. | guide-entry, visible-guide, mobile-field, qa |
| F33 | Přehled uvádí čísla posledních dvou porovnaných vydání a změněná pole. Po úplném načtení bez předchozí verze změny neodhaduje. | guide-entry |
| F34 | Hlášení odděluje čas pozorování od času přijetí. Neznámý čas lze označit. Veřejný katalog se hlášením nemění. Neveřejná fotografie vyžaduje samostatný souhlas a nezávislé schválení. | mobile-private, server/moderation, server/report-photo |
| F37 | Terénní přepínač zvětší prvky a zvýší kontrast, vrátí předchozí motiv. Reálné slunce a rukavice čekají na zkoušku. | mobile-field |
| F42 | Zámek omezuje posun jen u obrazu a má viditelné odemknutí. | topo |
| F43 | Pořadí plánu upraví šipky. Plán neurčuje trasu. | mobile-private |
| F44 | Po náhledu se předají vybrané veřejné položky a vlastní zpráva. Odkazy vyžadují dostupnou adresu HTTPS. | mobile-private, guide-entry |
| F45 | Návrh opravy má pole, novou hodnotu, důvod a zdroj. Odpověď je oddělená od interního komentáře. Odkaz na vydanou opravu vyžaduje odpovídající revizi. | mobile-private, admin/operations, server/moderation |
| F46 | Hlasování je pouze pro účty s pozváním. Vlastník může pozvání zrušit. | mobile-private, server/private |
| F47 | Šablona úkolů přidává neodškrtnuté kopie. | mobile-private |

## Další ověřené toky

- [Okolí a profil](offline.md) fungují po souhlasu v popředí. Poloměr, limit místa a Wi-Fi platí pro přílohy skal. Automatická synchronizace vybraných textových zápisů vyžaduje potvrzení pro dané přihlášení. Při konfliktu se zastaví. Místní deník po odhlášení zůstává na zařízení.
- [Mapa a terén](mapy.md) využívají jeden vyžádaný výřez ZTM a volitelný model DMR 5G. Uživatel může uložit jednu kopii pro použití bez sítě. Přepnutí 2D a 3D bylo ověřeno na skutečném výřezu. Nejde o automatickou offline mapu celého okolí.
- [Správa](admin-use.md) podporuje ruční redakci, revize polí, nezávislé schválení, import, textový export, moderaci, termíny, dočasná oprávnění a audit. [Server](server.md) vynucuje samostatné souhlasy registru a umožňuje prověřit, pozastavit nebo obnovit celé vydání. Přímý dotaz na API má stejné podmínky jako formulář.
- **Přejímka** podle [návodu](testovani.md) začíná prázdným katalogem. Postup ověří přenos až k mobilnímu klientovi, smazání odvolaných podkladů, zachování osobního zápisu a kontrolu souborů podepsaného APK. Část s živou mapou je záměrně oddělená od automatických testů bez sítě.

## Doplňky redakce ve verzi 0.3

- [Číselníky](ciselniky.md) zahrnují stupnice, šest typů hodnot a filtrování na telefonu. Údaje patří ke konkrétní kontrolované revizi.
- [Obnova](obnova.md) vytvoří opravné návrhy z výběru archivních položek nebo ze schválených změn dávky. Znovu vyžaduje doklady a nezávislou kontrolu.
- [Oblastní vydání](regions.md) vymezí území a textovou či obrazovou vrstvu. Telefon před převzetím ověřuje i soulad s povolenou částí katalogu. Změna verze vyžaduje nové vydání.

## Doplňky ve verzi 0.4

- Pověření k místním [číselníkům](ciselniky.md) platí pro konkrétní oblast. Převod jednotlivého údaje probíhá přes nové pole, náhled ztrát a nové schválení. Stupnice se nepřevádějí. Ověření pokrývají `local-fields` a `field-conversion`.
- [Kolekce](kolekce.md) řadí skutečné vydané cesty ručně nebo podle zadaných podmínek. Kontrola při otevření seznamu i detailu chrání výběr po odvolání. Bez spojení se kolekce nezobrazí. Ověřuje `server/collections`.
- [Moderace](moderace.md) rozlišuje oznámení, doplnění a výsledek pro autora. Přidělení případu nedává automaticky přístup k příloze. Provoz bez samostatného registru nepřijme fotografie hlášení.
- [Deník](offline.md) ověřuje verzi výběru před výmazem na serveru. Starší textová poznámka se načte i bez data a cesty. Aplikace zobrazuje v profilu číslo instalovaného APK.

## Doplňky ve verzi 0.5

- [Oprávnění k polím](opravneni.md) vynucuje server i v omezeném formuláři. [Vratné sloučení](slucovani.md) propojí shodné záznamy stejného typu se společným rodičem. Původní ID, jejich vazby a historie zůstávají. Rozdílné věcné údaje vyžadují nejprve samostatnou opravu. Kontroly pokrývají `admin/field-access`, `server/field-access` a `server/merges`.
- [Převod polí](davkove-prevody.md) umí výběr do 100 položek s náhledem ztrát, ručním ověřením hodnot a následnou kontrolou změn. Stupnice se nepřevádějí. Ověřují `batch-conversion` a `server/batch-conversion`.
- [Přihlášení](bezpecnost.md) umožňuje volitelné časové kódy, změnu hesla a zrušení relací. Šifrovaná záloha obnovuje vydané položky a definice do nové pozastavené databáze, bez účtů a osobních zápisů. Ověřují `server/identity`, `server/backup` a `server/registry`.
- Ovládání klávesnicí ověřuje `admin-keyboard`. [Tisk](tisk.md) kontroluje vydání i všechny předky a vytváří samostatný textový list. Test `print` ověřuje PDF A4 v prohlížeči.
- Schválené místo bez vydaných cest se zobrazí se zdrojem a upozorněním. Samostatný rejstřík uvádí původ každého názvu i počty. Výběr se nezapisuje do aplikace pro použití bez sítě. Kontrolují `guide-entry` a `server/names`.

## Co brání plnému vydání

Dosud chybí schválený lezecký obsah a jeho nezávislí správci. Zkoušky na fyzickém telefonu, přístupnost s TalkBack, GPS v terénu, systémový tisk, provozní ověření identit, obnova přístupu po ztrátě ověřovače, správa serveru a pravidla uchování i výmazu záloh zůstávají otevřené. Změny obsahu neinstalují APK. Novou verzi instaluje uživatel. Produkční služba ani vydání v obchodě nebyly zřízeny.
