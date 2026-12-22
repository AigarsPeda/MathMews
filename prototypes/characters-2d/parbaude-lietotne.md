# Kustība un replikas lietotnes rezultātu logā

Šeit apkopotas iPhone 15 simulatora pārbaudes. Skatīt arī [visas 52 ainas Android emulatorā](parbaude-android.md).

## Sešu ainu atkārtotā pārbaude

[Skatīties sešas ainas lietotnē, 30 s](ikdiena/sesas-ainas-lietotne-lv.mp4) · [Septiņu vizuālo kritēriju vērtējumi](vertejums.md)

**Visas sešas ainas sasniedza vismaz 96/100 katrā piemērojamajā kritērijā.** Vērtēju pirmo atskaņojumu un atkārtojumu iPhone 15 simulatorā latviski. Kopā ar iepriekš pārbaudītajām 46 ainām slieksni sasniedz 52 no 52. Pārējās 46 šajā reizē atkārtoti nevērtēju.

Tabulā redzamas iepriekšējās un jaunās atzīmes. Jaunais vērtējums ņem vērā vājāko no abām reizēm. Pirmā sleja norāda vietu video. Replikām norādīju aptuveno laiku no attiecīgās ainas sākuma līdz brīdim, kad tekstu var izlasīt.

| Video | Aina | Atskaņošanas vienmērība | Teksta laiks | Salasāms, s | Novērojums |
| --- | --- | ---: | ---: | --- | --- |
| 0:00 | Kutina! | 98 → 98 | 92 → 98 | 2,3 | “Apčī!” parādās, kad kaķis aizver acis. Teksts ir salasāms pie straujā galvas mājiena, kamēr mārīte vēl ir pie purniņa. |
| 0:04 | Kaķis pie stūres | 93 → 97 | 94 → 97 | 0,9 / 2,9 | Robots atkāpjas no čības bez apstāšanās. “Es tikai stūrēju.” var izlasīt brīdī, kad kaķis pagriežas pret Maple. |
| 0:09 | Simt dienu izrāde | 86 → 96 | 83 → 97 | 2,8 / 4,6 | Aizkars atveras vienmērīgi. Maple paklanās ar nelielu nokavēšanos, “Bravo!” pavada šo kustību. Atkārtojumā sākuma poza turas nedaudz ilgāk. Poga parādās pēc iztaisnošanās. |
| 0:15 | Ātrākais gliemezis | 94 → 97 | 95 → 97 | 1,8 / 3,6 | Maple sākumā priecājas par finišu. Gliemezis paiet garām, Maple tam seko ar skatienu, tad parādās “Gliemezis?!”. |
| 0:21 | Mačbumba | 90 → 96 | — | — | Ātrākais bumbiņas lidojums ir īss. Abās reizēs var izsekot satveršanai un redzēt pārējo skatienus, pirms parādās poga. Aina apzināti ir bez teksta. |
| 0:26 | Kurš ķers? | 94 → 97 | 97 → 97 | 0,3 / 1,3 | Mazie atlēcieni un abu tēlu skatieni turpinās arī ap 2,47 s, kur pirmajā pārbaudē attēls sastinga. |

### Kas mainījās

