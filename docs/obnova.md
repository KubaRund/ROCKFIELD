# Obnova archivu a vrácení importní dávky

V **Návrhy a vydání → Hromadná obnova** vyberte položky archivu a stiskněte **Porovnat archiv**. Vlastník může také zvolit ID importu a **Porovnat dávku**. Výběr oblasti omezuje oba náhledy. Pro archivované celé oblasti ponechte **Všechny oblasti**. Oprávnění editora a kontrolora zůstává omezené na jejich přidělenou oblast.

1. Zkontrolujte ID, aktuální revizi, rodiče a u importu změny ve směru od nynější hodnoty k původní. Položky s konfliktem nelze zaškrtnout.
2. Vyberte nejvýše 100 položek bez konfliktu. Uveďte důvod a zvolte **Vytvořit opravné návrhy**. Změna katalogu nebo vznik konkurenčního návrhu může výběr zneplatnit. Pak opakujte porovnání. Zápis je společný pro celý výběr.
3. Návrhy zůstávají neveřejné. Autor postupuje od oblasti až k cestám. U každé položky znovu prověří zdroj, omezení, podklad pro práva a povolené způsoby použití. Zadá kontrolu a konec platnosti v UTC. U potomka lze zvolit **Doložit práva** až po vydání rodiče.
4. **Předat ke kontrole** spouští [řádné posouzení](admin-use.md) jinou osobou. Pro vydání je vyžadováno [nezávislé schválení přesné nové revize](server.md). Každá položka se vydává samostatně. Bez souhlasu zůstává archiv skrytý a dosavadní vydaná verze podléhá původní platnosti.

## Co vyžaduje ruční kontrolu

Vrácení importu zahrne jen opravdu vydaná pole téže dávky. Nové záznamy bez předchůdce vyžadují individuální rozhodnutí o archivaci. Nevydané návrhy, pozdější zásahy včetně ručních oprav a další rozpracované návrhy stejné revize se nepřepisují. Změny rodiče, omezení či příloh v importu, současná média a vlastní pole s odděleným původem vyžadují ruční posouzení. Rozhodnutí o právech a fotografie ani linie se nepřebírají.

Archivovaná pravidla se vracejí k posouzení jako neověřená. Je-li nutná oprava pravidel, použijte ruční editor omezení a zrušte nedokončený návrh. Obnova z importu zachovává aktuální pravidla. Obnovení archivu ani vrácení dávky neslouží k potvrzení přístupu do terénu.

## Rozhraní pro správu

- `POST /api/v1/admin/restore/preview` přijímá pole ID `archive` nebo jedno `batchId`, volitelně `areaId`. Vrací `rows`, `version` a otisk `stamp`.
- `POST /api/v1/admin/restore` požaduje stejný rozsah, `stamp`, vybraná `ids`, `reason` a `confirmed: true`. Server znovu sestaví obsah z databáze. Audit propojí důvod, skupinu, identifikátory návrhů, zdrojové revize a jednající osobu. Při ztrátě odpovědi nejprve ověřte seznam návrhů.
- `POST /api/v1/admin/drafts/{id}/reproof` je jednorázový krok autora. Přijímá `source`, `proof`, `verified`, `checkedAt`, `expiresAt`, `rights` a volitelně `changedAt`. Bez doložení nelze návrh předat, schválit ani vydat. Při chybě v již uložených podkladech návrh před předáním odstraňte a zopakujte výběr.

Syntetické scénáře pro dočasnou databázi spouští `node --test server/restore.test.mjs tests/restore.test.mjs`. Ověření formulářů vyžaduje nastavené RF_PLAYWRIGHT a RF_CHROME.
