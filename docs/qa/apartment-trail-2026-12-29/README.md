# Kaķa trases lielajā dzīvoklī

Pārbaudīts 2026. gada 29. decembrī. Failu numuri norāda pārbaudes kārtu. Vērtējumu mērķis ir vismaz 96 punkti katrā kritērijā.

## Jaunākā pārbaude

**Visi pieci zīmēšanas kritēriji sasniedza 96–98 punktus.** [Jaunajā sprinta pārbaudē](turn-607.mp4) līdzība īsta kaķa sprintam saņēma 81, sasvēršanās 85 un pagrieziena plūdums 90 punktus. [Sākotnējā pārbaudē](turn-536.mp4) tie bija 66, 64 un 79 punkti. Kaķa kustībai un visas spēles kvalitātei 96 punktu mērķis vēl nav sasniegts. Jaunākie testi aptver žestus, maršruta aprēķinu, virtuves lēcienu un sprintu ēdamzonas līkumā. Pilnas spēles ieraksti tapuši pirms šiem labojumiem. Testu izdošanās un neatkarīgie kvalitātes vērtējumi ir divi atšķirīgi rādītāji.

### Zīmēšana un kustība pēc ierakstiem

- Skata poga ir neliela ikona spēles ainas augšējā labajā stūrī. Sānskatu un augšskatu var mainīt arī dekorējot un zīmējot. Kad ir pieejama trases izveide, kaķa izvēlnē vairs nav telpu saraksta un atsevišķu komandu lēkt uz dīvāna vai virtuves salas. [149 saskarnes testi](ui-530.log) ietver pārbaudes ar ieslēgtu un izslēgtu React Compiler.
- Sāc vilkt līniju un turi pirkstu vai peles kursoru pie ekrāna malas. Skats ritinās arī tad, kad pirksts nekustas. Virzi to atpakaļ uz centru, lai apturētu ritināšanu. Var arī nospiest telpas nosaukumu un turpināt citā telpā. Īss pieskāriens pie malas kameru nepārvieto.
- Agrāk, velkot pāri kabineta sienai, 108 pikseļu vilcienam varēja parādīties 899 pikseļu apkārtceļš caur durvīm. No 1260 starprezultātiem 162 novirzījās vairāk nekā 40 pikseļu no vilciena. Gan tuvplānā, gan kopskatā līdz atlaišanai redzama paša vilktā oranžā līnija. Tā saglabājas arī pauzē uz mēbeles bultiņas. Spēle aprēķina lēcienus un ceļu ap šķēršļiem, kad atlaiž pirkstu vai peles pogu. Testā vilkšana pāri virtuves bultiņai ar pauzi neizraisīja nevienu maršruta meklēšanu. Pēc atlaišanas plānotājs izpildījās vienreiz.
- [Žestu pārbaude](trail-screen-527.log) aptver nepārtrauktu vilcienu uz citu istabu abos leņķos, otru pieskārienu, atcelšanu, atsaukšanu un atgriešanos spēlē. React testā, zīmējot pāri sienai no kabineta uz bērnistabu, abos mērogos un arī pagarinot trasi tuvplānā redzama [norāde par apkārtceļu](locales-527.log). Izvēloties citu istabu, atkal parādās norāde turpināt trasi. [Kameras pārbaude](trail-camera-527.log) aptver 2646 pieskārienus.
- [Maršrutu pārbaudē](apartment-trail-routes-608.log) ir 42 telpu pāri, četru durvju šķērsošana abos virzienos un 126 vilcieni ar nelielām rokas svārstībām. No 448 līkloču vilcieniem visi 255 galamērķi dzīvokļa iekšpusē bija sasniedzami. Ārpus dzīvokļa 189 vilcienus saīsināja un četrus bloķēja. Vienkāršojot 1201, 3000 un 5000 punktu viļņotas līnijas divos mērogos, maksimālā izmērītā novirze bija 1,28 pikseļi. Pie 1201 punkta novirze saruka no 1,57 līdz 1,27 pikseļiem. Atsevišķā 1400 punktu pārbaudē pēc vienkāršošanas saglabājās savienojuma vieta, pietura uz plaukta un beigu punkts. Savienojot divus 701 punkta vilcienus pāri istabu robežai, kaķis sasniedza precīzu gala punktu.
- Papildu pārbaudē vecā karodziņa pazušana aiz ekrāna malas 34 no 34 gadījumiem varēja izraisīt nevēlamu savienojumu. Tagad lēmums ir atkarīgs no skata pieskāriena sākumā. Jaunajā testā visās septiņās telpās no abiem leņķiem 56 vilcieni pie kaķa izveidoja jaunu trasi un 14 vilcieni no karodziņa turpināja iepriekšējo. Pārbaudīta arī ritināšana vienu pikseli aiz aktivizēšanās robežas.
- [Pieskārieni ikonām](apartment-trail-527.log) ietver 21 sākuma skatu un 384 vilcienus ar nobīdi. Papildu pārbaudē 672 vilcieni 15 vai 20 pikseļu attālumā no kaķa sāka jaunu trasi, kad karodziņš bija citā telpā. Visi 672 vilcieni izvēlētajā galamērķa telpā turpināja trasi. [Viena pikseļa nobīde](pan-494.log) sākuma telpā mainīja lēmumu 313 no 987 gadījumiem, pēc labojuma nevienā.
- Plānotājs salīdzina pievienotā maršruta grīdas punktus ar visiem vilkuma nogriežņiem. Tuvplānā apkārtceļa norāde parādās, ja novirze pārsniedz 90 ekrāna pikseļus, kopskatā pietiek ar 32 pikseļiem. Lēciena loku šajā attāluma pārbaudē neieskaita. Norādi var izraisīt arī vairāk nekā divkāršs ceļa garums, ja pieaugums pārsniedz 80 pikseļus tuvplānā vai 30 kopskatā. [3251 vilciena pārbaudē](hints-513.log) visi 319 jaunie grīdas maršruti un [251 pagarinājums](p5-505.log) ar novirzi virs 100 pikseļiem saņēma apkārtceļa atzīmi. Iepriekš tā trūka 99 pagarinājumiem. Šajā pārbaudē norāžu secību modelē pēc koda. Pašas saskarnes tekstu pārbauda atsevišķi React testā.
- [Līkumu pārbaudē](apartment-trail-gaits-609.log) brīvā 2 m rādiusa lokā ātrums līkuma virsotnē pieauga no 1,99 līdz 2,65 m/s, 1,5 m lokā no 1,98 līdz 2,30 m/s. Ļoti šaurā 0,25 m lokā tas saglabājās 0,88 m/s. Plānotāja sasvēruma robeža šajos testos bija 19,5°. Solī, kad ķepa uzņem svaru, krūtis var īslaicīgi sasvērties nedaudz vairāk. Uz slidenas grīdas un šaurās vietās ātrumu ierobežo saķere un brīvā vieta.
- [Dažādi izkārtojumi](apartment-trail-furniture-578.log) aptver 435 skrējienus uz dīvāna un plaukta 30 izkārtojumos. [Sarežģītās situācijās](apartment-trail-challenges-602.log) pārbaudītas 432 atgriešanās pa durvīm, sastrēgumi vannasistabā, suns pie pagrieziena un cilvēki pie ledusskapja, plaukta un piezemēšanās vietās.
- [Nejauši izvietotas mēbeles](trail-shuffle-476.log) aptver vēl 36 izkārtojumus, 33 modeļus un 70 lēcienus. Atsevišķi pārbaudīta [līšana zem krēsliem](trail-underpass-476.log) un [lampas nogāšana](trail-lamp-531.log). Nakts scenārijā pie vannasistabas izlietnes kaķis trasi pabeidza, taču ilgākā pauze bija 2,8 s.
- [Satiksmes pārbaudē](apartment-trail-traffic-531.log) 83,9 m aplī kaķis sasniedza septiņus mērķus 64,58 sekundēs, gaidīja 0,42 s un vienreiz mainīja maršrutu. Mazākā izmērītā atstarpe šajā aplī bija 0,73 m. Citā pārbaudē ar 114 objektiem un 128 354 simulētiem kadriem kustības aprēķinu 95. procentile bija 0,072 ms un apkārtceļa meklēšanai 7,287 ms. Iepriekšējā [atkārtojumā](apartment-trail-traffic-445.log) apkārtceļa meklēšanai vajadzēja 19,807 ms 95. procentilē. Tas pārsniedz viena 60 Hz kadra laiku. Mērīts Node vidē vienlaikus ar citiem testiem. [Atkārtojot sprinta un satiksmes scenārijus](traffic-555.log) pēc pirmās pozas korekcijas, 83,9 m aplis prasīja 64,29 s ar 0,33 s gaidīšanu un vienu apkārtceļu.
- Agrāk katrs ātruma, bremzēšanas un pagrieziena aprēķins atkārtoti mērīja daudzu vienu un to pašu posmu garumu. Tagad plānotājs katru garumu aprēķina vienreiz un izmanto visos trīs aprēķinos. Pirms pēdējām izmaiņām līkumu ātrumā [7200 variantos](timing526.log) visi 883 884 ātruma profila paraugi, ieskriešanās un kopējie laiki sakrita ar iepriekšējo versiju. Pārbaudīti arī slīpumi, vienādi punkti, slikta saķere, lēciena ieskrējiens un maršruta maiņa skrienot.
- [Kustības pārbaudē](cat-fluid-motion-609.log) trīs kaķa varianti pie 30, 60 un 120 kadriem sekundē sasniedza mērķi, saglabāja ķepu atbalstu pagriezienos un turpināja ceļu pēc pauzes. Papildus pārbaudīta [saķere](cat-ground-motor-579.log), [pārvietošanās](cat-locomotion-527.log) un [šķēršļi pirms lēciena](cat-passage-604.log).

#### Maršruta aprēķina laiks pēc atlaišanas

Pārbaudīti 448 vilcieni Node vidē, ieskaitot vilcienus ārpus dzīvokļa. Atkārtošanai izmanto `node scripts/check-apartment-trail-routes.mjs --sweep`. Laiki mainās atkarībā no datora noslodzes. Tie neietver attēla zīmēšanu. Atsevišķs sarežģīts maršruts joprojām var pārsniegt 16,67 ms, kas atbilst vienam kadram pie 60 Hz.

