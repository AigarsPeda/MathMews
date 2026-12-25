# Aleksa un Mijas augšdelmi un plaukstu vēziens ierastajā gaitā

[Skatīties video pirms un pēc, 59 s](household-normal-arm-reach.mp4) · [Iepriekšējais salīdzinājums par apakšdelma slīpumu](household-normal-forearm.md)

**Apturi video pie 5,6 s Aleksam un 11,6 s Mijai.** Abiem labais elkonis iepriekš palika nedaudz aiz pleca, kamēr plauksta sniedzās tālu uz priekšu. Tagad augšdelms šajā brīdī ir 4° uz priekšu, un plauksta ir gurnam priekšā par 28 % no rokas garuma. Cilvēka ierakstā tajā pašā soļa fāzē šie skaitļi ir 6° un 24 %. Pirms izmaiņām tie bija −1° un 34 %.

![Alekss un Mija ierastajā gaitā pirms un pēc roku kustības izmaiņām](household-normal-arm-reach.webp)

## Ko vērot video

| Sākums | Skats |
| --- | --- |
| 0 s | Abi tēli ierastajā spēles tempā. Katrā pārī iepriekšējā versija ir pa kreisi. |
| 5,5 un 11,5 s | Alekss un Mija līdzās cilvēka kustības ieraksta skeletam. Visi trīs rāda vienu soļa fāzi. |
| 17,5 un 21 s | Aleksa labās un kreisās rokas tuvplāni ar mērījumiem. |
| 24,5 un 28 s | Mijas labās un kreisās rokas tuvplāni. |
| 31,5 un 38,4 s | Pagrieziens ap stūri un īss 94 cm gājiens no mugurpuses. |
| 42,3 un 48,8 s | Lēnā gaita un ierastais temps pretskatā. |
| 53,8 s | Palēnināts sānskats bez atzīmēm. |

Biezā līnija savieno plecu ar elkoni. Horizontālā līnija rāda plaukstas locītavas attālumu no tās pašas puses gūžas locītavas iešanas virzienā. Augšējā grafikā pozitīvs leņķis nozīmē, ka elkonis ir plecam priekšā. Apakšējā grafikā negatīvs skaitlis nozīmē, ka plauksta ir aiz gurna. Zilā līkne rāda cilvēku, oranžā un zaļā rāda tēlu pirms un pēc izmaiņām. Kreisā roka parādīta spoguļskatā.

## Cik tālu plauksta sniedzas uz priekšu

Šeit salīdzināts katras rokas tālākais punkts visā ciklā. Tas var atšķirties no konkrētā video kadrā redzamās vērtības. Par rokas garumu pieņēmu augšdelma un apakšdelma garumu summu.

| Tēls | Kreisā plauksta pirms → pēc | Labā plauksta pirms → pēc |
| --- | ---: | ---: |
| Alekss | 34,6 % → **26,1 %** | 34,8 % → **28,7 %** |
| Mija | 34,5 % → **25,6 %** | 34,6 % → **28,2 %** |
| Cilvēks, CMU 35_01 | 24,5 % | 27,7 % |

Arī vēziena aizmugurējā daļa ir tuvāka paraugam. Aleksa kreisā un labā plauksta aiz gurna pavada attiecīgi 46,9 % un 41,9 % cikla, Mijas plaukstas 47,2 % un 43,1 %. Cilvēka ierakstā tie ir 48,1 % un 41,7 %.

## Salīdzinājums visā soļa ciklā

Tabulā redzamas vidējās absolūtās novirzes. Mazāks skaitlis nozīmē tuvāku sakritību. Kustību pielāgoju 35_01 un salīdzināju ar vēl pieciem tā paša cilvēka gājieniem. Abiem tēliem augšdelma slīpuma un plaukstas novietojuma novirzes samazinājās visos sešos salīdzinājumos.

| Mērījums | Alekss pirms → pēc | Mija pirms → pēc |
| --- | ---: | ---: |
| Augšdelma slīpums pret 35_01 | 8,75° → **2,64°** | 9,07° → **2,93°** |
| Plaukstas novietojums pret gurnu, 35_01, % no rokas garuma | 5,75 → **1,45** | 5,81 → **1,28** |
| Augšdelma slīpums, seši gājieni vidēji | 9,75° → **3,67°** | 10,06° → **3,95°** |
| Plaukstas novietojums pret gurnu, seši gājieni vidēji, % no rokas garuma | 4,93 → **2,51** | 4,97 → **2,55** |
| Apakšdelma slīpums, seši gājieni vidēji | 4,69° → 2,79° | 4,95° → 2,98° |
| Elkoņa saliekums telpā, seši gājieni vidēji | 4,15° → 2,36° | 4,15° → 2,37° |

