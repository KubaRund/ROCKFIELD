# ROCKFIELD 0.5 · telefon, offline balíčky a soukromí

## Práce bez účtu

Nová instalace neobsahuje žádné vlastní ukázkové skály ani obrázky. Po nastavení adresy serveru se při otevření, návratu sítě a potom každou minutu v popředí načítají změny katalogu. Přihlášení není potřeba. Vydání nového obsahu neinstaluje novou verzi aplikace.

V **Offline** lze před přenosem zkontrolovat rozsah, odhad velikosti, počty snímků a linií. Ruční výběr funguje bez polohy. Volba **Skály v okolí** je zpočátku vypnutá. Po zapnutí a povolení polohy se vzdálenost počítá přímo v zařízení. Server z požadavků na přílohy pozná vybrané skály. Souřadnice ani historii pohybu nedostává. Samostatnou volbou lze uložit soukromý bod návratu.

- Volba **Jen přes Wi-Fi** a limit úložiště se týkají balíčků. Textový katalog a výslovné prohlížení online obrázků se přenášejí samostatně. Pokud zařízení neumí druh sítě potvrdit, při volbě Wi-Fi balíčky počkají.
- Ručně vybraná fronta se ukládá ke konkrétnímu serveru a revizím. Nový ruční výběr ji nahrazuje. Po obnovení spojení se pokračuje po jednotlivých skalách. Přerušený soubor se stáhne znovu. Pozastavení přežije restart. Po odvolání vydání se fronta zruší a přenos zůstane pozastavený.
- **Vyzkoušet bez sítě** ověří celou místní kopii. Počty a zkoušku dekódování obrázků omezí podle aktivních oblastí a vrstev. Odebrání příloh neovlivní osobní snímky u zápisů. Mapové dlaždice nejsou součástí těchto balíčků.
- **Terén** v záhlaví zvětší ovládání a zvýší kontrast. Druhým stiskem se vrátíte k předchozímu motivu. Použitelnost v rukavicích a na přímém slunci vyžaduje ověření na skutečném telefonu.

## Vydané oblasti

V **Offline → Najít vydání oblastí** uvidíte výběry připravené v [redakci](regions.md). Před potvrzením zkontrolujte území, velikost a vrstvy. **Použít pro offline** ověří verzi, oprávnění a oba otisky. Bez sítě uvidíte pouze vybrané oblasti a vrstvy. Online zůstává k dispozici celý povolený katalog.

V jednom okamžiku je aktivní jeden výběr. Používá společnou kopii povolených textů a předem uložené soubory. Jeho nové přílohy respektují nastavený limit a Wi-Fi. Přepnutí výběru nahrazuje čekající frontu. **Odebrat výběr oblastí** odstraní výběr a přílohy stažené pro něj. Zachová soubory, které už byly v zařízení před výběrem. Pokud po úspěšné aktualizaci katalogu nelze potvrdit platnost oblastního vydání, klient je vyřadí a vrátí se ke společné povolené kopii. Odvolání celého katalogu vyřadí i tuto kopii.

Pokud se místní výběr poškodí, aplikace jej skryje. Až po samostatném ověření úplné kopie nabídne **Vrátit se ke společné kopii**.

Předvolby filtrů uchovávají vaše názvy a hledané texty. Zvolená obtížnost a vlastní pole katalogu se ukládají jen jako otisky. Při použití se porovnají s dostupnými hodnotami. Nedostupná podmínka zablokuje výsledky, dokud ji neodeberete.

[Sloučené záznamy](slucovani.md) se propojí i v povolené místní kopii, pokud mají obě revize i vazba platné oprávnění pro offline použití. Původní odkazy i zápisy zůstanou zachované. [Místní rejstřík názvů](rejstrik.md) vždy vyžaduje spojení a do této kopie nepatří.

## Kontrola vydání