| Pārbaude | Mediāna, ms | 95. procentile, ms | Maksimums, ms |
|---|---:|---:|---:|
| [Pirms optimizācijas](release522.log) | 2,64 | 17,17 | 34,79 |
| [Pēc optimizācijas](release525.log) | 1,69 | 10,71 | 27,03 |
| [Atkārtotais mērījums kopā ar pārējiem maršrutu testiem](apartment-trail-routes-532.log) | 1,72 | 11,14 | 21,82 |
| [Pēc līkumu un astes kustības labojumiem](apartment-trail-routes-608.log) | 1,79 | 11,02 | 22,36 |

### Maršruta maiņa skrienot un pirms lēciena

[No viesistabas līdz ēdamzonai](traffic-apartment-603.log) kaķis skrien pa grīdu, uzlec uz dīvāna, no tā uz grāmatu plaukta, nolec un dodas uz otru dīvānu. Bez šķēršļiem tas prasīja 17,23 s. Ja suns tikai skrējiena laikā devās uz atspēriena vietu, kaķim dažreiz vajadzēja atrast jaunu pieeju. Pārbaudē plānotājs saņem pieprasījumu ar 80 ms aizkavi.

| Suns sāk kustēties | Trases laiks | Pilnīga apstāšanās satiksmes dēļ | Mazākais attālums starp tēlu pozīcijām | Trases maiņas |
|---|---:|---:|---:|---:|
| 13,55 s | 20,57 s | 0,10 s | 0,90 m | 1 |
| 13,60 s | 20,73 s | 0,10 s | 0,94 m | 1 |
| 13,65 s | 17,30 s | 0,00 s | 0,76 m | 0 |

- Kaķis izvēlas jaunu atspērienu, ņemot vērā iemītnieku paredzamo atrašanās vietu līdz 2,15 s uz priekšu. Ja sānceļš atbrīvosies pēc 0,4 s, to drīkst izmantot tikai tad, ja apgriešanās ilgs vismaz tikpat ilgi. Atsākot kustību, kaķis atkal pārbauda faktiskās pozīcijas.
- Pagriežoties par vairāk nekā 90° uz grīdas, kaķis var saīsināt pagriezienu līdz 12%. Ja pēc pagrieziena jāgatavojas lēcienam, ātrumu nosaka ieskrējiena garums un laiks. Agrāk pie ejoša cilvēka kaķis varēja ieskrieties par agru un atkal bremzēt. [Cilvēks dodas lasīt](traffic-arrivals-603.log) aptver septiņas sākuma pozīciju un aizkaves kombinācijas. Abās ar 300 ms aizkavi kaķis kopā gaidīja 0,97 s.
- [Pārbaude ar mainīgu kadra ilgumu](traffic-mixed-603.log) ietver trīs šķēršļus reizē, pretimnākošu cilvēku un suni līkumā, kā arī uz laiku aizņemtas kabineta durvis. [Dīvāna un plaukta pārbaudē](traffic-furniture-603.log) kaķis var izmantot atzveltni, kad cilvēks aizņem sēdvietu. Ja aizņemts tieši izvēlētais galapunkts, pēc 15 s gaidīšanas trase tiek pārtraukta.
- Pilnīgas apstāšanās laiku mēra atsevišķi no pagrieziena uz vietas un gatavošanās lēcienam. Piemēram, 13,60 s variantā ilgākais posms zem 0,1 m/s bija 1,17 s. Attālums starp tēlu pozīcijām neparāda mazāko atstarpi starp modeļu virsmām.

[Sešu telpu aplī](traffic-circuit-603.log) kaķis sasniedza septiņus mērķus 83,9 m trasē 64,46 sekundēs. Satiksmes dēļ tas pilnīgi apstājās kopā uz 0,33 s un vienreiz mainīja trasi. Mazākais attālums starp tēlu pozīcijām bija 0,73 m. [55,7 m trasē](apartment-trail-challenges-602.log) ar aizejošu suni kaķis iepriekš mainīja trasi sešreiz un kavēja finišu par 7,4 s. Pēc labojuma kaķis finišēja 36,4 s ar diviem apkārtceļiem un nevienu pilnīgu apstāšanos satiksmes dēļ. Nakts scenārijā šaurā vietā pie izlietnes ilgākā pauze joprojām bija 2,8 s.

Ar 114 objektiem pie [30](traffic-30-603.log), [60](traffic-60-603.log) un [120](traffic-120-603.log) simulācijas soļiem sekundē pārbaudīti pa 30 skrējieniem. Node vidē satiksmes, iemītnieku un kustības aprēķinu laika 95. procentile bija 0,090–0,103 ms, apkārtceļa meklēšanai 3,66–4,89 ms. Pārplānojot konkrētu lēcienu, iespējami daudz dārgāki izņēmumi. Piemēram, reizē ar Blender un citiem testiem pirmais pārrēķins ēdamzonā aizņēma 326 ms. Tas ir atsevišķs JavaScript izpildes mērījums. Tas nepasaka, cik ilgi lietotājs redz vienu un to pašu kadru.

Pēc pēdējām astes izmaiņām vēlreiz pārbaudīta [pāreja no plaukta uz ēdamzonu](final-apartment-611.log), [cilvēks ceļā uz dīvānu](final-arrivals-611.log), [aizejošs suns](final-dogLeaving-611.log) un [nakts pie izlietnes](final-bath-night-611.log). Visas četras pārbaudes izdevās. Ar aizejošo suni 55,7 m skrējiens tagad prasīja 36,2 s ar divām maršruta maiņām. Pie izlietnes gaidīšanas laiks nemainījās. Pilnā satiksmes pārbaude un 83,9 m aplis iepriekšējā rindkopā veikti pirms pēdējās astes korekcijas.

### Zīmēšanas papildu pārbaude

- [L veida vilcieni un loki](bent-505.log) aptvēra 1352 izpildāmus grīdas maršrutus. No 389 gadījumiem ar novirzi virs 100 pikseļiem iepriekš 46 nesaņēma paziņojumu. Pēc salīdzināšanas ar visu vilkto līniju visiem 389 bija apkārtceļa atzīme.
- [Istabas maiņa ar ritināšanu](pan2-505.log) aptvēra 307 situācijas, kurās jāparādās norādei turpināt trasi. 208 gadījumos vecais karodziņš bija redzams. Iepriekš 156 derīgi vilcieni varēja aizstāt trasi. Tagad neviens derīgais vilciens to neaizstāja. Ja karodziņš bija pazudis aiz ekrāna malas, visi 99 vilcieni vai nu turpināja trasi, vai arī plānotājs tos saīsināja vai bloķēja. [Pārbaude ar viena pikseļa ritināšanu](p3-505.log) un [pagarinājumi cauri sienām](p5-505.log) atkārtoti izdevās.
- Pie 360 pikseļu plata skata ritināšana sākas ar aptuveni 23 pikseļiem sekundē un pie pašas malas sasniedz 306 pikseļus sekundē. Ekrāna tests pārbauda, ka lēnā ritināšanā 12 kadrus pēc kārtas redzamais līnijas gals paliek zem pirksta un arī pēc pussekundes pauzes kopskatā līnija saglabā savu formu.
- [Pārbaudē abos mērogos](over516.log) 234 no 470 pabeigtiem kopskata maršrutiem novirzījās vairāk nekā 35 ekrāna pikseļus. Plānotājs atzīmēja visus 234. Tuvplānā tas atzīmēja visus 393 grīdas maršrutus un visus četrus maršrutus ar lēcieniem, kuru novirze pārsniedza 100 pikseļus.
- [Kad skata centrs iziet ārpus istabu kontūrām](out517.log), zīmēšanas sākumā tiek saglabāta pēdējā zināmā istaba. Iepriekš 181 no 7633 vilcieniem aizstāja trasi, lai gan uzraksts mudināja to turpināt. Pēc labojuma tā negadījās nevienā no 7633 simulācijām. Pārbaude Node vidē atdarina saskarnes izvēli pieskāriena brīdī. Arī [React testā](trail-screen-527.log) pēc ritināšanas no guļamistabas aiz vannasistabas robežas un žesta atcelšanas varēja turpināt trasi uz vannasistabu. Atsaukšana atjaunoja sākotnējo trasi.

#### Zīmēšanas tehniskie vērtējumi no 100

Katrā pārbaudē Opus 5.6 ar xhigh iestatījumu A2 kontā vērtēja kodu un konkrēto testu pierādījumus. Vēlākās pārbaudes aptver arī iepriekš nepamanītas situācijas. Punkti raksturo zīmēšanu, un tos nevar izmantot par spēles kopējo vērtējumu vai tālruņa veiktspējas mērījumu.

| Pārbaude | Savienošana | Ritināšana | Līnijas precizitāte | Mirgošanas novēršana | Apkārtceļa skaidrojums |
|---|---:|---:|---:|---:|---:|
| 465 | 55 | 86 | 95 | 95 | — |
| 483 | 90 | 94 | 95 | 95 | 55 |
| 490 | 91 | 94 | 94 | 95 | 84 |
| 504 | 94 | 94 | 96 | 95 | 92 |
| 513 | 96 | 96 | 97 | 94 | 95 |
| 519 | 98 | 96 | 97 | 98 | 97 |

[Neatkarīgā kopskata pārbaude](overview519.log) aptvēra 772 trases abos kameras leņķos visās septiņās istabās. No tām 239 jaunas grīdas trases, 81 pagarinājums un 66 trases ar lēcieniem uz grīdas novirzījās vairāk nekā 34 ekrāna pikseļus. Plānotājs atzīmēja visus 386 gadījumus. Četras reizes tas atzīmēja arī mazāku novirzi par 28 pikseļiem. Norāde var parādīties pārāk bieži. Pēc šī vērtējuma tika pievienotas divas saskarnes pārbaudes, izņemts neizmantotais starpmaršruta aprēķins un optimizēta ātruma plānošana.

### Sprints ēdamzonas līkumā

[Jaunais sprints](turn-607.mp4), [601. pārbaude](turn-601.mp4), [566. pārbaude](turn-566.mp4), [sākotnējā kustība](turn-536.mp4) un [pirmā svara pārneses korekcija](turn-550.mp4) rāda to pašu 90° pagriezienu. Katrs klips ilgst četras sekundes. Augšā redzams tuvplāns, apakšā skats no augšas ar trasi. Kustību aprēķina spēles aktieris 60 reizes sekundē. Blender ar spēles oranžā kaķa modeli atveido katru otro pozu uz pārbaudes grīdas. Kameras ir paredzētas salīdzinājumam. Šajos kadros nav iemītnieku, un tie nerāda tālruņa veiktspēju.

