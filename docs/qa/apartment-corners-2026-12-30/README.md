# Kaķa sprints un apvedceļi lielajā dzīvoklī

2026. gada 30. decembris. Mērķis ir vismaz 96 punkti katrā kategorijā. Vērtētāju iespaids un automātisko pārbaužu rezultāti mērīti atsevišķi.

## Salīdzināšanas kārtība

Viena un tā pati 7,95 m trase, oranžais kaķis, 60 Hz simulācija un 30 kadri sekundē. Vispirms pārbauda mainīto posmu. Ja tas iztur pārbaudi, salīdzina skrējienu no sāniem un augšas vienādā mērogā un ātrumā. Vienam vērtētājam rāda abus variantus vienlaikus. Pieraksta, vai tas redzēja video kustībā vai tikai atsevišķus kadrus.

| Kritērijs | Vieni un tie paši novērojumi abām versijām | Ātrā pārbaude |
|---|---|---|
| Sprints | 0.–16. kadrā atspēriens uz abām pakaļķepām un astes iztaisnošana. 24.–35. kadrā muguras saliekšanās, izstiepšanās un lidojums. | `--part=straight` |
| Saslīdēšana | 39.–53. kadrā slīde uz ārpusi, priekšķepas balsts un gurnu iztaisnošanās otrajā saskares reizē. Vērtē redzamību abos skatos. | `--part=arcRight,arcLeft` |
| Plūdums | Ķepu kustība pret grīdu, kustības nepārtrauktība līkumā un apstāšanās 95.–119. kadrā. | `--part=shortExit` |
| Mājinieki | Salīdzina to pašu maršrutu ar vienādu mājinieku kustības sākumu. Pieraksta mērķus, sadursmes, gaidīšanu, laiku zem 1 m/s un papildu ceļa ilgumu. | `--bend-sweep 3.2`, tad visas 69 nobīdes |

Pirmo trīs rindu parametrus izmanto ar `node scripts/check-apartment-trail-gaits.mjs`, pēdējo ar `node scripts/check-apartment-trail-challenges.mjs`. Pilnu testu veic pēc izmaiņu apvienošanas. Pie katra vizuālā vērtējuma fiksē konkrētu redzamu trūkumu un kadrus. Atsevišķi uzrāda ilgumu un atstarpes. Automātisku testu sekmju procenti neaizstāj vizuālo vērtējumu.

## Neatkarīgais vērtējums

| Opus 5.6 xhigh | v9 | v19 | v26 | v37 | v47 | v61 | v74 | v77 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Sprints | 81 | 83 | 86 | 87 | 88 | 88 | 89 | 90 |
| Saslīdēšana | 80 | 77 | 80 | 83 | 85 | 87 | 87 | 87 |
| Plūdums | 82 | 86 | 87 | 87 | 88 | 88 | 88 | 88 |
| Izvairīšanās no mājiniekiem | 80 | — | 84 | — | 82 | 86 | 87 | — |

### Atkārtoti salīdzinājumi

Katru pāri vērtēja viens un tas pats vērtētājs. Starp pāriem vērtētāji mainījās. Tāpēc pārmaiņas vislabāk redzamas vienā rindā.

| Opus 5.6 xhigh | Sprints | Saslīdēšana | Plūdums |
|---|---:|---:|---:|
| v77 → v91 | 86 → 87 | 79 → 81 | 86 → 87 |
| v91 → v101 | 82 → 82 | 66 → 69 | 84 → 86 |
| v106 → koriģēts atspēriens | 84 → 86 | 73 → 75 | 86 → 87 |
| Koriģēts atspēriens → stabilāka apstāšanās | 83 → 83 | 69 → 70 | 84 → 86 |

Atspēriena vērtētājs salīdzināja 97 sānskata un 16 augšskata kadru pārus. Kreisajam līkumam bija pieejami tikai pozu dati. Vērtētājs neredzēja nepārtrauktu atskaņošanu. Straujākā ķermeņa saraušanās pēc atspēriena samazinājās no 42–47 līdz 29–33 mm vienā 30 Hz kadrā.

[Nākamais skrējiens no sāniem un augšas](sprint-level.mp4) ietver arī divus vēlākus labojumus. Apstājoties priekšķepas pārvietojās ne vairāk par 2,1 mm agrāko 30,1 mm vietā. Līkumā slīdes laikā gurni mazāk sasveras. Vidējā starpība starp iegurņa virzienu un paredzēto slīdes leņķi pie 60 Hz labajā līkumā saruka no 3,90° līdz 1,13°, kreisajā no 3,05° līdz 0,82°. Mērījums aptver kadrus, kuros slīde pārsniedz 5°. Pārbaudīti abi līkumi un taisne pie 30, 60 un 120 Hz.

