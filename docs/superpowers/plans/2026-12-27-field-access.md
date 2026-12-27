# D13 – plán oprávnění podle polí

**Cíl.** [Správa průvodce](../../administrace.md) dovolí vlastníkovi zúžit konkrétnímu pracovníkovi čtení, úpravu a kontrolu údajů pro jeho celou oblast. Výchozí role se nemění.

**Návrh.** SQLite ukládá verzované výběry podle účtu, role a oblasti. Server Node.js 24 povolí jen výslovně vybraná pole existujících položek a zbytek uchová beze změny. Výstup redakce pro omezený účet vzniká až po zpracování médií a schváleného obsahu. Editor posílá pouze změny a oddělené schválení nad konkrétní revizí. Publikační kontroly a veřejný katalog zůstávají oddělené.

- [ ] V `server/field-access.test.mjs` ověřit čerstvé ověření vlastníka, podvrženou roli, revizi, staré relace, zděděný rozsah, pokus získat skryté údaje z jiného místa, změnu nedovoleného pole a ztrátu práva po schválení.
- [ ] V `server/db.mjs` a `server/field-access.mjs` přidat uložení oprávnění, přesnou projekci a omezení akcí. Zapojit do `server/main.mjs` a `server/admin.mjs`. Spustit `node --test server/field-access.test.mjs server/review.test.mjs`.
- [ ] V samostatném testu redakce ověřit vyplnění oprávnění, omezenou opravu i schválení v prohlížeči. Upravit `admin/app.mjs`, ověřit chování nad místním API a celou sadu včetně úloh D05. Popsat hranice v `docs/opravneni.md`.

Zkoušky pracují výhradně v dočasné databázi, žádné testovací záznamy se nedostanou do distribuce.