Zīmētā līnija sastāv no 3 m ieskrējiena, 2 m rādiusa loka un 1,85 m izskrējiena. Pēc ekrāna koordinātu pārveides un līnijas noapaļošanas iegūta 7,95 m trase lielā dzīvokļa ēdamzonā. Tā atšķiras no iepriekš aprakstītā ideālā apļa loka. Pārbaudīti abi kustības virzieni ar 30, 60 un 120 simulācijas soļiem sekundē.

- [Pēc ķermeņa nobīdes](apartment-trail-gaits-540.log) līkuma iekšpusē galopā vēl bija 60 no 963 kadriem ar visām četrām ķepām pie grīdas. [Pēc pirmās soļa korekcijas](apartment-trail-gaits-551.log) tādu kadru bija 0 no 963. Abās pārbaudēs skaitīti pilna galopa kadri virs 2,3 m/s, kuros visas četras ķepas atrodas zemāk par 1 mm virs atbalsta.
- 550. pārbaudē pleci un gurni kopā pārvietojās vidēji 52,3–52,8 mm uz iekšpusi. Tomēr 35. un 59. kadrā atbrīvotā pakaļķepa bija tikai 8 un 7 mm virs grīdas. Skatoties no sāniem, joprojām bija grūti atšķirt atspērienu no četru ķepu balsta.

Opus 5.6 ar xhigh iestatījumu A2 kontā salīdzināja atsevišķus kadrus un kaulu kustības datus. Punkti raksturo tieši šo līkumu.

| Kritērijs | 536 | 550 | 566 | 596 | 601 | 607 |
|---|---:|---:|---:|---:|---:|---:|
| Līdzība īsta kaķa sprintam | 66 | 68 | 74 | 76 | 77 | **81** |
| Sasvēršanās līkumā | 64 | 77 | 82 | 81 | 84 | **85** |
| Pagrieziena plūdums | 79 | 80 | 85 | 85 | 86 | **90** |

607. pārbaudē vērtētājs salīdzināja 42.–77. un 84.–103. kadru ar 601. pārbaudi. 78.–83. kadrā vērtēti pozu dati. Plūduma vērtējums balstās uz kadru secību un kustības datiem. Filmēšana un atskaņošana tālrunī šajā pārbaudē nav veikta. Vērtētājs joprojām pamanīja īsu priekšķepu sniedzienu, galvas sasvērumu un nelielu muguras izliekumu, kaķim savelkoties. Galva sānskatā daļēji aizsedz tālāko priekšķepu. Bremzējot aste pēc pirmā pacēluma vēl nedaudz noslīd un paceļas otrreiz.

[Jaunā soļa pārbaude](apartment-trail-gaits-579.log) mēra arī atspēriena augstumu, astes virzienu un ātruma svārstības. Sākumā, skrienot pretējā virzienā, astes gals novirzījās uz ārmalu vidēji tikai 69,5 mm. 566. pārbaudē šis attālums bija 91–117 mm, mērot no astes pamatnes. Kaķis izskrēja abus virzienus bez apstāšanās un sasniedza precīzu gala punktu visos sešos mēģinājumos.

| Mērījums pie 60 soļiem sekundē | Uz priekšu | Pretējā virzienā |
|---|---:|---:|
| Ātrums pie loka viduspunkta | 2,71 m/s | 2,73 m/s |
| Mazākā novirze no zīmētā viduspunkta | 2,8 cm | 3,2 cm |
| Ķermeņa vidējā nobīde uz iekšpusi | 54,7 mm | 54,7 mm |
| Pakaļķepas vidējais pacēlums pilnā izstiepumā | 23,2 mm | 23,7 mm |
| Lielākā ķepas nobīde atbalsta laikā | 1,482 mm | 1,454 mm |
| Ātruma starpība starp ātrāko un lēnāko soli līkuma vidū | 0,250 m/s | 0,243 m/s |

- 566. klipa 35. un 59. kadrā atbrīvotā pakaļķepa ir 23 un 19 mm virs grīdas. Abos virzienos pie trim simulācijas frekvencēm kopā bija 959 pilna galopa kadri. Nevienā visas četras ķepas reizē nebija pie grīdas. Šajā versijā pleci līkumā virzījās aptuveni 13 mm tālāk uz iekšpusi nekā gurni.
- Salīdzinot 550. un 566. klipa pozas vienā un tajā pašā 85 cm apkārtnē ap loka viduspunktu, ātruma svārstības samazinājās no 0,44 līdz 0,23 m/s. Šeit izmantots katrs otrais simulācijas solis. Tabulā izmantoti visi soļi. Pēc pēdējās korekcijas sarežģītiem līkumiem visas 120 pozas pārbaudītas atkārtoti. Lielākā koordinātu izmaiņa bija mazāka par 0,001 mm.
- 566. pārbaudē kaķis turēja galvu augstu, un sasvērums lielā daļā līkuma palika tuvu 19°. Izejā tas brīdi bremzē. Sānskatā atbrīvotā pakaļķepa joprojām daļēji aizsedz otru. Vērtētājs vēlējās redzēt lidojuma fāzi arī izstiepumā. Saglabāta viena lidojuma fāze savilktā pozā, kā aprakstīts [izmantotajā kaķu galopa pētījumā](../../art/cat-motion-study.md).

#### Svara pārnešana katrā solī

[596. pārbaudē](turn-596.mp4) kaķis nolaida galvu un agrāk paskatījās pagriezienā. Vienlaikus tas par maz sasvērās un pārāk daudz grieza galvu līdzi krūtīm. Pakaļķepa atspēriena vidū brīdi atkal virzījās uz grīdu. To var redzēt 42.–45. kadrā.

[601. pārbaudē](turn-601.mp4) pieregulēts kakls arī taisnē. Kaķis vairāk sasver krūtis, kad priekšķepa uzņem svaru, un iztaisno galvu attiecībā pret krūtīm. Tajos pašos četros kadros kreisās pakaļķepas centra augstums virs grīdas mainījās no 29, 63, 54 un 80 mm uz 29, 53, 67 un 80 mm. Ķepas centrs balsta brīdī ir aptuveni 29 mm virs grīdas.

[Jaunajā pārbaudē](apartment-trail-gaits-604.log) abos virzienos pie 30, 60 un 120 soļiem sekundē kaķis sasniedza uzzīmēto mērķi. Līkuma vidū galva sasvērās vidēji par 4,7–5° mazāk nekā krūtis. Salīdzinot paraugus ar 1/30 s intervālu, starp diviem ķepas pacēlieniem vairs nekonstatēja kritumu. Pārbaude salīdzina galvas un krūšu kaulu pozas, un tajā nav mērīta zoda un priekšķepu virsmu saskare.

| Mērījums pie 60 soļiem sekundē | Uz priekšu | Pretējā virzienā |
|---|---:|---:|
| Galvas centra augstums virs krūšu kaula | 61,2 mm | 61,7 mm |
| Galvas virziens uz līkuma iekšpusi attiecībā pret kustības virzienu | 21,6° | 21,9° |
| Starpība starp lielāko un mazāko sasvērumu | 2,3° | 2,5° |
| Ķermeņa vidējā nobīde uz iekšpusi | 54,4 mm | 54,1 mm |
| Pakaļķepas vidējais pacēlums pilnā izstiepumā | 26,3 mm | 26,6 mm |

#### Astes kustība, pārejot no galopa uz rikšiem

[Jaunākajā klipā](turn-607.mp4) galopā aste iztaisnojas, bet, kaķim bremzējot, tā pakāpeniski paceļas viena soļa laikā. [Testā](apartment-trail-gaits-609.log) mēra astes gala augstumu attiecībā pret astes pamatni. Pie 60 simulācijas soļiem sekundē, salīdzinot katru otro kadru pēc pagrieziena, lielākā augstuma maiņa saruka no 107,6 līdz 44,5 mm. Pretējā virzienā tā saruka no 105,7 līdz 42,7 mm. Pārbaudīti arī 30 un 120 soļi sekundē.

Vērtētājs 601. pārbaudē novēroja 5,3 mm priekšķepas pārvietojumu piezemējoties. 66. kadrā ķepas centrs bija 29,40 mm virs grīdas un 67. kadrā 28,55 mm. Vērtētājs abus kadrus ieskaitīja balsta fāzē, jo izmantoja 30,5 mm augstuma robežu. Tests sāk mērīt pēc kontakta, kad līdz balsta līmenim palikuši ne vairāk par 0,3 mm. Ar šo nosacījumu lielākā izmērītā nobīde visā trasē pie 60 soļiem sekundē bija 1,48 mm.

607. pārbaudē vērtētājs atzīmēja arī divus apmēram 2 cm horizontālus ķepu pārvietojumus. Pārbaudot 80.–81. kadru, labā pakaļķepa nolaidās no 34,2 līdz 28,5 mm virs grīdas. 83.–84. kadrā kreisā priekšķepa pacēlās no 28,5 līdz 41,8 mm. Abos gadījumos viens paraugs ir ārpus balsta fāzes. No šiem diviem kadru pāriem vien nevar noteikt, cik daudz ķepa paslīdēja saskarē ar grīdu.

### Pagrieziens un lēciens pāri maizes grozam

[Jaunais lēciens līdz piezemēšanās brīdim uz grīdas](counter-510.mp4) ilgst 4 sekundes. Abos skatos 120 kadri attēlo vienas un tās pašas pozas. Spēles kaķa kustība aprēķināta ar 60 soļiem sekundē. Katrs otrais kadrs atveidots Blender ar spēles modeļiem un kauliem. Beigās kamera paceļas, lai virtuves sala neaizsegtu piezemēšanos. Šeit nav spēles kameras, satiksmes, reālā apgaismojuma vai tālruņa kadru aiztures.

Neatkarīgi vērtēti [493. pārbaudes kadri](counter-493.mp4) un [agrākais variants](counter-466.mp4). Šie 3,5 sekunžu klipi beidzas, kaķim vēl esot gaisā. 510. pārbaude pagarina 493. pārbaudes ierakstu un maina kameras leņķi beigās. Kaķa animācija abos ir viena un tā pati.

[Atkārtotais 3D tests](apartment-trail-island-604.log) sākas uz virtuves grīdas un ved pāri bāra krēslam, salai, stūra skapītim, darba virsmai un izlietnes malai atpakaļ uz grīdas. Pēc 420. ieraksta problēmas izveidota līdzīga jauna trase. Saglabātā vilciena precīzie punkti nebija pieejami.

