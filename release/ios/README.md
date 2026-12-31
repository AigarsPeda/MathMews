# Math Mews 1.0.0 izlaidums Latvijā

Šī mape ir lokāla sagatave. Veikala ieraksts, vietne un maksājumu iestatījumi jāpublicē atsevišķi pēc apstiprināšanas.

## App Store Connect

[Apraksti un atslēgvārdi](App-Store.md) · [Norādes Apple pārbaudītājam](Review-notes.txt) · [Privātuma anketa](App-Privacy.md) · [Pirkumu pārbaude](Purchases.md)

| Lauks | Sagatavotā vērtība |
| --- | --- |
| App ID / versija | `com.mathmews.app` · 1.0.0 · pašreizējais lokālais būvējums 2 |
| Izdevējs un atbalsts | Aigars Pēda · aigarspeda@gmail.com |
| Autortiesības | 2026 Aigars Pēda, ja tiesības uz visu saturu ir apstiprinātas |
| Sākotnējais tirgus | Latvija. Monētu pakām jau izvēlēta Latvija. Spēles izplatīšanas valstis vēl jāapstiprina. |
| Cena | Ieteikums ir bezmaksas lejupielāde ar atsevišķiem vienreizējiem pirkumiem. |
| Kategorijas | Ieteikums ir Games → Puzzle un Family, papildu kategorija Education. Par Kids jālemj atsevišķi. |
| Valodas | Spēlē un mājaslapā LV, EN, RU. Veikalā sagatavoti en-GB, en-US un ru. |
| Izlaišana | Ieteicama manuāla izlaišana pēc apstiprinājuma un pirkumu pārbaudes. |
| App Review kontakti | Aigars Pēda · aigarspeda@gmail.com. Pirms iesniegšanas vajadzīgs pārbaudītājam sasniedzams telefona numurs. |

### Meklēšana Latvijā

[Apple lokalizāciju tabulā](https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/) Latvijai norādīta angļu valoda (Lielbritānija). App Store Connect nav atsevišķa latviešu apraksta lauka. Saglabā esošo en-US pamatvalodu un pievieno en-GB. Krievu tekstu izmanto ru lokalizācijai. Tā pieejamība Latvijas veikala skatā nav garantēta.

Virsraksts saglabā zīmolu un pasaka, ka tā ir spēle ar kaķi. Apakšvirsraksts izceļ reizrēķinu un rēķināšanu galvā. Latvijas variantā iekļauti latviski meklējumi, piemēram, “matemātika”, “reizrēķins” un “atņemšana”. Pirmais teikums nosauc visas trīs spēles valodas. Latviskā sākumlapa ir en-GB mārketinga saite. Pārbaudi, vai Apple pieļauj izvēlēto nosaukumu un atslēgvārdus attiecīgajā lokalizācijā.

Vārdi izvēlēti pēc spēles satura un [Apple meklēšanas ieteikumiem](https://developer.apple.com/app-store/search/). Pēc izlaišanas pārbaudi Latvijas App Store Search skatījumu un lejupielāžu attiecību. Pagaidām nav datu par šo frāžu pieprasījumu vai rezultātu pozīcijām.

### Ekrānuzņēmumi

Sagatavo īstus spēles kadrus bez testa informācijas un personas datiem. Piemēroti portreta izmēri ir 1320 × 2868 iPhone un 2064 × 2752 iPad. Lietotne atbalsta abas ierīces. [Apple izmēru tabula](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

| Secība | Kadrs |
| --- | --- |
| 1 | Atvērts reizrēķina uzdevums ar skaidri salasāmām atbildēm. Parādi spēli uzreiz. |
| 2 | Tas pats uzdevums ar atvērtu risinājuma piemēru. |
| 3 | Kaķēns iekārtotā istabā ar guļvietu un rotaļlietām. |
| 4 | Pulksteņa uzdevums, kurā redzamas stundas un minūtes. |
| 5 | Nodarbību izvēle ar atšķirīgiem grūtības līmeņiem. |

Izmanto [lokalizētos virsrakstus](App-Store.md). Katram monētu produktam sagatavo arī atsevišķu pārbaudes kadru ar izvēlēto paku un Apple cenu. Attēlus uzņem pēc tam, kad iPhone testa pirkumi rāda īstos produktus.

## Lokāla sagatavošana

- `npm run release:ios:prepare` atjauno lapas un aprakstus no [pirmavota](metadata.json).
- `npm run release:ios:check` pārbauda lokālos publiskos iestatījumus, tekstu garumu, 359 nodarbības, 3590 uzdevumus katrā valodā, lapu atbilstību un ikonas.
- `npm run release:ios:bundles` secīgi izveido abu veikala profilu JavaScript pakotnes ar vienu Metro kešatmiņu. Pārbauda maka vidi, Apple pierakstīšanos, publiskās atslēgas, privāto vērtību neesamību un visus trīs produktus. Pagaidu pakotnes pēc pārbaudes tiek dzēstas.
- `npm run ios:archive:test` veido TEST arhīvu ar testa maku. `npm run ios:archive:production` veido App Store arhīvu bez lentītes ar produkcijas maku. Abi izmanto lokālo Xcode projektu un saglabā arhīvu mapē `~/Library/Developer/MathMews`. Šīs komandas neveic augšupielādi.
- Ar `-- --verify ceļš/uz/arhīvu.xcarchive` attiecīgā arhīva komanda pārbauda parakstu, ikonas, Apple piekļuves tiesības, pirkumu atslēgu un atkļūdošanas simbolus. Jaunam arhīvam pēc kompilācijas pārbauda arī maka režīmu tajā JavaScript failā, ko saņēma Hermes.

## Kas jāapstiprina pirms iesniegšanas

1. Noteikt ES tirgotāja statusu un pabeigt Apple pieprasīto verifikāciju. Pārbaudīt bankas un nodokļu datus un līguma Paid Apps Agreement statusu.
2. Apstiprināt glabāšanas un dzēšanas kārtību, bērnu datu apstrādi, vecuma anketu, App Privacy un satura tiesības. Izvērtēt eksporta atbilstību pēc faktiskajām bibliotēkām. Apstiprināt valstis, pamatcenu, kategorijas un kontaktus.
3. Pēc atļaujas publicēt [vietni](../../docs/README.md). Pārbaudīt visas HTTPS saites, atbalsta pastkasti, dzēšanas pieprasījuma saņemšanu un atbildi.
4. Uz fiziskas ierīces ar testa kontu pārbaudīt Apple piesaisti, atcelšanu, konta atjaunošanu citā ierīcē un dzēšanu ar Apple piekļuves atsaukšanu. Pārbaudīt pirkumus pēc [pirkumu plāna](Purchases.md).
5. Sagatavot attēlus, izvēlēties unikālu būvējuma numuru, pārbaudīt gala arhīva atļaujas, privātuma pārskatu, simbolus un palaišanu. Pēc atsevišķa apstiprinājuma iesniegt gala versiju [kopā ar pirmajiem monētu produktiem](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/).

Pilns darbu saraksts ir [RELEASE_PLAN.md](../../RELEASE_PLAN.md).
