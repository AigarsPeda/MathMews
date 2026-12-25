# Alekss un Mija spēles 2D ainās

[Visas animācijas pēc kārtas, 2 min 11 s](parskats.mp4) · [Visi statiskie attēli](ainas.png) · [3D tēlu salīdzinājums ar paraugu](../../household/cafe/README.md)

## Tēlu līdzība

| Pārbaude | Sejas | Apģērbs un siluets | Materiāli | Vidēji no 100 |
| --- | ---: | ---: | ---: | ---: |
| 31 reakcija pirms toņu korekcijas | 97 | 98 | 95 | 96,67 |
| **31 reakcija pēc toņu korekcijas** | **98** | **98** | **96** | **97,33** |
| **Ielādes ievads un gaidīšanas cikls** | **98** | **99** | **97** | **98** |

- **Sejas.** Ādas toņi ir tuvāki paraugam. Tuvplānos saglabājas matu siluets un briļļu forma. Pilna auguma skatā sīkās detaļas, piemēram, Mijas auskari, ir vājāk saskatāmas.
- **Apģērbs.** Atpazīstams mēteļu piegriezums, bikšu platums, apkakles un aksesuāri. Kad Mija māj, 46.–75. kadrā piedurknes locījums ir nedaudz stūrains.
- **Materiāli.** [Glāsta ainā](native-glasts.png) Mijas žakete saglabā olīvpelēko toni arī ēnā. [Ķepas pasniegšanas ainā](native-kepa.png) un uz skrejceliņa Aleksa cepure un mēteļa atloki vietām ir tumšāki nekā studijā. Ielādē Mijas gaišās cepures faktūra ir mazāk redzama.

## Ko pārbaudīja padome

Katrs no trim MI vērtētājiem vērtēja savu jomu neatkarīgi. Salīdzinājumam izmantoja iesniegto paraugu un [jaunos 3D tēlus](../../household/cafe/README.md) no priekšpuses, sāniem un pagriezienos. Padome vērtēja to, kā dažādos spēles kadros saglabājas Aleksa un Mijas izskats. Fons, dzīvnieki un pozas sakritība ar sēdošo pāri punktus neietekmē. Ielādē redzama ķermeņa augšdaļa. Visiem vērtētājiem bija pieejams visu ainu attēlu pārskats, simulatora ekrānattēli un atlasītas kadru virknes no caurspīdīgajiem WebP failiem.

Katrai spēles daļai trīs punktu aritmētisko vidējo salīdzina ar 97 pirms noapaļošanas. Rezultāts ir vizuāls spriedums par kopumu. Tas neapzīmē pikseļu sakritības procentu vai katra kadra individuālo vērtējumu.

## Kas mainīts spēlē

- [Modeļu ģenerators](../../../scripts/3d/cafe_models.py) ir kopīgs dzīvoklim, izvēlnēm un visām ainām ar cilvēkiem. [Blender skripts](../cafe-cast.py) izveido tēlus no jauna uz kustību vadības objektiem. Tas nelasa agrāko portretu failus.
- Katrai no 31 reakcijas ainām ir atjaunota animācija un statiskais attēls galerijai un samazinātas kustības režīmam. Saglabāti skatuves rekvizīti, dzīvnieki, dialogu sākuma kadri un ekspozīcijas ilgumi. Vēl 21 aina ar dzīvniekiem un rekvizītiem palika nemainīta.
- Ielādes ievadam ir 144 kadri 4,8 sekundēs. Turpinājums atkārto 90 kadrus sešās sekundēs. Statiskajam skatam izmantots ievada 136. kadrs. Pirms saspiešanas abas daļas savienojas ar identisku RGBA kadru.
- Plaukstu novietojumu pielāgojām sasveicināšanās, glāsta un ķepas pasniegšanas ainās. Cepure vējā atdalās, piena putas seko lūpām, bumba paliek uz cepures. Redzamajai darbībai pielāgojām dzīvnieku žestus un trīs replikas latviešu, angļu un krievu valodā.
- Pēc pirmā kopvērtējuma 20 reakcijās pielāgojām krāsas un audumu. Lai pretgaismā nezaudētu tumšā auduma toni, ēnas nedaudz izgaismojām auduma krāsā. Tuvplānos auduma faktūras mērogs pielāgots mazajam ekrānam. Ielāde nemainījās.

## Atskaņošana un faili

[Dialogs](dialogs.png) · [Kopbilde](kopbilde.png) · [Četras mazās reakcijas](mazais-skats.png) · [Spēles palaišana](palaisana.png)

iPhone 15 simulatorā testa skatā izmantoti spēles komponenti, testa rezultāti un latviešu valoda. Palaišanas attēls uzņemts pēc testa skata noņemšanas. Pelēkais zobrats ir izstrādes rīku poga. Mazās reakcijas pārbaudei parādītas cita zem citas. Spēlē vienā reizē parādās viena.