- Maršruta plānotājs izvēlas brīvas piezemēšanās vietas gar letes priekšmalu. Divas īsas pārvietošanās ar liekiem pagriezieniem ir pazudušas. No lēciena uz stūra skapīša līdz izlietnei plānotais laiks samazinājās no 6,78 līdz 3,17 s. Jaunajā variantā visa trase aizņem 11,51 s simulācijas laika.
- Kaķis sāk griezties jau piezemējoties. No pirmā kontakta ar stūra skapīti līdz nākamajam atspērienam ir 0,726 s. Katrā pārbaudītajā pagrieziena kadrā vismaz viena ķepa balstījās uz virsmas. Lielākā ķepas nobīde atbalsta laikā bija 0,685 mm.
- Garā lēcienā starp vienāda augstuma virsmām mugura vairāk izliecas, un, priekšķepām skarot virsmu, pleci nolaidžas zemāk. Iepriekš pirms nākamā atspēriena krūtis cēlās un atkal strauji kritās. Šī [otrā pietupiena dziļums](catch-491.log) pie 60 kadriem sekundē samazinājās no aptuveni 18 mm līdz 0,4 mm. Pie 24, 30, 60 un 120 kadriem sekundē lielākā izmērītā novirze bija 1,6 mm.
- Kaķis pirms atspēriena paceļ purniņu un pārlēcienam pāri šķērslim izvēlas augstāku loku. Lejkannas snīpis vērsts gar leti. [Iemītnieku darbību pārbaude](household-442.log), [virtuves pārbaude](household-counter-442.log) un [pozu pārbaude](household-poses-442.log) aptver arī priekšmetu paņemšanu un nolikšanu.
- Mērīta mazākā atstarpe no animētā oranžā kaķa modeļa virsotnēm līdz priekšmetu ierobežojošajiem tilpumiem. Lejkanna un krūze mērītas noliktā stāvoklī. Atsevišķos kadros, skatoties no sāniem, attēli pārklājas.

| Simulācijas kadri sekundē | Lejkanna | Krūze | Maizes grozs | Ķepas nobīde |
|---:|---:|---:|---:|---:|
| 24 | 21 mm | 218 mm | 14 mm | 0,250 mm |
| 30 | 21 mm | 219 mm | 17 mm | 0,455 mm |
| 60 | 19 mm | 216 mm | 17 mm | 0,455 mm |
| 120 | 20 mm | 216 mm | 14 mm | 0,685 mm |

Opus 5.6 ar xhigh iestatījumu A2 kontā vērtēja atsevišķus kadrus un simulācijas mērījumus. Pēc labojuma piezemējoties var labāk saskatīt, kā priekšķepas uzņem svaru. Lēciena sākumā mugura vēl šķiet stīva, un pēc piezemēšanās pietrūkst kustības līdz nākamajam atspērienam. Sānskatā priekšķepas dažos kadros pārklājas ar grozu un lejkannu, lai gan 3D mērījumā starp tiem ir atstarpe.

| Atsevišķā virtuves posma kritērijs | Iepriekš | 493. pārbaude |
|---|---:|---:|
| Pagrieziena izskats | 85 | 85 |
| Lēciens pāri maizes grozam | 84 | 86 |
| Cik skaidri redzama atstarpe sānskatā | 74 | 74 |
| Svara pārnešana piezemējoties | 72 | 80 |
| Tehniskais vērtējums par atstarpēm | 92 | 92 |
| Tehniskais vērtējums par pagriezienu | 93 | 93 |
| Abu skatu skaidrība | 88 | 88 |

Papildus pārbaudīti [pagriezieni uz abām gultām](apartment-trail-bed-turns-531.log), [lēcieni dažādu izmēru un virzienu dīvānos](cat-jumps-527.log), [nolēkšana un trases ar rokas trīci](trail-jitter-563.log), [zigzagi](trail-zigzag-563.log), [līkumi](trail-curves-579.log) un [nepārtrauktība no galda līdz plauktam](drawn-trail-563.log). Pēdējā testa sākotnējais sagaidāmais punkts ietvēra tikai divas ekrāna koordinātas. Tagad pārbaudīts arī virsmas augstums, kas vajadzīgs pareizai atzīmei augšskatā.

### Spēles ieraksti un neatkarīgais vērtējums

**373. pārbaude.** [Skrējiens](run-373.mp4), [pilnā zīmēšana un skrējiens](views-373.mp4), [pieskārieni](inputs-373.json) un [tie paši trīs vilcieni kā 356. pārbaudē](strokes-356.json). Pilnajā ierakstā starts ir 57,73 s, pāreja uz sānskatu 59,38 s. Papildu loks pie kabineta durvīm pazudis. Ap 62,4–63,3 s redzama stendere, ap 65–67 s lieks V veida manevrs pie virtuves salas. Pie pirmā dīvāna kaķis apskrien suni un cilvēku, ap 85–87 s no otrā dīvāna uzlec uz plaukta un nogāž lampu. Pēc aizvēršanas 106,57 s kaķis paliek uz galda. Skrējiens saīsinājās no aptuveni 42 līdz 40,1 s. Vēlāk labota kameras kustība gar stenderi, pieeja salai, skata poga, izvēlne, zīmēšana un līkumi.

**420. pārbaude.** [Saglabātās virtuves trases atkārtojums](replay-420.mp4) un [pieskārieni](inputs-420.json). Atkārtojums nospiests 5,23 s. Skrējiens redzams ap 6,1–21,9 s. Pie salas kaķis īslaicīgi pazūd no skata. Ap 11,1–13,6 s tas griežas stūrī. Ap 14,2–15,4 s redzama lejkanna cauri kaķa ķermenim, pēc tam līdz 16,6 s lieki soļi. Šai trasei ir citi šķēršļi un garums, tāpēc starpību ar 373. pārbaudi nevar interpretēt kā izmaiņu ietekmi. Lejkannas un pagrieziena labojumi veikti pēc ieraksta.

Opus 5.6 ar xhigh iestatījumu A2 kontā vērtēja katru kritēriju atsevišķi. Domuzīme apzīmē nevērtētu kritēriju. 373. pārbaudē nebija pietiekamu pierādījumu atsevišķi vērtēt gaidīšanu un pielāgošanos kustīgam šķērslim. Dekorēšanas vērtējums izmanto arī [349. pārbaudi](decor-349.mp4), kurā pēc atsaukšanas krēsla pārvietošanās redzama aptuveni pēc 1,5 s.

| Kritērijs | 356 | 373 | 420 |
|---|---:|---:|---:|
| Ātrums | 75 | 72 | 55 |
| Pagriezieni | 72 | 58 | 46 |
| Kustība bez mīņāšanās | 64 | 60 | 42 |
| Galops salīdzinājumā ar īstu kaķi | 82 | 70 | 56 |
| Lēcieni | 88 | 78 | 72 |
| Piezemēšanās | 78 | 72 | 66 |
| Bremzēšana uz plaukta | 75 | 68 | — |
| Lampas krišana | 89 | 76 | — |
| Kaķa redzamība | 83 | 84 | 70 |
| Zīmēšana | 79 | 70 | — |
| Virtuves sala | 85 | 62 | — |
| Atstarpe līdz mēbelēm | 84 | 82 | — |
| Atstarpe līdz virtuves priekšmetiem | — | — | 45 |
| Simulācijas atbilstība spēlei | 75 | 66 | — |
| Pielāgošanās šķēršļiem | 78 | — | 47 |
| Izvairīšanās no sadursmēm | 86 | 80 | — |
| Gaidīšanas ilgums | 72 | — | — |
| Gaitas maiņa | 80 | 66 | 57 |
| Mēbeļu pārvarēšana | 84 | 75 | — |
| Kamera | 76 | 74 | 73 |
| Skata maiņa | 84 | 80 | — |
| Dekorēšana | 82 | 62 | — |
| Istabu maiņa | 86 | 80 | — |

373. ierakstā no 58,5 līdz 99,3 s ir 908 kadri. Intervāla mediāna ir 45 ms, 95. procentile 61,7 ms, maksimums 75 ms. 420. ierakstā no 6,1 līdz 21,9 s ir 566 kadri, attiecīgi 26,7 ms, 50 ms un 70 ms. Tie ir simulatora video kadru laiki. Spēles veiktspēja uz fiziska tālruņa vēl jāmēra atsevišķi.

### Iepriekšējā pārbaude

