# Aleksa un Mijas apakšdelmu slīpums ierastajā gaitā

[Skatīties video pirms un pēc, 59 s](household-normal-forearm.mp4) · [Iepriekšējais salīdzinājums lēnajā gaitā](household-forearm-walk.md)

[Nākamais salīdzinājums par augšdelmu novietojumu un plaukstu vēzienu uz priekšu](household-normal-arm-reach.md)

**Apturi video pie 7,3 s Aleksam vai 13,3 s Mijai.** Uzreiz pēc labās pēdas piezemēšanās plauksta vēl atrodas aiz gurna. Agrāk tā bija gandrīz tieši zem elkoņa. Tagad elkonis ir mazliet tālāk aizmugurē. Abiem tēliem labā apakšdelma slīpums šajā kadrā mainījās no 2° uz 8°. Cilvēka ierakstā tas ir 12°.

![Alekss un Mija ierastajā tempā pirms un pēc izmaiņām](household-normal-forearm.webp)

## Ko vērot video

| Sākums | Skats |
| --- | --- |
| 0 s | Abi tēli spēles tempā. Katrā pārī iepriekšējā versija ir pa kreisi. |
| 5,5 un 11,5 s | Alekss un Mija līdzās cilvēka kustības ieraksta skeletam. Visi trīs rāda vienu soļa fāzi. |
| 17,5 un 21 s | Aleksa labās un kreisās rokas tuvplāni. Kreisā roka parādīta spoguļskatā. |
| 24,5 un 28 s | Mijas labās un kreisās rokas tuvplāni. |
| 31,5 un 38,4 s | Pagrieziens ap stūri un īsa pieiešana 94 cm attālumā. |
| 42,3 un 48,8 s | Iepriekš saglabātā lēnā gaita un ierastais temps pretskatā. |
| 53,8 s | Palēnināts sānskats bez atzīmēm. |

Pārtrauktā līnija iet vertikāli lejup no elkoņa. Augšējā grafikā pozitīvs leņķis nozīmē, ka plaukstas locītava ir elkonim priekšā. Apakšējā grafikā vērtības zem nulles nozīmē, ka tā ir aiz tās pašas puses gūžas locītavas. Zilā līkne rāda cilvēku, oranžā un zaļā rāda tēlu pirms un pēc labojuma.

## Salīdzinājums ar cilvēka gaitu

Tabulā redzama apakšdelma slīpuma vidējā absolūtā novirze no cilvēka ieraksta. Mazāka vērtība nozīmē tuvāku sakritību. Ierastajam tempam izmantoju sešus viena cilvēka gājienus. Labojumu pielāgoju pirmajam un pārbaudīju vēl piecos. Katrā no sešiem gājieniem novirze samazinājās abiem tēliem.

| Paraugs | Alekss pirms → pēc | Mija pirms → pēc |
| --- | ---: | ---: |
| Video redzamais 35_01 | 9,98° → **5,55°** | 10,27° → **5,84°** |
| Pārējie pieci, 35_02–35_06 | 8,80° → 4,51° | 9,09° → 4,78° |
| Visi seši vidēji | 9,00° → **4,69°** | 9,29° → **4,95°** |
| Lēnā gaita, 37_01 | 2,09° → 2,09° | 2,03° → 2,03° |

Visvairāk mainījās labā roka. Salīdzinājumā ar 35_01 tās slīpuma novirze Aleksam samazinājās no 11,59° līdz 6,39° un Mijai no 11,89° līdz 6,67°. Kreisajai rokai novirze saruka attiecīgi no 8,37° līdz 4,72° un no 8,66° līdz 5,00°.

## Kas mainījās un kur vēl ir atšķirības

[Spēles kustību aprēķinā](../../utils/native-household-gestures.ts) pielāgoju pleca un elkoņa kustību, kad roka iet gar gurnu. Elkonis kustas tuvāk rumpim. Vēziena aizmugurē apakšdelms saglabā slīpumu uz priekšu, un vēziena priekšgalā tas sasniedz 33–34°. Izmēģinot lielāku slīpumu, plauksta pārāk agri nonāca gurnam priekšā vai elkonis palika pārāk saliekts.

