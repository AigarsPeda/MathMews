# Kaķa sprints un satikšanās lielajā dzīvoklī

[Četru sekunžu video](sprint.mp4) · [Pirms un pēc](compare.jpg) · [Soļi no sāna](stride.jpg) · [Līkums no augšas](above.jpg) · [Iepriekšējais vērtējums](../apartment-dash-2026-12-30/README.md)

Video ir [7,95 m skrējiena](route.log) rekonstrukcija ar spēles modeli un tā kaulu pozām. Blender atveidoja katru otro 60 Hz simulācijas soli. Abi skati rāda vienu un to pašu skrējienu. Kadru numerācija attēlos sākas ar nulli. Klips neparāda tālruņa grafikas veiktspēju.

## Kas mainījās

Salīdzinājuma 27. kadrā kaķis sniedzas tālāk ar priekšķepām. 31. kadrā tas saliec muguru un pakaļķepas paiet priekšķepām garām pa ārpusi. 52. kadrā kaķis ar ārējo pakaļķepu atgūst saķeri un nolaiž gurnus. Skatā no augšas 42.–53. kadrā var izsekot iegurņa un astes kustībai pret līkuma līniju.

![Kaķa ķepu un gurnu pozas pirms un pēc labojuma](compare.jpg)

27. kadrā attālums starp tālāko priekšķepu un pakaļķepu kustības virzienā pieauga no 590 līdz 639 mm. 52. kadrā iegurnis noslīdēja 23 mm zem krūšu līmeņa agrāko 5 mm vietā. Bremzējot 94. kadrā attālums starp kreisās puses ķepu centriem pieauga no 17 līdz 100 mm. Šie skaitļi attiecas uz konkrētiem kadriem. Tabulā apkopoti atsevišķu testu maksimālie mērījumi.

| Mērījums | [Pirms labojuma](baseline.log) | [Pēc labojuma](gaits.log) |
|---|---:|---:|
| Priekšķepas tālākais izvirzījums aiz galvas locītavas lidojuma laikā 7 m sprintā | 43,9–45,0 mm | 95,8–96,7 mm |
| Cik zemu zem krūšu līmeņa nosēžas gurni, atgūstot saķeri | 4,5–10,5 mm | 22,9–29,5 mm |
| Astes gala lielākā kustība attiecībā pret pamatni 1/30 sekundes laikā ieskrējienā pie 60 Hz | 48,9–49,2 mm | 37,8–38,4 mm |

Taisnē kaķis sasniedza 3,50 m/s. Divu metru rādiusa līkuma vidū tas skrēja ar 2,68–2,72 m/s. Ārējās pakaļķepas lielākais slīdējums vienā atbalsta fāzē bija 6,1–7,0 cm. Mērījumi aptver abus virzienus pie 30, 60 un 120 Hz. Astes kustība pie 120 Hz vienā virzienā pieauga par 0,2 mm. Skaitļi raksturo spēles modeli. [Avoti un animācijas parametri](../../art/cat-motion-study.md).

Taisnē un divos līkumos pārbaudīti septiņi simulācijas ritmi, tostarp 90 Hz un divas mainīgu intervālu secības. Mazākais attālums starp vienas puses priekšķepas un pakaļķepas centriem bija 83,7 mm. Šis mērījums neizslēdz atsevišķus modeļa virsmu saskares gadījumus.

## Ceļa meklēšanas ātrums

[Salīdzinājumā](grid.log) ar 114 objektiem un 1200 pieprasījumiem pirms un pēc optimizācijas sakrita visi 669 atrastie ceļi un 531 atteikums. Aizņemta mērķa gadījumā kaķa ceļa meklēšana beidzas uzreiz. Citādi meklēšana var beigties, tiklīdz atrasts mērķim tuvākais iespējamais režģa punkts. Agrāk tā turpinājās arī tad, ja mērķis bija tuvu rūtiņas stūrim.

Node testā, pamīšus izsaucot abas versijas, kopējais laiks samazinājās no 6560 līdz 4239 ms. Mediāna saruka no 2,149 līdz 0,375 ms, bet 95. procentile no 25,110 līdz 23,686 ms. [Atkārtojumā](grid-repeat.log) 95. procentile bija 25,496 ms. Šis mērījums aptver vienu ceļa meklēšanas funkciju. Pilna apvedceļa plānošana var prasīt vairākus izsaukumus. Paralēli darbojās citi testi.

## Satikšanās ar suni

Ja suns ir beidzis ostīt un stāv kaķa ceļā, tas sāk meklēt brīvu vietu sāņus jau divu metru attālumā. Pārbaudē suns palika vietā, kad kaķis skrēja tam garām vai attālinājās. Kamēr suns iet, tas var pāriet rikšos, ja kaķis to panāk tajā pašā ejā. Durvīs abi dzīvnieki var turpināt kustību arī tad, kad kaķis jau ticis sunim līdzās.

