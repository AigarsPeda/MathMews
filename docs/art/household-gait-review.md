# Kāpēc Aleksa un Mijas gaita reizēm izskatās saraustīta

> Šis ir sākotnējais novērtējums pirms labojumiem. [Jaunie mērījumi un video](household-gait-results.md)

**Vispirms ieteiktu labot īso gājienu ritmu.** Pašlaik abi tēli 48 cm noiet apmēram par 0,6 sekundēm ātrāk nekā 47 cm. Turklāt garākajā ceļā katrs sper par vienu soli mazāk. Šī atšķirība rodas spēles soļu plānotājā. To var novērst, saglabājot esošos Blender modeļus.

[Skatīties abu tēlu gaitas salīdzinājumu, 22 s](household-gait-review.mp4) · [Blender uzbūve](#kā-sagatavot-modeli-blenderī) · [Raksti un video](#ko-skatīties-un-lasīt) · [Pārbaudes atkārtošana](#kā-atkārtot-pārbaudi)

Video sākumā abi iet 3,70 m normālā ātrumā. Pēc 6 sekundēm sākas 47 un 48 cm salīdzinājums palēninājumā. Pēc 10,5 sekundēm redzami 94 un 95 cm gājieni, bet pēc 15 sekundēm seko līkums un apgriešanās. Labajā augšējā stūrī ir katra izmēģinājuma laiks. Attēls veidots no spēles GLB modeļiem un simulētajām spēles pozām ar vienkāršotu apgaismojumu. Ierīcē spēles darbība nav filmēta.

## 1. Viens centimetrs maina soļu ritmu

![Alekss un Mija vienlaikus sāk 47 un 48 cm gājienu. Pie 48 cm abi apstājas agrāk.](household-short-walk.webp)

*Atskaņojums pusātrumā. Katrā pārī vispirms skaties uz apaviem, pēc tam uz rokām. Ap 1,08 s pēc testa pulksteņa abi 48 cm gājēji jau stāv, bet 47 cm gājēji vēl pārnes svaru.*

| Ceļš | Aleksa laiks | Mijas laiks | Pēdu pacēlumi katram | Ko izvēlas spēle |
| --- | ---: | ---: | ---: | --- |
| 39 cm | 0,93 s | 0,93 s | 2 | Viens īso soļu pāris |
| 40 cm | 1,48 s | 1,48 s | 4 | Divi īso soļu pāri |
| 47 cm | 1,55 s | 1,55 s | 4 | Divi īso soļu pāri |
| 48 cm | 0,95 s | 0,97 s | 3 | Parastā gaita ar kāju pievilkšanu beigās |
| 94 cm | 1,52 s | 1,55 s | 3 | Divi plānotie ceļa posmi |
| 95 cm | 1,53 s | 1,55 s | 4 | Trīs plānotie ceļa posmi |
| 3,70 m | 4,88 s | 5,03 s | 9 | Astoņi posmi un pēdējās pēdas pievilkšana |

Laiks mērīts līdz pirmajam kadram ar `ready` pie 60 paraugiem sekundē. Par pacēlumu skaitīju katru reizi, kad visa viena apava apakša šķērso 4 mm augstuma robežu augšup. Tas ļauj atšķirt soli no papēža pacelšanas, kad purngals vēl balstās uz grīdas. Pārbaudīju 13 attālumus katram tēlam arī pie 30 un 120 paraugiem sekundē. Visos trīs režīmos atkārtojās tabulā redzamās soļu skaita maiņas.

**Cēlonis.** [Soļu plānotājā](../../utils/household-steps.ts#L89) taisnam piegājienam no miera virs 39 cm pievienojas otrs soļu pāris. Katrs pāris ilguma formulai pievieno 0,54 s. Virs 47 cm šajā virzienā ieslēdzas parastā gaita. Vienlaikus mainās klips, pēdu trajektorijas, roku vēziens un [ātruma aprēķins](../../utils/household-motion.ts). Maksimālais ātrums starp 47 un 48 cm pieaug no 0,41 līdz 0,82 m/s Aleksam un 0,79 m/s Mijai.

Pie 94 un 95 cm paliek viens gaitas režīms. [Plānotājs](../../utils/household-steps.ts#L138) noapaļo posmu skaitu uz augšu. 47 cm garus posmus nomaina aptuveni 31,7 cm gari posmi. Mijai vienā un tajā pašā laikā jāpaspēj vēl viens pēdas pacēlums. Parādība atkārtojas pie 141 un 142 cm.

**Ko labot vispirms.** Īsam taisnam gājienam vispirms aprēķināt vienu vienmērīgu iesākšanas un apstāšanās laika līkni, tad salīdzināt divus vai trīs sasniedzamus pēdu novietojuma variantus. Izvēlēties variantu, kurā saglabājas ērts solis, vieta abiem apaviem un līdzīgs ritms blakus attālumiem. Īso pāru pieeju saglabāt sāņsolim, atkāpšanās kustībai un šauriem pagriezieniem. Ja mainās soļu skaits, daļu starpības uzņemt ar pirmā un pēdējā soļa garumu un tempu. Pārplānojot saglabāt jau noslogoto pēdu vietā.

Šo izvēli pamato [pētījums par īsiem gājieniem](https://pubmed.ncbi.nlm.nih.gov/36779697/), kuros lielu daļu kustības aizņem paātrināšanās un bremzēšana. [Epic Games apraksta](https://dev.epicgames.com/documentation/unreal-engine/animation-in-lyra-sample-game-in-unreal-engine) piemēru, kā atsevišķi pielāgot animācijas laiku un soļa garumu. Konkrētie attālumi un problēmas lielums izmērīti BrainPet.

## 2. Garajā gājienā balsts ir stabils, atspēriens ir grūti saskatāms

![Aleksa un Mijas gaitas fāzes no viena papēža kontakta līdz otras pēdas kontaktam](household-gait-poses.webp)

Attēlā redzama puse cikla. Pilns cikls ilgst no vienas pēdas piezemēšanās līdz tās pašas pēdas nākamajai piezemēšanās reizei. Abu tēlu potītes profilā paiet viena otrai garām ap 29,6 % cikla. Iegurnis sasniedz augstāko punktu gandrīz vienlaikus. Tāpēc pozas, kurās kājas sakrīt un ķermenis paceļas, no sāniem ir grūti atšķirt.

| Mērījums vienmērīgā gaitā | Alekss | Mija |
| --- | ---: | ---: |
| Gūžas–ceļa un ceļa–potītes posmu kopgarums | 85,1 cm | 75,0 cm |
| Viena soļa garums 3,70 m ceļa vidū | 46,25 cm | 46,25 cm |
| Soļa garums pret abu kājas posmu summu | 54 % | 62 % |
| Galvas vadības punkta augstuma svārstības no minimuma līdz maksimumam | 23,5 mm | 28,3 mm |
| Lielākais ceļa attālums aiz savas gūžas atspērienā | 32,4 mm | 39,9 mm |
| Potītes nobīde pilnas zoles balsta logā | zem 0,1 mm | zem 0,1 mm |

Šie locītavu mērījumi veikti no 1. līdz 4. sekundei. Potītes nobīdei izmantots 11–44 % cikla intervāls. Atsevišķi pārbaudot abu dienas apavu virsmas visā 3,70 m gājienā, lielākā iegrimšana bija zem 0,1 mm. Šajā testā nav pamata par galveno problēmu uzskatīt slīdēšanu. Atspēriena laikā jāmēra noslogotais zoles punkts, jo potīte drīkst kustēties.

**Ko rāda profils.** [Pašreizējā līknē](../../constants/household-gaits.json) papēdis sāk celties 46 % cikla. Otras pēdas kontakta brīdī pie 50 % aizmugurējās kurpes papēdis ir pacēlies aptuveni 2 mm. Pie 55 % tie jau ir ap 20 mm, pie 60 % ap 55 mm. Lielākā kustība tādējādi sakrājas pašās balsta beigās. [Cilvēka gaitas fāžu apraksts](https://now.aapmr.org/biomechanics-normal-gait/) palīdz saskatīt, kā ķermenis virzās pāri pēdas priekšdaļai, kamēr otras kājas papēdis vēl tikai tuvojas zemei. Stilizētiem tēliem šī secība ir vērtīgāka par precīzu procentu kopēšanu.

**Pārbaudītais eksperiments.** Mainīju tikai spēles simulācijas `walk.push` vērtību atmiņā, saglabājot tos pašus GLB. Agrāks papēža pacēlums samazināja, cik tālu ceļgals atspērienā nonāk aiz gūžas. Tabulā ir lielākais attālums 45–56 % fāzē vienai un tai pašai kājai (`Shin-1` pret `Thigh-1`).

| Papēža pacelšanas sākums | Alekss | Mija |
| --- | ---: | ---: |
| 46 % pašlaik | 32,4 mm | 39,9 mm |
| 44 % | 20,8 mm | 28,8 mm |
| 42 % | 10,0 mm | 18,5 mm |

Pie 44 % Alekss jau neizpilda projekta [pozu testa](../../scripts/check-household-poses.mjs#L333) 25 mm apakšējo robežu. Šis slieksnis ir projekta pārbaudes kritērijs. **Vienu pašu `push` pārbīdīt neiesaku.** Vispirms jāsaskaņo gūžas augstums un virzība, soļa garums un apava rotācijas līkne. Pēc tam jāsalīdzina papēdis, ceļa trajektorija un zoles kontakts abiem tēliem.

**Kā atšķirt tēlus.** Aleksa garākajām kājām izmēģinātu mierīgāku, plašāku vēzienu ar brīvi sekojošu plaukstu. Mijai pārbaudītu nedaudz īsāku soli un mazāku iegurņa vertikālo kustību, saglabājot rotaļīgu roku ritmu. Tie ir mākslinieciskie izmēģinājumi. Mainīt vienu parametru reizē un salīdzināt vienā kameras mērogā. Īpaši skatīties, vai īsāks solis atkal neizraisa sīkus, straujus papildsoļus.

## Kā sagatavot modeli Blenderī

Esošo uzbūvi var saglabāt. [Modeļu ģenerators](../../scripts/3d/household.py) veido nosauktus locītavu centrus ar `Empty` objektiem. [Eksportētājs](../../scripts/3d/household_motion.py#L1046) izveido piedurkņu un bikšu staru deformācijas saites. [Spēle](../../components/pet/native/NativeHousehold.tsx) pēc klipu sapludināšanas novieto pēdas, koriģē ķermeņa augšdaļu un atjaunina apģērbu. Studijas fails `standing.blend` rāda citu animāciju.

| Daļa | Kā sagatavot un ko pārbaudīt |
| --- | --- |
| Pārvietošanās un rumpis | Telpā tēlu pārvieto spēle. `Body` vada iegurņa novietojumu, abi `Thigh` centri un `Waist` rāda tā slīpumu. `Chest` un `Head` jākustas neatkarīgi. Pirms pirmā soļa parādīt [svara pārnesi](https://pubmed.ncbi.nlm.nih.gov/28651215/), apstājoties ļaut rokām un krūškurvim pabeigt kustību. |
| Gūža, celis, potīte | Locītavu centrus salāgot zem apģērba gan profilā, gan pretskatā. Ja animāciju veido ar Blender kauliem, [IK vadībai](https://docs.blender.org/manual/en/5.3/animation/constraints/tracking/ik_solver.html) uz apakšstilba izmēģināt divu kaulu ķēdi, neatkarīgu potītes mērķi, ceļa virziena vadīklu un izslēgtu stiepšanu. Esošā [spēles kāju vadība](../../utils/native-household-legs.ts) leņķus rēķina pati. Saglabāt sākuma pozas posmu garumus. |
| Kurpe | Uz zoles atzīmēt papēdi, pēdas spilventiņu un pašu purngalu. Pašreizējā kurpe ir stingra. Rotācija ap zoles vidū ievietotu punktu var iedzīt purngalu grīdā. Ja vajadzīga lokana priekšdaļa, izmēģināt atsevišķu purngala segmentu un kopā atjaunot ģeometriju, eksportu, spēles kontaktus un testus. [Rigify kājas shēma](https://docs.blender.org/manual/en/5.3/addons/rigify/rig_types/limbs.html#limbs-leg) ir piemērs vadīklām. |
| Bikses un piedurknes | Abpus locītavai atstāt pietiekami daudz ģeometrijas. Saliekot kāju, ceļgala ārpusē jāsaglabā apjoms, bet iekšpusē jābūt vietai krokai. Pārbaudīt [virsotņu svaru summas](https://docs.blender.org/manual/en/5.3/sculpt_paint/weight_paint/tool_settings/options.html), vidējo `Fold` locītavu, bikšu atlokus un zeķi pēc gala pozas aprēķina. Atkārtot abiem tērpiem. |
| Eksports | Saglabāt esošos mezglu vārdus, Mijas sufiksus, mērogu un koordinātu asis. Blender virziens uz priekšu ir −Y, spēlē pie nulles pagrieziena +Z. Blender vadīklu darbību pārnest eksportējamajos mezglos vai īstenot atskaņotājā. Pārbaudīt [glTF eksportēšanas iestatījumus](https://docs.blender.org/manual/en/5.3/addons/scene_gltf2.html). |

### Ko parādīja eksporta salīdzinājums

Blender 5.3.1 mobilā modeļa ģeneratorā katrai no 61 pozām atjaunoju sākuma stāvokli un izsaucu `gait(rig, i / 60)`. Salīdzināju `Body`, `Head`, abu `Shin` un `Foot` centru koordinātas ar [GLB testa atskaņotāju](../../scripts/check-cat-turning.mjs). Klipam `walk` izmantoju kadrus 183–243 ar 0,94 m pārvietojumu ciklā. Reālajā maršrutā soļa garums pielāgojas ceļam.

- Atslēgas ir ik pēc trim kadriem 60 kadru sekundē laika skalā. Visos atslēgkadros lielākā pārbaudīto centru atšķirība bija zem 0,001 mm.
- Starp atslēgām lielākā atšķirība bija pie `Foot1` laika skalas 239. kadrā. Aleksam tā bija 14,84 mm un Mijai 14,86 mm. Šajā brīdī pēda vēl ir gaisā. Tā ir atšķirība starp diviem pozas aprēķiniem pirms spēles korekcijas.
- [Spēles brīvās pēdas trajektorija](../../utils/household-steps.ts#L348) un [Blender trajektorija](../../scripts/3d/household_motion.py#L101) atšķiras apzināti. Vispirms jāvērtē gala poza. Ja kādā darbībā redzams rāviens jau GLB, salīdzināt blīvākas atslēgas gan ģeneratorā, gan eksportā un izmērīt faila lielumu. Viena pati 60 fps atskaņošana trūkstošās pozas neatjauno.

## Ko skatīties un lasīt

Video saites ved uz oriģinālajiem materiāliem angļu valodā. Laika atzīmes ir no autoru nodaļu aprakstiem. Šī ir mācību secība ar praktiskiem vingrinājumiem.

| Secība | Materiāls | Ko izmēģināt BrainPet |
| --- | --- | --- |
| 1 | [BioMechanic — cilvēka gaita profilā](https://www.youtube.com/watch?v=oPaBB5wZH6w) un [gaitas fāžu apraksts](https://now.aapmr.org/biomechanics-normal-gait/) | Apturēt attēlu otras pēdas kontakta brīdī. Salīdzināt aizmugurējo papēdi ar mūsu pēdējo attēlu. |
| 2 | [Jason Martinsen — gaitas video](https://www.youtube.com/watch?v=Oda0Au-gj4c) un [ilustrēts darba apraksts](https://www.animationmentor.com/blog/tutorial-animating-human-walk-cycle/) | Vispirms izveidot svara uzņemšanu, kāju samainīšanos un pacelšanos. Tad pievienot pretēju plecu kustību, roku aizturi un apstāšanos. Piemērs veidots Maya. |
| 3 | [Pierrick Picaut — gaitas cikls Blenderī](https://www.youtube.com/watch?v=SLh3hUIxv1s) | Atkārtot vingrinājumu ar viena tēla pamata pozām un pārbaudīt siluetu no sāniem un telpas kameras leņķī. |
| 4 | [Dikko — pēdas vadīklu hierarhija no 07:22](https://www.youtube.com/watch?v=NR0U81jlTYY&t=442s), [uzbūve no 12:02](https://www.youtube.com/watch?v=NR0U81jlTYY&t=722s), [pārbaude no 44:28](https://www.youtube.com/watch?v=NR0U81jlTYY&t=2668s) | Uz kurpes kopijas pārbaudīt, kurš punkts paliek uz grīdas, kad paceļ papēdi un pēc tam atbrīvo purngalu. |
| 5 | [Dikko — ceļgala apjoms no 12:25](https://www.youtube.com/watch?v=GxMz4HylQfU&t=745s), [modeļa pārbaude no 17:30](https://www.youtube.com/watch?v=GxMz4HylQfU&t=1050s), [apģērba svari no 35:00](https://www.youtube.com/watch?v=ljW9YJeA79E&t=2100s) | Salīdzināt taisnu kāju, pilnu soli un dziļu pietupienu. Pārbaudīt, vai bikšu stara nesaplacinās. |
| 6 | [Laurent Delayen — spēles tēla kustība](https://www.youtube.com/watch?v=YlKA22Hzerk) un [Epic Games — kustības laiks un soļa garums](https://dev.epicgames.com/documentation/unreal-engine/animation-in-lyra-sample-game-in-unreal-engine) | Uzzīmēt ātruma līknes 39, 40, 47 un 48 cm piegājieniem. Pielāgot soļu laiku, nezaudējot galamērķi. |
| 7 | [Daniel Holden — kāju IK un pēdu fiksēšana](https://www.theorangeduck.com/page/inverse-kinematics-foot-locking) un [Animation Mentor — raksturs gaitā](https://www.animationmentor.com/blog/tutorial-animating-sneak-walk-cycle-with-personality/) | Vispirms nostiprināt balstu cauri pārejai. Kad tas darbojas, ar atšķirīgu plecu vai plaukstas ritmu padarīt tēlus atpazīstamus arī siluetā. |

## Kā atkārtot pārbaudi

No projekta saknes palaist [īso gājienu mērītāju](../../.agents/skills/brainpet-animation/scripts/review-walk.mjs) un esošo pozu pārbaudi. Mērītājs nolasa pašreizējos GLB un neveic izmaiņas spēlē.

```sh
probe=.agents/skills/brainpet-animation/scripts/review-walk.mjs
node "$probe"
node "$probe" --hz=30 39 40 47 48 94 95 370
node "$probe" --hz=120 39 40 47 48 94 95 370
node scripts/check-household-poses.mjs
```

Izmantoju dienas tērpus, līdzenu grīdu bez paklāja, brīvas rokas, sākumu miera pozā un taisnu ceļu bez šķēršļiem. Video līkumam papildus izmantots maršruts no pozu pārbaudes ar pagriezienu beigās. Šī ir 2026. gada 24. decembra darba kopijas pārbaude. Atsevišķi jāpārbauda īstā ierīcē redzamais kadru ritms, ēnas un saskare ar konkrētās istabas priekšmetiem.

**Pēc labojuma** atkārtot tos pašus gājienus ar tādu pašu kameru. Vērtēt, vai viena centimetra starpība joprojām rada pussekundes lēcienu, vai saglabājas zoles balsts, vai ceļgals kustas plūdeni un vai pēdējais solis beidzas pie mērķa. Pēc tam pārbaudīt pieeju pie galda ar krūzi, atkāpšanos, pagriezienu uz paklāja un negaidītu apstāšanos.

[3D animācijas prasmes darba norādes](../../.agents/skills/brainpet-animation/references/resident-walk.md) · [2D ainu kameras un soļu pārbaude](../../.agents/skills/brainpet-2d-animation/references/result-scenes.md#walking-in-a-shot)