Server kontroluje nezávislý registr před distribucí. Telefon ověřuje verzi a oba kontrolní součty manifestu po rekonstrukci povoleného obsahu. Obrázek dostane až na samostatný požadavek. Ověří oprávnění, aktuální revizi, délku a SHA-256 textu datové adresy, také při znovunačtení uloženého balíčku. Linie bez dostupné cesty se do místní kopie nepřenesou. Kontrolní součty ověřují shodu s připojeným serverem. Samy o sobě nedokládají pravost, oprávnění ani správnost podkladu.

Při výpadku není možné zjistit nově odvolaná práva. Po připojení se odvolané vydání odstraní i se snímky. Vypršení kontroly skryje praktické údaje a fotografie. Texty omezení a jejich zdroje zůstávají viditelné jako neověřené. Ani chybějící omezení nepotvrzuje volný přístup.

## Synchronizace soukromého deníku

1. V **Deník → Profil a nastavení** se přihlaste. Samotné přihlášení nic z deníku nepřenese.
2. **Synchronizace deníku** načte osobní serverovou kopii k porovnání. Zaškrtněte zvolené zápisy a otevřete náhled. Přenášejí se identifikátory zápisu a cesty, datum, typ, poznámka a štítky. Fotografie, záložky, úkoly, bod návratu a nové nevybrané zápisy zůstanou v zařízení.
3. **Odeslat na server** je jednorázová akce. **Zapnout pro toto přihlášení** navíc průběžně synchronizuje vybrané zápisy oběma směry. Spouští se po místní úpravě, po návratu sítě a každou minutu ve viditelné aplikaci mimo otevřený formulář. Přihlášení a výběr pro automatiku se uchovávají v paměti.
4. Odlišné změny stejného zápisu na obou stranách nebo smazání vyžadují nové rozhodnutí. Automatika se zastaví a obě strany zůstanou samostatné. V náhledu převzetí lze přidat obě verze. Místní výmaz nemaže server a naopak. **Zastavit synchronizaci** i odhlášení zamezí novým automatickým přenosům. Již odeslaný požadavek může doběhnout.
5. Místní deník patří zařízení a zvolenému serveru. Po odhlášení je dostupný i bez účtu. Na sdíleném zařízení počítejte s přístupem dalších uživatelů k místním zápisům. Záloha je čitelný soubor včetně osobních snímků. Uložte ji do chráněného úložiště.

## Správa vzdálených zápisů

Po přihlášení otevřete **Profil a nastavení → Spravovat zápisy na serveru**. Uvidíte adresu serveru, uživatelské jméno a číslo verze. Zaškrtněte jen požadované zápisy.

- **Převzít vybrané** zobrazí duplicity a konflikty před uložením do telefonu. Můžete si ponechat obě verze.
- **Uložit vybrané do souboru** uloží čitelný soubor JSON bez fotografií. Můžete ho použít při obnově deníku. Exporty uchovávejte v soukromí.
- **Smazat vybrané ze serveru** vyžaduje kontrolu výběru a heslo k účtu. Volba **Smazat deník na serveru** zahrne všechny zápisy z aktuálního náhledu. Souběžná změna na jiném zařízení výmaz zastaví. Zkontrolujte znovu aktuální seznam.

Výmaz zastaví automatický přenos v tomto přihlášení. Jiný přihlášený telefon se o změně dozví až po spojení. Při chybějícím zápisu automatický přenos zastaví. Zápisy z něj lze vrátit jen novým výslovným výběrem. Výmaz na serveru nemaže dřívější soubory v zařízení ani zálohy. Lhůta uchování záloh v případném budoucím provozu dosud není určena.

V Androidu uvádí profil verzi instalované aplikace. V záhlaví průvodce je samostatná verze vydaného katalogu.

## Přejímka

V prostředí s Node 24 a nastavenými `RF_PLAYWRIGHT` a `RF_CHROME` spusťte `node --test --test-concurrency=1 tests/mobile-*.test.mjs`. Soubory `mobile-sync`, `mobile-media`, `mobile-field` a `mobile-private` ve složce testů pokrývají další relaci, ztrátu sítě, restart, odvolání práv, přepnutí motivu i soukromé postupy. Používají výhradně oddělené testovací vstupy mimo distribuovaný katalog a APK.
