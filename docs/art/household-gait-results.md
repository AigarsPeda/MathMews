# Aleksa un Mijas kustības pēc labojumiem

[Jaunais salīdzinājums ar garāku soli un koriģētu skrējiena stāju](household-gait-followup.md) · [Jaunais video, 48 s](household-gait-followup.mp4)

Šeit aprakstīta iepriekšējā versija.

[Salīdzinājums pirms un pēc, 1 min 19 s](household-gait-before-after.mp4) · [Sākotnējais gaitas novērtējums](household-gait-review.md)

**Visvairāk mainījies skrējiens.** Iepriekš abiem tēliem augšstilbs visu ciklu palika priekšā gurnam, bet pirms piezemēšanās celis pilnīgi iztaisnojās. Tagad atspērienam seko kājas vēziens atpakaļ, papēža pacelšana un ceļa iznešana uz priekšu. Abiem tēliem augšstilbs aiziet 17,9° aiz vertikāles. Izvēlētajā cilvēka ierakstā tas aiziet 18,7°.

![Aleksa skrējiena salīdzinājums ar cilvēka kustības ierakstu](household-run-comparison.webp)

## Ko skatīties video

| Sākums | Kustība | Kam pievērst uzmanību |
| --- | --- | --- |
| 0 min 00 s | Iešana profilā | Plecu un gurnu pretēja rotācija, elkoņi, papēža pacelšana |
| 0 min 08 s | 3,70 m un 47 cm gājieni | Abu versiju sākums sakrīt. Var salīdzināt ātrumu un pēdējā soļa ilgumu |
| 0 min 16 s | Skrējiens palēninājumā | Cik tālu augšstilbs aiziet aiz gurna un kā saliecas celis |
| 0 min 23 s | Pietupiens, sniedzoties pēc priekšmeta | Pēdas paliek uz grīdas. Grafiks rāda abu ceļu vidējo saliekumu |
| 0 min 30 s | Apsēšanās un piecelšanās | Pirms piecelšanās rumpis virzās uz priekšu, kamēr gurni vēl balstās uz sēdekļa |
| 0 min 39 s | Lēciens un pagrieziens | Iesēšanās pirms lēciena, piezemēšanās un balsta maiņa pagriezienā |
| 0 min 51 s | Nešana, šķīvja pacelšana, dzeršana, laistīšana, slaucīšana | Kā rokas seko priekšmetam, kad mainās ķermeņa balsts |
| 1 min 11 s | Stiepšanās un sveiciens | Rumpis, plecs un plauksta pabeidz kustību dažādos brīžos |

Video izmantoti abu versiju spēles GLB modeļi ar apģērba deformācijām. Telpas gājienos un darbībās ar priekšmetiem pozas aprēķina spēles kustību un kontaktu kods. Vienkāršotajā skatā izmantots atsevišķs 3D renderētājs. Apgaismojums un kamera atšķiras no tālrunī redzamā. Skrējiens ir abu modeļu klips. Dzīvokļa maršrutos spēle turpina izmantot iešanu. Salīdzinājumā skrējiena cikls ilgst 0,75 s un ir parādīts divreiz lēnāk.

## Mērījumi

Tabulā norādīta vidējā absolūtā leņķa novirze no izvēlētā kustības piemēra. Mazāka vērtība nozīmē tuvāku atbilstību šim ierakstam. Tas nav vispārīgs animācijas kvalitātes vērtējums.

| Kustība un leņķis | Alekss pirms | Alekss pēc | Mija pirms | Mija pēc |
| --- | ---: | ---: | ---: | ---: |
| Iešana, augšstilbs pret vertikāli | 4,2° | 3,7° | 2,9° | 3,4° |
| Iešana, celis | 8,9° | 6,0° | 7,9° | 5,3° |
| Iešana, augšdelms pret vertikāli | 11,6° | 1,3° | 11,6° | 1,0° |
| Iešana, elkonis | 8,4° | 1,1° | 10,6° | 1,5° |
| Skrējiens, augšstilbs pret vertikāli | 14,6° | 1,4° | 14,1° | 1,2° |
| Skrējiens, celis | 9,1° | 2,2° | 10,3° | 1,8° |
| Skrējiens, augšdelms pret vertikāli | 17,1° | 2,9° | 18,0° | 2,9° |
| Skrējiens, elkonis | 23,9° | 1,5° | 24,5° | 1,8° |
| Pietupiens, abu ceļu vidējais saliekums | 9,1° | 3,4° | 12,6° | 3,4° |

**Lielākā redzamā atšķirība saglabājas iešanā.** Dzīvoklī tēli iet lēnāk un īsākiem soļiem. Aleksa augšstilbs aiziet 6,7° aiz vertikāles un Mijas 6,4°, salīdzinot ar 15,7° ierakstā. Mijai vidējā novirze tieši šajā leņķī palielinājās par 0,5°. Saglabāju īsāko soli, lai viņa varētu piezemēties ar pēdu priekšā celim un balsta laikā nevilktu pēdu pa grīdu.