- [Atskaņotājs](../../components/puzzle/result-scenes/FramePlayer.tsx) šīm sešām ainām iOS un Android lietotnē virza tekstu un attēlu pēc viena laika skaitītāja. Pēc aiztures tas turpina ar nākamo kadru. Poga gaida pēdējā kadra beigas. Atkārtojot iepriekšējais attēls paliek redzams līdz pirmajam jaunajam kadram.
- [Katalogā](../../components/puzzle/result-scenes/catalog.ts) “Apčī!” sākums pārcelts no 73. uz 68. kadru. Teksts sasniedz pilnu kontrastu 85 ms laikā agrāko 175 ms vietā. Pārējo ainu replikām saglabāju sākotnējos kadrus. Tēlu kustību faili palika nemainīti.
- Salīdzināju pirmo atskaņojumu ar atkārtojumu parastā ātrumā un kustību saskares brīžus pusātrumā. Pārbaudīju arī secīgus kadrus ap katru repliku, bumbiņas satveršanu un atkārtošanas sākumu. Visās 12 reizēs aina beidzās pirms pogas parādīšanās. Nevienā no sešām pārejām uz atkārtojumu ierakstā nebija tukša attēla.
- Video rāda sešus manuāli palaistus atkārtojumus sākotnējā ātrumā. Izgriezu ainu izvēli un ekrāna malas. Testa laikā galerijā īslaicīgi atlasīju sešas ainas. Pēc tam atjaunoju parasto galeriju.
- Atzīmes ir vizuāls pašvērtējums. [Automātiskās pārbaudes](../../scripts/check-result-scenes.mjs) imitē 60 un 120 Hz atsvaidzi un 1,5 s aizturi. Android un iOS laidiena eksportos pārbaudīti faili. Šajā iOS pārbaudē fiziskus tālruņus neizmantoju.

## Pārbaude parastajā spēlē

Ar izslēgtu izstrādātāja režīmu iPhone 15 simulatorā latviski pārbaudīju pirmo pareizo atbildi, otro kļūdu, [rezultātu pēc atbildes izlabošanas](../../docs/qa/result-scenes/parasta-spele-lv.png), trešo uzdevumu un pēdējās dzīvības zaudēšanu. Atkārtojot ainu “Mājiens”, var redzēt visu monētu joslu un abas navigācijas pogas.

Abu platformu laidiena eksportos pārbaudīti 52 animāciju faili un 52 statiskie kadri. Spēles plūsmas testi pārbauda arī izaicinājuma beigas, laika izbeigšanos, līmeņa noslēgumu un 100. dienas ainu. Šīs pārbaudes neizmēra visu ainu atskaņošanas vienmērību tālrunī.

## Iepriekšējā visu ainu pārbaude galerijā

[Visas 52 ainas ar sadaļu atzīmēm](ikdiena/parbaude-lietotne-lv.mp4) · [Septiņu ainu pirmā un atkārtotā pārbaude blakus](ikdiena/parbaude-atkartojumi.mp4)

**46 no 52 ainām sasniedza 96/100 katrā piemērojamajā kritērijā.** No 49 ainām ar tekstu 45 sasniedza šo slieksni replikas laikam. Trīs ainas apzināti ir bez teksta. Pārbaudīju visas 68 replikas, ieskaitot atbildes un tā paša tēla turpinājumus.

Toreiz pēc ielādes dialoga un atkārtošanas pogas taimeri turpināja ritēt arī tad, kad attēls aizkavējās. Zemāk saglabāti sākotnējie novērojumi un atzīmes salīdzinājumam. Sešu laboto ainu jaunie rezultāti ir dokumenta sākumā.

### Kā lasīt iepriekšējās pārbaudes rezultātus

- Izmantoju iPhone 15 simulatoru un lietotnes izstrādātāja režīma rezultātu galeriju. Lai visas ainas atvērtu vienādi, uz pārbaudes laiku automatizēju galerijas izvēli. Pašu atskaņošanu, dialogus un rezultātu logu nemainīju. Pēc pārbaudes atjaunoju sākotnējo galeriju.
- Pilnais ieraksts ir latviski. Salīdzinājumā abas puses ir viena un tā pati versija. Robota, tenisa, 50 un 100 dienu ainas atkārtoju latviski. Bumbas, futbola un šķavas ainas atkārtoju angliski. Blakus salīdzinājumā katrs pāris beidzas, kad beidzas īsākais fragments.
- «Video» rāda aptuveno ainas sākumu pilnajā ierakstā. «Teksts, s» rāda, kad teksts ir salasāms, skaitot no rezultātu loga atvēršanās sākuma. Ja ir divi laiki, otrais attiecas uz atbildi vai frāzes turpinājumu. Laiks ir aptuvens, jo teksts parādās pakāpeniski.
- Kustības vērtējumā iekļāvu gan žesta dabiskumu, gan redzamo atskaņošanas vienmērību. Tekstam vērtēju saikni ar žestu un laiku lasīšanai. Atzīmes ir mans vizuālais vērtējums. Zemāko vērtējumu saglabāju arī tad, ja otrajā reizē problēma neatkārtojās. Iepriekšējais [septiņu kritēriju vērtējums](vertejums.md) attiecas uz animāciju materiāliem.
- Šī pārbaude neaptver fizisku tālruni, Android vai visas spēles situācijas. Pēc kļūdām un dzīvību izbeigšanās spēlē redzamais mazais skats var atšķirties no pārbaudītā galerijas loga.