Pēdējā pāra vērtētājs salīdzināja atsevišķus kadrus abos skatos. Priekšķepa vairs neslīd uz priekšu 115.–119. kadrā, taču tālākā priekšķepa vēl vēlu pabeidz soli. Startā pirmie desmit kadri šķiet lēni. Skatā no augšas telefona izmērā saslīdēšanu joprojām grūti atšķirt no sasvēršanās.

### Trases aizvēršana un priekšmetu savākšana

iPhone 15 simulatorā kaķis pabeidza trasi uz plaukta un pēc aizvēršanas palika turpat. Pēc komandas `Eat` tas nokāpa, aizgāja pie bļodas un paēda no 0 līdz 100 %. Lampa palika uz grīdas līdz rītam, kad mājinieks pienāca tai klāt, pietupās un aiznesa to atpakaļ. Ierakstā abažūrs daļēji šķērsoja plauktu. Pēc labojuma astoņos ģeometrijas testos pārklāšanās bija 0,0 cm. Atkārtots ieraksts pēc šī labojuma vēl nav iegūts.

- `node scripts/check-cat-meals.mjs` pārbauda 22 sākuma vietas uz plaukta un trīs lampas kritiena virzienus. Visās 66 kombinācijās ir ceļš pie bļodas.
- `node scripts/check-household-cleanup.mjs` pārbauda abu cilvēku roku satvērienus, aizņemtu pieeju, pārvietotu plauktu, dzēstu lampu, nakti, spēlētāja komandas un samazinātu kustību. Pieci priekšmeti trīs istabās tika savākti 90 spēles sekundēs.
- `node scripts/check-trail-knock.mjs` un `node scripts/check-native-room.mjs` pārbauda kritienus, saglabāšanu, pārlādi, atgriešanu un atkārtotu mēbeļu pārkārtošanu. Ja spēli aizver nešanas laikā, priekšmets pēc ielādes atkal gaida savākšanu uz grīdas.
- `node scripts/check-camera-switch.mjs` mēra JavaScript darbu septiņās istabās ar 115 mēbelēm. Vienā salīdzinājumā trases aizvēršana tajā pašā istabā prasīja 3,54 ms agrāko 11,06 ms vietā un citā istabā 4,54 ms agrāko 10,66 ms vietā. Skata maiņa apskatot dzīvokli prasīja 1,88 ms agrāko 5,51 ms vietā. Sekojot kaķim, laiks pieauga no 0,67 līdz 0,72 ms. Grafikas procesora laiks nav iekļauts.

### Iepriekšējo variantu novērojumi

V101 vērtētājs salīdzināja sānskata kadrus un modeļa datus. Skats no augšas tobrīd vēl tika atveidots. Pilna ātruma galopā redzamas gan saliektas, gan izstieptas pozas. Telefona izmērā līkums joprojām vairāk izskatījās pēc sasvēršanās ar nelielu slīdi. Vērtētājs norādīja arī uz lēnu startu, astes āķi un robainu kažoka malu zem astes.


[V91 sānskatā un no augšas](sprint-91.mp4) kaķis pietupienā noliec galvu un krūtis. [Salīdzinājumā ar v77](compare91.jpg) vadošā priekšķepa līkumā piezemējas 81 mm priekšā krūtīm iepriekšējo 52 mm vietā. [Ķepu virsmas mērījumā](mesh91.log) 45. kadrā kreisās pakaļķepas zemākais punkts bija 11,1 mm virs grīdas iepriekšējo 27,3 mm vietā. Pārbaudītas 5916 modeļa virsotnes, kas piesaistītas ķepām un pirkstiem. [Gaitas pārbaudēs](gaits91.log) pie 60 Hz pirmajā solī kreisā pakaļķepa 1/30 sekundes laikā pārvietojās ne vairāk par 92 mm. Pie 30 un 120 Hz maksimums bija 105 mm robežās. [Trīs krāsu modeļiem](skin91.log) pārbaudīta kustība, apstāšanās un pauze.

