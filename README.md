# Moreillon SEO-tillägg

[Installera från Chrome Web Store](https://chromewebstore.google.com/detail/moreillon-seo-till%C3%A4gg/oeilpidakpmgdioogodbnjkniojjpfhk) · [Läs om tillägget på matthiasmoreillon.se](https://matthiasmoreillon.se/projekt/matthias-seo-plugin/)

Klicka på Moreillons ikon i Chrome eller Vivaldi för att granska sidan du har öppen. Översikten visar sidtitel, metabeskrivning, canonical, robots-taggar och vad du bör kontrollera.

| Flik | Innehåll |
| --- | --- |
| Rubriker | H1–H6 i sidans ordning, med antal per nivå och kontroll av tomma eller överhoppade nivåer |
| Schema | JSON-LD, Microdata och RDFa. Visar hittade typer och flaggar trasig JSON-syntax. |
| Länkar | Länktext, adress, internt eller externt och rel-värden som nofollow |
| Bilder | Bildadress och alt-text. Skiljer på saknat alt-attribut och tomt alt-attribut. |
| Socialt & språk | Open Graph, X och hreflang |
| Före och efter | Spara en sida lokalt och jämför med en senare version. |

![Tilläggets översikt med sidinformation och granskningspunkter](docs/oversikt.png)

## Installera eller uppdatera

Öppna Chrome Web Store och välj **Lägg till**. Öppna sedan en webbsida och klicka på Moreillons ikon för att granska den.

### Manuell installation

[Hämta och packa upp den senaste versionen från GitHub](https://github.com/Matthias957/moreillon-seo-extension/releases/latest).

1. Öppna `chrome://extensions` i Chrome eller Vivaldi.
2. Slå på **Utvecklarläge**. Välj **Läs in okomprimerat** och välj mappen `extension` som innehåller `manifest.json`. Om samma mapp redan är inläst, klicka på **Läs in igen**.
3. Öppna en vanlig webbsida och klicka på Moreillons ikon. Översikten körs direkt.

Granskningen läser den renderade HTML-koden i den öppna fliken. Den gör inga externa API-anrop. Schemafliken kontrollerar JSON-LD-syntax och visar upptäckta typer. Om Google kan visa ett utökat sökresultat behöver kontrolleras separat.

## Ett exempel på en granskning

Öppna **Översikt** för att se vilka fält som behöver granskas. Om en sida exempelvis har `noindex`, hittar du taggens faktiska värde under **Robots-meta**. Öppna **Rubriker** för att läsa H1–H6 i sidans ordning. Öppna **Schema** för att se typen i varje JSON-LD-block och vilka block som har syntaxfel.

Välj **Spara rapport** för att spara siddata och fynd som JSON. Filen sparas lokalt och kan innehålla webbadresser, länktexter och strukturerad data från sidan.

## Så arbetar tillägget

- **activeTab och scripting** ger tillfällig åtkomst till den öppna fliken när du klickar på tillägget.
- **storage** används av **Före och efter** för att spara en jämförelse i din webbläsarprofil.
- Siddata läses när du öppnar tillägget eller klickar på **Läs om sidan**. Inga konton eller externa API-nycklar krävs.

## Utveckling

Koden körs direkt från `extension/`. `audit-data.mjs` läser den renderade sidan och tar fram granskningspunkterna. `popup.mjs` visar resultatet. Ladda om tillägget i tilläggshanteraren efter en ändring.