### Visas ainas pirms atskaņošanas labojumiem

| Video | Aina | Kustība | Replikas laiks | Teksts, s | Novērojums |
| --- | --- | ---: | ---: | --- | --- |
| 0:01 | Kaķa lēciens | 96 | 97 | 0,3 | Loga atvēršanās sakrīt ar pietupienu. Lēciena augstākais punkts un piezemēšanās ir labi redzami. |
| 0:05 | Mija un kaķis | 97 | 98 | 0,8 | Jautājums sākas, kad Mija jau noliekusi galvu un virs malas parādās kaķa acis. |
| 0:10 | Mija un Maple | 97 | 97 | 0,3 | Mija uzrunā Maple, suns atbild ar skatienu un tikai tad pasmaida. |
| 0:15 | Alekss un Mija | 99 | 99 | 0,3 / 1,3 | Mija sāk sarunu. «Sarunāts!» kļūst redzams, kad abi saskatās. |
| 0:19 | Maple | 96 | 98 | 0,4 | Klusais galvas slīpums iederas mierinājumā. Teksts paliek lasāms visā kustībā. |
| 0:24 | Alekss un kaķis | 97 | 97 | 0,3 | Kaķis vēl tikai tuvojas, kad sākas frāze. Pieglaušanās to dabiski pabeidz. |
| 0:29 | Alekss un Maple | 98 | 97 | 1,5 | Jautājums izskan pēc Maple pirmās kustības. Alekss paspēj atkārtot žestu. |
| 0:33 | **Kurš ķers?** | **94** | 97 | 0,3 / 1,2 | Atbilde sakrīt ar mazajiem atlēcieniem. Pirmajā reizē ap 2,47 s kustība apstājās aptuveni uz pussekundi, atkārtojumā tas nenotika. |
| 0:38 | Dod pieci! | 98 | 99 | 0,3 / 1,3 | Plaukstas uzņem ātrumu un satiekas reizē ar «Aiziet!». Pēc tam rokas nolaižas atšķirīgos tempos. |
| 0:43 | Mājiens | 97 | 97 | 1,1 | Mija parāda kustību, un Maple to atkārto pēc īsas pauzes. Replika ievada suņa atbildi. |
| 0:48 | Dod ķepu! | 97 | 99 | 0,3 / 2,2 | Uzslava parādās, kad ķepa jau balstās plaukstā. Paceļot ķepu, elkonis saliecas. |
| 0:53 | Kaķis un vāze | 98 | 98 | 1,9 | Kaķis ierauga nokritušo vāzi, pirms parādās atruna par asti. |
| 0:59 | Vēl vienu glāstu | 98 | 99 | 1,7 | Jautājums parādās starp pirmo glāstu un brīdi, kad kaķis pats sniedzas pretī. |
| 1:06 | Kas tur ir? | 98 | 98 | 0,4 / 2,0 | Vispirms sakustas atloki. Atbilde «Neviens.» parādās, kad kaķis jau ir redzams. |
| 1:11 | Kopbilde | 97 | 98 | 0,3 / 2,5 | Īsa pauze pēc aicinājuma fotografēties. Kad parādās atbilde, kaķis jau ir starp abiem cilvēkiem. |
| 1:17 | Brokastis | 98 | 99 | 2,2 / 3,2 | Grauzdiņš nosēžas bļodā pirms «Man?». Aleksa atbildei atvēlēts atsevišķs brīdis. |
| 1:22 | Pastaiga? | 97 | 98 | 0,3 / 2,6 | Maple paspēj atnest pavadu, pirms «…gulēt.» maina teikuma nozīmi. |
| 1:28 | Vēl piecas minūtes | 97 | 98 | 0,7 / 2,7 | Atbilde par desmit minūtēm sakrīt ar pulksteņa otro pārslēgšanos. |
| 1:34 | **Kaķis pie stūres** | **93** | **94** | 0,9 / 2,8 | Abās reizēs robota atkāpšanās un kaķa pagrieziens atpalika. «Es tikai stūrēju.» kļuva salasāms dažus kadrus pirms iecerētās pozas. |
| 1:40 | **Mačbumba** | **90** | — | — | Pirmajā reizē Maple noķēra bumbu vēlāk, nekā paredzēts kustības failā. Arī atkārtojumā bumbiņa brīžiem raustījās. Beigu reakcija vēl turpinājās pēc atkārtošanas pogas parādīšanās. |
| 1:45 | Vēja brāzma | 98 | — | — | Cepures krišana, īsā pauze un Maple galvas vēziens veido saprotamu joku bez vārdiem. |
| 1:51 | Piena ūsas | 98 | — | — | Pēc malka katrs paceļ galvu savā laikā. Abas rozā ūsas var pamanīt pirms beigu skatiena. |
| 1:57 | Miegainais treneris | 96 | 97 | 0,6 / 2,4 | Skrējiena soļi ir regulāri. Replika par gulēšanu parādās pēc kaķa acu aizvēršanās. |
| 2:02 | Lēciens ar ausīm | 96 | 97 | 2,2 | Maple ausis atpaliek no Mijas lēcieniem. Teksts parādās, kad atkārtojums jau saprotams. Auklas ātrāko loku grūti izsekot. |
| 2:07 | Pastaiga uz riteņiem | 96 | 98 | 2,2 | Soļi un riteņi kustas saskaņoti. Jautājums sakrīt ar Mijas skatienu pār plecu. |
| 2:12 | Kurš uzvarēja? | 97 | 98 | 0,3 / 2,0 | Kaķa ausis piesaka joku. «Es te!» parādās, kad galva ir virs kausa malas. |
| 2:19 | Tieši grozā | 97 | 98 | 2,2 | Jautājums par vakariņām seko bumbas piezemēšanās brīdim bļodā. Mazie atlēcieni vēl ir redzami. |
| 2:24 | Klusā stunda | 97 | 97 | 3,6 | «Tagad var trakot!» parādās tikai pēc tam, kad citi ir iesnaudušies un kaķis paceļ galvu. |
| 2:30 | Cepums gaisā | 97 | 98 | 2,1 | Cepums apmet loku. «Bez ķepām!» kļūst redzams pēc ķēriena, kad Maple sāk griezties pret skatītāju. |
| 2:35 | Šedevrs | 97 | 98 | 2,3 | Vispirms ieraugām kaulu uz audekla. Tikai pēc tam parādās piezīme par gleznošanu no atmiņas. |
| 2:40 | Kā divas ūdens lāses | 98 | 98 | 1,4 / 2,5 | Pirmais jautājums atklāj brilles, atbilde sakrīt ar abu tēlu vienādo galvas slīpumu. |
| 2:45 | **Kutina!** | 98 | **92** | 2,4 | Šķavas kustība ir skaidra. Abās pārbaudēs vārds kļuva salasāms, kad mārīte jau bija atrāvusies no deguna. |
| 2:49 | Peļu medības | 97 | 97 | 2,6 | Pēc pirmā izrāviena pele apstājas. Jautājums parādās, kad kaķis atkāpjas un lomas mainās. |
| 2:54 | Lieks pirkums | 97 | 98 | 1,8 | «Čekā tevis nebija!» parādās līdz ar kaķa galvu. Arī Mijas pagriezienā rokturis paliek aiz purniņa. |
| 3:00 | Piespēle sev | 96 | 97 | 2,6 | Bumba atgriežas uz cepures pirms komentāra. Abās pārbaudēs pēdējās aptuveni 0,45 s poza ir gandrīz nekustīga. Tas iederas līdzsvara noturēšanā. |
| 3:05 | Šķībais tornis | 97 | 97 | 0,8 | Kaķis nedaudz novēloti seko torņa slīpumam. Mierinājums parādās, kamēr tornis vēl šūpojas. |
| 3:10 | Pēdējais ķeglis | 98 | 99 | 0,9 | «Vēl mirklīti…» ļauj sagaidīt aizkavēto kritienu. Maple paspēj novērsties. |
| 3:14 | Kur ir augša? | 97 | 98 | 0,8 | Ierosinājums paskatīties citādi ir redzams pirms rāmja pagrieziena. Galva iztaisnojas pēc tā. |
| 3:19 | Ar ieskrējienu | 98 | 98 | 1,6 | Otrā mēģinājuma jautājums sakrīt ar vilciena atkāpšanos pirms nākamā ieskrējiena. |
| 3:26 | Vēl vienu šūpienu | 97 | 98 | 0,4 | Teksts ir redzams jau pirmajā vēzienā. Loks pakāpeniski sarūk, kaķis aizver acis. |
| 3:32 | Lipīgās žāvas | 97 | 97 | 1,5 | Žāvas un lēnā pieglaušanās zaķim atstāj pietiekami ilgu brīdi teksta izlasīšanai. |
| 3:37 | Vēl vienu lappusi | 97 | 97 | 2,1 | Mija pagriežas pret aizmigušo klausītāju, kad piedāvā ielikt grāmatzīmi. |
| 3:42 | Lācis krūzē | 97 | 97 | 1,6 | Jautājums par pauzi parādās, kad no krūzes jau iznirušas abas austiņas. |
| 3:47 | Trīs kamoli | 98 | 97 | 2,3 | Trešais kamols pabeidz mazos atlēcienus, un kaķa jautājums pievērš uzmanību visiem trim. |
| 3:52 | Piektā pankūka | 97 | 98 | 2,2 | Jautājums par dalīšanu ir redzams pēc piektās pankūkas. Maple vēl paspēj sagaidīt ogas. |
| 3:57 | Margrietiņas | 97 | 97 | 2,4 | Mija salīdzina ziedus ar džemperi. Teksts parādās līdz ar pēdējo ziedu. |
| 4:03 | Divi cipari | 98 | 99 | 1,4 / 2,6 | «Nulle?» un «Jau desmit!» sakrīt ar divām atsevišķām plāksnīšu kustībām. |
| 4:08 | Līdzsvars | 97 | 97 | 0,6 / 2,6 | Jautājums ievada šūpošanos, atbilde seko mazākiem vēzieniem, kad abi tuvojas līdzsvaram. |
| 4:14 | Pirmais lidojums | 97 | 98 | 0,6 / 2,1 | Jautājums seko ieskrējienam. «Pēc piena!» parādās gaisā, kad kaķis pievēršas Maple. |
| 4:19 | Ķirsis uz tortes | 98 | 99 | 0,4 / 2,5 | Jautājums sākas pirms atlēciena. Atbilde atklāj saņēmēju tikai tad, kad ķirsis jau ir uz Maple galvas. |
| 4:25 | **Ātrākais gliemezis** | **94** | **95** | 1,8 / 3,6 | Pirmajā reizē pie apdzīšanas bija aptuveni 0,6 s pauze. «Gliemezis?!» parādījās pirms Maple reakcijas. Otrajā reizē apdzīšana bija vienmērīga. |
| 4:31 | **Simt dienu izrāde** | **86** | **83** | 2,7 / 4,4 | Pirmajā reizē pēc aizkara atvēršanās bija aptuveni 1,5 s pauze. «Bravo!» un atkārtošanas poga apsteidza paklanīšanos. Otrajā reizē pauze pazuda, bet «Bravo!» joprojām apsteidza Maple. |