**Kas vēl atšķiras.** Vēziena priekšgalā labais augšdelms sasniedz aptuveni 4° uz priekšu, cilvēka paraugā gandrīz 7°. Atpakaļ plaukstas aiziet par aptuveni 2–3 % rokas garuma mazāk nekā paraugā. Pretskatā īpaši kreisais elkonis paliek tuvāk rumpim. Atšķiras arī roku proporcijas. Aleksam augšdelms veido 46,5 % no rokas garuma, Mijai 45,1 %, cilvēka ierakstā 58,4 %.

## Kā mainījās kustība un pārbaudes

[Spēles kodā](../../utils/native-household-gestures.ts) pārvietoju plecu locītavas nedaudz atpakaļ attiecībā pret krūškurvi un pielāgoju augšdelma un apakšdelma pagriezienu. Izmēģinot arī plecu virzīšanu uz iekšu, elkoņi pārāk piekļāvās rumpim. Gala variantā saglabāju plecu platumu. Kustība pakāpeniski pāriet lēnā gaitā un norimst apstājoties.

Plecu locītavas tagad atrodas tālāk atpakaļ, kamēr krūškurvja un galvas kustība paliek iepriekšējā. Tāpēc [pozu testā](../../scripts/check-household-poses.mjs) atsevišķi pārbaudu krūškurvja asi, galvas novietojumu un plecu nobīdi. Krūškurvja vidējais slīpums uz priekšu abās versijās bija 2,84° Aleksam un 2,87° Mijai. Līnija no gurnu līdz plecu viduspunktam mainījās no +1,63° uz −5,94° Aleksam un no +1,66° uz −6,66° Mijai.

- Salīdzinājumam izmantoju pirms labojuma saglabātās spēles pozas un tos pašus maršrutus pēc labojuma. Taisnais gājiens ir 3,70 m, ierastais ātrums Aleksam ir 0,82 m/s, Mijai 0,79 m/s. Video ir atsevišķs 3D renderējums no spēles modeļiem un aprēķinātajām pozām. GLB faili palika nemainīti. Uz fiziska tālruņa kustību nepārbaudīju.
- Pēc spēles roku un apģērba korekcijām salīdzināju vienmērīgās gaitas kadrus 60–235 pie 60 Hz. Sānskatā mērīju augšdelma leņķi pret vertikāli un plaukstas attālumu no gurna. Abas rokas atsevišķi salīdzināju 360 soļa cikla punktos un tad aprēķināju vidējo. Cilvēka kustību un tēlus video sinhronizēju pēc soļa fāzes.
- Izmantoju [CMU Graphics Lab](https://mocap.cs.cmu.edu/) cilvēku kustību datus, [BVH failus](https://github.com/una-dinosauria/cmu-mocap) un [ierakstu sarakstu](https://github.com/una-dinosauria/cmu-mocap/blob/master/cmu-mocap-index-text.txt). Datubāzes izveidi atbalstīja NSF projekts Nr. 0196217. Pie 120 Hz, izlaižot sākuma pozu un skaitot no nulles, 35_01–35_06 izvēlējos attiecīgi kadrus 145–278, 56–192, 55–188, 91–224, 66–203 un 103–240.
- Pie 30, 60 un 120 Hz pārbaudīju vēziena tālāko punktu un tā laiku, augšdelmu kustību, apakšdelmu slīpumu un lēno gaitu. Pie 120 Hz Mijas labajai plaukstai vēziena aizmugurē saglabājas svārstība zem 0,1 mm.
- Katram tēlam 17 piemēros krūškurvja, galvas, gurnu, ceļu un pēdu pozas sakrita ar iepriekšējo versiju. Pārbaudītajos 65 % un 82 % tempa gājienos, skrējienā un bļodas nešanā sakrita visas saglabātās pozas. Pārbaudīju arī 91 % tempu, īsos soļus, pagriezienu un apstāšanos.
- Abos tērpos piecos maršrutos katram tēlam pārbaudīju piedurkņu savienojumus pie pleciem un pirkstu attālumu līdz apģērbam. Mērot katru otro kadru pie 60 Hz, mazākā sānu atstarpe bija 6,1 mm.
