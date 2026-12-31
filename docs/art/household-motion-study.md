# Alekss un Mija kustībā

[Plaukstas un mugurkaula skelets, testi un satvēriena video](household-skeleton.md) · [Gaitas mērījumi un video](household-anatomy.md)

Blender 5.3.1 · 2026. gada 14. decembris · BrainPet

Par agrāko gaitu skaties [24. decembra pārbaudi ar abu tēlu video, īso soļu mērījumiem un Blender pamācībām](household-gait-review.md). Zemāk saglabāti iepriekšējo versiju salīdzinājumi.

## 28. decembris. Muskuļi, saites un nogurums visā ķermenī

[Pētījumi, parametri un GLB mērījumi](household-dynamics.md) aptver 36 kustību asis, 84 muskuļu grupas un slodzes ietekmi uz gaitu, sniegšanos un satvērienu. Pirmā soļa balsta modelis saglabāts. Turpmāk aprakstīti arī agrāko versiju mērījumi.

## 28. decembris. Mugurkauls, skatiens un pirmā soļa līdzsvars

Aleksam un Mijai 3D dzīvoklī ir atsevišķi vadāmi jostas un krūšu daļas posmi, divi kakla posmi un divas acis. Jaunie kauli darbojas dienas apģērbā un pidžamā. Galvas novietojumu joprojām nosaka animācija un saskare ar priekšmetiem, lai, piemēram, krūzes mala paliktu pie lūpām. Iepriekš sagatavotās 2D animācijas nav mainītas.

### Pētījumu dati un spēles iestatījumi