Saglabāju nelielu ķermeņa noliekumu uz priekšu. Plecu un gurnu viduspunktus savienojošās līnijas vidējais leņķis pret vertikāli ir 1,63° Aleksam un 1,66° Mijai. Ar tēlu roku proporcijām un šo stāju pilnībā atkārtot cilvēka kustību neizdevās.

| Novirze no 35_01 visā ciklā | Alekss pirms → pēc | Mija pirms → pēc |
| --- | ---: | ---: |
| Augšdelma slīpums | 6,46° → 8,75° | 6,78° → 9,07° |
| Elkoņa saliekums telpā | 1,58° → 1,98° | 1,66° → 1,98° |
| Elkoņa novietojums pret gurnu iešanas virzienā, % no rokas garuma | 7,72 → 5,39 | 7,53 → 5,28 |
| Plaukstas novietojums pret gurnu iešanas virzienā, % no rokas garuma | 4,35 → 5,75 | 4,24 → 5,81 |

Augšdelms ir vairāk vērsts atpakaļ, bet plauksta vēziena priekšgalā sniedzas tālāk par cilvēka paraugu. Aleksa kreisā un labā plauksta aiz gurna pavada attiecīgi 37,5 % un 38,3 % cikla, Mijas plaukstas 36,7 % un 38,3 %. Cilvēka ierakstā tie ir 48,1 % un 41,7 %.

## Metode un pārbaudes

- Pirms izmaiņām saglabāju abu tēlu spēles pozas un pēc labojuma atkārtoju tos pašus maršrutus. Video ir atsevišķs 3D renderējums no spēles modeļiem un aprēķinātajām pozām. GLB faili palika nemainīti. Uz fiziska tālruņa kustību nepārbaudīju.
- Taisnā 3,70 m gājienā Alekss sasniedz 0,82 m/s, Mija 0,79 m/s. Izmantoju 60 pozas sekundē un vienmērīgās gaitas kadrus 60–235, skaitot no nulles. Sānskatā mērīju nogriezni no elkoņa līdz plaukstas locītavai pēc spēles roku un apģērba korekcijām. Vienā ciklā salīdzināju 360 vienmērīgi izvietotus fāzes punktus. Katrai rokai aprēķināju novirzi atsevišķi un tad ņēmu vidējo. Video salīdzinājumā ar cilvēku kustības ir sinhronizētas pēc soļa fāzes.
- Izmantoju [CMU Graphics Lab](https://mocap.cs.cmu.edu/) cilvēku kustību datus, [BVH failus](https://github.com/una-dinosauria/cmu-mocap) un [ierakstu sarakstu](https://github.com/una-dinosauria/cmu-mocap/blob/master/cmu-mocap-index-text.txt). Datubāzes izveidi atbalstīja NSF projekts Nr. 0196217. Pie 120 Hz, izlaižot sākuma pozu un skaitot no nulles, atlasīju 35_01–35_06 kadrus attiecīgi 145–278, 56–192, 55–188, 91–224, 66–203 un 103–240. Lēnajai gaitai izmantoju 37_01 kadrus 158–312.
- [Pozu testā](../../scripts/check-household-poses.mjs) pievienoju abu apakšdelmu slīpuma robežu un laika pārbaudes ierastajā tempā. Pie 30, 60 un 120 Hz mazākais slīpums bija 7,3–7,9° ap 12 % no cikla pēc attiecīgās pēdas piezemēšanās. Lielākais slīpums bija 32,5–34,3° ap pretējās pēdas piezemēšanos. Pie 120 Hz vēziena galā dažos kadros izmērīju plaukstas virziena svārstību zem 0,1 mm.
- Katram tēlam 17 pārbaudītajos piemēros gurnu, ceļu un pēdu pozas sakrita ar iepriekšējo versiju. Pārbaudītajos 65 % un 82 % tempa gājienos, skrējienā un bļodas nešanā sakrita visas saglabātās pozas. Pārbaudīju arī 91 % tempu, īsos soļus, pagriezienu un apstāšanos.
- Abos tērpos pārbaudīju piedurkņu savienojumus pie pleciem un pirkstu attālumu līdz apģērbam. Mērot katru otro kadru pie 60 Hz, mazākā sānu atstarpe 3,70 m gājienā ierastajā tempā bija 6,3 mm.
