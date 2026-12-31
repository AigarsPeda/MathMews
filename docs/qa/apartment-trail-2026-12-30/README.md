# Kaķa trase lielajā dzīvoklī, 30. decembris

[Sprints no sāna un augšas](sprint.mp4) · [Trase iOS simulatorā](overview.png) · [Finišs pie cilvēka un suņa](finish.png)

**96 punktu mērķis vēl nav sasniegts.** Opus 5.6 ar xhigh vairākos posmos novērtēja izmaiņas. Tabulā ir vērtētāja iespaids par redzēto un mērījumiem. Testu izdošanās procenti ir atsevišķs rādītājs.

| Kritērijs | Iepriekš | Pēdējā vērtēšana |
|---|---:|---:|
| Līdzība īsta kaķa sprintam | 86 | 87 |
| Saslīdēšana līkumā | 88 | 88 |
| Kustības plūdums | 90 | 91 |
| Mēbeļu šķērsošana no aizmugures | 95 | 96 |
| Skata pārslēgšana | 95 | 97 |
| Ikonu stabilitāte | 96 | 96 |
| Pielāgošanās cilvēkiem un sunim | 93 | 94 |

Brīvā līkuma video pozas pēc manevra labojuma atkārtoti sakrita visos 120 kadros. Vērtētāji skatīja animācijas kadrus, testu rezultātus un kodu. [Pilnā istabas testu sērija](native-room.log) izturēta. Pēc pēdējām kameras izmaiņām [ekrāna testā](screen.log) pārbaudīta arī atkārtota tās pašas istabas izvēle pēc skata pārbīdīšanas abos leņķos. [Pārejas testā](transition.log) pie 60 kadriem sekundē siena pēc 150 ms kameras pārejas turpināja nolaisties un sasniedza gala pozīciju aptuveni 200 ms pēc pārejas sākuma. Testā renderēšanas funkcija izmanto kameras un fizikas dzinēja aizstājējus.

## Ko rāda pārbaudes

- **Mēbeles.** [Pārbaudē](furniture.log) lietotāja diagonāli pāri plauktam atskaņo abos virzienos ar diviem un 22 pieskāriena punktiem trīs ekrāna platumos. Vilciens pa brīvo eju aiz plaukta paliek uz grīdas. Pārbaudīti arī 84 vilcieni no aizmugures ar nelielām rokas svārstībām, 54 pāri virtuves salai un 435 skrējieni pie dīvāna un plaukta 30 izkārtojumos. No 432 šķērsojumiem visi sasniedza paredzēto mēbeli. Septiņās bloķētās izejās trase beidzās agrāk. Papildu 370 × 464 virtuves pārbaudē izdevās 234 no 234 lēcieniem, iepriekš 231. 54 salai veltītajos 360 × 453 testos garākā maršruta horizontālā projekcija sasniedza 1,86 reizes lielāku attālumu par taisni starp sākumu un finišu. Atsevišķā virtuves pārbaudē pie izlietnes šī attiecība sasniedza 4,89 un pie darba virsmas 6,42. Tur taisne var šķērsot sienu. Visos 72 vilcienos pāri izlietnei vai darba virsmai parādījās apkārtceļa norāde. Vienā kopskata vilcienā pāri salai ceļš bija 2,29 reizes garāks, bet norāde neparādījās. Norāde ir atkarīga no novirzes ekrāna pikseļos. Īsākais iespējamais drošais ceļš šajos gadījumos nav zināms.
- **Kamera.** [React pārbaudē](switch.log) ar septiņām istabām un 115 mēbelēm JavaScript darba mediāna līdz kameras atjaunināšanai saruka no 4,70 līdz 1,57 ms parastajā skatā, no 5,13 līdz 1,86 ms dekorējot un no 4,53 līdz 0,83 ms zīmējot. Sekojot kaķim, tā mainījās no 0,67 līdz 0,68 ms. Filament un žestu vietā šajā testā ir aizstājēji. Tas nemēra laiku no pieskāriena līdz ekrāna izmaiņām. Zīmējot leņķis un kadrējums tagad mainās kopā aptuveni 150 ms, arī izvēloties istabu un atgriežoties no kopskata. Pieskāriens uzreiz pārņem kameru. Samazinātas kustības režīmā skats mainās uzreiz.
- **Ikonas.** [Trīs ekrāna izmēros](markers.log) 168 vilcienos pie malām pārbaudītas 56 489 ikonu pozīcijas un 129 istabu robežu šķērsojumi. Aprēķinātā nobīde pret mēbeli bija 0,00 px, līnijas novirze no pirksta ceļa līdz 0,86 px. [Kameras pārbaude](camera.log) ietver arī virziena maiņu pašā pārejas vidū. Vecā paslēptā tēla pozīcija kopskatā projicējās ekrāna punktā (217, 639), kur ekrānattēlā bija cilvēks zem istabas. Tagad paslēptie tēli un priekšmeti atrodas aiz kameras tālās redzamības robežas abos leņķos.
- **Satikšanās.** [Sarežģītajās trasēs](challenges.log) pārbaudītas 432 atgriešanās pa durvīm, pārvietotas mēbeles, suns pagriezienā un divi iemītnieki vannasistabā. Pie ledusskapja scenārijā `fridge-5.45-2.1` garāks solis izraisīja trīs apkārtceļus 14,1 sekundē. Ar īsāku soli apsteigšanas laikā pietika ar vienu apkārtceļu 9,2 sekundēs. Nakts scenārijā pie izlietnes kaķis joprojām gaidīja 2,75 s.
- **Aizņemts ceļš.** [Satiksmes pārbaudē](traffic.log) 83,8 m aplī kaķis sasniedza septiņus mērķus 64,29 sekundēs, vienreiz mainīja maršrutu un gaidīja 0,46 s. Kad uz finiša stāvēja viens no diviem cilvēkiem, visos astoņos mēģinājumos cilvēks pagāja malā. Kad vienīgā piezemēšanās vieta paliek aizņemta, kaķis var gaidīt līdz 15 sekundēm un droši apstāties.
- **Veiktspēja.** [Maršruta aprēķinam](routes.log) pēc atlaišanas mediāna bija 1,91 ms, 95. procentile 13,25 ms un maksimums 44,61 ms. Retās aizķeršanās joprojām ir iespējamas. 90 satiksmes mēģinājumos ar 114 objektiem pie 30, 60 un 120 kadriem sekundē kustības aprēķina 95. procentile bija līdz 0,169 ms, apkārtceļa meklēšanai līdz 6,071 ms. [Trīs atsevišķos atkārtojumos](layouts.log) ar aizņemtiem atspēriena un piezemēšanās punktiem apkārtceļa meklēšanas 95. procentile bija 28,16–29,63 ms. Paralēli citiem testiem viena pārplānošana pie ēdamzonas dīvāna prasīja 150,78 ms. Mērīts Node vidē.

