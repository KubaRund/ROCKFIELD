# Deník návrhových rozhodnutí

[ROCKFIELD](../README.md) / Stage Zero / 27. prosince 2026

Všechny volby níže platí pro návrh. Písmena označují varianty v rámci jedné studie. Znak + spojuje volby, které se doplňují.

## Obrazovky a vzhled

| Studie | Volba | Důvod a důsledek |
| --- | --- | --- |
| D06 · Mapa | A + C, volitelně B | Výchozí 2D mapa s vysouvacím seznamem nechá místo i pro výběr cest. Volitelné 3D ukáže okolní terén pouze s oprávněným podkladem. |
| D07 · Sektory | A + B + C | Kompaktní seznam je výchozí. Fotokarty pomohou s vizuálním výběrem, tabulka s porovnáním dvojice. |
| D08 · Detail | B + C | Praktické údaje a strukturovaná příručka mají přednost. Omezení jsou před obrázkem, vedle úzkého topa se rozbalí přístup, jištění a délka. |
| D09 · Styl | A > C > B | Lesní světlo určuje výchozí vzhled. Skalní tisk přináší švýcarskou typografii. Břidlice je samostatná tmavá volba nezávislá na 3D. |

### D11 · Které prvky stylů zůstaly

- **S01** dává Lesnímu světlu přírodní motivy. Krémový podklad `#F8F8F1`, tmavý text `#163A32` a zelené akce `#14604A` doplňují okrová upozornění.
- **S03** zarovnává stupně do levého sloupce. Návrh kombinuje nadpisy Georgia, běžný text Segoe UI Variable a tučné číslice Arial.
- **S05** seskupuje související řádky a zaobluje ovládací prvky. **S08** přidává jen jemnou hloubku. Hranici ovládacího prvku drží pevný obrys.
- **S11** převádí detail do černobílého tisku se zdroji, daty a upozorněním bez tlačítek. **S12** nabízí vysoký kontrast, žlutou na černé a větší dotykové cíle.

## D10 · Všech 20 skupin komponent

| Kód | Volba | Výsledné chování |
| --- | --- | --- |
| C01 | A+B+C | Volné hledání s našeptáváním a možností omezit dotaz na sektor. |
| C02 | C | Každou aktivní podmínku lze odstranit zvlášť. |
| C03 | A | Více přesných zápisů obtížnosti se spojuje podmínkou „nebo“. |
| C04 | A+B+C | Políčka v řádcích, počet vybraných, společná akce a jednotlivé odebrání. |
| C05 | A | Spodní lišta s ikonami a názvy pěti karet. |
| C06 | C | Plovoucí hlavní akce zůstává na dosah při posunu. |
| C07 | A+C | Panel odspodu pro výběr a rozbalení detailu přímo v řádku. |
| C08 | A+C | Návrat přes název nadřazené položky a přepnutí sousední skály. |
| C09 | C | Popisek jednoho bodu a stoh pro skupinu. |
| C10 | B+C | Malá plovoucí legenda s podrobnostmi na vyžádání. |
| C11 | A+B | Úsporné řádky a karty s názvem skály a uložením. |
| C12 | A | Stav nese text i symbol na barevné ploše. |
| C13 | A | Pás náhledů s vyznačeným aktivním snímkem. |
| C14 | A+B | Zapnutí vrstvy a plynulé nastavení krytí. |
| C15 | A+B+C | Přiblížení po krocích, návrat na celek, posuvník a celá obrazovka. |
| C16 | A | Jemné linkové ikony. |
| C17 | A+B+C | Ruční stažení, průběh s pozastavením, čekání na síť a opakování. |
| C18 | A+B+C | Záložka u cesty, volba sbírky a možnost vrátit uložení. |
| C19 | A+B+C | Rychlý zápis, volba typu a vlastní poznámka s datem. |
| C20 | A+B+C | Prázdný výsledek nabídne zrušení filtrů, chybějící kopie návrat k seznamu a chyba přenosu opakování. |

Rozsah D12 a dvě pozdější volby popisuje [katalog funkcí](funkce.md).
