# Apple pirkumu pārbaude Latvijā

| Produkts | Veids | Monētas | Latvijas cena |
| --- | --- | ---: | ---: |
| `mathmews_coins_100` | Consumable | 100 | 0,99 € |
| `mathmews_coins_500` | Consumable | 500 | 3,99 € |
| `mathmews_coins_1200` | Consumable | 1200 | 7,99 € |

Cena lietotnē jānolasa no veikala. Skaitļi šeit ir apstiprinātās Latvijas cenas salīdzināšanai.

## App Store Connect pirms pārdošanas Latvijā

- Sadaļā **Business → Agreements** pārbaudi, vai **Paid Apps Agreement** statuss ir **Active**. Norādi [bankas rekvizītus](https://developer.apple.com/help/app-store-connect/manage-banking-information/enter-banking-information/) un aizpildi [U.S. Tax Questionnaire](https://developer.apple.com/help/app-store-connect/manage-tax-information/provide-tax-information/). Apple pieprasa ASV nodokļu formu arī tad, ja monētas pārdod tikai Latvijā. Anketas atbildes nosaka, kuru veidlapu Apple piedāvās.
- Latvija ir ES tirgus. Norādi [tirgotāja statusu](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/) un pabeidz vajadzīgo verifikāciju. Pārbaudi, kuri kontaktinformācijas lauki būs publiski.
- Pārbaudi Latvijas pieejamību atsevišķi spēlei un katrai monētu pakai. [Pirmo šī veida pirkumu](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/) iesniedz Apple pārbaudei kopā ar jaunu spēles versiju. Ja visas trīs pakas paredzētas pirmajā izlaidumā, pievieno visas vienam iesniegumam.

## Pirms pirmā pirkuma

Apple testa paziņojumu RevenueCat jau saņēma. Tas pārbauda savienojumu. Pilnam testam vēl vajag pirkumu ar Apple testa kontu un faktisku monētu parādīšanos makā.

1. Pārbaudi Apple līguma statusu, pirkumu pieejamību Latvijā, produktu lokalizācijas un testa konta reģionu. Izmanto atsevišķu spēles kontu. Apple pierakstīšanās spēlē un Apple pirkuma apstiprināšana ir divas atsevišķas darbības.
2. Profilā `store-sandbox` izmanto Apple publisko RevenueCat atslēgu un testa maku. DEV profils izmanto RevenueCat Test Store. Pārbaudi, vai `CoinPacksTEST` satur visas trīs App Store pakas un tās ir sasniedzamas nepieciešamajā piedāvājumā.
3. Pārbaudi, ka viesim vajadzīga vecāku pārbaude un Apple piesaiste, ka atcelšana saglabā esošo spēli un ka pierakstīšanās pati nesāk pirkumu.
4. Nopērc katru paku testa režīmā. Salīdzini sākuma atlikumu, darījuma ID, webhook rezultātu un jauno atlikumu. Diviem atšķirīgiem pirkumiem jāpieskaita abas pakas. Viena darījuma atkārtojumam atlikums jāsaglabā.
5. Pārbaudi atteikumu, gaidošu apstiprinājumu, tīkla zudumu, aizvērtu lietotni, atkārtotu palaišanu un atmaksu pēc monētu iztērēšanas. Pārbaudi atjaunošanu citā ierīcē un pārliecinies, ka cita konta monētas nepāriet uz šo kontu.
6. Dzēšanu pārbaudi pēdējo ar testa kontu. Apple piekļuves atsaukšana un dzēšana skar visu kontu abās vidēs.

## Pirms publiskas izlaišanas

**Svarīgākais risks ir atšķirīga lietotnes un darījuma vide.** Šobrīd `getWalletEnvironment()` izvēlas maku būvēšanas laikā. Serveris pirkumu piesaista darījuma videi. Ja Apple pārbaudes laikā produkcijas būvējumā rodas sandbox darījums, publiskais maks šo ieskaitījumu neredzēs. Pārbaudi šo gadījumu pirms iesniegšanas un novērs jebkuru neatbilstību. Testa darījums nedrīkst papildināt publisko maku.

- Pārbaudi produkcijas servera paziņojumu adresi Apple portālā un saņemšanu pareizajā RevenueCat lietotnē. Pilno privāto adresi glabā tikai attiecīgo servisu konfigurācijā.
- Apstiprini publisko RevenueCat piedāvājumu un webhook notikumus pirkumiem un atmaksām. Pārbaudi neapstrādāto notikumu un manuālās saskaņošanas procesu pēc [servera instrukcijas](../../supabase/README.md#configure-revenuecat-delivery).
- Pašlaik App Store lietotnei atļauti tikai sandbox darījumi. Publiskie pirkumi jāieslēdz tikai pēc testa un īpašnieka apstiprinājuma. Test Store atstāj tikai sandbox režīmā. Pirms publiskas pārdošanas pārbaudi, ka produkcijas darījumi netiek novirzīti karantīnā.

### Datu pārbaudes vaicājumi

Šīs ir tikai lasīšanas sagataves. Tās nerāda pircēju datus un netiek automātiski izpildītas.

```sql
select app_id, store, environments, active
from public.revenuecat_apps
where app_id in ('appfac51ced58', 'appff09380af7');

select environment, product_id, count(*) as purchases
from public.coin_purchases
where app_id = 'appfac51ced58' and store = 'APP_STORE'
group by environment, product_id;

select state, reason, count(*) as events
from public.revenuecat_events
where state in ('pending', 'quarantined')
group by state, reason;
```

Ja parādās neapstrādāti maksājumi, vispirms apturi jaunu pirkumu piedāvāšanu, saglabā darījumu vēsturi un noskaidro iemeslu. Pēc labojuma saskaņo pirkumus ar servera žurnālu un pārbaudi, vai monētas ieskaitītas vienreiz.