## Sprints un saslīdēšana

Četru sekunžu klipam Blender atveido spēles oranžā kaķa skeleta pozas ar 30 kadriem sekundē. [Kustības pārbaudē](gaits.log) 7,95 m trasē maksimālais ātrums bija 3,50 m/s un līkuma vidū 2,71 m/s. Ķermenis sasvērās līdz 19,5°. Gurni pagriezās uz āru par aptuveni 11,8°, bet ārējā pakaļķepa atkarībā no virziena un kadru biežuma paslīdēja par 3,9–7,0 cm. Kaķis atguva saķeri pirms apstāšanās. Pilnā ātrumā 40–44 % kadru visas ķepas bija gaisā. Kustība joprojām izskatās palēcienveidīga, un skatā no tāluma saslīdēšanu var nepamanīt.

[Wisleder u. c.](https://pubmed.ncbi.nlm.nih.gov/2340881/) pētījumā kaķus filmēja līdz 3,5 m/s. [Smith u. c.](https://pubmed.ncbi.nlm.nih.gov/8359248/) novēroja gan rikšus, gan galopu pie 2,25 m/s. [Kustības piezīmēs](../../art/cat-motion-study.md) apkopoti avoti un modeļa pieņēmumi. [Slidena līkuma video](https://www.youtube.com/watch?v=_hc6f85nMes) apskatīti divi priekšskatījuma attēli. Slīdējuma garums un leņķis ir animācijas iestatījumi.

Simulatora ekrānattēli rāda agrāku pārbaudi maz mēbelētā dzīvoklī. Ierakstā bija ap 11 kadriem sekundē. Divus mēģinājumus aizvērt trasi simulatorā pārtvēra Expo izstrādes rīki. Aizvēršana pārbaudīta automatizētajos testos. Pēdējā pāreja un ikonu kustība vēl jāpārbauda pilnībā mēbelētā dzīvoklī uz fiziska tālruņa. Video un žurnāli ir vietējie pārbaudes materiāli, kurus šī projekta Git iestatījumi ignorē.
