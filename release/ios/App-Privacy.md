# App Privacy atbilžu sagatave

Pirms iesniegšanas salīdzini katru rindu ar gala arhīva Xcode Privacy Report, Supabase žurnāliem, RevenueCat iestatījumiem un atbalsta pastkastes izmantošanu. Šī ir darba versija. Pārskatu aizpilda par visu lietotni, ieskaitot izvēles iespējas un pakalpojumu sniedzējus.

[Apple datu veidu skaidrojums](https://developer.apple.com/app-store/app-privacy-details/) · [RevenueCat norādes iOS](https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy) · [Kopīgais spēles un vietnes privātuma teksts](../../legal/privacy-policy-content.ts)

**Do you collect data?** Yes. Viesa kontam arī ir pastāvīgs ID. Pēc Apple konta piesaistes to iespējams sasaistīt ar e-pastu. Konta datus anketā ieteicams norādīt kā saistītus ar lietotāju.

| App Store Connect datu veids | Kam tas vajadzīgs | Ieteicamā atbilde un pārbaude |
| --- | --- | --- |
| Identifiers → User ID | Supabase konts, Apple identifikators un RevenueCat App User ID | Linked · App Functionality un Analytics, ņemot vērā RevenueCat klientu pārskatus. |
| Contact Info → Email Address | Apple var nodot e-pastu vai pārsūtīšanas adresi. Atbalsts atbild uz vēstulēm. | Linked · App Functionality. Spēle pieprasa Apple e-pasta atļauju. |
| User Content → Gameplay Content | Saglabātās spēles, kaķēna vārds, istaba, progress, balvas un atlikums | Linked · App Functionality. Kaķēna vārds ir brīvi ievadāms. |
| Purchases → Purchase History | Produkts, pirkums, atkārtotas ieskaitīšanas novēršana un atmaksas | Linked · App Functionality un Analytics. RevenueCat izmanto pirkumu datus arī paneļa pārskatos. |
| Location → Coarse Location | RevenueCat var noteikt valsti pēc IP adreses | Pārbaudi, vai valsti glabā pie klienta profila un izmanto pārskatos. Ja tā ir, norādi Linked un atbilstošos mērķus. |
| User Content → Customer Support | Brīvprātīga sarakste un lietotāja nosūtīti pielikumi | Pārbaudi Apple izņēmuma kritērijus, glabāšanu un piesaisti kontam. Ja izņēmums nav piemērojams, iekļauj App Functionality. |
| Diagnostics, Device ID, Product Interaction | Pēdējie 30 lietotnes kļūdu ieraksti paliek ierīcē, līdz lietotājs tos kopīgo | Pārbaudi SDK un servera žurnālus atsevišķi. Ierīcē glabāta informācija pati par sevi nenozīmē nosūtīšanu. |

Reklāmas izsekošana spēles kodā nav konstatēta. Pirms “Tracking → No” pārbaudi, vai pakalpojumu integrācijas nenodod identifikatorus reklāmas partneriem. Maksājumus apstrādā Apple. Spēle nesaņem kartes datus. Apple pierakstīšanās sistēmas logs neprasa spēlei piekļuvi sejas datiem.

## Pārbaude Xcode projektā

Iepriekšējā TEST arhīvā 1.0.0 (2) ir 16 privātuma manifesti. Neviens nedeklarē reklāmas izsekošanu. RevenueCat SDK deklarē pirkumu vēsturi savas funkcionalitātes nodrošināšanai. Spēle pati sasaista darījumus ar Supabase lietotāja ID, un izdevējam ir pieejami RevenueCat pārskati.

[Expo iestatījumos](../../app.json) un lokālajā Xcode projektā iekļauti četri ar kontu saistīti datu veidi. Tie ir lietotāja ID, e-pasts, spēles saturs un pirkumu vēsture. ID un pirkumiem norādīti arī analītikas mērķi. Vietas noteikšana pēc IP, atbalsts un diagnostika vēl jāpārbauda atsevišķi. Saglabāti piekļuves pamatojumi failu laika zīmogiem, UserDefaults, diska vietai un sistēmas palaišanas laikam. Vecais parakstītais arhīvs paliek nemainīgs.

[Apple manifestu norādes](https://developer.apple.com/documentation/bundleresources/describing-data-use-in-privacy-manifests) · [Expo konfigurācija](https://docs.expo.dev/guides/apple-privacy/)

## Bērnu dati un termiņi

- Auditorijā ir bērni. Vecāku pārbaude prasa ievadīt sešus ciparus pretējā secībā. Tā nevar apliecināt vecumu vai likumiskā pārstāvja piekrišanu. Atsevišķi izvērtē [Apple prasības bērniem paredzētām lietotnēm](https://developer.apple.com/app-store/review/guidelines/#kids-category), tostarp trešo pušu datu apstrādi jau viesa režīmā. Pirms lēmuma par Kids kategoriju nepiesaki spēli konkrētai vecuma grupai veikala tekstā.
- Apstiprini katras apstrādes mērķi un tiesisko pamatu, rīcību bērnu datu gadījumā, pakalpojumu sniedzējus, to reģionus, datu nodošanas nosacījumus un glabāšanas kritērijus. Pēc apstiprināšanas atjaunini visas trīs valodas.
- Aktīvos datus glabā līdz konta dzēšanas pabeigšanai. Daļai maka, darījumu un dzēšanas ierakstu ar ID pašlaik nav automātiska dzēšanas termiņa. Jānosaka, kuri lauki pēc dzēšanas vēl nepieciešami, cik ilgi tos drīkst turēt un kad tos dzēsīs vai anonimizēs. Pārbaudi arī rezerves kopijas, žurnālus, e-pastus un pielikumus.
- [Apple konta dzēšanas norādes](https://developer.apple.com/support/offering-account-deletion-in-your-app/) paredz lietotājam paskaidrot gaidīšanas laiku un apstiprināt dzēšanas pabeigšanu, ja apstrāde prasa laiku. Termiņš vēl nav noteikts. Pirms publicēšanas apstiprini to un ievies paziņošanu arī tad, ja dzēšana paliek gaidīšanas režīmā.

## Atbalsta darbības konta dzēšanas gadījumā

1. Ja lietotne pieejama, iesaki izmantot “Iestatījumi → Dzēst kontu un datus”. Pārliecinies, ka pieprasītājs saprot, ka tiks dzēstas visas šī konta spēles un abi maki. Atmaksa ir atsevišķs process.
2. Ja lietotni nevar atvērt, reģistrē saņemšanas datumu un iekšēju pieprasījuma numuru. Konta ID vai pirkuma čeks viens pats nav īpašumtiesību pierādījums. Izmanto iepriekš verificētu saziņas kanālu vai autentificētu sesiju. Nepieprasi paroles, Apple kodus vai kartes datus. Neizpaud, vai svešs konts pastāv.
3. Ja viesa kontu nevar droši identificēt vai nav iespējams atsaukt Apple piekļuvi, nodod pieprasījumu manuālai izvērtēšanai. E-pasta poga atver vēstules sagatavi. Tā pati kontu nedzēš.
4. Izmanto [esošo dzēšanas procesu](../../supabase/README.md#account-deletion). Pārbaudi Apple atsaukšanu, RevenueCat profila dzēšanu, saglabātās spēles un autentifikācijas ierakstu. Ja statuss ir pending, pārbaudi neveiksmīgo soli un mēģini vēlreiz. Kad process pabeigts, apstiprini iznākumu un paskaidro, kādi ieraksti vēl tiek glabāti.