- [Skrējiens ar lēcieniem un suni](run-356.mp4) un [pilns ieraksts no zīmēšanas līdz aizvēršanai](views-356.mp4). Kabinetā sānskatā uzzīmēts loks. Pēc pārejas uz augšskatu zīmējums turpināts virtuvē, ēdamzonā un viesistabā. Pēdējais vilciens no dīvāna ved uz plauktu. Kopskatā izvēlēts finišs uz rakstāmgalda kabinetā. [Ierīces pieskārienu žurnāls](inputs-356.json) satur tikai pieskārienus. [Atsevišķā failā](strokes-356.json) ir tieši trīs vilcieni, kas tika nosūtīti simulatoram.
- Pilnajā ierakstā starts ir 88,1 s. Pārslēgšana uz sānskatu notiek pēc spiediena 90,4 s. Pie virtuves salas redzami abi cilvēki, pie ēdamzonas ap 104–108 s kaķis skrien garām sunim. Ap 118–121 s tas piezemējas uz plaukta un nogāž lampu. Ap 127–130 s var redzēt pagriezienu kabineta durvīs. Pēc aizvēršanas 146,4 s kaķis paliek uz galda.
- [Krēsla pārvietošana un atsaukšana dažādos skatos](decor-349.mp4). Parastajam spēles un dekorēšanas skatam ir kopīga izvēle. Skrējienam ir sava skata izvēle. Pēc aizvēršanas atjaunojas zīmēšanā izmantotais leņķis.
- [Visi neatkarīgie vērtējumi](#atkārtots-neatkarīgais-vērtējums) un [automatizētās pārbaudes](#ko-pārbauda-testi).

## Spēles ieraksti

- [Dienas loks ar suni un cilvēkiem, 80 s](loop-231.mp4). Labotā līnija ap dīvānu, lēciens no dīvāna uz plauktu, krītoša lampa, virtuves sala, rakstāmgalds un atgriešanās pie ēdamzonas dīvāna. Pie ledusskapja sunim no otras puses tuvojas cilvēks.
- [Sešas telpas, 70 s](six-rooms-168.mp4). Dzīvojamā istaba, virtuve, kabinets, bērnistaba, guļamistaba un ēdamzona. Ap 11. sekundi kaķis no dīvāna uzlec uz grāmatu plaukta un nogāž lampu. Ap 20. sekundi kaķis šķērso virtuves salu pie cilvēka. Ap 26. sekundi tas pagriežas uz galda blakus atvērtam datoram. Ap 60. sekundi tas ir uz guļamistabas gultas.
- [Līkums no ēdamzonas, 37 s](dining-loop-171.mp4). Sākums ir iepriekšējās trases finišā. Pēc viena gara vilciena seko divas izvēlētas piezemēšanās vietas. Suns ir ceļā ap 9. sekundi. Finišs ir uz grāmatu plaukta.
- [Sešas telpas ar sākumu ēdamzonā, 73 s](six-rooms-188.mp4). Atkārtota tā pati mēbeļu secība no citas sākuma vietas pēc plaukta labojuma.
- [Nakts loks ar diviem dīvāniem, 71 s](loop-216.mp4). Divi gari vilcieni un četri atsevišķi pieskārieni. Trase sākas ēdamzonā, apmet loku, sasniedz viesistabas dīvānu un plauktu, šķērso virtuves salu, aizved līdz rakstāmgaldam un beidzas uz ēdamzonas dīvāna.

Spēle šajos skrējienos apstiprināja finišu. Saglabāts sākotnējais atskaņošanas ātrums, nogriezta gaidīšana pēc finiša. Video glabājas lokāli.

Iepriekšējā nakts skrējienā kaķis uz gultas gaidīja 15 sekundes un trasi pārtrauca. Meklējot citu nolēciena vietu, plānotājs centās saglabāt arī iepriekš paredzēto pirmo soli. Tagad abi tiek pārrēķināti kopā. Trīs automātiskos testos suns aizņem piezemēšanās vietu, pirmo soli vai vietu tieši aiz tā. Atkārtotais pilnais ieraksts ir dienas skrējiens ar citu iemītnieku izvietojumu.

## Neatkarīgais vērtējums

Opus 5.6 ar xhigh iestatījumu A2 kontā vērtēja spēles ierakstus. Katram kritērijam mērķis ir 96 no 100. Punkti atspoguļo vērtētāja spriedumu par attēlu un kustību. Automātiskie testi atsevišķi pārbauda sasniegtos mērķus, laiku un atstarpes.

| Kritērijs | 119 | 168 | 188 | 216 | 231 | Novērojums 168. ierakstā |
|---|---:|---:|---:|---:|---:|---|
| Ātrums | 83 | 81 | 80 | 79 | 76 | Sešu telpu testa plānā ātrums virs 3,3 m/s aizņem ap 3% no kustības laika uz grīdas. |
| Pagriezieni | 79 | 81 | 79 | 78 | 75 | Lēciena virziens saglabājas. Uz plaukta vēl ir pagrieziens uz vietas. |
| Kustība bez mīņāšanās | 76 | 78 | 76 | 73 | 62 | Ļoti lēni soļi ap 45. un 51. sekundi. |
| Galops | 82 | 82 | 82 | 82 | 82 | Skaidra izstiepšanās un savilkšanās ap 37. sekundi, bet īsos posmos. |
| Lēcieni | 88 | 88 | 87 | 86 | 86 | Vienmērīgas trajektorijas un atspērieni. |
| Piezemēšanās | 73 | 80 | 80 | 79 | 79 | Pēc abām gultām kustība turpinās, pēc galda atlikusi ap 0,4 s pauze. |
| Bremzēšana uz plaukta | 70 | 71 | 78 | 74 | 72 | Aptuveni 2,2 s no kontakta līdz atspērienam spēlē. |
| Lampas krišana | 88 | 89 | 88 | 88 | 88 | Redzams kontakts, sasvēršanās, kritiens un apstāšanās. |
| Kaķa redzamība | 81 | 83 | 81 | 73 | 70 | Kabineta siena ap 29,4–30,0 s aizsedz ķepas. |
| Zīmēšana | 73 | 74 | 73 | 69 | 80 | Atlaižot pirkstu, mainās nolēciena puse. |
| Virtuves sala | 87 | 79 | 85 | 84 | 85 | Ap 20,0–20,3 s cilvēka roka un bļoda attēlā pārklājas ar kaķi. No šī skatpunkta nevar noteikt, vai modeļi saskaras. |
| Mēbeles | 84 | 86 | 85 | 84 | 84 | Pie galda, krēsla, pufa un rotaļu vilciena nav redzama modeļu pārklāšanās. |

| Vērtējums par ierakstu un simulāciju kopā | 168 | 188 | 216 | 231 |
|---|---:|---:|---:|---:|
| Simulācijas atbilstība spēlei | 85 | 85 | 82 | 72 |
| Pielāgošanās šķēršļiem | 82 | 83 | 83 | 72 |
| Sadursmju novēršana | 73 | 74 | 74 | 82 |
| Gaidīšanas ilgums | 87 | 86 | 86 | 60 |
| Lampa | 89 | 89 | 88 | 86 |
| Gaita | 84 | 84 | 83 | 78 |
| Mēbeļu pārvarēšana | 86 | 86 | 85 | 85 |
| Kamera | 84 | 80 | 78 | 76 |

168., 188. un 216. ierakstā neviens iemītnieks nepārgāja tieši pāri kaķa ceļam. Mainīgo šķēršļu novērtējums balstās arī uz simulācijām.

## Labojumi pēc 168. ieraksta

Spēles plānā atspēriens no dīvāna deva aptuveni 8,5° novirzi no plaukta garenvirziena. Sākotnējā mēbeļu komplektā tā bija zem 1°. Līdzšinējā 2,9° robeža ļāva turpināt skrējienu tikai otrajā gadījumā. Tagad uz taisnas virsmas līdz 10° novirzei pirmajā solī var saglabāt ātruma komponenti plaukta virzienā. Lēciena virziens un ar pirkstu izvēlētais mērķis paliek nemainīgi.

- [Pārbīdīts un samazināts dīvāns](apartment-trail-island-185.log). Pie 24, 30, 60 un 120 kadriem sekundē līdz nākamajam atspērienam pagāja 1,67–1,70 s. Visu četru ķepu atbalsta centri palika uz plaukta. Mazākā izmērītā rezerve šajā variantā bija 26,8 mm. Pārbaude atkārto piezemēšanās leņķi. Pārējās mēbeles saglabā testa komplekta izvietojumu.
- [Priekšskatījums](trail-screen-187.log). Pārvelkot pirkstu pāri grīdai, virziens saglabājas stabils. Kad nākamā mēbele jau izvēlēta, tās maršruts ir redzams uzreiz. Pārbaudītajā vilcienā gan pēc 160 ms, gan pēc atlaišanas līnija saglabājās tāda pati.

## Ko parādīja 188. ieraksts

Vērtētājs pēc kameras kustības salīdzināja laiku no piezemēšanās līdz atspērienam uz plaukta. Tas samazinājās no apmēram 2,2 s līdz 1,6–1,7 s. Skaitot no pirmās ķepas pieskāriena līdz pēdējās atraušanai, laiks bija ap 2,1 s. No 17,2 līdz 17,9 s kaķis galvenokārt griezās uz vietas. Dīvāna pagrieziens aizņēma ap sekundi. Virtuvē pārklāšanās ar bļodu neatkārtojās. Ap 24,5–24,8 s kadrā kaķis aizsedza garšvielu trauciņus. Kabineta siena ap 34,0–34,6 s joprojām aizsedza ķermeņa apakšdaļu.

Iepriekšējais zīmēšanas tests deva plānotājam 48 ms pirms atlaišanas. Video 3,74 s mainījās nolēciena puse. Atkārtojot 32 vilcienus ar 0 un 16 ms starp pēdējo kustību un atlaišanu, konstatēju sešas neatbilstības.

- [Pēc priekšskatījuma labojuma](trail-screen-212.log) visi 32 gadījumi izturēja pārbaudi. Velkot no mēbeles, līdz apstiprinātam nākamajam mērķim redzama pieņemtā līnija un viss jaunais vilciens. Uz grīdas pieturot pirkstu 120 ms, parādās aprēķinātais ceļš. Arī pēc atcelšanas vai ātras atlaišanas novēlots aprēķins vairs neaizstāj maršrutu.
- [Kameras pārbaude](trail-camera-204.log) aptver 52 920 kadrus. Tuvinājumam no dzīvokļa kopskata izlīdzināju relatīvo mēroga maiņu. Redzamības tests pārbauda muguras augstumu.
- Atsevišķā izmēģinājumā pacēlu ātrumu visās šaurajās ejās. Sešu telpu plāna vidējais ātrums uz grīdas pieauga no 1,61 līdz 1,73 m/s, taču divos skrējienos ar šķēršļiem gaidīšana sasniedza 2,44 un 2,83 s. Šī izmaiņa spēlē nav iekļauta.

## Nakts loks un atkārtotās pārbaudes

216. ierakstā mainījās gan trase, gan apgaismojums. Šie vērtējumi raksturo citu situāciju. Vērtētājs apstiprināja, ka pie plaukta vairs neparādās nepareizais nolēciena virziens. Garā vilciena laikā ap 2,46–3,28 s līnija tomēr vairākas reizes mainīja pusi pie dīvāna. No 29,9 līdz 30,35 s apaļā galda virsma aizsedza kaķi, ap 37,9–38,7 s tas uz vietas griezās uz dīvāna, ap 58,0–58,9 s kabineta siena aizsedza kājas. Brīvajos posmos bija redzams galops, bet garākajā lokā vēl bija daudz strauju tempa izmaiņu.

Pēc šī vērtējuma mainīju arī uz grīdas sāktu vilcienu apstrādi. Kamēr pirksts kustas dzīvokļa kopskatā, spēle zīmē vilcienu. Pēc 120 ms pauzes vai atlaišanas tā aprēķina maršrutu. Velkot no mēbeles, nākamā atpazītā virsma var apstiprināt pāreju uzreiz. Nemainīgiem trases posmiem spēle atkārtoti izmanto jau aprēķinātās mērķu atzīmes.

- [Ekrāna tests](trail-screen-225.log) pārbauda 24 punktu loku, pauzi, atcelšanu, 32 ātrus vilcienus no plaukta un turpināšanu līdz finišam. Nepārtraukta loka zīmēšanas laikā plānotājs netika izsaukts. Pēc pauzes to izsauca vienu reizi.
- [Virtuves salas pārbaude](apartment-trail-island-223.log) aptver arī nolēcienu un 20 objektu robežkastes virs darba virsmas. Pie 24, 30, 60 un 120 kadriem sekundē kaķa virsmas mazākā atstarpe līdz garšvielu dzirnaviņu robežkastēm bija ap 75 mm, līdz pārējiem priekšmetiem vismaz 221 mm.
- [Divi cilvēki pie galda](household-counter-218.log). Pie 30 kadriem sekundē redzamā apakšdelma un kaķa pārklāšanās sanāca attiecīgi 4 un 5 kadros. Bez rokas atvilkšanas abos gadījumos bija 18 kadri. Aprēķins izmanto attālumu līdz apakšdelma asij.
- [Spēles pamatpārbaudes](game-218.log) izturēja visas 34 pārbaudes. [Gultas apmale](apartment-trail-bed-turns-218.log) pārbaudīta atsevišķi.

## Līnija pāri plaukta zīmei

[227. ierakstā](loop-227.mp4) dienas gaismā kaķis sasniedza finišu, bet ap 35.–46. sekundi veica lieku līkumu un uzlēca uz plaukta. Vēlāk tas lēca turp vēlreiz pēc apzināta pieskāriena. Ierakstam no 9,6 līdz 80,4 s bija 2354 kadri. Intervālu mediāna bija 28,3 ms, 95. procentile 56,7 ms un lielākais intervāls 81,7 ms. Zīmēšanas laikā ap 4,37 s bija 235 ms pārtraukums.

Atveidojot 24 punktu vilcienu ar pārbīdītu dīvānu, 9 no 12 paraugu blīvumiem pievienoja divus liekus lēcienus. Pagriezienu pie plaukta plānotājs mērīja no iepriekšējās mēbeles, lai gan pa vidu pirksts bija apmetis veselu loku. Tagad virzienu mēra tieši pirms un pēc zīmes. Taisnā līnijā joprojām var savienot vairākas mēbeles.

- [Skārienu tests](trail-screen-229.log) pirms labojuma pie trim paraugiem posmā konstatēja četrus lēcienus divu vietā. Pēc labojuma visi 12 varianti saglabāja divus lēcienus un ļāva pēc tam izvēlēties plauktu. Pārbaudīti arī 32 nolēcieni ar ātru pirksta atlaišanu.
- [Maršruti](apartment-trail-routes-229.log) aptvēra 42 telpu pārus. [Sarežģītajos scenārijos](apartment-trail-challenges-229.log) pārbaudīti 432 gājieni turp un atpakaļ caur durvīm, 11 skrējieni ar kustīgiem iemītniekiem un četri atsevišķi zīmējumi. Visilgākā gaidīšana satiksmes dēļ bija 1,68 s maršrutā, kur suns atradās tieši finišā. Pārējos desmit skrējienos tā nepārsniedza 0,83 s.

## Ko parādīja 231. ieraksts

Vērtētājs apstiprināja, ka no 1,0 līdz 3,7 s vilciens ap dīvānu saglabāja virzienu. Ap 3,8 s pēc atlaišanas līnija pielāgojās šķēršļiem. Plaukta apmeklējums bija viens, pēc pieskāriena. Ap 38. sekundi kaķis nogāza lampu. Cilvēks pēc tam uz grīdas guļošajai lampai pārkāpa pāri bez redzamas reakcijas. Galops vislabāk saskatāms ap 15,4–16,3 un 29,0–30,6 s. Ēdamgalds ap 28,2–28,5 s pilnībā aizsedza kaķi.

Pie ledusskapja no 63,4 līdz 66,6 s kaķis nekustējās. No 70,6 līdz 72,6 s suns atkal bija priekšā. Ap 73,5 s kaķis tika garām. Šādu satikšanos ar suni un pretimnākošu cilvēku iepriekšējās simulācijas neaptvēra. Video nevar noteikt to precīzās telpiskās koordinātas.

No 9,6 līdz 78,6 s ierakstā bija 1796 kadri. Intervālu mediāna bija 36,7 ms, 95. procentile 66,7 ms, 99. procentile 78,3 ms un ilgākais intervāls 105 ms. Zīmēšanas laikā vērtētājs ap 4,13 s norādīja uz 235 ms pārtraukumu.

## Skata maiņa un gara trase

3D režīmā pogas nosaukums norāda, uz kuru skatu var pārslēgties. **No augšas** rāda dzīvokli 74° leņķī, saglabājot mēbeļu augstumu. **No sāniem** atgriež sākotnējo leņķi. Izvēle attiecas uz pašreizējo spēles sesiju. Dekorējot atlasītais priekšmets saglabājas. Zīmēšanas laikā tā pati poga ir pa labi no aizvēršanas pogas un rāda tikai ikonu.

Pieskaries kaķim, izvēlies trases veidošanu un velc līniju vai pieskaries piezemēšanās vietai. Augšā pa kreisi atver istabu sarakstu, izvēlies nākamo telpu un turpini no pēdējā karodziņa. Kopskatā redzama visa trase. Atskaņošanas laikā kamera automātiski seko kaķim. Pēc aizvēršanas kaķis paliek pēdējā sasniegtajā atbalsta vietā.

- [Skata maiņa un dekorēšana](views-289.mp4) un [galda atlase, pagriešana un atsaukšana](table-302.mp4). Otrajā ierakstā izstrādes izvēlne sākumā pārtver pieskārienus. Galds atlasīts no priekšmetu saraksta, orientācija beigās atjaunota.
- [Septiņu istabu trase no ēdamzonas uz vannasistabu](seven-rooms-290.mp4). Zīmēšana sānskatā, pirms skata maiņa bija pieejama arī zīmēšanas laikā.
- [Nakts skrējiens pirms labojuma](blocked-297.mp4). Pie izejas kaķis apstājas un vēlāk pārtrauc trasi. Kadrā pie durvīm redzams otrs cilvēks.
- [Septiņu istabu trase no vannasistabas uz ēdamzonu](overhead-301.mp4). Zīmēšana skatā no augšas, spēles skrējiens no 115,8 līdz 196,0 s. Lēciens no dīvāna uz plauktu un lampas kritiens ap 137. sekundi. Ap 143.–146. sekundi kaķis apiet cilvēku. Šoreiz vannasistabas izeja bija brīva. Pie izlietnes pieskāriena rezultāts nebija uzreiz redzams. Saglabāta pilna sākotnējā laika skala.

301. ierakstā skrējiena laikā ir 2471 kadrs. Intervālu mediāna ir 30 ms, 95. procentile 63,3 ms, 99. procentile 73,3 ms, garākais intervāls 85 ms. Šie mērījumi raksturo iOS simulatora ierakstu. Fiziskā tālrunī kadru ātrums nav mērīts.

### Jaunākie skrējieni lielajā dzīvoklī

- [Septiņas istabas no ēdamzonas uz vannasistabu](return-313.mp4) un [pretējais virziens ar visu zīmēšanu](overhead-314.mp4). [Īsāks ieraksts no vannasistabas uz ēdamzonu](run-314.mp4) sākas četras sekundes pirms starta. Pēc labojuma pārbaudītas 14 skata pārejas, ieskaitot kopskatu. Marķieri vairs nepārlec uz iepriekšējo telpu. Pilnajā 314. ierakstā 104,8–188,5 s ir 2604 kadri. Intervālu mediāna ir 26,7 ms un 95. procentile 65 ms. Pie kabineta sienas ap 136,6 s joprojām pazuda daļa kaķa ķermeņa.
- [Trīs telpas naktī](angled-318.mp4). Pirmais vilciens notika pēc ilgas pauzes. Pēc ieraksta beigām, aizverot trasi, kamera mēģināja izmantot novecojušu mēbeļu sarakstu un parādījās kļūda. Tagad kamera kopā ar sarakstu nolasa tā versiju. Pārbaudīta gan pilnīga telpas iztukšošana, gan priekšmetu nomaiņa nemainīgā skaitā.
- [Divi skrējieni pēc labojuma](kitchen-320.mp4). Vispirms no virtuves caur viesistabu līdz ēdamzonai, tad atpakaļ. Starts 73,6 un 181,2 s. Pēc abiem finišiem spēle atgriezās parastajā režīmā. Vērtētājs pie 104,7 un 213,8 s konstatēja, ka aizvēršana aizņem vairākas sekundes. Pieskārienu laiki ir aptuveni, jo ieraksta un ievades pulksteņi var atšķirties.
- [Virtuve, kabinets, viesistaba, atkārtoti kabinets](study-323.mp4). Skrējiens sākas ap 64. sekundi. Kabineta durvis šķērsotas trīs reizes. Sekošanas laikā kamera paceļas līdz 80°. Zīmēšanas un mēbeļu pārvietošanas leņķi saglabāti iepriekšējie.
- [Četras telpas un skata maiņa skrienot](run-326.mp4) un [pilns ieraksts ar zīmēšanu](views-326.mp4). Starts ap 64,3 s. Skata maiņa ap 73,3 s, lēciens uz virtuves salas, tad dīvāns un plaukts. Ap 95,6 s atgriešanās augšskatā. Pēc finiša kaķis palika uz ēdamzonas dīvāna. Abas kameras seko kaķim. Skrējiens pēc noklusējuma sākas ar augšskatu. Izvēli skrējiena laikā var mainīt arī pēc apstāšanās un saglabāt, atkārtojot trasi. Aizverot trasi, atjaunojas iepriekšējais dzīvokļa skats.

- [Piecas telpas ar sešām piezemēšanās vietām](views-337.mp4) un [pieskārienu laiki](inputs-337.json). Vannasistaba, ēdamzona, viesistaba, virtuve un kabinets. Skata maiņa skrienot divreiz, 62,3 un 81,6 s. Starts 57,4 s, finišs ap 93 s. No 58. līdz 93. sekundei ierakstā ir 758 kadri, intervālu mediāna 46,7 ms un 95. procentile 61,7 ms. Ierakstīšanas laikā paralēli darbojās simulācijas testi.

- [Divi finiši uz mēbelēm](landings-339.mp4) un [ievades](inputs-339.json). Pēc aizvēršanas 45,42 un 97,07 s kaķis palika uz rakstāmgalda un virtuves salas. [Iepriekšējā kļūda](landing-before-339.log) radās, pārrēķinot kaķa sākuma vietu pēc skata augstuma maiņas. [Pārbaude pēc labojuma](cat-passage-339.log) aptver arī precīza finiša saglabāšanu.
- [342. skrējiens](run-342.mp4), [dekorēšana](decor-342.mp4), [pilns ieraksts](views-342.mp4) un [ievades](inputs-342.json). No virtuves salas caur ēdamzonu un viesistabu uz kabineta galdu. Pilnajā ierakstā starts ir 41,36 s, sānskata izvēle 44,98 s, lampas aizskaršana ap 63,7 s. Aiz dīvāna 67–69 s kaķis ir redzams. Pēc aizvēršanas 94,76 s tas paliek uz galda. Dekorējot 144,26 un 158,64 s skats mainās, saglabājot atlasīto krēslu.

- [348. skrējiens](run-348.mp4), [pilns ieraksts](views-348.mp4) un [pieskārieni](inputs-348.json). No kabineta uz virtuves salu, ēdamzonas dīvānu, viesistabas dīvānu un plauktu, atpakaļ uz kabineta galdu. Pilnajā ierakstā starts 43,97 s, sānskata izvēle 45,69 s, lampa krīt ap 72. sekundi. Pēc aizvēršanas spēle atjauno zīmējot izvēlēto augšskatu.
- [Krēsla pārvietošana un atsaukšana](decor-349.mp4) un [žesti](inputs-349.json). Četras skata maiņas, krēsla vilkšana augšskatā un atsaukšana sānskatā. Atgriežoties augšskatā, krēsls ir tajā pašā vietā un joprojām atlasīts. Šī pārbaude notika pēc 348. ieraksta, tā nav ietverta vērtējumos.

### Atkārtots neatkarīgais vērtējums

Opus 5.6 ar xhigh iestatījumu A2 kontā salīdzināja ierakstus. Katrā ailē ir punkti no 100. Domuzīme nozīmē, ka konkrētais kritērijs nav novērtēts. Atšķiras trases, apgaismojums un iemītnieku atrašanās vietas. 313. un 314. ieraksts vērtēti kopā. 320. ierakstā ir divi īsāki skrējieni. Vērtējumi attiecas uz redzēto versiju.

| Kritērijs | 290 | 301 | 313 un 314 | 320 | 323 | 326 | 337 | 342 | 348 | 356 |
|---|---:|---:|---:|---:| ---: | ---: | ---: | ---: | ---: | ---: |
| Ātrums | 79 | 76 | 82 | 77 | 76 | 80 | 76 | 70 | 74 | 75 |
| Pagriezieni | 77 | 76 | 83 | 78 | 68 | 73 | 76 | 68 | 71 | 72 |
| Kustība bez mīņāšanās | 74 | 73 | 84 | 72 | 66 | 70 | 72 | 56 | 62 | 64 |
| Galops salīdzinājumā ar īstu kaķi | 83 | 82 | 78 | 82 | 84 | 85 | 82 | 71 | 81 | 82 |
| Lēcieni | 87 | 87 | 85 | 87 | 88 | 89 | 88 | 78 | 87 | 88 |
| Piezemēšanās | 80 | 79 | 84 | 78 | 74 | 80 | 78 | 70 | 76 | 78 |
| Bremzēšana uz plaukta | 72 | 74 | 82 | 74 | 66 | 74 | 75 | 72 | 75 | 75 |
| Lampas krišana | 88 | 87 | 87 | 88 | 42 | 88 | 89 | 87 | 88 | 89 |
| Kaķa redzamība | 80 | 78 | 80 | 85 | 92 | 78 | 78 | 74 | 84 | 83 |
| Zīmēšana | 78 | 72 | 70 | 71 | — | 80 | 79 | 80 | 74 | 79 |
| Virtuves sala | 86 | 85 | 87 | 88 | 85 | 86 | 87 | 73 | 85 | 85 |
| Mēbeles | 84 | 83 | 84 | 85 | 82 | 85 | 85 | 76 | 84 | 84 |

| Ieraksti un pārbaudes kopā | 290 | 301 | 313 un 314 | 320 | 323 un 326 | 337 | 342 | 348 | 356 |
|---|---:|---:|---:|---:| ---: | ---: | ---: | ---: | ---: |
| Simulācijas atbilstība spēlei | 77 | 73 | 83 | 77 | 74 | 77 | 72 | 74 | 75 |
| Pielāgošanās šķēršļiem | 80 | 81 | 81 | 78 | 80 | 78 | 82 | 67 | 78 |
| Izvairīšanās no sadursmēm | 83 | 83 | 88 | 77 | 70 | 80 | 90 | 85 | 86 |
| Gaidīšanas ilgums | 85 | 74 | 74 | 77 | 76 | 76 | 66 | 66 | 72 |
| Lampa | 88 | 88 | 87 | 87 | 58 | 88 | 88 | 87 | 88 |
| Gaita | 82 | 82 | 79 | 82 | 82 | 81 | 72 | 78 | 80 |
| Mēbeļu pārvarēšana | 85 | 85 | 84 | 85 | 85 | 85 | 78 | 83 | 84 |
| Kamera | 82 | 81 | 84 | 84 | 87 | 82 | 72 | 78 | 76 |
| Skata pārslēgšana | 78 | 74 | 80 | 68 | 70 | 80 | 82 | 83 | 84 |
| Dekorēšana, daļēja pārbaude | 75 | 66 | — | — | — | — | 82 | 80 | 82 |
| Istabu maiņa | 80 | 70 | 88 | 83 | 72 | 82 | 88 | 86 | 86 |

326. ierakstā skats mainījās skrējiena laikā 73,80–74,08 s un pēc finiša 96,16–96,46 s. No augšas pie kabineta sienas kaķis bija redzams. Sānskatā to vietām aizsedza augi un dīvāns. Pirms dīvāna kaķis divreiz pagriezās apmēram divās sekundēs. Uz plaukta no piezemēšanās līdz atspērienam abos ierakstos pagāja 1,9–2,5 s. Pirmajai skata maiņai 326. ierakstā vajadzēja aptuveni 7,8 s un aizvēršanai 4,2 s. Skrējienu kadru intervālu mediāna bija 27–28 ms, 95. procentile 52–62 ms.

323. ierakstā 90,41–91,0 s lampa krita cauri cilvēkam pie grāmatu plaukta. [Pirms labojuma](lamp-before-327.log) tuvākā virsotne bija 1,1 mm no cilvēka vidusass. Tagad lampa vispirms slīd pa plauktu. Pie malas kritiena virziens ņem vērā iemītnieku pašreizējo un paredzēto atrašanās vietu. [Pēc labojuma](trail-lamp-330.log) pie 30, 60 un 120 kadriem sekundē minimālais attālums bija 26,5 cm. Modelī ķermeņa rādiuss ir 24 cm. [Kritienu pārbaude](trail-knock-330.log) aptver arī citus izkārtojumus. Tests negarantē atstarpi līdz katrai rokai vai brīvu kritienu, ja visas izejas ir aizņemtas. Vērtējumi tabulā ir no ierakstiem pirms šī labojuma.

337. ierakstā vērtētājs apstiprināja lēcienu no dīvāna uz plauktu un lampas nokrišanu, šoreiz bez cilvēka blakus. Pie dīvāna ap 73. un 82. sekundi sānskatā kaķis bija aizsegts. Uz plaukta kaķis pavadīja ap 1,8 s. Pirmais skata pārslēgšanas pieskāriens bija 4,80 s un pāreja ap 7,9 s. Pēc pieskāriena aizvēršanai 104,37 s spēles pogas parādījās ap 105,6 s. Vērtētājs pamanīja, ka 106,84–106,96 s kaķis no galda pārvietojās uz grīdu bez lēciena.

342. ierakstā vērtētājs konstatēja, ka kaķis aptuveni 11 sekundes no 34 stāvēja vai pagriezās gandrīz uz vietas. Sānskatā kabineta siena pilnībā aizsedza kaķi 73,85–74,55 s. Iepriekšējais tests šajā vietā mērīja augšskatu. Krēsla atlase saglabājās, taču pārvietošana šajā ierakstā netika parādīta. Vērtējums ietver 336. satiksmes pārbaudes.

348. ierakstā vērtētājs apstiprināja, ka kaķis vairs pilnībā nepazūd aiz sienas. Galvu vēl aizsedza stendere 81,11–81,23 s. Ķebļa virsmu kaķis atstāja pēc aptuveni 0,4 s, iepriekš vajadzēja 1,25 s. Pirmais dīvāns prasīja ap 1,95 s un plaukts ap 1,8 s. Pie stāvoša cilvēka 54,5–57,2 s kaķis zaudēja aptuveni 2,7 s. Ierakstā ir pieskārieni, brīvroku vilcienu nav. Apgaismojums, sākuma punkts un iedzīvotāju pozīcijas abos skrējienos atšķiras.

356. ierakstā vērtētājs apstiprināja zīmēšanu abos skatos, trases saglabāšanu pēc trim istabu maiņām un krēsla pārvietošanu un atsaukšanu 349. ierakstā. Ap 104,3 s kaķis paskrēja garām sunim bez redzamas sadursmes. Galops vislabāk saskatāms 122,1–126,3 s. Atgriežoties kabinetā, galva vairs nepazuda aiz stenderes. Izejot pretējā virzienā, tā daļēji aizsedzās 93,05–93,5 s. Pirms lēcieniem bija īsas pauzes, un pēc suņa apiešanas kaķis uzmeta lieku loku. Skats automātiski pacēlās un atgriezās četras reizes. Virtuvē vilciena galā pēc atlaišanas parādījās ass līkums. Uz plaukta starp piezemēšanos un nākamo lēcienu pagāja ap 1,85 s. Dekorēšanas ierakstā atsaukšana aizņēma ap 0,73 s.

### Ko pārbauda testi

- [Kabineta stendere pirms labojuma](study-door-before-352.log) aizsedza 7 no 38 skatpunktiem pie 24 kadriem sekundē. [Pēc labojuma](apartment-trail-island-354.log) pie 24, 30, 60 un 120 kadriem sekundē bija brīvas visas 362 redzamības līnijas no galvas un plecu augstuma līdz kamerai. Tests izmanto plānoto trajektoriju. Tas nemēra atsevišķus kažoka vai ķepu pikseļus.
- [Stāvošs cilvēks 20 vietās pirms](reader-before-348.log) un [pēc maršruta labojuma](reader-after-350.log). 25,9 m trasē no virtuves pāri abiem dīvāniem uz plauktu sliktākais laiks samazinājās no 24,6 līdz 22,3 s. Mazākais attālums starp tēlu asīm pieauga no 0,69 līdz 0,77 m. Pilnīgai gaidīšanai satiksmes dēļ veltītais laiks samazinājās no maksimāli 0,13 s līdz nullei. Laiks, ko aizņem pagriešanās un lēcieni, šajā rādītājā neietilpst. Trīs no sarežģītākajiem gadījumiem ir pastāvīgajā testu komplektā.
- [Lampas krišana](trail-lamp-355.log) pārbaudīta arī ar cilvēku līdzās un pagrieztu plauktu. Aprēķins izmanto ķermeņa asi, tāpēc nevar izslēgt katru iespējamo rokas vai plaukstas kontaktu.

- [Kamera](trail-camera-369.log) pārbauda 2646 pieskārienus un 52 920 sekošanas kadrus. Pie 30, 60 un 120 kadriem sekundē maksimālā novirze ir 0,035 pikseļi. Kabineta starpsienai papildu pārbaude aprēķina redzamību arī ķepas un pleca augstumā. [Ekrāna pārbaude](trail-screen-369.log) aptver 356. ieraksta vilcienus ar papildu atsaukšanu, astoņas piezemēšanās septiņās istabās, ātras secīgas ievades, divkāršu atsaukšanu, skata maiņu skrienot un pēc apturēšanas, turpināšanu un atkārtošanu. [Saskarne un priekšmetu pārvietošana](ui-348.log) izturēja 149 pārbaudes.
- [Maršruti](apartment-trail-routes-369.log) aptver 42 telpu pārus un 126 vilcienus ar trīci. [Dīvāna un plaukta pārbaudē](apartment-trail-furniture-371.log) ir 435 skrējieni 30 izkārtojumos. [Sarežģītās situācijas](apartment-trail-challenges-372.log) ietver 432 atgriešanās caur durvīm, suni pie ledusskapja, cilvēkus pie izlietnes, divas gultas, šauras ejas un atkārtotus apļus. Sešos vannasistabas sastrēgumos gaidīšana bija 0,55–2,80 s. Divos papildu izpētes mēģinājumos gaidīšana pārsniedza paredzēto robežu, lai gan kaķis sasniedza mērķi.
- [Satiksme](apartment-trail-traffic-365.log) aptver 90 skrējienus ar 30, 60 un 120 kadriem sekundē un 128 071 simulācijas kadru. 83,9 m aplī sasniegti visi septiņi mērķi 64,58 s, gaidīšana 0,42 s un mazākā atstarpe 0,73 m. [Atsevišķajā 60 kadru testā pirms](door-before-60.log) un [pēc labojuma](door-after-60.log) apkārtceļa meklēšanas laika 95. procentile kritās no 25,622 līdz 7,608 ms. 365. pārbaudē tā bija 8,225 ms, 350. pārbaudē 11,749 ms. Pārbaudes datorā bija atšķirīga slodze. Tie ir Node mērījumi.
- [Galops](apartment-trail-gaits-371.log) sešu metru taisnē aizņēma 2,765 s. [Pagrieziens uz plaukta](apartment-trail-island-354.log) no kontakta līdz atspērienam simulācijā prasīja ap 1,46–1,63 s. 320. ierakstā tas bija tuvāk 1,9 s. [Virtuves salas pārbaude](household-counter-322.log) mēra arī atstarpi līdz cilvēku rokām.
- [Mēbeļu novietošana](room-item-placement-334.log) un [ģeometrija](placement-bounds-332.log) aptver 479 modeļus un 6589 statisku detaļu sadursmju formas. Detalizētos datus spēle atkodē pie pirmās lietošanas. Salīdzinājumā ar iepriekšējo failu visu modeļu skaitliskie dati sakrita. [Filament pārbaude](crash-recovery-315.log) aptver arī kadra funkciju izsaukšanu ārpus koplietojamā saraksta slēdzenes.

- [Iedzīvotāji](household-338.log), [telpu rediģēšana](room-editing-339.log), [runas burbuļu novietojums](pet-speech-anchor-335.log), [telpas un kaķa darbības](native-room-357.log) un [finiša saglabāšana](cat-passage-355.log) pārbaudīti atsevišķi.

### Veiktspējas ierobežojumi

316. pārbaudē pēc palaišanas 720 no 726 JavaScript pavediena paraugiem bija atmiņas meklēšanā Hermes vecajā paaudzē. Pēc datu ielādes izmaiņām 318. pārbaudē tādu nebija, taču līdz vilcienam bija ilga pauze. 320. pārbaudē, uzreiz atverot trasi, tādi bija 162 no 805 paraugiem. 323. un 326. pārbaudē pēc finiša joprojām bija aizkave. No šiem dažādajiem mērījumiem nevar secināt, ka lēnā pirmā ievade jau ir novērsta.

334. pārbaudē izstrādes režīmā, atverot trasi, 697 no 905 JavaScript paraugiem bija React izmaiņu reģistrēšanā. Aizverot tādu bija 566 no 577. Navigācijas režģi tagad abi tēli nolasa pēc pieprasījuma. Pirmais skata slēdzis 337. ierakstā prasīja ap 3,1 s. 342. ierakstā no redzamā spiediena līdz jaunajam skatam pagāja ap 0,55 s, pēc aizvēršanas līdz mājas ekrānam ap 0,9 s. Tās ir atsevišķas simulatora sesijas.

342. ieraksta posmā no 42,2 līdz 76,8 s bija 1158 kadri. Intervālu mediāna bija 30 ms, 95. procentile 61,7 ms un garākais intervāls 75 ms. Ieraksta intervāli neparāda katru spēles kadru vai fiziska tālruņa veiktspēju.

348. ieraksta posmā no 44,8 līdz 84,9 s bija 860 kadri. Intervālu mediāna bija 46,7 ms, 95. procentile 61,7 ms un garākais intervāls 101,7 ms. Fonā vienlaikus darbojās testa procesi. No šī ieraksta vien nevar noteikt lielāko intervālu cēloni.

356. ieraksta posmā no 89,2 līdz 132,2 s bija 1365 kadri. Intervālu mediāna bija 30 ms, 95. procentile 63,3 ms un garākais intervāls 120 ms. Šie mērījumi ir no iPhone 15 simulatora izstrādes versijas. Reālā ierīcē spēles kadru ātrums nav izmērīts.

## Mērījumi

| Pārbaude | Rezultāts |
|---|---|
| [Garā trase ar kustīgiem iemītniekiem](apartment-trail-traffic-169.log) | Simulācijā 83,9 m, 12 lēcieni, sasniegti 7 no 7 mērķiem 64,25 s. Viena maršruta maiņa, 0,46 s gaidīšana, mazākais attālums starp tēlu atskaites punktiem 0,73 m. |
| [Vēla suņa iznākšana pirms dīvāna](apartment-trail-traffic-169.log) | Sunim sākot kustību pēc 13,2 un 13,6 s, katrā skrējienā viena maršruta maiņa ar 0,08 un 0,07 s gaidīšanu. Pēc 14,4 s sākotnējais lēciens bija drošs un maršruts nemainījās. |
| [Papildu pārbaude pie gultas](apartment-trail-traffic-183.log) | Suns 12 vietās 35 cm rādiusā ap paredzēto piezemēšanos un trīs vietās pie pirmā soļa. Visi 15 gadījumi izdevās ar vienu maršruta maiņu un 0,13–0,27 s gaidīšanu. |
| [Nolēciens no gultas](circuit-168.log) | Pie 24, 30 un 60 kadriem sekundē visos trīs bloķēšanas gadījumos viens cits nolēciens, 0,13 s gaidīšana un sasniegts sākotnējais mērķis. |
| [Sarežģītas trases](apartment-trail-challenges-169.log) | 11 skrējieni, 4 zīmēšanas gadījumi, 432 maršruti turp un atpakaļ caur durvīm un 8 pārbaudes, kurās iemītnieks palaiž kaķi garām. Garākā gaidīšana skrējienā bija 1,68 s. |
| [Mainīti izkārtojumi](trail-shuffle-169.log) | 36 izkārtojumi, 33 modeļi, 70 brīvi lēcieni un 20 sienas plaukti. Šis ir atsevišķs ģenerētu izkārtojumu tests. |
| [Pagrieziens uz plaukta](apartment-trail-island-166.log) | Abi nolēciena virzieni pie 24, 30, 60 un 120 kadriem sekundē. Pēc aktiera kadriem bez satiksmes no kontakta līdz atspērienam 1,58–1,61 s. |
| [Piezemēšanās](apartment-trail-island-166.log) | Pēc nolēciena no galda un abām gultām līdz 1,5 m/s vajadzēja 0,54–0,58 s. Klēpjdatora mazākā izmērītā atstarpe bija 79 mm, tuvākā skaļruņa atstarpe 12 mm. |
| [Skrējiens](apartment-trail-gaits-166.log) | 6 m taisne 2,765 s. 7 m taisnē sasniegti 3,5 m/s. Lielākā ķepas nobīde atbalsta laikā 1,47 mm. |
| [Zīmēšana](apartment-trail-routes-166.log) | 42 telpu pāri un 126 vilcieni ar nelielām rokas svārstībām. Augoša vilciena apstrādes 95. procentile 3,42 ms Node vidē. |
| [Kustības aprēķini](apartment-trail-traffic-169.log) | 114 objekti, 130 434 simulēti kadri. Iemītnieku un kaķa kustības aprēķinu 95. procentile 0,066 ms. Apkārtceļa meklēšanai tā bija 22,76 ms. |

Mērījumi aptver konkrētos modeļus, pozas un laikus. Attālums starp tēlu atskaites punktiem pats par sevi nevar izslēgt ķepas vai rokas saskari. [Kameras pārbaude](trail-camera-166.log) seko mugurai. Kadrā starpsiena vai gultas rāmis joprojām var aizsegt ķepas.

Ieraksti veikti iPhone 15 simulatorā. 168. klipā no 7,35 līdz 69,50 s kadru intervālu mediāna bija 31,7 ms un 95. procentile 68,3 ms. 171. klipā no 6,4 līdz 35,4 s tās bija 28,3 un 55,0 ms. 188. klipā no 7,6 līdz 71,2 s bija 1287 kadri, mediāna 46,7 ms un 95. procentile 78,3 ms. Paralēli darbojās automātiskie testi. 216. klipā no 9,5 līdz 69,3 s bija 2138 kadri, mediāna 26,7 ms un 95. procentile 48,3 ms. Tie ir ieraksta kadru intervāli. Fiziska iPhone veiktspēja vēl jāizmēra.

Pētījumu avoti un izmantotie kustības parametri ir aprakstīti [kustības pētījumā](../../art/cat-motion-study.md). Spēles 3,5 m/s robeža atbilst vienā no pētījumiem filmētā ātruma augšējai vērtībai. Tā neapraksta mājas kaķa maksimālo sprintu.
