# Ko spēj cilvēka ķermenis

Šie skaitļi ir [kermenis.py](../kermenis.py) noteikumu pamatā. Katru jaunu ainu pirms renderēšanas pārbauda ar komandu

```
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender node prototypes/characters-2d/parbaudi-kustibas.cjs namins kalns
```

Viena aina aizņem apmēram 10 sekundes, un nekas netiek renderēts. `--all` pārbauda visas. `render-reactions.cjs` veic to pašu pārbaudi pats un neatļauj renderēt ainu ar kļūdu. Apzinātam izņēmumam ir `--unchecked`.

`python3 prototypes/characters-2d/kermenis.py` pārbauda pašus noteikumus: 49 pozas ar zināmu atbildi, katra abām ķermeņa pusēm.

## Lielākie leņķi

| Locītava | Kustība | Robeža | Avots |
|---|---|---|---|
| Elkonis | saliekšana | 150° | CDC: 150,0° sievietēm, 144,6° vīriešiem |
| Elkonis | atpakaļ | 0–5° | CDC: 4,7° un 0,8° |
| Apakšdelms | plauksta uz leju / uz augšu no rokasspiediena | 82° / 91° | CDC: 82,0° un 90,6° |
| Plauksta | uz delnas pusi / uz virspuses pusi | 80° / 70° | klīniskās tabulas: 60–80° un 60–70° |
| Plauksta | uz mazā pirkstiņa / uz īkšķa pusi | 38° / 20° | tabulas 30°, Ryu ikdienā 40°; 20° |
| Pirksti | visas trīs locītavas kopā | 274° | 90° + 104° + 80° |
| Pirksti | atpakaļ | 26° | aktīvā kustība, mazais pirkstiņš |
| Kakls | uz leju / uz augšu / pagrieziens / sāniski | 60° / 75° / 80° / 45° | Luttgens un Hamilton |
| Mugurkauls | uz priekšu / atpakaļ / pagrieziens / sāniski | 50° / 25° / 30° / 25° | Luttgens un Hamilton |
| Gūža | uz priekšu / atpakaļ | 134° / 30° | CDC 133,8°; tabulās 18–30° |
| Gūža | uz āru / krusteniski | 40° / 20° | Luttgens un Hamilton |
| Ceļgals | saliekšana / uz otru pusi | 142° / 5° | CDC 141,9° un 1,6° |
| Potīte | pirksti uz augšu / uz leju | 30° / 62° | tabulās 13–30°; CDC 62,1° |

## Kā viena locītava ierobežo otru

- **Elkonis pret ķermeni.** Elkonis ir eņģe, tāpēc tas, uz kuru pusi apakšdelms var locīties, ir atkarīgs no augšdelma pagrieziena plecā. Nokarenai rokai apakšdelms iet uz priekšu, pāri vēderam vai uz āru, bet nekad aiz muguras. Roku paceļot, šī robeža pagriežas līdzi. Pētījumi rāda, ka robeža ir atkarīga no pozas, bet pilnas skaitļu tabulas nav. Starpvērtības `arm_faults` ir mūsu aplēse.
- **Apakšdelms.** Jo vairāk saliekts elkonis, jo mazāk plaukstu var pagriezt uz leju un vairāk uz augšu. Gandrīz taisnai rokai palīdz plecs.
- **Plauksta.** Saliekšana un sāniskā kustība dala vienu elipsi: ja plauksta jau ir saliekta, sāniski tā vairs nevar. Ar savilktu dūri plauksta mazāk lokās uz delnas un mazā pirkstiņa pusi.
- **Ikdienā** pietiek ar plaukstas 54° / 60° / 40° / 17°, un lielākajai daļai darbu ar 70 % no pilnā apjoma. Pārbaude ziņo, ja poza ārpus ērtā apjoma ilgst vairāk par pieciem kadriem.
- **Kāja.** Taisnu kāju nevar pacelt tik augstu kā saliektu. Pie 90° gūžā ceļgals paliek saliekts apmēram par 20°.
- **Roka pie roktura.** Dūre var brīvi pagriezties ap rokturi. `slide_round` atrod vietu, kur plaukstas locītava ir taisna.

