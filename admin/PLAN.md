# ROCKFIELD · plán přejímky administrace v1

Větev `rockfield/admin-implementation` vychází z `56b7ee8`. Rozsah vymezuje [D13](../docs/administrace.md). Klient potřebuje společný server G00 s rozhraním v1 podle docs/api.md a docs/server.md v integrační větvi. Neposkytuje vlastní server ani přístupové údaje. Běžný katalog musí zůstat prázdný, dokud není k dispozici skutečný obsah s ověřeným původem a právy. Syntetické vstupy jsou vyhrazeny automatickým testům s oddělenou dočasnou databází.

| Pořadí | Změna | Ověřitelný výsledek |
|---|---|---|
| 1 | Oddělené přihlášení /admin/, načtení povoleného rozsahu, odhlášení | Bez kódu nevstoupím. Po vypršení relace formuláře i data zmizí. Moderátor nenajde editační akce. |
| 2 | Přehled, volič oblasti, hierarchie, hledání, řazení, průvodce změnou | Vyhledám cestu bez diakritiky, změním jen délku. Nula se neplete s neznámou hodnotou. Návrh nezasáhne živý katalog. |
| 3 | Omezení, zdroje, fotografie a linie | Rozpor ukáže varování. Při ztrátě spojení nelze vydat. Nedoložené linie se neukážou v náhledu. |
| 4 | Návrhy, vratka, schválení, vydání, historie | Vlastní schválení není dostupné. Jiný kontrolor vidí před a po. Při souběhu se starší data nepřepíšou. Předchozí stav lze předložit jako nový návrh. |
| 5 | Pozastavení a obnova | Před archivací vidím celý dotčený podstrom. Po potvrzení zmizí z veřejného snímku. Obnova začíná od rodiče a vyžaduje kontrolu. |
| 6 | CSV a práva | Chyba v souřadnicích, právech nebo duplicita zablokují výběr. Výběr dvou řádků vytvoří dva návrhy i při opakování požadavku. |
| 7 | Hlášení a role | Převzetí, doplnění a rozhodnutí změní jen hlášení. Změna pověření vlastníkem vyžaduje heslo a nový kód. |
| 8 | Integrace v prohlížeči | Otevřít /admin/ přes G00, založit změnu, vydat jiným účtem, ověřit /api/v1/sync a návrat do /admin/. Na malé šířce ověřit boční navigaci, čitelnost a formuláře. |

Automatické testy z kořene repozitáře vyžadují Node 24 a příkaz `node --test admin/admin.test.mjs admin/tests/*.test.mjs`. Test klienta nenahrazuje nezávislou autorizaci na serveru. Omezení konkrétního rozhraní v1 a postup zprovoznění popisuje README v této složce.