[V94 īsajos līkumos](gaits94.log) jauna pārbaude seko vienas puses priekšķepai un pakaļķepai. S līkums ar 40 cm izeju pie mainīga kadru ilguma [pirms labojuma](short91.log) deva tikai 62 mm starp ķepu centriem. Tagad tur ir 88,6 mm. 90° līkumā ar 70 cm izeju pie 30 Hz priekšķepas nobīde pēc piezemēšanās saruka no 9,5 līdz 0,0 mm. Pārbaudīti 12 bremzēšanas scenāriji. [Seši sarežģīti maršruti ar suni](tough94.log) izturēja sākotnējos laika un distances ierobežojumus.

[V101 līkuma salīdzinājumā ar v91](compare101.jpg) gurni saglabā novirzi, kamēr ārējā pakaļķepa ir gaisā. [Kustības mērījumā](step101.log) no 50. līdz 52. kadram, kad ārējā pakaļķepa atkal skar zemi, novirze samazinājās par 0,041 radiānu iepriekšējo 0,006 vietā. Žurnāla kolonnas pēc kārtas ir kadrs, saķeres koeficients, gurnu pagrieziens radiānos, ārējās ķepas balsts, abu pakaļķepu, iegurņa un krūšu augstums milimetros attiecībā pret ķepas centra balsta līmeni. Šie ir spēles modeļa mērījumi.

[V101 ieraksts no abiem skatiem](sprint-101.mp4) un [gaitas pārbaudes](gaits101.log). [Seši atkārtoti skrējieni](tough101.log) ilga 35,9–37,2 s. Pie 2,25, 3,175 un 3,2 s nobīdes laiki pēc noapaļošanas sasniedza 37,2 s. Atsevišķi palaistais 1,825 s gadījums beidzās 35,9 s bez gaidīšanas. Rezultāts atšķiras no v74 sērijas, tāpēc nevar secināt, ka uzlabojies viss 69 izmēģinājumu kopums.

[Node bez JIT kompilācijas](camera101.log) pārslēgšanās darbs zīmēšanas laikā samazinājās no 17,24 līdz 2,88 ms, dekorējot no 23,05 līdz 8,21 ms, apskatot no 16,24 līdz 5,37 ms un sekojot no 1,89 līdz 1,75 ms. Mērījums aptver JavaScript izpildi. Ierīces grafikas laiks un žesti nav izmērīti.

[V106 starta kadri](compare106.jpg) un [gaitas pārbaude](gaits106.log). Pēc 700 ms astes gals ir 61,5–67,8 mm virs pamatnes. Pie 60 Hz taisnē atspēriena laikā krūtis paceļas līdz 23,2 mm virs iegurņa. Skrējiena ātruma profils saglabāts.

### Sākotnējais starts

[V74 skrējienā](sprint-74.mp4) kaķis ilgāk balstās uz pakaļķepas, un [starta pārbaudē](motor74.log) zemākais paātrinājums no 4. līdz 10. kadram sasniedza 2,02–2,05 m/s². Vērtētājs vēl pamanīja, ka kaķis paātrinās brīdī, kad pakaļķepas ir gaisā. [V77 sākuma salīdzinājums ar v61](compare77.jpg) rāda dziļāku pietupienu.

[V77 skrējienā no sāniem un augšas](sprint-77.mp4) pie 60 Hz abas pakaļķepas startā bija gaisā 67 ms iepriekšējo 100 ms vietā. [Gaitas pārbaudēs](gaits77.log) kopīgais atspēriens pie 30 Hz saīsinājās no 133 līdz 100 ms. Vērtētājs pamanīja strauju kreisās pakaļķepas pārcelšanu un pārāk īsu slīdi līkumā. Vērtējums balstīts sānskata kadros un datos. [Spēka pārbaudē](motor75.log) iekļautas 384 kombinācijas. V77 neietekmē maršruta izvēli.

[Mēbeļu pārbaudēs](apartment-trail-furniture.log) visi 432 šķērsojumi sasniedza mērķi, septiņos gadījumos bija jāsaīsina izejas posms. 435 dīvāna un plaukta maršrutiem 95. procentile bija 3,40 ms. Izturētas arī [zemās ejas](trail-underpass.log) un [zigzagi](trail-zigzag.log).

### Skrējieni ar mājiniekiem