- **Mugurkauls.** [Pētījumā ar deviņām dalībniecēm](https://pubmed.ncbi.nlm.nih.gov/22927548/) pie trim iešanas ātrumiem maksimālo pagriezienu vispirms sasniedza iegurnis, tad secīgi L5, L3, L1 un krūškurvis. Spēlē divi posmi sadala pagriezienu starp iegurni un krūškurvi. Katram skriemelim atsevišķu aizturi nerēķinām. Guļus pagrieziena ietekmi mazina, lai kāju novietojums nesagrieztu rumpi.
- **Kakls.** [Pieciem jauniem pieaugušajiem](https://pubmed.ncbi.nlm.nih.gov/34930931/) C1–C2 posmā galējā pagriezienā izmērīja vidēji 29,93° pa kreisi un 31,38° pa labi, vienlaikus novērojot nelielu noliekšanos pretējā virzienā. Tāpēc spēlē augšējais kakla posms pagriežas vairāk nekā apakšējais. [400 cilvēku mērījumi](https://pubmed.ncbi.nlm.nih.gov/24573069/) rāda, ka kustību apjomu ietekmē vecums. Spēlei izvēlējāmies galvas robežas attiecībā pret krūškurvi apmēram ±70° pagriezienam, ±55° noliekšanai uz priekšu un atpakaļ un ±40° sānu slīpumam. Rotāciju secība ir Y, X, Z.
- **Skatiens.** [Pētījumā par iepirkšanos virtuālā veikalā](https://pubmed.ncbi.nlm.nih.gov/32862803/) pagriezienu sāka acis, tām sekoja galva un tad rumpis. Spēlē acis var novirzīties aptuveni 14° uz sāniem un 10° vertikāli. Galvai panākot skatienu, acis atgriežas tuvāk vidum. Leņķus un aizturi izvēlējāmies tēlu sejām un spēles tempam.
- **Elkonis.** [352 pieaugušajiem](https://pubmed.ncbi.nlm.nih.gov/31210794/) dominējošās rokas aktīvā saliekšana vidēji bija 146°. Pasīvo kustību apjoms bija par 3–5° lielāks. Spēlē, aprēķinot rokas pozu pēc plaukstas mērķa, saliekšanu ierobežojam līdz 152°. Lai to ievērotu, mainījām telefona pacelšanas loku un rokas ceļu starp dubultās izlietnes krāniem.
- **Svara pārnešana un spēks.** [Pirmā soļa aprēķins un avoti](household-balance.md) apraksta divas pretēji darbojošās gūžas muskuļu grupas. To spēks ietekmē iegurņa sānu nobīdi un pēdas pacelšanas brīdi. Turpmāko gaitu vada animācija un pēdu balsta korekcijas. Īsiem soļiem pēda var pacelties pirms pilnīgas atslogošanas.

### Ko pārbauda automātiski

[Stājas pārbaude](../../scripts/check-household-posture.mjs) sāk 90° pagriezienu no neitrālas pozas abos virzienos. Pie 60 kadriem sekundē abiem tēliem vietējais pagrieziena leņķis pārsniedza 1° acīm pēc 33 ms, galvai pēc 100 ms un krūškurvim pēc 183 ms. Secība saglabājās arī pie 30 un 120 kadriem sekundē. Tie ir spēles modeļu mērījumi.

[Līdzsvara pārbaude](../../scripts/check-household-balance.mjs) salīdzina gājienu ar brīvām rokām un ar krūzi, pārbauda balsta pēdas slīdēšanu un kustības pārtraukumus. Samazinot spēku līdz 40 %, pirmā iegurņa sānu nobīde Aleksam samazinājās no 8,0 līdz 3,1 mm un Mijai no 7,4 līdz 2,9 mm. Abiem pēda pacēlās vēlāk.

## 28. decembris. Galvas proporcijas un kustību pārbaudes

Abiem tēliem samazināju galvu līdz 19/23 no iepriekšējā lineārā izmēra. Salīdzināju sākotnējo modeli un variantus ar 20/23, 19/23 un 18/23 vienā kameras mērogā. Izvēle saglabā animācijas filmas stilu un sejas izteiksmju salasāmību. Šī proporcija ir mākslinieciska izvēle.

| Mērījums stāvus | Alekss pirms → pēc | Mija pirms → pēc |
| --- | ---: | ---: |
| No zoda līdz galvvidum bez matiem un cepures | 36,9 → 30,4 cm | 32,8 → 27,1 cm |
| Augums līdz galvvidum dalīts ar galvas augstumu | 5,18 → 6,06 | 5,08 → 5,94 |
| Augums ar dienas cepuri | 194,7 → 187,6 cm | 171,3 → 164,8 cm |

Galvas augstumu mēru mobilā GLB ādas virsmā neitrālā pozā. Zods paliek tajā pašā augstumā virs apkakles. Acis ir par 3,3 cm zemāk Aleksam un 2,7 cm zemāk Mijai. Skatiena virzienam un runas burbuļiem tagad izmantoju modeļa acu un cepures augstumu. Pielāgoju arī plecu kustību, roku pie deniņiem, telefonu pie auss, krūzes malu un galvas novietojumu guļus.

### Ko pārņemt no cilvēka biomehānikas

- [Gaitas sākums 157 pieaugušajiem](https://pubmed.ncbi.nlm.nih.gov/28651215/). Pirms pirmā soļa mainās pēdu slodze un spiediena centra novietojums. 24 % mēģinājumu iztrūka vismaz viens no četriem pētītajiem elementiem. Sākot iet, vērts pārbaudīt balsta maiņu un iegurņa virzienu pie dažāda soļa garuma.
- [Galvas stabilizācija ejot](https://pubmed.ncbi.nlm.nih.gov/12206257/). Dalībnieki uz skrejceliņa skatījās uz mērķi. Pētnieki novēroja galvas pagriezienus, kas kompensē pārvietošanos augšup, lejup un uz sāniem. Spēlē var atsevišķi mērīt skatiena novirzi no mērķa un galvas kustību pret krūškurvi.
- [Rajagopal un kolēģu muskuļu un skeleta modelis](https://pubmed.ncbi.nlm.nih.gov/27392337/) izmanto 37 brīvības pakāpes, 80 muskuļu un cīpslu vienības kājās un 17 spēka momentu avotus ķermeņa augšdaļai. Šādu modeli var izmantot atsevišķiem salīdzinājumiem ārpus spēles. Spēles skeletam vispirms jāpārbauda locītavu leņķi, pēdu atbalsts, līdzsvars un roku saskare ar priekšmetiem. Pilna muskuļu un saišu simulācija nav ieviesta.
- [Acu apvidus mērījumi 200 jauniem pieaugušajiem Dienvidindijā](https://pubmed.ncbi.nlm.nih.gov/23386941/) dod konkrētas izlases vidējos attālumus starp acu zīlītēm. No šī mērījuma nevar noteikt universālu galvas un auguma attiecību.

[Abu tēlu studijas attēli un modeļu ģenerēšana](../../prototypes/household/cafe/README.md). Proporcijas un sejas izteiksmes abos tērpos pārbauda `scripts/check-household.mjs`, bet kustības un saskari ar priekšmetiem pārbauda `scripts/check-household-poses.mjs`.

## Spēlē ieviestās izmaiņas

Abiem tēliem mobilajā versijā krūškurvis kustas neatkarīgi no iegurņa, pleci paceļas līdz ar roku un abas plaukstas var pagriezt atsevišķi. Ejot svars pāriet no papēža uz pirkstgalu. Dzīvoklī Alekss un Mija vienmēr pārvietojas soļos. Skrējiena animācija ir saglabāta modeļos. Lēcienā pēc pietupiena seko 0,4 sekundes gaisā un piezemēšanās ar saliektiem ceļiem. Izstaipoties tēls stiepjas uz sāniem ar vienu roku.

Gaitas ciklā ir divi soļi līdz 0,94 m kopgarumā. Īsos posmos soļi saīsinās un papēdis paceļas mazāk. Taisnā ceļā Alekss vispirms sper soli ar labo kāju, Mija ar kreiso. Pēc pagrieziena abi turpina ar pagrieziena iekšējo kāju, kamēr ārējā balsta svaru. Ejot pēdas piezemējas tuvāk ceļa viduslīnijai nekā stāvus. Pleci pagriežas pretēji iegurnim, un pirms papēža piezemēšanās celis gandrīz iztaisnojas. Atspērienā augšstilbs pavirzās aiz gurna. Papēdis turpina celties arī pēc tam, kad purngals jau atrāvies no grīdas.

Līkumā tēls piebremzē un pagriež galvu pirms iegurņa. Brīvā kāja apiet balsta pēdu pa loku. Asam stūrim tēls sāk pievērst skatienu pēdējos 58 cm. Celis daļēji seko apava virzienam, kamēr atbalsta punkts paliek uz vietas. Asā pagriezienā aizmugurējās kājas papēdis paceļas, kamēr purngals balstās uz grīdas. Pagriezienos virs 95° tēls sper četrus soļus un turpina griezties arī starp otro un trešo soli.

Pārbaude `node scripts/check-household-poses.mjs` atskaņo 3,7 m taisnu gājienu ar eksportētajiem GLB failiem un spēles pēdu korekcijām. No pirmās līdz ceturtajai sekundei, mērot 60 reizes sekundē, galvas augstuma svārstību amplitūda no zemākā līdz augstākajam punktam bija 23,5 mm Aleksam un 28,3 mm Mijai. Kamēr visa zole balstījās uz grīdas, potītes nobīde abiem bija zem 0,1 mm. Šis mērījums neietver pagriezienus un pārejas starp animācijām.

Tajā pašā gājienā salīdzinājām abu ceļu kustību gar iešanas virzienu attiecībā pret katras kājas gurna locītavu. Pirms izmaiņām pat atspērienā ceļgali palika gurniem priekšā. Tagad Aleksam ceļgali nonāk līdz 32 mm aiz gurniem, Mijai līdz 40 mm. Lielākais paātrinājums šajā virzienā, ko aprēķina no trim secīgiem kadriem, Aleksam samazinājās no 34,5 līdz 22,8 m/s², Mijai no 32,7 līdz 21,7 m/s². Tas raksturo ceļgala virziena maiņas straujumu konkrētajā gājienā.

### Īsie soļi un pagriezieni šaurā ejā

Pie darba virsmas tēls var atkāpties vai pārvietoties sānis, saglabājot skatu uz priekšmetu. [Soļu plānotājs](../../utils/household-steps.ts) pārbauda abu pēdu novietojumu soļa sākumā, kustībā un beigās. Ja purngalam trūkst vietas, tas izmēģina otru kāju, sadala kustību vai atstāj daļu pagrieziena pēc pieiešanas. Pie gultas tēls vispirms pagriežas ar muguru pret matrača malu. Īsu nobīdi ejas sākumā var pārvarēt ar sāņsoli un turpināt iet taisni.

Pagriežoties spēle izmanto `turn` vai `turnCarry` svara pārnesei. [Kāju korekcija](../../utils/native-household-legs.ts) pakāpeniski palielina un samazina ceļgala saliekumu. Iepriekš, beidzot pagriezienu, ceļgals vienā kadrā atgriezās taisnā pozā pat tad, kad apavs palika uz vietas.

[Pozu pārbaude](../../scripts/check-household-poses.mjs) katram tēlam atskaņo 50 kustības ar 60 kadriem sekundē. Tajās ir 9–54 cm gājieni dažādos virzienos, slīpi soļi ar virziena maiņu un 12–179° pagriezieni uz vietas. Pārbauda mērķa sasniegšanu, virzienu, pagrieziena ātrumu, apavu savstarpējo attālumu un balstu uz grīdas. Taisnos, sānu un atpakaļsoļos līdz 36 cm bez virziena maiņas katrai pēdai jāpaceļas tieši vienreiz. Atsevišķi pārbauda ieiešanu ejā ar 9 cm nobīdi uz abām pusēm.

| Mērījums, sākot kustību un atgriežoties miera pozā | Sākumā | Pēc pirmā labojuma | Pēc svara pārneses pielāgošanas |
| --- | ---: | ---: | ---: |
| Aleksa lielākā ceļgala nobīde vienā kadrā | 44,5 mm | 10,4 mm | 7,3 mm |
| Mijas lielākā ceļgala nobīde vienā kadrā | 41,6 mm | 9,9 mm | 7,5 mm |

Pēc labojuma lielākā balsta punkta nobīde starp diviem secīgiem kontakta kadriem bija 0,05 mm. Šie skaitļi raksturo eksportēto modeļu locītavas spēles pozu aprēķinā. Video atsevišķi vērtē svara pārnesi, roku un skatiena kustību un to, vai tēls pie mēbelēm sper liekus soļus.

### Skatiens, roku vēziens un apģērbs

Īsā solī iegurnis mazāk novirzās sānis. Krasi mainot virzienu, svars vairāk pāriet uz balsta kāju. Plecs sāk pagriezienu pirms plaukstas. Kad kaķis pazūd no redzeslauka, tēls pakāpeniski novērš skatienu. Līkumā ap viesistabas galdiņu lielākā galvas virziena maiņa vienā kadrā pie 60 kadriem sekundē Aleksam samazinājās no 11,3° līdz 2,1°, Mijai no 10,9° līdz 3,0°. Pozu pārbaude atsevišķi pārbauda skatiena maiņu pie 30, 60 un 120 kadriem sekundē.

[Roku kustības aprēķins](../../utils/native-household-arms.ts) koriģē brīvās rokas vēzienu plecā, lai pirksti apietu apģērbu pie gurna. [Auduma krokas](../../utils/native-household-cloth.ts) pie elkoņa sāk veidoties jau nelielā saliekumā. Krekla malas pacēlumu nosaka augšstilba virziens attiecībā pret kreklu. Tas ļauj pagriezt kāju sānis, nepaceļot pretējo malu.

[Apģērba pārbaude](../../scripts/check-household-bedtime.mjs) atskaņo 1,8 m gājienu un aptuveni 164° pagriezienu. Tā ik pēc trim kadriem pie 60 kadriem sekundē salīdzina plaukstu un pirkstu virsmas punktus ar deformēto apģērbu tajā pašā augstumā un dziļumā. Mazākā izmērītā sānu atstarpe Aleksam bija 11,0 mm dienas apģērbā un 6,5 mm pidžamā, Mijai attiecīgi 7,3 un 10,5 mm. Šī pārbaude aptver brīvu roku vēzienu. Satvērienus un atbalstu pret mēbelēm pārbauda atsevišķi.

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
| [Markom3D, krekla piegulums no 4:54](https://www.youtube.com/watch?v=PoXPX_40fTg&t=294s). Pēc auduma simulācijas autors pārbauda kreklu arī no sāniem un pielāgo krekla mugurdaļas garumu. | Pārbaudīt, kur pieguļ apkakle, kur apakšmalai vajag brīvu kustību un kur mugurpusi aptur matracis. Skatīties gan no sāniem, gan no muguras. |
| [Ryan King Art, roku un kāju vadība no 25:31](https://www.youtube.com/watch?v=mYgznqvbisM&t=1531s) un [kaulu ietekmes pielāgošana no 48:27](https://www.youtube.com/watch?v=mYgznqvbisM&t=2907s). Pagriežot kaulu, kļūst redzams, kuras virsotnes tam seko pārāk maz vai par daudz. | Pēc roku novietošanas izmērīt piedurknes šķērsgriezumu abpus elkonim. Pārbaudīt visus virsotņu gredzenus, ko ietekmē divi kauli. Tāpat pārbaudīt bikšu staras pie ceļiem. |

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

### Piegulums kustībā

- **Piedurknes un bikšu staras.** `node scripts/check-household-bedtime.mjs` abiem tērpiem pārbauda gaitu ar brīvām un aizņemtām rokām, pagriezienu, mājienu, krūzes celšanu, pietupienu, apsēšanos ar grāmatu, apgulšanos un piecelšanos. Pozas un krokas aprēķina 60 reizes sekundē. Ik pēc trim kadriem skripts salīdzina virsotņu gredzena laukumu ar tā laukumu miera pozā. Sākotnējās piecās kustībās (mājiens, krūzes celšana, pietupiens, apgulšanās un piecelšanās) vislielākais piedurknes šķērsgriezuma laukuma zudums pie elkoņa Aleksam samazinājās no 10,4% līdz 5,8% un Mijai no 8,9% līdz 6,6%. Šie procenti raksturo lokālu sašaurinājumu. Visām deviņām kustībām pārejas gredzenu laukuma novirzei pie elkoņiem un ceļgaliem jābūt mazākai par 9%.
- **Izlietne.** `node scripts/check-household-poses.mjs` izmanto trīs izlietnes. Sniedzoties pēc birstes un krāna, tēls pārnes svaru uz abām pēdām, ieliec ceļus un laikus noliec krūškurvi. Pārbaude salīdzina ceļu leņķus, pēdu augstumu, mutes pārvietojumu starp kadriem, satvērienu un birstes sariņu atrašanās vietu.
- **Segas kājgals.** Pie 60 un 120 paraugiem sekundē pārbaude seko segas malai un elkonim. Ik pēc 50 ms tā pārbauda oderi virs jau nosegtajām kāju daļām. No `bedTime` vērtības 5,47 līdz 5,96 jābūt nosegtai visai pēdai. Pirms tam saglabā pietiekami augstu loku, lai segas mala pārslīdētu pāri pirkstgaliem. No rīta pārbaudi šo pašu kustību pretējā virzienā. Papildu mērījumā ar 120 paraugiem sekundē abās gultās šajā intervālā salīdzinājām katras zeķes tuvāko punktu ar oderi. Lielākā vertikālā atstarpe Aleksam samazinājās no 152 līdz 91 mm un Mijai no 143 līdz 85 mm.

### Atvilktnes un gultas pārbaude spēles modeļiem

[Pārbaudes skripts](../../scripts/check-household-bedtime.mjs) izmanto abu tēlu GLB failus, spēles kustību aprēķinus un divus mēbelētus guļamistabas izkārtojumus. Lai atkārtotu pārbaudi, palaid `node scripts/check-household-bedtime.mjs`.

- **Atvilktne.** Satverot drēbes, ar vienu loku no roktura līdz satvēriena vietai nepietika. Tagad abas plaukstas vispirms paceļas ārpus atvilktnes, tad šķērso augšējo malu un nolaižas pie drēbēm. Rumpis paliek noliecies. Pārbaudē ik pēc 1/30 sekundes piedurkņu, plaukstu, bikšu un apavu virsotnes tiek pārnestas kustīgā paneļa koordinātās. Abos pārģērbšanās virzienos kopā pārbaudīti 1200 kadri. Paneļa iekšpusē neviena pārbaudītā virsotne netika atrasta.
- **Iekāpšana vakarā.** No naktsgaldiņa līdz gultai reizēm ir tikai 18 cm. Tad pietiek pagriezties un pakāpties atpakaļ. Tēls atbalstās uz plaukstām, apsēžas uz matrača malas un ievelk gultā vispirms vienu kāju, tad otru. Kamēr rokas maina balsta vietu, iegurnis paliek uz vietas. Kad iegurnis sasniedz guļvietu, tēls pārvelk segu, nolaiž muguru un atbalsta galvu pret spilvenu. Ja kaķis aizņem pieeju gultas sānos, pārbaude atkārto pieiešanu no kājgaļa arī tad, ja gājiens jau sācies.
- **Gulta un sega.** Plauksta paceļ apmales stūri, un kājgalis seko nedaudz vēlāk. Atlaižot satvērienu, apmale pavirzās ap plaukstu un elkoni. Blenderī `duvet_support` aprēķina divas segas virsmas katram tēlam. Spēlē attālums līdz potītēm nosaka, kā abas virsmas saplūst. Katrs celis atsevišķi paceļ audumu virs saliektās kājas. Gultas pārklājs zem segām paliek saspiests, līdz pieceļas pēdējais gulētājs.
- **Segas pārbaude.** `node scripts/check-household-bedtime.mjs` abās gultās 60 reizes sekundē salīdzina plaukstu ar mērķi 12 mm virs apmales. Papildu pārbaudē ar 120 paraugiem sekundē lielākā novirze satvēriena laikā bija 0,03 mm. Pēc segas nosēšanās pārbaude aprēķina oderei tuvākā punkta vertikālo atstarpi katrai zeķei, izmantojot deformētās segas trijstūrus. Apmēram 0,4 s pēc apsegšanās tā saruka no 48–77 mm līdz 17–26 mm. Salīdzinājumā ietilpst abi tēli un abas gultas.
- **Auduma kustība.** Pēc roku un pēdu novietošanas [auduma aprēķins](../../utils/household-fabric.ts) izmanto krūškurvja kustību telpā. Četri savienoti punkti kontrolē apģērba apakšmalu. Segai ir pieci atsevišķi punkti, kas pārvieto pildījumu virs ķermenim pielāgotās virsmas. Plaukstas satvēriena vietā šīs papildu kustības nav. Pārbaudi apstāšanos, pagriezienu un pēkšņu pozas nomaiņu ar 15, 30, 60 un 120 paraugiem sekundē.
- **Pidžama pret matraci.** Pirmā versija ar gravitāciju ļāva krekla mugurpusei iegrimt matracī līdz 38 mm. Tagad matracis ierobežo apakšmalas kustību un liekais audums izplešas uz sāniem. Pārbaudē ar `node scripts/check-household-bedtime.mjs --120hz` abās gultās mazākā vertikālā atstarpe līdz matrača plaknei bija 2,45 mm Aleksam un 3,66 mm Mijai. Pārbaude nolasa apakšmalas virsotnes 120 reizes sekundē un visu krekla virsmu 12 reizes sekundē. Mērījumi attiecas uz eksportētajiem modeļiem ar spēles pozām.
- **Piecelšanās no rīta.** Iepriekš apgulšanās klips atpakaļgaitā virzīja tēlu līdz kājgalim jau guļus. Klipā `wake` vispirms paceļas galva un krūškurvis. Iegurnis paliek vietā, līdz abas plaukstas balstās uz matrača. Ja no tēla gultas puses var aiziet tālāk, viņš pagriežas uz sāniem. Citādi tēls īsiem atspērieniem sasniedz kājgali. Pēdas nolaižas secīgi, un ceļi saliecas, kamēr rokas vēl balstās uz malas. Pie 30 kadriem sekundē, pārejot no `wake` uz nokāpšanu, lielākais purngala pārvietojums vienā kadrā bija 5,13 mm Aleksam un 5,85 mm Mijai. Pārbaude salīdzina plaukstu locītavu pozīcijas ar balsta punktiem, kamēr tās nes svaru. Pieļaujamā novirze ir 3 mm.

Šīs pārbaudes atklāj konkrētās pozas un kontaktu kļūdas. Tās neaptver visus iespējamos mēbeļu mērogus, saskari starp kadriem vai katru trijstūru krustojumu. Arī pēc sekmīga testa apskati animāciju no sāniem un no dzīvokļa kameras.

## Sākotnējais pētījums

**Vispirms jāļauj kustēties pleciem un abām plaukstām.** Tad, paceļot roku vai sniedzoties pēc grāmatas, tēls var pievērsties mērķim, pārnest svaru un aizsniegt to ar visu ķermeni. Pašreizējās stilizētās proporcijas var saglabāt.

## Ko izdodas atkārtot no ekrānattēla

Spēles izstaipīšanās animācijas (`stretch`) 4080. kadrā jeb 0,40 s pēc sākuma Alekss uz mirkli izpleš abas rokas gandrīz horizontāli. Elkoņi tad ir tikai 19 mm zem pleciem. Abi plecu centri visas piecas sekundes paliek uz vietas. Tas dod ekrānattēlam līdzīgu siluetu. Lai identificētu tieši attēlā redzamo darbību, vajadzētu redzēt arī iepriekšējos kadrus vai spēles aktīvās darbības nosaukumu.

*Pirmais pāris rāda kustības sākumu, otrais rāda izstiepšanos. Abos variantos kamera un kadra laiks sakrīt. Izmēģinājumā mainīts arī pats žests, tāpēc salīdzinājums parāda vienu iespējamu inscenējumu. Tas neizolē vienīgi pleca ietekmi.*

### Ko parāda spēles faili

| Novērojums | Kāpēc tas ir pamanāms | Ko mainīt |
|---|---|---|
| Galva, žakete, augšdelmi un augšstilbi ir piesaistīti vienam `Body` mezglam. Plecu joslai nav atsevišķas vadības. | Rokas griežas vienā augstumā kā ap nekustīgām asīm. Ar rumpi noliecot arī kājas, zūd balsts. | Atdalīt krūškurvja kustību no iegurņa un izveidot divus plecu vadības punktus. |
| Vienas plaukstas mezgls `Cup` saglabā krūzes satvēriena formu arī bez krūzes. Otra plauksta ietilpst apakšdelma modelī. | Kustībā redzamas divas atšķirīgas plaukstu formas. Vienai rokai nevar atsevišķi atliekt plaukstu. | Abās pusēs ieviest vienādu plaukstas pamatni un atsevišķu priekšmeta satvēriena punktu. |
| Aleksam `Forearm-1` piedurkne beidzas pie lokālā Z = −70. Plaukstas augstākā virsotne ir pie −73. | Starp plaukstu un piedurkni paliek aptuveni 10 mm sprauga. | Izveidot plaukstas locītavas posmu, kas turpinās zem manšetes arī saliektā pozā. |
| Gaitā rumpis svārstās sānis. Sākotnējais kāju aprēķins kompensē kustību tikai uz priekšu un augšu. | Atbalsta potīte pārvietojas arī šķērsām iešanas virzienam. Abi apavi paliek horizontāli arī vēzienā. | Aprēķināt kāju līdz atbalsta punktam telpā. Soli sadalīt papēža kontaktā, pilnas pēdas balstā un atspērienā. |

Sākotnējā pārbaudē abu tēlu rokas un kājas sastāvēja no atsevišķām stingrām daļām. Locītavu vietās tām trūka kopīgas virsmas, ko varētu deformēt ar kaulu svariem.

Tagad [Blender ģenerators](../../scripts/3d/cafe_models.py) spēles modeļiem veido vienlaidu piedurknes un bikšu staras. [Eksportētājs](../../scripts/3d/household_motion.py#L1002) sadala virsotņu svarus starp trim kauliem. Vidējais kauls pagriežas par pusi no locītavas leņķa. Pēc pēdu un plaukstu novietošanas [spēle pārrēķina ieloces](../../utils/native-household-cloth.ts) arī pidžamām. Pie saliekta elkoņa vai ceļa audums saspiežas uzreiz, bet vaļīgā kroka izlīdzinās ar nelielu aizturi. Vidukļa ieloci nosaka gurnu un krūškurvja savstarpējais slīpums. Paceļot roku, audums attiecīgajā sānā nostiepjas. Mainot [gaitu](../../scripts/3d/household_motion.py#L92) vai [klipu kadru robežas](../../constants/household-clips.json), pārbaudi abu apģērbu deformāciju spēles dzīvoklī.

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
