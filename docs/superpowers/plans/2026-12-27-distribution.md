# ROCKFIELD 0.2.0 – kontrola distribuce a redakce

**Cíl**  
Umožnit řízené přijetí, výdej a odvolání práv k jednotlivým revizím. Zachovat prázdnou instalaci. Podrobnosti určují [D13](../../administrace.md), [D05](../../../data-quality/README.md) a [rozhraní](../../server.md).

**Architektura**  
Node 24, SQLite, HTTP v1. Registr je oddělený od HTTP a kontroluje se při každém výstupu. Změny včetně auditu se ukládají jednou transakcí. Automatické testy mají vlastní dočasný registr a databázi, bez reálného obsahu.

## Kontrolní body

- [ ] V `server/control.test.mjs` ověřit zastaralou odpověď moderátora a vypršení přístupu během relace. Spustit `node --test server/control.test.mjs`, očekávat chybu konfliktu. Doplnit kontrolu revize v `admin.mjs`, platnost v `db.mjs` a `auth.mjs`. Zopakovat testy včetně `server/private.test.mjs`.
- [ ] V `server/registry.test.mjs` doložit, že chybné schválení druhé položky zruší celou dávku a export po odvolání selže. Po neúspěšném testu rozšířit `data-quality/catalog.mjs`, `server/distribution.mjs` a `server/main.mjs` o řízený příjem a kontrolu exportu. Ověřit i staré testy D05.
- [ ] V témže testu vyměnit podklad a změnit body linie. Zajistit odmítnutí i při stejném ID. V `server/media.mjs` prověřit formát a doložená práva k obrazu i linii, ve výstupu odlišit metadata od povoleného stažení. Ověřit offline otisk a stažení práv.
- [ ] Ověřit pauzu a obnovení balíčku na stejné verzi. V `server/distribution.mjs` přidat náhled, vydání po ověření, odebrání a audit. Vynutit opětovné stažení i po návratu práv.
- [ ] Po každé části uložit jen příslušné soubory. Nakonec spustit `node --test` a `node data-quality/tests/integration.mjs`, zdokumentovat omezení a přenechat přejímku propojené verze nezávislé kontrole.