Pēc apvedceļu plānošanas labojuma visi 69 skrējieni 55,7 m trasē izturēja pārbaudes. Mainījām mājinieku kustības sākumu no 1,5 līdz 3,2 s ar 25 ms soli. Skrējieni ilga 34,8–37,2 s, vidēji 35,71 s. Mazākais attālums starp tēlu centriem bija 0,71 m. Lielākā kopējā gaidīšana vienā skrējienā bija 0,31 s. Ilgākais nepārtrauktais posms ar satiksmes dēļ samazinātu ātrumu zem 1 m/s bija 2,48 s.

Ja divi aprēķini pienāk pirms viena soļa, tuvā grīdas apvedceļā pirmais paliek spēkā līdz pārbaudei pret tēlu faktiskajām pozīcijām. Tālākām sastapšanās reizēm un lēcieniem izmanto jaunāko prognozi. Pie 2,0 s nobīdes laiks saruka no 39,0 līdz 35,3 s, pie 2,7 s no 38,5 līdz 36,6 s. Abos gadījumos bija četri apvedceļi iepriekšējo sešu vietā. Paturēt pirmo aprēķinu visos gadījumos izrādījās kļūda. Pie 2,9 s nobīdes šis variants prasīja 45,2 s, bet ar jaunāko prognozi pietika ar 35,2 s.

Atkārtotais 83,8 m skrējiens sešās istabās sasniedza visus septiņus mērķus 65,29 s ar diviem apvedceļiem un 0,08 s gaidīšanu. Attālums starp tēlu centriem nesaruka zem 0,71 m.

#### Iepriekšējie mērījumi

V74 [69 skrējienos](bends74.log) mainījām mājinieku kustības sākumu no 1,5 līdz 3,2 sekundēm ar 25 ms soli. Visi 69 mēģinājumi sasniedza finišu un izturēja laika, sadursmju un maršruta pārbaudes. Trase bija 55,7 m gara, skrējiena ilgums 34,8–37,2 s, vidēji 35,89 s. Mazākais attālums starp tēlu centriem bija 0,71 m. Ilgākā kopējā gaidīšana vienā skrējienā bija 0,49 s. Garākais nepārtrauktais posms ar satiksmes dēļ samazinātu ātrumu zem 1 m/s bija 2,53 s. Mērījums izslēdz pilnīgas apstāšanās un skaita grīdas posmus, kuros satiksmes dēļ ātrums samazinājās par vairāk nekā 5 %.

[Piecos kontrolmaršrutos](compare74.log) salīdzinājām vienu zīmējumu tukšā un apdzīvotā dzīvoklī. Pie ledusskapja papildu laiks bija 0,40, 2,80 un 3,66 s. Divos skrējienos ar suni tas bija 3,26 un 3,94 s. Ar 1,4 s nobīdi pie ledusskapja kaķis joprojām novirzījās 2,91 m no sākotnējā ceļa.

[Lampas pārbaudēs](lamp74.log) tā pēc saskares nokrita 25 gadījumos un sešas reizes palika vietā, kad kaķis paskrēja garām. [Kameras pārslēgšanas testā](camera-switch74.log) zīmēšanas laikā JS darbs samazinājās no 10,55 līdz 2,07 ms, sekošanas laikā pieauga no 1,39 līdz 1,85 ms. Izmantots Node ar aizstājējiem grafikai un žestiem. [Ikonu pārbaudē](pan74.log) netika konstatēta nobīde.

### Iepriekšējās pārbaudes

[V61 video no abiem skatpunktiem](sprint-61.mp4) un [salīdzinājums ar v26](compare61.jpg). Vērtētājs pārbaudīja 120 pozas un sānskata kadrus 0–71 un 84–119. Līkumā pie 60 Hz abas pakaļķepas kopā skāra grīdu 67–83 ms. Startā abas pārāk ilgi bija gaisā. [V68 pārbaudē](gaits68.log) pēc izmaiņām tas ilga 67–100 ms pie 30, 60 un 120 Hz. Pārbaude mēra abu ķepu augstumu pēc pozas aprēķina.

[17 skrējienos ar 2,2–2,6 s nobīdi](bends58.log) kaķis izpildīja 55,7 m trasi 35,4–37,2 sekundēs. Pie 2,6 s nobīdes laiks samazinājās no 43,4 līdz 35,7 s. Pilnīgas apstāšanās ilgums neparāda visu palēninājumu. Pie 2,4 s nobīdes kaķis neapstājās, taču mājinieku dēļ 2,12 s skrēja lēnāk par 1 m/s. Tagad mērām arī šo laiku.