Gara skrējiena laikā kaķis var saglabāt vairāk ātruma brīvajos līkumos. Ātrumu joprojām ierobežo plānotā trajektorija, nogurums un tuvumā esošie iemītnieki. Papildu rezervi izmanto tikai trasēs, kuras pilnībā ved pa grīdu. Ja trasē ir lēciens, izmaiņas agrākā posmā var ietekmēt, vai kaķis un suns nonāk pie dīvāna vienlaikus. Pārbaudē ar četrām pāri mēbelēm zīmētām līnijām suņa parādīšanās laiku mainīja no 13,60 līdz 13,65 sekundēm. Pirmajā gadījumā kaķis pielāgoja ieskrējienu, otrajā turpināja sākotnējo lēcienu.

## Pārbaudes lielajā dzīvoklī

Visi 304 skrējieni sasniedza finišu. Daļa scenāriju atkārtojas ar atšķirīgu iemītnieku kustības sākumu vai reakcijas aizkavi. Četri papildu testi pārbaudīja tikai zīmējumu.

| Sērija | Pabeigti skrējieni | Lielākais kopējais gaidīšanas laiks vienā skrējienā | Mazākais attālums starp tēlu atskaites punktiem |
|---|---:|---:|---:|
| [Pamattrases](challenges.log) | 160/160 | 0,42 s | 0,65 m |
| [Nakts pie vannasistabas](night.log) | 123/123 | 0,23 s | 0,64 m |
| [Atgriešanās līkumā](bend.log) | 21/21 | 0,07 s | 0,71 m |

Gaidīšana ir to soļu summa, kuros satiksmes dēļ kaķim noteikts nulles ātrums. Ieskaitot arī apgriešanos un citus lēnos posmus, ilgākais nepārtrauktais laiks zem 0,1 m/s bija 1,28 s. Attālums starp atskaites punktiem nerāda precīzu atstarpi starp modeļu virsmām.

Pamatsērijā bija 68 situācijas pie ledusskapja un 41 sastapšanās ar suni durvīs. Atsevišķi pārbaudītas 432 atgriešanās durvīs, astoņi ceļa došanas gadījumi un piecas suņa reakcijas. Līkumā mainījām kustības sākumu ar 0,05 s soli. Nakts sērijā izmantojām 50, 150 un 250 ms aizkavi. Nakts sērija izpildīta pirms pēdējām izmaiņām grīdas trasēs un suņa reakcijā pēc ostīšanas. Šajās nakts trasēs ir lēcieni, un suns gaida.

55,7 m trasē ar suni pie finiša laiks saruka no [36,2 s](../apartment-dash-2026-12-30/challenges.log) līdz 33,6 s, gaidīšana no 1,18 s līdz nullei. [Salīdzinājumā ar tukšu dzīvokli](compare.log) šī trase aizņēma par 0,86 s ilgāk. No sešiem salīdzinājumiem visvairāk laika prasīja apvedceļš pie ledusskapja. Kaķis negaidīja, tomēr aizskrēja līdz 2,15 m sāņus no sākotnējās līnijas un finišēja 11,4 sekundēs agrāko 7,4 sekunžu vietā.

[Satiksmes pārbaudē](traffic.log) ar 114 objektiem un 31 242 simulācijas soļiem mājinieku kustības un kaķa pārvietošanās aprēķini kopā 95 % soļu aizņēma līdz 0,020 ms. Apvedceļa meklēšanai 95. procentile bija 31,928 ms. Tas pārsniedz viena kadra 16,7 ms budžetu pie 60 kadriem sekundē. Mērīts Node vidē paralēli citiem testiem.

## Zīmēšana un skati

[Pārbaudēs](interactions.log) ar 56 kameras pārbīdēm un 43 istabu pārejām 20 451 ikonas pozīcijas salīdzinājumā novirze no mēbeles bija 0,00 px. Zīmētās līnijas novirze no pirksta trajektorijas bija 0,86 px. Pārbaudīti arī 1152 vilcieni ar trīci, 192 nokāpšanas no plaukta, 2646 pieskārieni abos skatos un 3510 skata maiņas kadri. Tie ir ģeometrijas un simulācijas testi. Tie nemēra, cik ilgi tālrunis gatavo katru kadru.

## Atkārtošana

```sh
node scripts/check-apartment-trail-gaits.mjs
node scripts/check-apartment-trail-challenges.mjs
node scripts/check-apartment-trail-challenges.mjs --bend-sweep
node scripts/check-apartment-trail-challenges.mjs --night-sweep
node scripts/check-apartment-trail-challenges.mjs --compare tour dogAtBend dogLeaving dogDoor-1.9 fridge-5.45-2.1 bath-night-late-6.35
node scripts/check-apartment-trail-traffic.mjs
node scripts/check-apartment-trail-traffic.mjs grid
```
