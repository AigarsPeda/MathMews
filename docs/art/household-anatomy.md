# Aleksa un Mijas muskuļi, saites un roku vēziens

2026. gada 28. decembris. [Gaita pirms un pēc izmaiņām](../../prototypes/household/cafe/household-motion-comparison.mp4). Video rāda abu spēles GLB modeļu kustības ar aprēķinātām locītavu pozām. Kamera seko katram tēlam. Apgaismojums un fons ir izveidoti salīdzinājumam. Video nav ierakstīts telefonā.

[Jaunais pirkstu skelets, mugurkauls un video](household-skeleton.md)

## Ko aprēķina spēle

Katram tēlam ir [316 muskuļu un cīpslu vienības](../../utils/household-anatomy.ts). Katrā pusē ir 48 kājas, 76 rokas un plecu joslas un 34 kakla un rumpja vienības. Atsevišķi uzskaitītas arī viena muskuļa galviņas un daļas, piemēram, deltveida muskuļa priekšējā, vidējā un mugurējā daļa. [252 pasīvās joslas](household-ligaments.md) ietver arī saišu kūlīšus, membrānas un locītavu kapsulu daļas.

[Slodzes sadale](../../utils/household-recruitment.ts) izmanto 64 kustību asis. Katrai vienībai ir sava aktivācija, nogurums, šķiedras garums, saraušanās ātrums un cīpslas vilce. Vienam muskulim ir viens spēks visās locītavās, ko tas šķērso. Piemēram, taisnais augšstilba muskulis vienlaikus palīdz iztaisnot celi un saliekt gūžu. Četros tuvinājuma soļos aprēķina vajadzīgo aktivāciju. Tad [šķiedras un cīpslas modelis](household-muscle.md) aprēķina faktisko vilci ar soli līdz 1/120 s. [Locītavu modelis](../../utils/household-dynamics.ts) pieskaita saišu pretestību vienreiz. Muskuļu nogurums saišu stingumu nemaina.

Pozas pamatā joprojām ir animācijas klips. Aprēķinātais spēku līdzsvars maina pozu, soļa tempu, iegurņa augstumu un sniegšanos. Pēdu atbalstam un priekšmeta satvērienam ir prioritāte. Skaitļi attiecas uz 3D dzīvokli. Katrai plaukstai ir 15 atsevišķi pirkstu kauli, bet mugurkaula 25 posmi vada četrus virsmas punktus. Šī skeleta iespējas ierobežo to, kādas neatkarīgas kustības var parādīt. Spēle nesimulē pilnu cilvēka anatomiju.

## Vai papildu aprēķini padara gaitu dabiskāku

Šis salīdzinājums veikts pirms pirkstu un mugurkaula pārbūves. Mērīta vidējā absolūtā leņķa novirze no cilvēka ierakstiem grādos. Katrā šūnā vispirms ir augšdelms un pēc tam apakšdelms. Mazāka kļūda nozīmē tuvāku atbilstību izvēlētajiem ierakstiem.

| Tēls un gaita | Iepriekšējās 84 grupas | Jaunās vienības un saites | Arī pielāgots plecs un elkonis |
| --- | ---: | ---: | ---: |
| Alekss, parasta | 5,43 / 4,02 | 5,47 / 4,05 | 3,20 / 2,81 |
| Mija, parasta | 5,72 / 4,27 | 5,76 / 4,30 | 3,46 / 3,00 |
| Alekss, lēna | 4,08 / 6,01 | 4,09 / 6,03 | 4,05 / 4,98 |
| Mija, lēna | 4,08 / 6,03 | 4,09 / 6,04 | 4,06 / 5,03 |

Vienību skaita palielināšana viena pati šīs kļūdas nedaudz palielināja. Lielāko uzlabojumu deva [brīvā roku vēziena pielāgošana](../../utils/native-household-dynamics.ts). Klipā plecs bija pārāk tālu uz priekšu. Tagad plecu nedaudz atvirza, augšdelmu un elkoni koriģē atkarībā no ātruma. Korekcija pakāpeniski samazinās, sākot iet, bremzējot un ieejot līkumā. Rokām ar satvēriena mērķi tā netiek lietota. Lēnā gaitā augšdelma mērījums mainās maz. Šī ir pārbaude pret tiem pašiem ierakstiem, kas izmantoti pielāgošanai. Tā neparāda, kā skatītāji vērtētu visas animācijas.

