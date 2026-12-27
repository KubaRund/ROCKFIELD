# ROCKFIELD 0.2 · telefon, offline balíčky a soukromí

## Práce bez účtu

Nová instalace neobsahuje žádné vlastní ukázkové skály ani obrázky. Po nastavení adresy serveru se při otevření, návratu sítě a potom každou minutu v popředí načítají změny katalogu. Přihlášení není potřeba. Vydání nového obsahu neinstaluje novou verzi aplikace.

V **Offline** lze před přenosem zkontrolovat rozsah, odhad velikosti, počty snímků a linií. Ruční výběr funguje bez polohy. Volba **Skály v okolí** je zpočátku vypnutá. Po zapnutí a povolení polohy se vzdálenost počítá přímo v zařízení. Server z požadavků na přílohy pozná vybrané skály. Souřadnice ani historii pohybu nedostává. Samostatnou volbou lze uložit soukromý bod návratu.

- Volba **Jen přes Wi-Fi** a limit úložiště se týkají balíčků. Textový katalog a výslovné prohlížení online obrázků se přenášejí samostatně. Pokud zařízení neumí druh sítě potvrdit, při volbě Wi-Fi balíčky počkají.
- Ručně vybraná fronta se ukládá ke konkrétnímu serveru a revizím. Nový ruční výběr ji nahrazuje. Po obnovení spojení se pokračuje po jednotlivých skalách. Přerušený soubor se stáhne znovu. Pozastavení přežije restart. Po odvolání vydání se fronta zruší a přenos zůstane pozastavený.
- **Vyzkoušet bez sítě** načte místní kopii, ověří integritu a vyzkouší dekódování obrázků. Odebrání příloh neovlivní osobní snímky u zápisů. Mapové dlaždice nejsou součástí těchto balíčků.
- **Terén** v záhlaví zvětší ovládání a zvýší kontrast. Druhým stiskem se vrátíte k předchozímu motivu. Použitelnost v rukavicích a na přímém slunci vyžaduje ověření na skutečném telefonu.

## Kontrola vydání

Server kontroluje nezávislý registr před distribucí. Telefon ověřuje verzi a oba kontrolní součty manifestu po rekonstrukci povoleného obsahu. Obrázek dostane až na samostatný požadavek. Ověří oprávnění, aktuální revizi, délku a SHA-256 textu datové adresy, také při znovunačtení uloženého balíčku. Linie bez dostupné cesty se do místní kopie nepřenesou. Kontrolní součty ověřují shodu s připojeným serverem. Samy o sobě nedokládají pravost, oprávnění ani správnost podkladu.

Při výpadku není možné zjistit nově odvolaná práva. Po připojení se odvolané vydání odstraní i se snímky. Vypršení kontroly skryje praktické údaje a fotografie. Texty omezení a jejich zdroje zůstávají viditelné jako neověřené. Ani chybějící omezení nepotvrzuje volný přístup.

## Synchronizace soukromého deníku

1. V **Deník → Profil a nastavení** se přihlaste. Samotné přihlášení nic z deníku nepřenese.
2. **Synchronizace deníku** načte osobní serverovou kopii k porovnání. Zaškrtněte zvolené zápisy a otevřete náhled. Přenášejí se identifikátory zápisu a cesty, datum, typ, poznámka a štítky. Fotografie, záložky, úkoly, bod návratu a nové nevybrané zápisy zůstanou v zařízení.
3. **Odeslat na server** je jednorázová akce. **Zapnout pro toto přihlášení** navíc průběžně synchronizuje vybrané zápisy oběma směry. Spouští se po místní úpravě, po návratu sítě a každou minutu ve viditelné aplikaci mimo otevřený formulář. Přihlášení a výběr pro automatiku se uchovávají v paměti.
4. Odlišné změny stejného zápisu na obou stranách nebo smazání vyžadují nové rozhodnutí. Automatika se zastaví a obě strany zůstanou samostatné. V náhledu převzetí lze přidat obě verze. Místní výmaz nemaže server a naopak. **Zastavit synchronizaci** i odhlášení zamezí novým automatickým přenosům. Již odeslaný požadavek může doběhnout.
5. Místní deník patří zařízení a zvolenému serveru. Po odhlášení je dostupný i bez účtu. Na sdíleném zařízení počítejte s přístupem dalších uživatelů k místním zápisům. Záloha je čitelný soubor včetně osobních snímků. Uložte ji do chráněného úložiště.

## Přejímka

V prostředí s Node 24 a nastavenými `RF_PLAYWRIGHT` a `RF_CHROME` spusťte `node --test --test-concurrency=1 tests/mobile-*.test.mjs`. Soubory `mobile-sync`, `mobile-media`, `mobile-field` a `mobile-private` ve složce testů pokrývají další relaci, ztrátu sítě, restart, odvolání práv, přepnutí motivu i soukromé postupy. Používají výhradně oddělené testovací vstupy mimo distribuovaný katalog a APK.
