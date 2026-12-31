# Svara pārnese pagriezienos, īsos soļos un apstājoties

2026. gada 28. decembris. Alekss un Mija 3D dzīvoklī. Pirmā soļa modelis aprakstīts [atsevišķi](household-balance.md).

## Kas mainīts

- **Pagriezieni un īsi soļi.** Agrāk iegurnis vienmēr sasvērās par gandrīz vienu un to pašu klipa attālumu. Tagad `steppingSway` to aprēķina no soļa ilguma, stājas platuma un masas centra augstuma. Lēnam solim ir laiks noslogot balsta kāju, ātram nav.
- **Apstāšanās.** Agrāk iegurnis palika virs vecās balsta kājas, apstājās un tikai tad slīdēja uz vidu. Tagad tas sāk atgriezties 0,22 s pirms pēdējās saskares un turpina to vienā kustībā līdz stāvēšanai. Tas notiek tikai tad, ja gājiens beidzas stāvot. Pirms stūra vai pagrieziena svars paliek uz balsta kājas.
- **Gaitas sākums.** Pirmā svara nobīde palielināta par ceturtdaļu. Pēdu atraušanās laiks nav mainīts.
- **Aizšķērsots ceļš tieši pirms mērķa.** Ja atlikuši mazāk nekā 4,5 cm, cilvēks pabeidz kustību no stāvēšanas pozas, un pēdas vada gājiena nospiedumi. Agrāk soļa poza parādījās uz vienu kadru un nākamā pāreja sākās no pilna soļa.
- **Apstāšanās ar krūzi.** Skatīšanās ar priekšmetu rokā ilgst 0,2 s, bet iziešana no soļa 0,26 s. Pāreja no `look` uz `idle` vairs nesāk jaunu klipu pāreju, jo abas pozas ir vienādas.

## Aprēķins

Apgrieztam svārstam ar spiedienu, kas pārmaiņus atrodas zem vienas un otras pēdas, sānu amplitūda ir `4/π · d · ω₀² / (ω₀² + ω²)`. Šeit `d` ir puse stājas platuma, `ω₀² = g / masas centra augstums`, `ω = 2π / soļu pāra ilgums`. Tā ir pirmā harmonika. Reizinātājs 1,25 ir mākslinieciska aplēse, lai kustību varētu saskatīt istabas kamerā. Tas nav mērījums.

## Mērījumi 60 kadros sekundē

Noslodze ir iegurņa attālums no stājas vidus līdz balsta potītei, vidēji visā posmā uz vienas kājas. 0 % ir vidus, 100 % ir tieši virs potītes.

| | Alekss pirms | Alekss pēc | Mija pirms | Mija pēc |
| --- | ---: | ---: | ---: | ---: |
| 90° pagrieziens | 22 % | 32 % | 25 % | 34 % |
| 170° pagrieziens | 22 % | 28 % | 25 % | 31 % |
| 25 cm sāņus ar 60° pagriezienu | 13 % | 21 % | 14 % | 21 % |
| 36 cm solis uz priekšu | 12,8 % | 14,5 % | 12,9 % | 13,8 % |
| 45° pagrieziens | 16,2 % | 16,4 % | 18,7 % | 18,1 % |
| Iegurņa nobīde pēdējās saskares brīdī | 20 mm | 11 mm | 20 mm | 11 mm |
| Lielākais sānu ātrums apstājoties, 3,7 m | 115 mm/s | 62 mm/s | 115 mm/s | 62 mm/s |
| Pirmā svara nobīde | 8,0 mm | 10,0 mm | 7,4 mm | 9,3 mm |

| Lielākā izmaiņa | 30 Hz pirms → pēc | 60 Hz pirms → pēc | 120 Hz pirms → pēc |
| --- | ---: | ---: | ---: |
| Iegurnis vienā kadrā pēc 0,9 s aizšķērsojuma pie mērķa | 16,0 → 5,9 mm | 15,7 → 2,9 mm | 18,2 → 1,5 mm |
| Ceļa ātrums, apstājoties ar krūzi, Alekss | 298 → 250°/s | 596 → 255°/s | 1193 → 262°/s |

Kustību ilgums, soļu skaits un pēdu nobīde nav mainīti.

## Pārbaude

`node scripts/check-household-weight-transfer.mjs` pārbauda 15 kustības pie 30, 60 un 120 kadriem sekundē, stūri, pārtraukšanu pēdējos soļos, aizšķērsojumu tieši pirms mērķa un worklet kodu. Ar `--measure` izdrukā skaitļus, ar `--trace=turn90` katru kadru. `--id=alex` vai `--id=mia` ļauj abus palaist vienlaikus.

## Ierobežojumi

- Ātros 20–36 cm soļos un 45° pagriezienos ieguvums ir mazs. Lielākai svara pārnesei vajadzīgs ilgāks solis.
- Gājiens joprojām sāk virzīties uz priekšu uzreiz. Izteiktākai sagatavošanās kustībai vajadzīga pauze `household-motion.ts`.
- Ja aizšķērsojums ilgst tikai 20–70 ms, soļa poza var būt pārejas vidū. Lielākā izmērītā iegurņa kustība tad ir 6,2 mm vienā 60 Hz kadrā, ja uzreiz seko priekšmeta ņemšana. Ja seko skatīšanās, tā ir 3,7 mm.
- Pēc ilgākas gaidīšanas pie mērķa pēdējā pēda nolaižas ar ceļa ātrumu līdz 438°/s. Parastā gaitā tas ir ap 300°/s.
- Vērtēti spēles GLB modeļi simulācijā. Tālrunī kustība nav skatīta.