## Kas vēl tiek pārbaudīts

- plauksta un apakšdelms neiet cauri galvai, krūtīm vai otrai rokai (`ease_arms` elkoni ved apkārt ķermenim pats);
- aizvērta dūre tiešām ir ap kādu priekšmetu (`HOLD` rādiuss virs 1,7; mazāks nozīmē tukšu dūri);
- pēda, kas nes svaru, neslīd;
- ķermeņa svars ir virs pēdām vai ejot starp tām;
- elkonis, plauksta, galva un ceļgals nepārlec starp diviem kadriem.

Pārbaude neskatās uz roku, kas ir ārpus kadra vai aiz kāda priekšmeta, un uz līdzsvaru cilvēkam, kas sēž. Līdz robežai pieskaita 6 %, jo cilvēki atšķiras. Pārbaude nezina, vai atvērta plauksta pieskaras tam, kam vajag, vai roka aizsedz seju un vai kadrs kaut ko nogriež: tas jāredz pašam.

## Soļi un skrējiens

| | Iešana | Skriešana |
|---|---|---|
| Gūža, pēdai pieskaroties | 30° | 45° |
| Ceļgals, pēdai pieskaroties | 10° | 25° |
| Ceļgals, kad kāja nes svaru | 10–20° | 40° |
| Ceļgals, kāju nesot uz priekšu | 60° | 90° |
| Pēdas atspēriens uz leju | 5° | 20° |

Acis vienas pašas skatās līdz apmēram 40° sānis. Tālākam skatienam līdzi griežas galva, un acis nonāk pie mērķa pirmās.

## Avoti

Pirmo trīs avotu tabulas ir nolasītas tieši. Pārējo skaitļi ņemti no kopsavilkumiem, tāpēc pirms robežu maiņas jāatver pats raksts.

- [CDC, Joint Range of Motion Study](https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index.html): 20–44 gadu vidējās vērtības
- [Luttgens un Hamilton tabula, WikEM](https://wikem.org/wiki/Joint_ROM_(Table))
- [Gates u. c., rokas ikdienas darbos](https://pmc.ncbi.nlm.nih.gov/articles/PMC4690598)
- [Ryu u. c., plauksta ikdienas darbos](https://mayoclinic.elsevierpure.com/en/publications/functional-ranges-of-motion-of-the-wrist-joint/)
- [Plaukstas divu kustību saistība](https://experts.arizona.edu/en/publications/coupling-between-wrist-flexion-extension-and-radial-ulnar-deviati/) un [tās ierobežojums ar saliektiem pirkstiem](https://experts.arizona.edu/en/publications/wrist-circumduction-reduced-by-finger-constraints/)
- [Shaaban u. c., elkoņa ietekme uz apakšdelma pagriezienu](https://www.bohrium.com/paper-details/the-effect-of-elbow-position-on-the-range-of-supination-and-pronation-of-the-forearm/811938229778382849-18357)
- [Akhter un Black, no pozas atkarīgas locītavu robežas](https://openaccess.thecvf.com/content_cvpr_2015/papers/Akhter_Pose-Conditioned_Joint_Angle_2015_CVPR_paper.pdf)
- [Pirkstu locītavas](https://pmc.ncbi.nlm.nih.gov/articles/PMC4372184/table/tbl3)
- [Celis taisnai un saliektai kājai](https://pmc.ncbi.nlm.nih.gov/articles/PMC10949106)
- [Iešana un skriešana](https://www.taylorfrancis.com/books/e/9780203488300/chapters/10.4324/9780203488300-34)
- [Acu un galvas kopīgā kustība](https://pmc.ncbi.nlm.nih.gov/articles/PMC2605952)