XCTest pārbaudīja katru no 31 reakcijas ainām. Vienā skatā bija pa divām animācijām, pēdējā skatā viena. Pēc atskaņošanas parādījās poga “Atskaņot vēlreiz”. Pēc pieskāriena tā pazuda un pēc atkārtojuma atgriezās. Pēc toņu izmaiņām atkārtoti pārbaudītas visas 20 skartās ainas. Pārbaudes izdevās. Atsevišķi nav mērīts katras replikas pirmais salasāmais mirklis, kadru vienmērīgums fiziskā tālrunī vai atskaņošana Android ierīcē.

Automātiskās pārbaudes aptver 52 ainu izvēli, statiskos attēlus, replikas, rezultātu loga aizvēršanu un ielādes rezerves variantus. Eksportējot pārbaudīti izmēri, caurspīdīgums, visi 3580 reakciju kadri un katra ilgums. Atsevišķi pārbaudīta ielādes cikla pāreja, saskarnes valodas, dzīvokļa tēlu kustības un izvēlnes.

[Atjaunošanas soļi](../README.md#alekss-un-mija) · [Ielādes eksports](../loading/README.md) · [Kadru pārbaudes skripts](../review-cafe.cjs)

## Piezīmes par kustību

Šī ir atsevišķu vērtētāju diagnostika pēc žestu labojumiem un pirms pēdējās 20 ainu toņu korekcijas. Katru ainu viens padomes dalībnieks apskatīja 20 laika punktos. Skaitļi zemāk nav trīs vērtētāju kopējās līdzības punkti. Atsevišķi vērtēta pirmā un otrā ielādes animācija.

Septiņu kritēriju pārbaudē katram kritērijam paredzēti vismaz 96 punkti. Šajā pārbaudē 8 no 33 animācijām sasniedza visus septiņus sliekšņus. Pārējām paliek ieteikumi turpmākai kustību un salasāmības uzlabošanai. Numuri pie piezīmēm ir vietējie ainu kadri, skaitot no 1.

| Aina | Tēli | Stāsts | Kustība | Emocijas | Mijiedarbība | Salasāmība | Ritms | Novērojums |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| [alekss-mija](../../../components/puzzle/result-scenes/media/alekss-mija.webp) | 98 | 97 | 92 | 94 | 97 | 97 | 93 | 41. kadrā Alekss pamāj, 53. Mija atbild. Beigu pauze ir gara. |
| [alekss-kakis](../../../components/puzzle/result-scenes/media/alekss-kakis.webp) | 98 | 98 | 95 | 98 | 96 | 97 | 96 | 43.–60. kadrā kaķis pieskaras Aleksa briļļu malai. |
| [alekss-maple](../../../components/puzzle/result-scenes/media/alekss-maple.webp) | 98 | 97 | 94 | 94 | 97 | 98 | 94 | 49. un 78. kadrā Maple atkārto galvas slīpumu. Astes kadrējums labots. |
| [mija-kakis](../../../components/puzzle/result-scenes/media/mija-kakis.webp) | 98 | 98 | 96 | 97 | 97 | 98 | 97 | 96.–105. kadrā ausis atkal paceļas virs galda. |
| [mija-maple](../../../components/puzzle/result-scenes/media/mija-maple.webp) | 98 | 95 | 93 | 96 | 95 | 98 | 93 | 44.–60. kadrā Maple atbild uz mājienu. Mijas smaids mainās maz. |
| [brokastis](../../../components/puzzle/result-scenes/media/brokastis.webp) | 98 | 99 | 97 | 97 | 98 | 98 | 97 | 36.–57. kadrā abi ar skatienu pavada maizi līdz bļodai. |
| [kopbilde](../../../components/puzzle/result-scenes/media/kopbilde.webp) | 98 | 99 | 96 | 97 | 98 | 97 | 97 | 84. kadrā auss pienāk tuvu Aleksa brillēm. Mijas brilles paliek redzamas. |
| [majiens](../../../components/puzzle/result-scenes/media/majiens.webp) | 96 | 97 | 95 | 94 | 96 | 95 | 95 | 42.–75. kadrā redzams plašāks vēziens. Maple ķepa brīžiem saplūst ar ķermeni. |
| [modinatajs](../../../components/puzzle/result-scenes/media/modinatajs.webp) | 96 | 97 | 95 | 95 | 97 | 96 | 96 | 47. un 74. kadrā zoda pieskāriens sakrīt ar pulksteņa maiņu. |
| [pavada](../../../components/puzzle/result-scenes/media/pavada.webp) | 97 | 93 | 96 | 95 | 96 | 96 | 95 | 94.–108. kadrā Mija pamāj. Maple varētu nožāvāties. |
| [cepure](../../../components/puzzle/result-scenes/media/cepure.webp) | 96 | 98 | 96 | 97 | 97 | 97 | 96 | 43.–67. kadrā cepure aizlido. Pirms toņu korekcijas Aleksa seja bija bālāka. |
| [glezna](../../../components/puzzle/result-scenes/media/glezna.webp) | 96 | 95 | 95 | 94 | 93 | 97 | 95 | 41.–59. kadrā Mijas mājiens ievada gleznas pagriezienu. |
| [vilciens](../../../components/puzzle/result-scenes/media/vilciens.webp) | 96 | 97 | 94 | 94 | 94 | 96 | 95 | 42.–57. kadrā Alekss reaģē uz neveiksmi. Vilciens noslēgumā ir slīpumā. |
| [dod-pieci](../../../components/puzzle/result-scenes/media/dod-pieci.webp) | 98 | 98 | 92 | 90 | 94 | 94 | 91 | 42.–45. kadrā rokas saskaras, plaukstu vidū paliek neliela sprauga. |
| [dvini](../../../components/puzzle/result-scenes/media/dvini.webp) | 98 | 97 | 94 | 93 | 96 | 97 | 94 | 31.–35. kadrā avīze nolaižas bez redzamas ķepu kustības. |
| [kakao](../../../components/puzzle/result-scenes/media/kakao.webp) | 98 | 95 | 95 | 95 | 93 | 95 | 94 | 48.–55. kadrā Alekss pamana lāci. Noslēguma pauze ir gara. |
| [margrietinas](../../../components/puzzle/result-scenes/media/margrietinas.webp) | 98 | 99 | 96 | 95 | 94 | 98 | 96 | 77.–84. kadrā var saskaitīt visus septiņus ziedus. |
| [teniss](../../../components/puzzle/result-scenes/media/teniss.webp) | 98 | 97 | 96 | 94 | 97 | 94 | 95 | 91.–102. kadrā Mija izteiktāk pagriež galvu pa kreisi. |
| [usas](../../../components/puzzle/result-scenes/media/usas.webp) | 98 | 99 | 96 | 97 | 98 | 96 | 96 | 94.–115. kadrā joku izstāsta skatieni. Putas ir gaišas uz ādas. |
| [kepa](../../../components/puzzle/result-scenes/media/kepa.webp) | 98 | 99 | 96 | 97 | 98 | 97 | 96 | 52.–79. kadrā ķepa balstās plaukstā, 96.–107. kadrā Alekss pamāj. |
| [glasts](../../../components/puzzle/result-scenes/media/glasts.webp) | 98 | 98 | 94 | 97 | 97 | 95 | 95 | 26.–44. kadrā piedurkne daļēji aizsedz ausi. 79.–94. kadrā redzams vaiga glāsts. |
| [treneris](../../../components/puzzle/result-scenes/media/treneris.webp) | 97 | 95 | 94 | 93 | 93 | 94 | 93 | 74.–89. kadrā kaķa noliektā galva parāda iemigšanu. |
| [aukla](../../../components/puzzle/result-scenes/media/aukla.webp) | 98 | 95 | 96 | 94 | 94 | 93 | 95 | 71.–77. un 94.–103. kadrā Maple ausis paceļas lēcienu ritmā. |
| [cipari](../../../components/puzzle/result-scenes/media/cipari.webp) | 99 | 99 | 96 | 95 | 96 | 98 | 97 | 73.–90. kadrā abi priecājas par desmitnieku. |
| [torte](../../../components/puzzle/result-scenes/media/torte.webp) | 98 | 96 | 93 | 93 | 94 | 96 | 92 | 68.–88. kadrā ķirsis piezemējas uz Maple galvas. Beigas ieilgst. |
| [futbols](../../../components/puzzle/result-scenes/media/futbols.webp) | 95 | 97 | 94 | 92 | 95 | 94 | 93 | 45.–87. kadrā bumba atlec un paliek uz cepures. Mazā attēlā smaids vāji redzams. |
| [simts](../../../components/puzzle/result-scenes/media/simts.webp) | 96 | 99 | 96 | 97 | 97 | 96 | 96 | 19. kadrā seja ir ēnā. 116. kadrā abi paklanās. |
| [taksometrs](../../../components/puzzle/result-scenes/media/taksometrs.webp) | 95 | 97 | 92 | 93 | 95 | 96 | 94 | 57.–85. kadrā izceļas zaļais rokturis. Gaita joprojām mazliet atsperīga. |
| [snauda](../../../components/puzzle/result-scenes/media/snauda.webp) | 95 | 96 | 93 | 95 | 94 | 93 | 92 | 96.–104. kadrā kaķis atver acis pie vārdiem “Es vēl neguļu!”. |
| [soma](../../../components/puzzle/result-scenes/media/soma.webp) | 95 | 97 | 95 | 93 | 95 | 94 | 95 | 56.–73. kadrā soma nosveras zem kaķa svara. |
| [gramata](../../../components/puzzle/result-scenes/media/gramata.webp) | 96 | 96 | 92 | 96 | 94 | 93 | 93 | 50.–83. kadrā Mija pamana, ka kaķis aizmidzis. Grāmata paliek atvērta. |
| [paslepes](../../../components/branding/media/paslepes.webp) | 97 | 97 | 96 | 96 | 96 | 96 | 96 | 31. kadrā Aleksa pleci ir redzami. 54.–61. kadrā Mija parādās strauji. |
| [paslepes-idle](../../../components/branding/media/paslepes-idle.webp) | 97 | 98 | 95 | 95 | 95 | 97 | 96 | 10.–24. un 34.–48. kadrā abi pēc kārtas noliec galvu pret kaķi. |
