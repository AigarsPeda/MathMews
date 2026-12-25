# Aleksa un Mijas roku vēziens un stāja ejot

[Skatīties 45 sekunžu video](household-walk-arms.mp4) · [Iepriekšējais salīdzinājums](household-gait-followup.md)

[Jaunākais salīdzinājums par plaukstu un augšdelmu kustību lēnā gaitā](household-slow-arm-swing.md)

**Stāja pēc pārbaudes spēlē.** Zemāk redzamajā versijā abi ejot atgāzās, tāpēc no istabas kameras izskatījās, ka viņi iet ar gurniem pa priekšu. Pēc rumpja un roku vēziena korekcijas 3,70 m gājienā līnija no gurnu vidus līdz plecu vidum Aleksam vidēji noliecas 2,59° uz priekšu un Mijai 2,67°. `node scripts/check-household-poses.mjs` mēra šo leņķi vienmērīgā solī un pārbauda arī atbalsta pēdas slīdēšanu.

![Alekss un Mija iet 3,70 m pirms un pēc izmaiņām](household-walk-arms.webp)

**Vislabāk atšķirību var redzēt pie 22,5 s.** Mijas labā plauksta iepriekš gandrīz visu laiku atradās priekšā gurnam. Tagad tā aiziet aiz gurna un turpina kustību, kamēr elkonis jau sāk mainīt virzienu. Grafikā zilā līnija rāda cilvēka kustību, oranžā un zaļā rāda spēles kustību pirms un pēc labojuma. Zem nulles plaukstas locītava atrodas aiz tās pašas puses gurna.

| Sākums | Skats |
| --- | --- |
| 0 s | Abi tēli profilā spēles tempā, no pirmā soļa līdz apstāšanās brīdim |
| 5,5 un 10,5 s | Alekss un Mija līdzās cilvēka kustības ierakstam. Līnija savieno gurnu un plecu viduspunktus |
| 15,5 un 19 s | Aleksa labā un kreisā roka tuvplānā |
| 22,5 un 26 s | Mijas labā un kreisā roka tuvplānā |
| 29,5 s | Palēnināts pretskats |
| 34,5 un 41,4 s | Pagrieziens ap stūri un īss gājiens no mugurpuses |

Abas versijas izmanto vienu maršrutu un kameru. Kreisās rokas tuvplāns ir spoguļskatā, lai tēls vienmēr ietu pa labi. Video veidots no spēles 3D modeļiem un spēles aprēķinātajām pozām. Apgaismojums un kamera izveidoti salīdzinājumam. Pārbaude uz fiziska tālruņa nav veikta.

## Kustību izmaiņas

Iepriekš pleci atradās priekšā gurniem, un spēles kustību kods jau animētajam vēzienam pievienoja vēl vienu pagriezienu. Plecu līnijas kopējais pagrieziens ap vertikālo asi Aleksa gaitā bija aptuveni 20°, Mijas gaitā 21°. Tagad abiem tas ir 9,3°. Cilvēka ierakstā tas ir 10,2°.

Pēc četru variantu salīdzināšanas katrai rokai pielāgots augšdelma un apakšdelma virziens, ņemot vērā rumpja pagriezienu. Īsos soļos un bremzējot vēziens samazinās. Sānskatā līnija no gurnu vidus līdz plecu vidum iepriekš bija noliekta ap 3,7° uz priekšu. Tagad tā ir aptuveni 6,8° atpakaļ, cilvēka paraugā 6,9° atpakaļ. Šis ir divu punktu savienojuma leņķis, kas ir atkarīgs arī no skeleta proporcijām.

### Vidējā absolūtā novirze no cilvēka ieraksta CMU 35_01

Mazāks skaitlis nozīmē tuvāku sakritību attiecīgajā soļa fāzē. Rokas salīdzināja atsevišķi un pēc tam aprēķināja abu pušu noviržu vidējo vērtību.