47 un 48 cm taisnā gājienā abiem tagad ir trīs pēdu pacēlieni un pie 60 kadriem sekundē līdz gatavībai paiet 1,13 s. Iepriekš bija četri un trīs pacēlieni ar aptuveni 0,6 s starpību. Pārbaudot 39 un 40 cm, laika starpība saruka līdz 0,08 s. 3,70 m gājienā galvas vertikālā kustība ir 22,0 mm Aleksam un 20,6 mm Mijai. Abu tēlu potītes nobīde pilna pēdas balsta posmā bija mazāka par 0,1 mm.

## Kā iegūti salīdzinājumi

- Iešanai un skrējienam izvēlēts viens pilns vienas kājas cikls no [CMU Graphics Lab datubāzes](https://mocap.cs.cmu.edu/search.php?subjectnumber=35). Izmantoti [BVH kustību dati](https://github.com/una-dinosauria/cmu-mocap/tree/master/data/035) no 35_01 un 35_17. Pēc sākuma pozas izlaišanas izmantoti intervāli 145–279 un 33–123, beigu kadru neieskaitot. Pirmā saskare ar zemi noteikta aptuveni pēc pēdas un ceļa trajektorijas.
- Modeļu pozas mērītas 60 reizes sekundē. Iešanai izvēlēti 3,70 m gājiena 60.–235. kadri. Vienas kājas un tās pašas puses rokas leņķi interpolēti pēc soļa fāzes. Salīdzināta augšdelma un augšstilba projekcija sānskatā, ceļa un elkoņa saliekums aprēķināts telpā. Iztaisnota locītava atbilst 0°. Kustību piemēri izmantoti arī regulēšanā, tādēļ šis salīdzinājums raksturo atbilstību izvēlētajiem piemēriem.
- Pietupienam izmantota [OpenCap demonstrācijas datne](https://github.com/opencap-org/opencap-processing/blob/main/Moco/exampleSquat/squats1_videoAndMocap.mot) un [metodes apraksts](https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1011462). Klipa `lower` 0., 45. un 97. kadrs pieskaņots laika atzīmēm 3,20 s, 3,97 s un 4,60 s. Starp punktiem laiks mainīts lineāri. OpenCap ierakstā cilvēks veic pietupienu. Spēlē tēls vēl sniedzas pēc priekšmeta, tāpēc salīdzināti ceļi. Īstajā darbībā roku un kāju pozas pielāgo plaukta augstumam.
- Apsēšanās un piecelšanās secībai izmantots [CMU 86_10](https://github.com/una-dinosauria/cmu-mocap/tree/master/data/086), lēcienam [49_02](https://github.com/una-dinosauria/cmu-mocap/tree/master/data/049). Video skeleta kustība pieskaņota galvenajiem brīžiem. Sēdekļa augstums, roku uzdevums un lēciena augstums atšķiras. Pārējām darbībām vērtēts balsts, satvēriens, apģērbs un pārejas spēlē.
- Papildu video par gaitas fāzēm un skriešanu ir [Stenfordas lekcija par iešanas ciklu](https://www.youtube.com/watch?v=LAOS8I6dFy4) un [lekcija par skriešanu](https://www.youtube.com/watch?v=Iz6t9ZnviiQ). Leņķu tabulai izmantotas locītavu koordinātas un OpenCap dati.

Cilvēku kustību dati iegūti no [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/). Datu vākšanu atbalstīja NSF grants Nr. 0196217.

## Kas mainīts projektā

Abos modeļos izmaiņas skar 26 no 32 klipiem. Pozas pārbaudītas arī pārējos sešos klipos `look`, `eat`, `bath`, `hug`, `lie` un `wake`. To pamata kustības saglabātas. Izmaiņas neveido jaunas izvēlnes darbības. Pietupiens ir daļa no zemu novietota priekšmeta paņemšanas un rotaļas.

- [Blender kustību ģenerators](../../scripts/3d/household_motion.py) veido locītavu kustības. Kontaktu ziņā jutīgajiem klipiem saglabāts katrs kadrs pie 60 Hz. Pārējiem saglabāts 20 Hz solis.
- [Gaitas parametri](../../constants/household-gaits.json), [soļu plānošana](../../utils/household-steps.ts), [kāju pozas](../../utils/native-household-legs.ts) un [priekšmetu kustības](../../utils/household-props.ts) nosaka, kā klips pielāgojas telpai.
- [Pozu pārbaudes](../../scripts/check-household-poses.mjs) aptver arī skrējiena atbalstu, saliekumu, piecelšanās secību un īsu pieeju laiku. [Atkārtošanas instrukcija](../../prototypes/household/README.md) apraksta modeļu eksportu un spēles pārbaudes.


## Pārbaudes pēc eksporta

Pārbaudīti abi GLB faili. Izpildītas `check-household-poses.mjs`, `check-household.mjs`, `check-household-bedtime.mjs` un `check-household-layouts.mjs` pārbaudes. Izkārtojumu pārbaudē bija 320 sēdēšanas varianti, tostarp 60 uzkāpšanas uz augsta sēdekļa. Īsie gājieni papildus mērīti ar `review-walk.mjs` pie 30, 60 un 120 Hz. Jaunās animācijas palielina abu spēles modeļu kopējo izmēru par aptuveni 2,1 MB.
