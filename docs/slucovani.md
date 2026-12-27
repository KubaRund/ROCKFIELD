# Vratné sloučení duplicit

## Plán D13 a způsob ověření

Cílem je vybrat hlavní záznam, potvrdit shodu nezávisle a ponechat původní ID i všechny odkazy. Platí [správa katalogu](administrace.md) a [nezávislá kontrola podkladů](../data-quality/README.md). Node.js 24 a SQLite uloží pouze vazbu s historií. Průvodce obdrží seznam právě použitelných vazeb odděleně od původních údajů.

- [ ] V `server/merges.test.mjs` zavolat skutečné HTTP rozhraní nad oddělenou testovací databází. Ověřit volbu cíle, rozdíly a dopady, práva vlastníků, nezávislost, souběh, konflikty, změnu vydání, odvolání práv, přímé odkazy a návrat. Po očekávaném selhání doplnit `server/merges.mjs`, `server/db.mjs`, `server/main.mjs` a `server/distribution.mjs`. Spustit `node --test server/merges.test.mjs` a uložit změny.
- [ ] Prověřit shodu verzí, omezení úložiště, expiraci, podvržený otisk a stažení vazby při stejné verzi. V `mobile/offline.mjs` zapojit kontrolu při příjmu i obnově bez sítě. Zopakovat cílené testy.
- [ ] V místním prohlížeči reprodukovat chybějící ovládání. Doplnit `admin/app.mjs` a `mobile/app.mjs`, ověřit dvě oddělená přihlášení, otevření původního odkazu, přechod na hlavní záznam, odpojení a odvolání. Spustit celou sadu s Playwrightem. Uložit změny s návodem.