Salīdzinājums aptver 3,7 m taisnu ceļu pie 60 Hz. Parastā gaitā ātrums sasniedz 0,82 un 0,79 m/s, lēnajā izmanto koeficientu 0,82. Abām rokām mēra nogriežņa leņķi pret lejupvērstu vertikāli sānskatā. Parastā gaitā izmanto kadrus 60–235, lēnā izslēdz pirmos 65 un pēdējos 90. Katrai rokai un ierakstam salīdzina 360 vienādos soļa cikla punktos interpolētas vērtības un vidējo aprēķina pēc absolūtās starpības noteikšanas.

Cilvēku dati iegūti no [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) ar [BVH pārveidojumu](https://github.com/una-dinosauria/cmu-mocap). Datubāzes izveidi atbalstīja NSF projekts Nr. 0196217. Pie 120 Hz pēc sākuma pozas izslēgšanas, skaitot no nulles, 35_01–35_06 izmantoti kadri 145–278, 56–192, 55–188, 91–224, 66–203 un 103–240. Lēnai gaitai izmantoti 37_01 (158–312), 16_34 (51–186) un 07_04 (46–223). Tie ir deviņi gaitas cikli, seši no viena dalībnieka.

## Parametri

- [Rajagopal u.c., 2016](https://pubmed.ncbi.nlm.nih.gov/27392337/) un [OpenSim Rajagopal2016](https://github.com/opensim-org/opensim-models/blob/master/Models/Rajagopal/Rajagopal2016.osim) dod 40 vienības katrai kājai. Noapaļots maksimālais izometriskais spēks ņūtonos, optimālais šķiedras garums un nenospriegotas cīpslas garums milimetros.
- Sešas elkoņa vienības izmanto noapaļotus [OpenSim Arm26](https://github.com/opensim-org/opensim-models/blob/master/Models/Arm26/arm26.osim) parametrus. The OpenSim Development Team (J. Reinbolt, A. Seth, A. Habib, S. Hamner), pēc Kate Holzbaur 2004. gada modeļa, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). [Augšējās ekstremitātes modelis](https://pubmed.ncbi.nlm.nih.gov/16078622/).
- Daļai plaukstas un pirkstu muskuļu izmantoti [OpenSim WristModel](https://github.com/opensim-org/opensim-models/blob/master/Models/WristModel/wrist.osim) dati (R. V. Gonzalez, T. S. Buchanan, S. L. Delp, 1997).
- [Kakla muskuļu darbība](https://pubmed.ncbi.nlm.nih.gov/9516695/), [mugurkaula un krūškurvja modelis](https://pubmed.ncbi.nlm.nih.gov/25901907/) un [roku vēziena saistība ar mugurkaula rotāciju](https://pubmed.ncbi.nlm.nih.gov/40291287/) palīdzēja izvēlēties darbības virzienus. [Noguruma koeficienti](household-muscle.md) tiek piemēroti pēc ķermeņa daļas.
- Spēlei aplēsti spēka pleci, papildu muskuļu parametri, neitrālās pozas, saišu stingums un mērogi. Spēka kalibrācijai kāju vienībām lietots koeficients 0,55 un vienībām ar sākuma asi plaukstā vai apakšdelma rotācijā 1,35. Mijai momenta mērogs ir 0,73 un muskuļa spēka pleca mērogs 0,89. Šie koeficienti nav cilvēka mērījumi.

## Atkārtojamās pārbaudes

No projekta saknes palaid šīs komandas.

```sh
node scripts/check-household-muscle.mjs --trace
node scripts/check-household-anatomy.mjs
node scripts/check-household-ligaments.mjs
node scripts/check-household-dynamics.mjs
```

Pēdējais tests ielādē abu tēlu GLB, izlases veidā pārbauda 32 klipus katram, mēra balsta pēdas nobīdi pie 30, 60 un 120 Hz un salīdzina nogurumu slodzē un atpūtā. Ātrai gaitas pārbaudei [saglabāti 24 punkti](../../scripts/fixtures/household-arm-swing.json) katrā ciklā ar precizitāti 0,1°. Izmanto tuvāko spēles kadru, tāpēc pārbaudes rezultāts var nedaudz atšķirties no tabulas. Tests pārbauda matemātiku un animācijas pārveidojumus. Kadru ātrums uz telefona jānovērtē atsevišķi.
