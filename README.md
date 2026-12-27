# ROCKFIELD

**Stage Zero · 27. prosince 2026 · návrh českého lezeckého průvodce**

Jak si doma vybrat cesty a u skály je najít v telefonu i bez signálu? ROCKFIELD navrhuje propojit mapu, seznam skal a soukromý deník. Výběr má zůstat stejný při přepnutí pohledu i po návratu z detailu.

> **Nezávislý otevřený projekt.** ROCKFIELD je samostatný návrh lezeckého průvodce.

![Statické demo bez navigace. Zleva 2D mapa s vysouvacím seznamem, výběr cest podle obtížnosti a detail s upozorněním nad ilustrací.](nahledy/od-mapy-k-ceste.png)

*Od mapy k cestě · původní ilustrační schéma bez navigace. Všechny názvy, stupně, mapy a kontrolní data v ukázce jsou syntetické.*

## Co už je hotové

Vznikly návrhy obrazovek, sjednocený vizuální styl a výběr variant pro všech 20 skupin komponent. Z 48 posouzených funkcí je 40 součástí návrhu. Přibyly dvě volby pro automatické stažení okolí a synchronizaci soukromého deníku.

**Implementace nezačala.** Repozitář obsahuje dokumentaci a statickou ukázku. Dokumentace zahrnuje i návrh administračního rozhraní se šesti obrazovkami. Není tu instalační balíček, běžící služba ani databáze cest. Podle ukázky nelze plánovat přístup ani posuzovat bezpečnost.

## Náhledy

- [Od mapy k cestě](nahledy/od-mapy-k-ceste.png)
- [Na výjezdu](nahledy/na-vyjezdu.png)
- [Režimy zobrazení](nahledy/rezimy-zobrazeni.png)
- [Správa průvodce – administrace](nahledy/administrace.png)

## Dokumentace

| Dokument | Co v něm najdete |
| --- | --- |
| [Sjednocený finální návrh](docs/navrh.md) | Devět obrazovek v jednotném stylu a chování průvodce |
| [Administrace](docs/administrace.md) | Kompletní správa katalogu, pravidel, topa, importu, uživatelů a změn |
| [Stage Zero](docs/stage-zero.md) | Jak se čtyři úvodní studie promítly do pěti karet průvodce |
| [Deník rozhodnutí](docs/rozhodnuti.md) | Mapa, seznam, detail, typografie a kompletní výběr komponent |
| [Katalog funkcí](docs/funkce.md) | Co se dostalo do návrhu a co zůstává běžnou součástí ovládání |
| [Architektura](docs/architektura.md) | Oddělení obsahu průvodce, stažených podkladů a osobních zápisů |
| [Zdroje a hranice použití](docs/zdroje.md) | Co ověřil pilot a jak zacházet s chybějícími nebo rozpornými údaji |
| [Další postup](docs/roadmap.md) | Co ověřit před prototypem a o čem teprve rozhodnout |

## Licence

- **Vlastní programový kód:** [MIT](LICENSE) (implementace zatím nezačala).
- **Vlastní dokumentace a vizuální návrhy:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), včetně možnosti komerčního využití při dodržení podmínek licence.
- **Podklady třetích stran:** jejich původní licence a podmínky se nemění; nejsou součástí tohoto licenčního oprávnění.

Podrobnosti a doporučené uvedení autorství: [Licence dokumentace a návrhů](LICENSE-DOCS.md).