[V61 sešu istabu aplī](circuit61.log) 83,8 m un septiņiem mērķiem vajadzēja 65,29 s. Reģistrēti divi apvedceļi un 0,00 s gaidīšanas. Tuvākais attālums starp tēlu centriem bija 0,84 m. Pārbaudītas arī [34 situācijas pie mēbelēm](seats61.log) un [30 satiksmes scenāriji pie 60 Hz](sixty61.log).

[V47 video no sāniem un augšas](sprint-47.mp4) un [salīdzinājums ar v26](compare47.jpg). Vērtētājs pārskatīja pirmos 86 sānskata kadrus un kustības datus. Startā abas pakaļķepas vairs neslīd atpakaļ. Uzreiz pēc starta joprojām redzams soļošanas posms, un kopīgā slīde līkumā ilgst tikai aptuveni 67 ms. [Paātrinājuma pārbaudē](force49.log) starp 4. un 10. kadru zemākais paātrinājums bija 1,69–1,73 m/s².

Mājinieku vērtēšanas laikā mainījās starta paātrinājums. 55,7 m trasē ar 2,4 s nobīdi izpilde uzlabojās no 40,4 s līdz 36,6 s. Ar 2,6 s nobīdi tā aizņēma 43,4 s. Pie 26. sekundes kaķis sāka vilcināties blakus Aleksam.

Vērtētāji mainījās. Tās pašas v91 slīdes vērtējumi atšķiras par 15 punktiem. Vērtējumus no dažādām pārbaudēm nevar izmantot par vienu nepārtrauktu progresa līkni. Mājinieku vērtējums balstīts koda un žurnālu pārbaudē. Iepriekšējā [kameras pārbaudē](../apartment-dash-2026-12-30/README.md) skata maiņa saņēma 97, zīmēšana pāri mēbelēm no aizmugures un ikonu stabilitāte katra 96.

[Četru sekunžu ierakstā](sprint.mp4) redzams v26. Spēles kustība aprēķināta ar 60 soļiem sekundē, Blender atveidoja katru otro pozu no sāniem un augšas. [Salīdzinājums ar sākumu](compare.jpg) un [līkums no augšas salīdzinājumā ar v9](top.jpg). Viens oranžs kaķis, viens labais līkums. Šis materiāls neparāda ierīces kadru laiku.

V37 abām pakaļķepām kopīgais atspēriena laiks pie 30 un 60 Hz pieauga no 50–67 ms līdz 117–133 ms. Pie 60 Hz līkumā kaķis pavadīja gaisā 27–29 % laika iepriekšējo 37 % vietā. Vērtētājs vēl pamanīja lieku soli atpakaļ, pauzi startā un slīdēšanu tikai ar vienu ķepu. Palielinājumā zem astes brīžiem redzama izstiepta kažoka daļa.

V41 [salīdzinājumā ar v26](compare41.jpg) redzama atspēriena maiņa. Labā pakaļķepa pirmajās 0,15 sekundēs paliek pie grīdas. [V45 līkumu pārbaudēs](skid45.log) pie 60 Hz ārējā pakaļķepa slīdēja 61–70 mm un iekšējā aptuveni 27 mm. Pie 120 Hz iekšējās ķepas slīde abos virzienos atšķīrās vairāk, 11 un 32 mm.

## Cilvēki uz mēbelēm

* [34 pārbaudes ar mēbelēm](seats43.log) ietver arī cilvēku, kurš apsēžas pirmā lēciena laikā. Kaķis tagad pārbauda nākamo lēcienu piezemējoties. Ja tas ir bloķēts, kaķis atliek pagriezienu un izmanto atzveltni. Ja cilvēks pieceļas pirms atspēriena, kaķis pie 30, 60 un 120 Hz saglabā sākotnējo ceļu bez gaidīšanas.
* [Mia 14 cm dziļāk dīvānā](mia43.log) pirms labojuma deviņos 60 Hz kadros aizķēra kaķa spalvu vai ūsas. Atkārtoti salīdzinot 251 kaķa pozu ar sešām lasīšanas pozām, mazākā atstarpe bija 13,7 cm. [Aleksa ierastajā sēdvietā](alex43.log) 86 kaķa pozām pret 12 lasīšanas pozām tā bija 2,2 cm. Mērījums ietver apģērbu un kaķa ūsas. Grāmata un pirkstu saliekums netika pārbaudīti.
* [Guļamistabas maršruts](night42.log) ir 31,5 m garš. Pārbaudīti abi gulētāji atsevišķi un kopā. Visi trīs skrējieni ilga 21,7 s bez gaidīšanas. Minimālais attālums līdz guļošā ķermeņa asij bija 43,1 cm Aleksa pusē un 48,3 cm Mias pusē. Suns šajā konkrētajā pārbaudē bija tālu no maršruta.

