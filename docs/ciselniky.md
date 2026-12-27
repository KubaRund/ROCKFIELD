# Číselníky a další údaje

## Nastavení vlastníka

1. Ve správě otevřete **Číselníky**. Zadejte trvalé ID začínající písmenem, popisek a úroveň katalogu. Zvolte text, nezáporné číslo s jednotkou, datum, jednu volbu, více voleb, veřejný odkaz HTTPS nebo stupnici obtížnosti. Zapnutím **Použít ve filtrech** povolíte přesné vyhledávání podle hodnoty. Uložení vyžaduje důvod.
2. Do voleb zadejte každou hodnotu na vlastní řádek. U stupnice pro cesty uveďte veřejnou citaci a doložené pořadí stupňů od nejnižšího, včetně původních znamének. ID se používá jako identifikátor stupnice v průvodci. Neprovádí se žádný převod.
3. Použitá definice je uzamčená. Pro opravu nejprve založte nové ID, převeďte odkazy v návrzích a vydejte opravy položek. Potom lze staré ID trvale vyřadit. Současné změny z jiné relace vyžadují načtení aktuální revize. Historie správy zaznamená aktéra, ID, akci, revizi a důvod.

## Vložení a kontrola údaje

V **Katalogu** vyberte položku a **Přidat údaj**. Prázdné pole vynechte, případně je odeberte z návrhu. Nula je výslovná hodnota. Doplňte veřejnou citaci, datum kontroly v UTC a potvrďte ověření. U odkazu použijte veřejnou adresu HTTPS bez přihlašovacích údajů, dotazu a fragmentu. Zobrazuje se jako text. Datum kontroly hodnoty nesmí být pozdější než kontrola celé položky.

Stupnici zvolte pomocí **Použít** a vyberte přesný stupeň. Při ručním vyplnění ID registrované stupnice server kontroluje tutéž shodu stupně, zdroje a pořadí. Starší zápis bez číselníku zůstává samostatný a stále vyžaduje schválení jeho přesné podoby.

Každý údaj musí být doložen stejnou citací a stejným rozsahem oprávnění jako zbytek položky. Pokud podklad vyžaduje jinou licenci, platnost nebo schválení, údaj vynechte. Uložení definice samo žádná práva neuděluje. Veřejná revize nese celé pole `attributes` včetně použitých voleb, proto i ty musí být veřejně použitelné. Kontrola celé skupiny údajů, kontrola otisku v nezávislém registru a odvolání práv fungují stejně jako u [ostatních údajů](testovani.md).

V detailu cesty se údaje zobrazí s názvem příslušné oblasti, sektoru, skály nebo cesty. Filtr na rodiči omezí všechny cesty pod ním. Více hodnot stejného pole znamená „nebo“, více polí znamená „a“. Neaktuální dodatečné hodnoty se skryjí. Odpojené zařízení se o odvolání práv dozví až po spojení.

Rozsah zahrnuje globální definice a přesné filtry. Místní varianty definic, automatické převody typů a redakční kolekce zde nejsou zahrnuty.

## Ověření D13

Vlastník připraví globální definice v oddělené části správy. Zveřejnit se smí jen hodnoty v rámci konkrétní kontrolované revize katalogu. Zkoušky používají Node.js 24, SQLite a místní prohlížeč, výhradně izolovaná testovací data.

- [x] Odmítnutí přístupu bez oprávnění, zastaralé revize a změny použité definice.
- [x] Odmítnutí chybného typu, neplatného data, chybějícího ověření, rozporu stupnice, neveřejného pole a změny otisku. Kontrola distribuce při odvolání práv.
- [x] Vytvoření definice a vyplnění hodnoty ve formuláři až po detail cesty a filtr v mobilním prohlížeči.

Spusťte `node --test tests/ciselniky.test.mjs tests/policy-browser.test.mjs` s [nastaveným prohlížečem](admin-use.md). Bez něj se zkoušky uživatelského rozhraní přeskočí.
