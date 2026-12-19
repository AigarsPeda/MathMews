# Alekss un Mija kustībā

Blender 5.3.1 · 2026. gada 14. decembris · BrainPet

## Spēlē ieviestās izmaiņas

Abiem tēliem mobilajā versijā krūškurvis kustas neatkarīgi no iegurņa, pleci paceļas līdz ar roku un abas plaukstas var pagriezt atsevišķi. Ejot svars pāriet no papēža uz pirkstgalu. Dzīvoklī Alekss un Mija vienmēr pārvietojas soļos. Skrējiena animācija ir saglabāta modeļos. Lēcienā pēc pietupiena seko 0,4 sekundes gaisā un piezemēšanās ar saliektiem ceļiem. Izstaipoties tēls stiepjas uz sāniem ar vienu roku.

Atkārtoti pārbaudot spēles GLB failus taisnā gaitā ar 0,871 m ciklu un 60 mērījumiem sekundē, atbalsta potītes sāniskā nobīde bija aptuveni 0,1 mm abiem tēliem. Šis mērījums neietver pagriezienus un pārejas starp animācijām. Tālāk aprakstīts stāvoklis pirms šiem labojumiem un sākotnējais izmēģinājums.

## Spēļu animācijas prakse

### Ko varam pārņemt

| Pieredze un avots | Kā to izmantot BrainPet |
| --- | --- |
| [Blender Studio par DOGWALK tēlu uzbūvi](https://studio.blender.org/blog/character-rigging-for-project-dogwalk/) apraksta, kā pēc pārnešanas uz Godot pozas sajaucās nepareizi, izstieptas kājas palielināja pirkstus un priekšmetu piesaistes maiņa radīja nobīdes. Komanda sakārtoja deformācijas kaulu hierarhiju un pievienoja priekšmetiem savus kaulus. | Atšķirt Blender vadīklas no spēlei eksportētās hierarhijas. Pārbaudīt posmu garumu un mērogu arī maksimālā izstiepumā. BrainPet priekšmeti ir atsevišķā GLB. Katram vajag savu lokālo satvēriena punktu, darba punktu un nepārtrauktu trajektoriju pārejā starp mēbeli un roku. |
| [DOGWALK animācijas vadītājs](https://studio.blender.org/blog/animations-for-dogwalk/) apraksta ciklus, vienreizējas darbības, tēlu savstarpējās reakcijas un pārbaudes Godot. Kameras virzienu var paredzēt tikai daļai darbību. | Vispirms izspēlēt pieiešanu, gaidīšanu, darbību un pārtraukumu. Salīdzināt skatu no dzīvokļa kameras ar sānskatu un skatu aiz pleca. Mūsu plūdenajai gaitai saglabāt nepārtrauktu balsta fāzi. |
| [Naughty Dog par Uncharted 4](https://blog.playstation.com/2022/10/18/naughty-dog-breaks-down-uncharted-4s-climbing-evolution-as-uncharted-legacy-of-thieves-collection-launches-on-pc-this-week/) izmēģināja maināmus balstus, novēroja svara pārnesi un kopīgi risināja četru ekstremitāšu un ķermeņa pamatpunkta kustību. | Izlietnes augstums maina piemērotu stāju. Vispirms izvēlēties vietu pēdām, tad virzīt gurnus un krūškurvi, atjaunot balstu un tikai tad vadīt rokas. Augstam dīvānam vai gultai paredzēt atspērienu, rokas balstu un secīgu kāju pacelšanu. |
| [Ubisoft La Forge par Motion Matching un For Honor](https://www.ubisoft.com/en-us/studio/laforge/news/VjEIwquaIyEZZSw5RZI0V/drecon-datadriven-responsive-control-of-physicsbased-characters) apraksta tuvākās trajektorijas, virziena un pēdu kontakta nepārtrauktības izmantošanu kustību izvēlē. | Šos kritērijus var izmantot ar mūsu nelielo klipu kopu. Pirms pagrieziena noteikt nākamo balsta kāju, brīvo vietu solim un beigu virzienu. Kad ceļā parādās dzīvnieks, mainīt maršrutu, saglabājot iesākto balsta fāzi. |
| [Unity divu posmu inversā kinemātika](https://docs.unity3d.com/Packages/com.unity.animation.rigging@1.2/manual/constraints/TwoBoneIKConstraint.html) atdala gala mērķi, liekuma virzienu un korekcijas stiprumu. [Epic Games kustības pielāgošana](https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-warping-in-unreal-engine) pieskaņo ķermeņa kustību mērķim noteiktā laika posmā. | Aprakstīt, kad roka sāk tuvoties, kad satvēriens ir stingrs un kad to atlaiž. Elkonim vajag stabilu liekuma virzienu arī tad, kad plauksta jau sasniegusi mērķi. Ja roka ir par īsu, mainīt stāju vai pieejas punktu pirms satveršanas. |
| [Blender glTF eksporta rokasgrāmata](https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html) skaidro transformāciju, skeleta un formu animācijas eksportu un ierobežojumus. | Pārbaudīt spēles failu pēc eksporta. Kustības, kuras Blenderī rada ierobežojumi vai simulācija, ierakstīt atbalstītos animācijas kanālos vai aprēķināt spēlē. Pārbaudīt arī jauktās pozas un apģērba maiņu. |

No šiem piemēriem tikai DOGWALK šeit izmantots kā konkrēta Blender spēles ražošanas pieredze. Pārējie avoti skaidro kustību principus un dzinēju iespējas. Tālāk minētie testi un pielaides ir BrainPet izvēles.

### No modeļa līdz kontaktam

1. **Atrodi pirmo kļūdaino posmu.** Saglabā vienu un to pašu darbības brīdi Blenderī, eksportētajā GLB un pēc spēles pāreju un kontaktu aprēķina. Pievieno telpas izkārtojumu, mēbeles modeli, mērogu, pagriezienu, grīdas vai paklāja augstumu, tēlu, tērpu un laiku. Atpakaļgaitā pārbaudi arī iziešanu no pozas.
2. **Pārbaudi modeļa uzbūvi.** Vispirms apskati ķermeni bez virsdrēbēm. Locītavu centrus novieto pēc anatomijas. Stingrām detaļām noapaļo un paslēp galus zem blakus detaļas. Vienlaidu virsmai izveido šķautņu cilpas ap locījumu, normalizē svarus, pārbaudi saliektu un savērptu locītavu un pievieno korekcijas formu atlikušajām krokām. Izmēģini vienu plecu un elkoni eksportētā failā pirms visa tēla pārbūves. Pašreizējiem tēliem ir stingri posmi un pielāgojamas apģērba virsmas.
3. **Pārbaudi abas drēbju kārtas.** Noliecoties virs izlietnes, apkaklei jāpaliek pie pleciem un mugurpusē krekla malai jāapsedz bikšu josta. Vēro šuvi no muguras arī dziļā pietupienā. Pēc pēdu novietošanas katrs augšstilbs ietekmē savu malu, krūškurvja leņķis vada muguras daļu. Pārbaudi, vai piedurknes, apmales un pogas kustas kopā. Mirklī, kad mainās tērps, nemaini locītavu mērogu vai roku pozu.
4. **Nošķir balstu, satvērienu un darba punktu.** Mēbeles lokālo punktu reizini ar tās mērogu, pagriez un pieskaiti novietojumu. Kustīgām durvīm pielieto arī eņģes transformāciju. Salīdzini plaukstas un roktura punktus pasaules telpā. Birstes sariņu un karotes gala pozīciju iegūsti no paša priekšmeta transformācijas. Pārbaudi, kur atrodas brīvā roka. Strauja kustība var šķērsot virsmu starp diviem pareiziem gala kadriem.
5. **Atsevišķi vērtē laiku.** Vispirms skati visu darbību normālā ātrumā. Tad pārbaudi pieskārienu, svara pārnesi, pagriezienu un atlaišanu pa kadriem. Kopīgam notikumam saskaņo tikai nepieciešamo brīdi, piemēram, priekšmeta nodošanu. Skatienam, malkiem, pauzēm un elpošanai atstāj individuālu ritmu.

### Pārbaude pēc vannasistabas un gultas piemēriem

| Situācija | Ko mērīt | Ko apskatīt arī attēlā |
| --- | --- | --- |
| Birstes izņemšana, krāna atvēršana, skalošana un nolikšana | Plaukstas attālumu līdz kātam pilna satvēriena laikā, sariņu attālumu līdz mutei tīrīšanas laikā, elkoņu augstumu un kustības nepārtrauktību. Ūdens tek tikai skalošanas laikā. | Vai elkonis neaiziet aiz galvas, vai abas rokas nekļūst par vienu siluetu un vai apakšdelms nešķērso izlietnes malu vai krānu. |
| Pārģērbšanās | Sasniedzamu krātuvi, apģērba piederību sākumā un beigās, tērpa slāņus un kroku svarus. | Pirkstu satvērienu, brīvu vietu durvju atvēršanai, piedurkņu apjomu un jostasvietu no muguras. |
| Iekāpšana gultā, gulēšana un celšanās | Katram tēlam savu pusi, iegurņa atbalstu, pāreju uz gulēšanas klipu un atpakaļ, segu pēc kāju iecelšanas, elpošanu. | Pārbaudi, vai galva balstās uz spilvena, potītes un zeķes neiznāk caur segu un elkonis neiegrimst matracī. Apskati arī starpkadrus. |

No repozitorija saknes palaid `node scripts/check-household-poses.mjs` eksportēto locītavu pārbaudei, `node scripts/check-household.mjs` priekšmetiem un dienas gaitai un `node scripts/check-household-layouts.mjs` dažādiem mēbeļu izkārtojumiem. [Eksporta norādes](../../prototypes/household/README.md) apraksta modeļu pārbūvi. Atkārto darbību abiem tēliem ar dažādiem mēbeļu komplektiem. Atsevišķi norādi, vai pārbaudītas locītavu koordinātas, Blender attēls vai pati lietotne. Locītavu mērījumi vien neapstiprina visas apģērba un priekšmetu virsmas.

### Atvilktnes un gultas pārbaude spēles modeļiem

[Pārbaudes skripts](../../scripts/check-household-bedtime.mjs) izmanto abu tēlu GLB failus, spēles kustību aprēķinus un divus mēbelētus guļamistabas izkārtojumus. Lai atkārtotu pārbaudi, palaid `node scripts/check-household-bedtime.mjs`.

- **Atvilktne.** Satverot drēbes, ar vienu loku no roktura līdz satvēriena vietai nepietika. Tagad abas plaukstas vispirms paceļas ārpus atvilktnes, tad šķērso augšējo malu un nolaižas pie drēbēm. Rumpis paliek noliecies. Pārbaudē ik pēc 1/30 sekundes piedurkņu, plaukstu, bikšu un apavu virsotnes tiek pārnestas kustīgā paneļa koordinātās. Abos pārģērbšanās virzienos kopā pārbaudīti 1200 kadri. Paneļa iekšpusē neviena pārbaudītā virsotne netika atrasta.
- **Gulta.** Plaukstas sākumā balstās pie gultas malas. Iegurnis pārvietojas dziļāk divos posmos. Segai ir atsevišķa sakļauta forma un forma ar paceltu iekšmalu. Ārmalas augstumu pārbauda pret matraci, bet purngalus un plaukstas pret deformētās segas tuvākajām virsotnēm. Abās guļamistabās abiem tēliem pārbaudīti 960 apgulšanās un 1028 piecelšanās kadri.
- **Piecelšanās no rīta.** Iepriekš apgulšanās klips atpakaļgaitā virzīja tēlu līdz kājgalim jau guļus. Klipā `wake` vispirms paceļas galva un krūškurvis. Iegurnis paliek vietā, līdz abas plaukstas balstās uz matrača. Ja no tēla gultas puses var aiziet tālāk, viņš pagriežas uz sāniem. Citādi tēls īsiem atspērieniem sasniedz kājgali. Pēdas nolaižas secīgi, un ceļi saliecas, kamēr rokas vēl balstās uz malas. Pie 30 kadriem sekundē, pārejot no `wake` uz nokāpšanu, lielākais purngala pārvietojums vienā kadrā bija 5,13 mm Aleksam un 5,85 mm Mijai. Pārbaude salīdzina plaukstu locītavu pozīcijas ar balsta punktiem, kamēr tās nes svaru. Pieļaujamā novirze ir 3 mm.

Šīs pārbaudes atklāj konkrētās pozas un kontaktu kļūdas. Tās neaptver visus iespējamos mēbeļu mērogus, saskari starp kadriem vai katru trijstūru krustojumu. Arī pēc sekmīga testa apskati animāciju no sāniem un no dzīvokļa kameras.

## Sākotnējais pētījums

**Vispirms jāļauj kustēties pleciem un abām plaukstām.** Tad, paceļot roku vai sniedzoties pēc grāmatas, tēls var pievērsties mērķim, pārnest svaru un aizsniegt to ar visu ķermeni. Pašreizējās stilizētās proporcijas var saglabāt.

## Ko izdodas atkārtot no ekrānattēla

Spēles izstaipīšanās animācijas (`stretch`) 4080. kadrā jeb 0,40 s pēc sākuma Alekss uz mirkli izpleš abas rokas gandrīz horizontāli. Elkoņi tad ir tikai 19 mm zem pleciem. Abi plecu centri visas piecas sekundes paliek uz vietas. Tas dod ekrānattēlam līdzīgu siluetu. Lai identificētu tieši attēlā redzamo darbību, vajadzētu redzēt arī iepriekšējos kadrus vai spēles aktīvās darbības nosaukumu.

![Izstaipīšanās 0,40 un 2,50 sekundēs. Katrā pārī pa kreisi ir spēles kustība, pa labi izmēģinājums.](household-stretch.webp)

*Pirmais pāris rāda kustības sākumu, otrais rāda izstiepšanos. Abos variantos kamera un kadra laiks sakrīt. Izmēģinājumā mainīts arī pats žests, tāpēc salīdzinājums parāda vienu iespējamu inscenējumu. Tas neizolē vienīgi pleca ietekmi.*

### Ko parāda spēles faili

| Novērojums | Kāpēc tas ir pamanāms | Ko mainīt |
|---|---|---|
| Galva, žakete, augšdelmi un augšstilbi ir piesaistīti vienam `Body` mezglam. Plecu joslai nav atsevišķas vadības. | Rokas griežas vienā augstumā kā ap nekustīgām asīm. Ar rumpi noliecot arī kājas, zūd balsts. | Atdalīt krūškurvja kustību no iegurņa un izveidot divus plecu vadības punktus. |
| Vienas plaukstas mezgls `Cup` saglabā krūzes satvēriena formu arī bez krūzes. Otra plauksta ietilpst apakšdelma modelī. | Kustībā redzamas divas atšķirīgas plaukstu formas. Vienai rokai nevar atsevišķi atliekt plaukstu. | Abās pusēs ieviest vienādu plaukstas pamatni un atsevišķu priekšmeta satvēriena punktu. |
| Aleksam `Forearm-1` piedurkne beidzas pie lokālā Z = −70. Plaukstas augstākā virsotne ir pie −73. | Starp plaukstu un piedurkni paliek aptuveni 10 mm sprauga. | Izveidot plaukstas locītavas posmu, kas turpinās zem manšetes arī saliektā pozā. |
| Gaitā rumpis svārstās sānis. Sākotnējais kāju aprēķins kompensē kustību tikai uz priekšu un augšu. | Atbalsta potīte pārvietojas arī šķērsām iešanas virzienam. Abi apavi paliek horizontāli arī vēzienā. | Aprēķināt kāju līdz atbalsta punktam telpā. Soli sadalīt papēža kontaktā, pilnas pēdas balstā un atspērienā. |

Pārbaudīti [modeļa ģenerators](../../scripts/3d/household.py#L588), [gaita un roku pozas](../../scripts/3d/household_motion.py#L75), [animāciju kadru robežas](../../constants/household-clips.json) un abi spēles GLB faili. [Eksportētājs](../../scripts/3d/household_motion.py#L537) apvieno detaļas pa locītavām. Pašreizējie tēli sastāv no atsevišķām stingrām daļām, ko kustina objektu transformācijas. Ar svaru krāsošanu vien esošajam GLB šo problēmu nevar atrisināt.

## Kā uzbūvēt rokas un kājas Blenderī

1. **Atzīmē locītavu centrus zem apģērba.** Priekšskatā un sānskatā atzīmē plecu, elkoni, plaukstas pamatni, gūžu, ceļgalu, potīti un pēdas priekšdaļu ar `Empty` objektiem. Platas žaketes ārējā mala var atrasties tālu no īstā pleca centra. Pagriez apakšdelmu līdz lasīšanas pozai un pārbaudi, vai elkonis paliek piedurknes iekšpusē. [Julien Kaspar demonstrē šo pieeju apģērbtam tēlam.](https://studio.blender.org/training/realistic-human-research/retopology/)
2. **Uzbūvē ekstremitātes no atšķirīgiem apjomiem.** Sāc ar noapaļotu pleca daļu, mazliet šaurāku elkoni, apakšdelma platāko vietu tuvāk elkonim un šaurāku plaukstas pamatni. Plaukstai piešķir plakanu, viegli ieliektu formu ar skaidru īkšķa pusi. Kājā atšķir stingru augšstilbu, ceļgala priekšpusi, ikra izliekumu un potīti. To pašu formu ritmu saglabā drēbēs. Pārbaudi siluetu no dzīvokļa augšējā skatpunkta.
3. **Izvēlies, kur vajag lokanu virsmu.** Atsevišķiem posmiem noapaļo un nedaudz pārlaid slēptos galus. Vienlaidus piedurknei izveido šķautņu cilpas pirms elkoņa, locījuma vietā un aiz tā. Iekšmalā atstāj vietu saspiešanai, ārmalā pārbaudi apjomu. Tāpat pārbaudi ceļus un pleca pāreju padusē. [Blender Studio locītavu topoloģijas shēma](https://studio.blender.org/training/stylized-character-workflow/5e7109995cb7585cf0f02e7b/) noder kā zīmējuma paraugs.
4. **Iestati saliekuma virzienu.** Izmantojot Rigify, pievieno `Human (Meta-Rig)`, pielāgo kaulus `Edit Mode` un atstāj elkoni un ceļgalu pavisam nedaudz saliektus paredzētajā virzienā. Pārbaudi abu pušu vietējās asis. Saglabā sākotnējo metarigu arī pēc vadības skeleta ģenerēšanas. [Rigify uzstādīšanas instrukcija](https://docs.blender.org/manual/en/5.2/addons/rigify/basics.html) un [bezmaksas Sky modeļi, ieskaitot vienlaidus virsmas variantu](https://studio.blender.org/training/animation-fundamentals/5d69ab4dea6789db11ee65d1/).
5. **Lokanu virsmu pārbaudi kustībā.** Izmanto `Armature` modifikatoru un virsotņu grupas. Režīmā `Weight Paint` ieslēdz `Auto Normalize`. Izveido īsu testa animāciju ar nolaistu roku, saliektu elkoni, roku virs galvas, pussēdienu un sēdēšanu. Pārvelc laika joslu turp un atpakaļ, labojot svarus vietās, kur žakete iekrīt plecā vai ceļgals saplok. [Blender Studio praktiskajā nodarbībā ar Sky ir vingrinājumi un lejupielādējams Blender fails.](https://studio.blender.org/training/blender-fundamentals-45-lts/blender_4-5_lts_rigging_weight-painting/)

Abiem tēliem vajag vienādu vadības loģiku. Kaulu garumus un satvēriena attālumus katram iegūst no viņa paša ģeometrijas.

```text
Sakne
└─ Iegurnis
   ├─ Mugurkauls → Krūškurvis
   │  ├─ Kakls → Galva
   │  └─ Plecu josla katrā pusē → Augšdelms → Apakšdelms → Plauksta → Satvēriens
   └─ Augšstilbs katrā pusē → Apakšstilbs → Pēda → Pēdas priekšdaļa
```

## Kā animēt ikdienas darbības

### Izstaipīšanās

[Dana Boadway Masson ar kustību piemēriem rāda, kā pleci ievada rokas žestu.](https://www.animationmentor.com/blog/pro-animation-tip-dont-forget-about-the-shoulders/) Izmēģinājumā vispirms pavēršas galva, tad paceļas viens plecs, iztaisnojas elkonis un krūškurvis noliecas sānis. Otra roka paliek pie gurna. Nolaižot roku, plauksta nedaudz atpaliek. Pēdas paliek uz grīdas.

| Laiks | Ko vērtēt salīdzinājumā |
|---|---|
| 0,40 s | Vai var nolasīt gatavošanos kustībai? Vai rokas veido nejaušu T pozu? |
| 1,00 s | Vai elkonis un plauksta virzās pa saprotamu loku? |
| 2,50 s | Vai paceļas plecs un stiepjas viss sāns? Vai plauksta saplūst ar seju? |
| 4,15 s | Vai atgriežoties roka un rumpis apstājas dažādos brīžos? |

Šie laiki ir šī piecu sekunžu žesta mākslinieciska izvēle.

### Iešana

![Mijas gaitas salīdzinājums pie otrās kājas kontakta](household-walk.webp)

Sāc ar četrām pozām katram solim. Papēdis skar zemi, kāja uzņem svaru, otra pēda paiet garām atbalsta kājai, tad ķermenis paceļas atspērienam. Kad balsts darbojas, pievieno plecu pretrotāciju un brīvi šūpojošos elkoni un plaukstu. Pārbaudi soli gan profilā, gan spēles leņķī. [Jason Martinsen demonstrē visu secību un apstāšanos.](https://www.animationmentor.com/blog/tutorial-animating-human-walk-cycle/) [Rigify kāju vadības aprakstā](https://docs.blender.org/manual/en/5.3/addons/rigify/rig_types/limbs.html) skatāmi pēdas pagrieziena punkti.

### Grāmata no plaukta un apsēšanās

Brīvam vēzienam izmanto **FK**, pagriežot posmus secīgi no pleca līdz plaukstai. Kontaktam izmanto **IK**, nosakot plaukstas mērķi un ļaujot risinātājam aprēķināt rokas locījumus. Divu posmu rokai IK uz apakšdelma iestata `Chain Length = 2`. Ar `Pole Target` nosaka, uz kuru pusi skatās elkonis. Izslēdz stiepšanu, pārvieto mērķi un pārbaudi, ka elkonis pēkšņi nepārmetas uz otru pusi. [Blender Studio demonstrācija](https://studio.blender.org/training/blender-fundamentals-45-lts/blender_4-5_lts_rigging_constraints/) un [Blender IK iestatījumi](https://docs.blender.org/manual/en/dev/animation/constraints/tracking/ik_solver.html).

**Konkrēts sasniedzamības tests.** [Grāmatas paņemšanas kodā](../../scripts/3d/household_motion.py#L252) 4914. kadrā jeb 1,20 s pēc sākuma plaukstas vadības mērķis Aleksam ir 674 mm no pleca. Abu rokas posmu kopgarums līdz šim mezglam ir 565 mm. Mijai attālumi ir attiecīgi 547 un 476 mm. Tātad mērķis pārsniedz sniedzamību par 109 un 71 mm. Tie ir attālumi līdz aprēķinātajam vadības punktam. Grāmatas virsma un pirksti var saskarties arī pirms šā punkta sasniegšanas.

1. Izvēlies vietu uz grāmatas malas un atzīmē atbilstošu punktu starp īkšķi un pirkstiem. No satvēriena nobīdes aprēķini vajadzīgo plaukstas pozīciju.
2. Vispirms pagriez skatienu uz plauktu. Pagriez krūškurvi, pavirzi plecu vai pasper soli tuvāk, ja mērķis pārsniedz abu posmu garumu. Saglabā nelielu elkoņa rezervi.
3. Savieto FK un IK pozas pirms pārslēgšanas. Grāmata sāk sekot rokai tikai pēc satvēriena. Pārbaudi arī apgriezto kustību, noliekot grāmatu atpakaļ.
4. Pie dīvāna vispirms nostiprini pēdas, noliec krūškurvi uz priekšu un virzi iegurni lejup un atpakaļ līdz konkrētā spilvena augstumam. Kad svars ir uz sēdekļa, atlaid plecus un atver grāmatu.

## Mērījumi un pārbaudes robežas

| Rādītājs | Spēles GLB | Blender izmēģinājums |
|---|---:|---:|
| Paceltās rokas pleca centra vertikālais diapazons, Alekss | 0 mm | 64,1 mm |
| Paceltās rokas pleca centra vertikālais diapazons, Mija | 0 mm | 52,3 mm |
| Atbalsta potītes sāniskā nobīde, Alekss | 16,664 mm | 0,043 mm |
| Atbalsta potītes sāniskā nobīde, Mija | 16,664 mm | 0,049 mm |

Spēles failus importēju ar 60 kadriem sekundē. Izstaipīšanās ir 4056.–4356. kadrs, gaita ir 183.–243. kadrs. Abām versijām izmantoju vienu kameru un atslēgas ik pēc trim kadriem. Salīdzinājumā ir 20 attēli sekundē. Mērījumiem novērtēju arī starpkadrus katrā 1/60 s solī.

Gaitā sakne virzās taisni par 0,871 m ciklā, kā paredz [spēles atskaņotājs](../../utils/household-motion.ts#L195). Katras kājas atbalsta fāzē no 0. līdz 33. kadram aprēķināju potītes lielāko un mazāko koordinātu starpību šķērsām gaitai. Otrai kājai fāze nobīdīta par 30 kadriem. Mērījums raksturo sānisko slīdēšanu. Papēdim paceļoties, potītei ir jākustas vertikāli un uz priekšu.

Eksperimentā saglabāta posmu uzbūve, pievienota krūškurvja, plecu un plaukstu vadība, abas brīvās plaukstas veidotas no atslābinātās plaukstas formas. Kājām koriģēts balsts, apavu leņķis un bikšu forma zem žaketes. Izmēģinājums neietver satvēriena maiņu, pagriezienus, sākšanu no miera, Filament pārejas vai veiktspējas mērījumu tālrunī.

**Ieteicamā ieviešanas secība.** Vispirms ieviest plecus un abas plaukstas spēles modeļu ģeneratorā. Tad pārbaudīt kontaktus ar grāmatu, krūzi un krēslu. Pēc tam precizēt gaitu pagriezienos. Tikai vietām, kur paliek redzamas krokas vai plaisas, izmēģināt vienlaidus virsmu ar kaulu svariem.

Pirms aizvietot spēles failus, ar [Motion Paths](https://docs.blender.org/manual/en/latest/animation/motion_paths.html) pārbaudīt plaukstu, elkoņu un potīšu trajektorijas. Eksportēt atrisinātās kustības ar [glTF animāciju paraugošanu](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html), atvērt GLB tukšā ainā un atkārtot mērījumus. Visbeidzot pārbaudīt [Filament pārejas](../../components/pet/native/NativeHousehold.tsx#L200) dzīvoklī, īpaši pārejot no iešanas uz sniegšanos un no nešanas uz sēdēšanu.