## Atkārtojamās pārbaudes

* Sprints abos virzienos pie 30, 60 un 120 Hz sasniedza 3,50 m/s. Divu metru rādiusa līkumā ārējā pakaļķepa slīdēja aptuveni 61–70 mm.
* 83,8 m aplī ar septiņiem mērķiem bija divi apvedceļi. Izpilde ilga 65,50 s, gaidīšana 0,00 s. Mazākais attālums starp tēlu centriem bija 0,92 m. Šī metode nepārbauda katras ķepas un cilvēka kājas virsmu saskari.
* 68 situācijās pie ledusskapja kaķis sasniedza dīvānu 7,6–11,0 s. Ilgākā gaidīšana bija 0,12 s. 14 skrējieni ilga vairāk par 9 s. Pie sākuma koordinātas 5,45 un aiztures 2,1 s mājinieki pagarināja skrējienu par 0,40 s iepriekšējo 4,00 s vietā. Ar 1,4 s aizturi kaķis joprojām novirzījās par 2,91 m.
* Atbrīvojot finišu, cilvēku dēļ kaķis vairs negaidīja, sunim bija vajadzīgas līdz 0,13 s. Ja vienīgais drošais galamērķis uz plaukta ilgi paliek aizņemts, kaķis pēc 15 s pārtrauc mēģinājumu.
* Pārbaudīti 432 gājieni cauri durvīm, 432 mēbeļu šķērsošanas un 435 dīvāna un plaukta maršruti. Visos 432 gadījumos sasniegta izvēlētā mēbele, septiņos saīsināta bloķēta izeja.
* 56 kameras pārbīdēs bija 43 istabu pārejas un 20 451 ikonas pozīcija. Novirze no mēbeles bija 0,00 px, zīmējumam no pirksta līdz 0,86 px. 52 920 kameras kadros novirze starp atjaunošanas frekvencēm bija līdz 0,035 px.

## Veiktspēja

Node salīdzinājumā pirms un pēc optimizēšanas sakrita visu 1200 ceļa pieprasījumu rezultāti. 669 gadījumos atrasts ceļš, 531 gadījumā abi algoritmi to noraidīja. Mediāna mainījās no 0,372 uz 0,282 ms, 95. procentile no 25,076 uz 2,825 ms. Sakrita arī 302 400 sadursmju pārbaudes septiņās istabās.

Sakrita arī [3 192 320 aizņemtības pārbaudes](marktest.log) un [4224 krišanas virzieni 320 plānos](props37.log). 114 objektu testā ar 40 bloķētiem atspērieniem un 28 aizņemtiem piezemēšanās punktiem kustības 95. procentile bija 0,018 ms un jauna apvedceļa meklēšanai 20,894 ms. Pie lielākas datora noslodzes apvedceļa meklēšana sasniedza 41,381 ms. Sarežģīts pārrēķins var pārsniegt 16,7 ms. Tie ir JS laiki datorā. Telefona grafikas veiktspēja nav mērīta.

~~~sh
node scripts/check-cat-ground-motor.mjs
node scripts/check-apartment-trail-challenges.mjs --bend-sweep
node scripts/check-camera-switch.mjs
node scripts/check-trail-lamp.mjs
node scripts/check-apartment-trail-gaits.mjs
node scripts/check-apartment-trail-challenges.mjs doors
node scripts/check-apartment-trail-challenges.mjs --compare bed-alex bed-mia bed-alex-mia
node scripts/check-apartment-trail-challenges.mjs fridge
node scripts/check-apartment-trail-challenges.mjs --compare fridge-5.45-2.1 fridge-5.45-1.4 dogAtBend dogLeaving
node scripts/check-apartment-trail-traffic.mjs circuit
node scripts/check-apartment-trail-traffic.mjs finish
node scripts/check-apartment-trail-traffic.mjs layouts
node scripts/check-apartment-trail-traffic.mjs furniture
node scripts/check-apartment-trail-furniture.mjs
node scripts/check-trail-camera.mjs
node scripts/check-trail-pan-anchors.mjs
~~~