| Mērījums | Alekss pirms | Alekss pēc | Mija pirms | Mija pēc |
| --- | ---: | ---: | ---: | ---: |
| Rumpja slīpums | 10,53° | 0,34° | 10,57° | 0,33° |
| Augšdelma leņķis sānskatā | 3,46° | 1,20° | 3,47° | 1,48° |
| Elkoņa saliekums telpā | 2,00° | 1,00° | 2,65° | 0,98° |
| Apakšdelma leņķis sānskatā | 4,52° | 1,04° | 3,03° | 1,31° |
| Plaukstas novietojums iešanas virzienā, % no rokas garuma | 14,91 | 3,22 | 17,36 | 4,08 |

### Cik ilgi plauksta atrodas aiz gurna

| Soļa cikla daļa | Alekss pirms → pēc | Mija pirms → pēc | CMU 35_01 |
| --- | ---: | ---: | ---: |
| Labā roka | 18 % → 34 % | 4 % → 31 % | 41 % |
| Kreisā roka | 18 % → 43 % | 5 % → 40 % | 49 % |

Abiem tēliem plaukstas vēl atgriežas priekšā gurniem agrāk nekā paraugā. Pārbaudot piecus citus tā paša cilvēka gājienus (35_02–35_06), vidējā rumpja slīpuma novirze saruka no 9,6–9,7° līdz 1,1–1,2°, augšdelma novirze no 4,3–4,4° līdz 2,5–2,8°.

Trīs citu cilvēku lēnākos gājienos (07_04, 16_34, 37_01) plaukstas novirze saruka no 21,9 līdz 11,3 % no rokas garuma Aleksa gaitā un no 24,3 līdz 12,2 % Mijas gaitā. Rumpja slīpuma novirze abiem saruka līdz aptuveni 2,4°. Augšdelma leņķa novirze šajā grupā pieauga no 4,8° līdz 5,6° Aleksa gaitā un no 4,9° līdz 5,6° Mijas gaitā. Piemēram, 07_04 kreisā augšdelma vēziens aptver 37°, bet pamatparaugā aptuveni 16°.

## Kā salīdzināts

- Izmantoti [CMU Graphics Lab](https://mocap.cs.cmu.edu/) cilvēku kustību dati, [BVH faili](https://github.com/una-dinosauria/cmu-mocap) un [ierakstu saraksts](https://github.com/una-dinosauria/cmu-mocap/blob/master/cmu-mocap-index-text.txt). Datubāzes izveidi atbalstīja NSF projekts Nr. 0196217. Zilais skelets atveido cilvēka ierakstu 35_01 ar 120 paraugiem sekundē. Izlaižot sākuma pozu un skaitot no nulles, izmantoti 145.–278. kadri.
- Spēlē mērīts 3,70 m taisns gājiens ar 60 paraugiem sekundē pēc visu pozas korekciju piemērošanas. Salīdzināšanai atlasīti 60.–235. kadri vienmērīgā gaitā. Salīdzināts viens pilns cikls starp vienas pēdas piezemēšanās reizēm, interpolējot spēles kustību pēc soļa fāzes. Cilvēks iet ātrāk attiecībā pret kājas garumu. Spēlē saglabāts Aleksa ātrums 0,82 m/s un Mijas ātrums 0,79 m/s.
- Plaukstas novietojumu mēra no attiecīgās gūžas locītavas iešanas virzienā un dala ar augšdelma un apakšdelma garumu summu. Abu roku mērījums palīdz atšķirt rumpja un plecu ietekmi no izmaiņām elkonī.
- Taisnos 3,70 m un 1,80 m gājienos ar pagriezienu beigās pārbaudīti dienas un nakts tērpi. Mazākā izmērītā sānu atstarpe starp plaukstas virsotni un apģērba virsmu bija 6,6 mm. Izlase veikta ik pēc diviem kadriem pie 60 Hz.
- Kāju locītavu un pēdu pozas sakrita ar iepriekšējo versiju gan taisnā un īsā gājienā, gan līkumā. Skrējiena un bļodas nešanas ierakstos visu locītavu transformācijas sakrita. Pārbaudītas arī pārejas uz mēbelēm, mijiedarbība ar priekšmetiem un telpu izkārtojumi.

[Blender kustību ģenerators](../../scripts/3d/household_motion.py) · [Spēles kustību korekcijas](../../utils/native-household-gestures.ts) · [Pozu pārbaudes](../../scripts/check-household-poses.mjs)
