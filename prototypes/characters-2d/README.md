# Reakcijas pēc puzlēm

[Vērtējumi septiņos kritērijos](vertejums.md)

[Aktuālās ainas ar Aleksu un Miju](cafe/README.md) · [Reakciju un ielādes kopskats](cafe/ainas.png)

Agrāko prototipu video saglabāti kā kustību izstrādes vēsture. Spēlē visas ainas ir ar caurspīdīgu fonu.

## Alekss un Mija

Dzīvoklis, izvēlnes, rezultātu ainas un ielāde izmanto [vienu tēlu avotu](../../scripts/3d/cafe_models.py). [Eksporta skripts](cafe-cast.py) saglabā skatuves rekvizītus, dzīvniekus un kustību vadību. Tas aizstāj cilvēku ģeometriju pirms renderēšanas. Piedurknes un bikšu staras lokās līdzi elkoņiem un ceļiem. “Vēja brāzmā” Aleksa cepure aizlido pie Maple. “Piena ūsās” putas seko Mijas augšlūpai, un ainā “Kā divas ūdens lāses” Maple pielaiko Aleksa cepuri un brilles.

Lai atjaunotu spēles failus, palaid no projekta saknes. Nepieciešams Blender 5 un projekta Node.js atkarības. Blender ceļu var norādīt ar `BLENDER`. Kadrs prasa dažas sekundes, tāpēc visu ainu atjaunošana ilgst vairākas stundas. To var saīsināt, palaižot divus vai trīs procesus ar dažādiem ainu ID. Ielādes ainai ir [papildu instrukcijas](loading/README.md).

```sh
dir=prototypes/characters-2d
out=$(mktemp -d)
node "$dir/render-reactions.cjs" "$out/results" --all
bash "$dir/loading/render-loading.sh" "$out/loading"
node "$dir/review-cafe.cjs" "$out/parbaude" "$out/results/media/alekss-mija.webp"
```

Vienas ainas pārbaudei aizstāj `--all` ar tās ID. Ar `--check` var pārbaudīt avotus bez renderēšanas. Pārskati video un nekustīgos kadrus pirms attiecīgo WebP pāru pārnešanas no `results/media` uz `components/puzzle/result-scenes/media` un ielādes failu pārnešanas uz `components/branding/media`. Skripti pēc noklusējuma izmanto Cycles ar 24 (ielādei 32) paraugiem vienam pikselim. Kopā tie atjauno visas 62 rezultātu animācijas un abas ielādes ainas. Atjauno palaišanas resursu kontrolsummas [reģistrā](../../scripts/3d/branding-source.json) un pārbaudi ar `npm run test:startup` un `node scripts/check-result-scenes.mjs`.

## Ainas lietotnē

[Parastajā spēlē](../../app/play.tsx) ir aktīvas visas 72 [kataloga ainas](../../components/puzzle/result-scenes/catalog.ts). Izstrādātāja režīms tām nav jāieslēdz. Rezultāta logā spēlētājs var turpināt uzreiz. Samazinātas kustības režīmā vispirms redzams statisks kadrs ar manuālas atskaņošanas pogu.

| Notikums | Ainas |
| --- | ---: |
| Pareiza atbilde, katrs trešais uzdevums un izlabota kļūda | 12 + 6 + 3 |
| Līmeņa pabeigšana | 8 |
| Izaicinājuma pabeigšana | 4 |
| Beidzies laiks | 2 |
| Atkārtotas kļūdas | 4 |
| Beigušās dzīvības | 4 |
| Dienu sērija | 13 |

Izstrādes versijā galerijai atver **Iestatījumi → Izstrādātāja režīmi → Izvēlēties testa ekrānu**. Meklē `result-scenes`, ieslēdz **Rezultātu animācijas** un spied **Atvērt testa ekrānu**.

- Pieskaries ainai, lai to redzētu spēles rezultātu logā. Animāciju var atkārtot vai uzreiz turpināt. Ja ierīcē samazināta kustība, animāciju var palaist ar atskaņošanas pogu.
- Ar **Izspēlēt 3 uzdevumus** vari izmēģināt īsu līmeni. Šī līmeņa progress, monētas un dzīvības paliek izmēģinājuma sesijā.
- Galerija un izmēģinājuma līmenis nemaina parastās spēles ainu secību. Izslēdzot režīmu, spēles ainas paliek pieejamas.

Ja laiks beidzas uzdevuma gaitā, aina parādās pie izaicinājuma atkārtotas sākšanas. Ja rezultāts jau atvērts, aina nomainās šajā logā. Pēdējās dzīvības zaudēšanai ir priekšroka. Ja atbilde ir pareiza, vispirms parādās tikko sasniegtās dienu sērijas īpašā aina, ja tāda paredzēta. Citādi priekšroka ir izaicinājuma noslēgumam, tad līmeņa noslēgumam, izlabotai kļūdai un tad katram trešajam uzdevumam. Pārējos gadījumos parādās viena no pareizās atbildes ainām. Nepareiza atbilde uzdevuma gaitā joprojām ļauj labot kļūdu uz vietas.

### Dienu sērija

Cilnē **Dienu sērija** var uzreiz atvērt katru ainu. **Izmēģināt 3. dienu** sāk atsevišķu spēli ar divām secīgām dienām līdz vakardienai. Atrisini pirmo puzli, lai ieraudzītu trešās dienas ainu. Atrisini nākamo, lai redzētu parasto puzles rezultātu. Izmēģinājums neietekmē saglabāto sēriju.

Spēle pārbauda, vai ar pareizu atbildi mainījusies pēdējās atrisinātās puzles vietējā kalendāra diena. Izmanto spēles jau saglabāto sērijas garumu. Ja reizē pabeigts līmenis vai izaicinājums, rezultātu logā saglabājas tā virsraksts un balvas. Tiek rādīta tikai viena animācija.

| Diena | Aina | ID | Kadru skaits | Galerijas kadrs | Repliku sākuma kadri |
| ---: | --- | --- | ---: | ---: | --- |
| 2 | Divi kaķi | `spogulis` | 118 | 104 | 66 |
| 3 | Trīs kamoli | `kamoli` | 109 | 88 | 76 |
| 5 | Piektā pankūka | `pankukas` | 112 | 86 | 73 |
| 7 | Margrietiņas | `margrietinas` | 119 | 95 | 72 |
| 10 | Divi cipari | `cipari` | 112 | 80 | 40, 76 |
| 14 | Līdzsvars | `lidzsvars` | 116 | 64 | 17, 79 |
| 20 | Divdesmit kauliņi | `domino` | 130 | 112 | 72, 103 |
| 21 | Pirmais lidojums | `lidojums` | 117 | 74 | 14, 65 |
| 25 | Pieci reiz pieci | `mozaika` | 126 | 98 | 28, 86 |
| 30 | Ķirsis uz tortes | `torte` | 132 | 112 | 14, 82 |
| 40 | Dārgumu lāde | `lade` | 118 | 100 | 40, 92 |
| 50 | Ātrākais gliemezis | `sacikstes` | 144 | 123 | 60, 110 |
| 100 | Simt dienu izrāde | `simts` | 165 | 160 | 85, 136 |

Pēc 30. dienas svētku aina parādās ik pēc desmit dienām. 40., 50. un 100. dienai ir sava aina, un pārējo ainu secība uz šo dienu apstājas. 60. dienā parādās kamoli, 70. dienā pankūkas, 80. dienā margrietiņas, 90. dienā šūpoles, 110. dienā lidmašīna, 120. dienā torte un 130. dienā dārgumu lāde. 140. dienā secība sākas no jauna. Ainas ar redzamu skaitli (2, 10, 20, 25, 50 un 100) parādās tikai savā dienā. Dienu skaitu un replikas lietotne rāda atsevišķi no caurspīdīgā WebP.

Jaunu ainu pievieno [katalogam](../../components/puzzle/result-scenes/catalog.ts) ar `moment: 'streak'` un `streakDay`. Ja sižetā redzams konkrēts dienu skaits, norādi `exactDayOnly: true`. Pievieno tulkojumus un atjaunini [atlases pārbaudi](../../scripts/check-result-scenes.mjs). Izmanto [Blender ģeneratoru](ikdiena/serija.py) un tālāk aprakstīto eksporta piemēru ar izvēlētās ainas ID un kadriem.

### Astoņas ainas spēles laikā

Spēles skati no iPhone 15 simulatora — otrā kļūda un pēdējā dzīvība.

- **Pēc kļūdām** parādās virs uzdevuma pēc katras otrās pieņemtās nepareizās atbildes vienā uzdevumā, ja vēl ir dzīvības. Skaita arī kļūdainus pārus. Pirmā kļūda atstāj vietu uzdevuma norādei. Labojot atbildi, var uzreiz turpināt.
- **Bez dzīvībām** ir prioritāte arī tad, ja pēdējā dzīvība zaudēta ar otro kļūdu. Pašreizējais atjaunošanās laiks, piemērs un darbības paliek pieejamas. Dzīvību atjaunošana pati par sevi neizraisa iedrošinājumu.
- Katrai grupai ir sava četru ainu secība. Atkārtota atskaņošana, galerija un taimera atjauninājumi to nemaina. Atsevišķa rezultātu lapa spēles laikā nav jāaizver. Pēc pareizas atbildes ar labojumiem joprojām izmanto `recovered`.

[Blender ģenerators](ikdiena/serija.py) šīs ainas veido tāpat kā nākamajā tabulā norādītās. Katra sākas ar 1. kadru. Replikas tiek parādītas atsevišķi no caurspīdīgā attēla.

| Aina | ID | Kadru skaits | Galerijas kadrs | Replikas sākums |
| --- | --- | ---: | ---: | ---: |
| Šķībais tornis | `tornis` | 98 | 53 | 24 |
| Pēdējais ķeglis | `keglis` | 102 | 55 | 32 |
| Kur ir augša? | `glezna` | 99 | 72 | 25 |
| Ar ieskrējienu | `vilciens` | 112 | 74 | 48 |
| Vēl vienu šūpienu | `supoles` | 109 | 88 | 14 |
| Lipīgās žāvas | `draugs` | 110 | 89 | 45 |
| Vēl vienu lappusi | `gramata` | 112 | 83 | 64 |
| Lācis krūzē | `kakao` | 106 | 86 | 46 |

### 13 uzdevumu, līmeņu un izaicinājumu ainas

Sesijā katrs rezultāta veids izmanto visas savas ainas, tad atgriežas pie senāk rādītās. Galerija, atkārtota viena rezultāta atvēršana un atkārtošanas poga secību nemaina. Aizverot lietotni, vēsture dzēšas.

| Rezultāts | Iepriekš | Pievienots | Kopā |
| --- | ---: | ---: | ---: |
| Pareiza atbilde | 6 | 6 | 12 |
| Katrs trešais uzdevums | 5 | 2 | 7 |
| Izlabota kļūda | 3 | 1 | 4 |
| Beidzies laiks | 2 | 1 | 3 |
| Līmeņa noslēgums | 6 | 3 | 9 |
| Izaicinājuma noslēgums | 0 | 5 | 5 |

Diviem desmit uzdevumu līmeņiem bez kļūdām vajag līdz 12 parastajām un sešām katra trešā uzdevuma ainām. Bez taimera izaicinājums noslēdzas astotajā solī un līmenis desmitajā. Ar taimeri izaicinājums aptver pēdējos trīs uzdevumus. Tā noslēgumā ir viena izaicinājuma aina, un līmeņa balvas saglabājas. Ja bieži jālabo kļūdas vai beidzas laiks, attiecīgā īsā grupa atkārtojas ātrāk.

[Blender ainu ģenerators](ikdiena/serija.py) saglabā sākotnējo skatuvi neskartu. Ja pēc ainas ID norāda izvades mapi, tajā tiek saglabāta rediģējama laika josla ar vadības objektiem, dzīvniekiem un rekvizītiem. Pirms renderēšanas [cafe-cast.py](cafe-cast.py) pievieno Aleksu un Miju. Katra aina sākas ar 1. kadru, attēla izmērs ir 640 × 480 ar caurspīdīgu fonu, ātrums ir 30 kadri sekundē.

| Aina | ID | Kadru skaits | Galerijas kadrs |
| --- | --- | ---: | ---: |
| Lieks pirkums | `soma` | 112 | 69 |
| Piespēle sev | `futbols` | 114 | 87 |
| Kā divas ūdens lāses | `dvini` | 104 | 76 |
| Kutina! | `marite` | 102 | 53 |
| Peļu medības | `pele` | 106 | 88 |
| Cepums gaisā | `cepums` | 94 | 77 |
| Šedevrs | `portrets` | 102 | 90 |
| Pastaiga uz riteņiem | `taksometrs` | 116 | 70 |
| Klusā stunda | `snauda` | 122 | 111 |
| Miegainais treneris | `treneris` | 114 | 79 |
| Lēciens ar ausīm | `aukla` | 108 | 74 |
| Kurš uzvarēja? | `kauss` | 108 | 70 |
| Tieši grozā | `grozs` | 106 | 48 |

Palaid no projekta saknes, aizstājot `treneris` ar vajadzīgo ID un norādot Blender izpildfailu mainīgajā `BLENDER`, ja tas nav meklēšanas ceļā.

```sh
base=prototypes/characters-2d
out=$(mktemp -d)
node "$base/render-reactions.cjs" "$out" treneris
node "$base/review-cafe.cjs" "$out/parbaude" "$out/media/treneris.webp"
```

### Pilnā augumā un ikdienas ainas

[Blender failā](pilna-auguma/pilna-auguma.blend) ir sešas ainas. Cilnē **Pilnā augumā** redzamas tabulas pirmās četras ainas un kaķa lēciens no [Locītavām](locitavas/locitavas.blend). Cilnē **Ikdienas ainas** redzamas pēdējās trīs. Aina ar vāzi iederas abās cilnēs. Katra aina ir pieejama arī cilnē **Pēc uzdevuma** vai **Pēc līmeņa**.

| Aina | Kadri Blender failā | Priekšskatījuma kadrs | Darbība |
| --- | ---: | ---: | --- |
| [Kurš ķers?](../../components/puzzle/result-scenes/media/bumba.webp) | 1–102 | 76 | Bumbiņa krīt starp tēliem un atsitas pret zemi 17., 37., 48., 54. un 57. kadrā. Kaķis un Maple saskatās. |
| [Dod pieci!](../../components/puzzle/result-scenes/media/dod-pieci.webp) | 103–204 | 145 | Alekss un Mija paceļ rokas. Plaukstas saskaras 144.–147. kadrā. |
| [Mājiens](../../components/puzzle/result-scenes/media/majiens.webp) | 205–312 | 265 | Mija pamāj. Maple pārnes svaru un ar saliektu ķepu atkārto žestu. Ķepa atkal ir uz zemes ap 294. kadru. |
| [Kaķis un vāze](../../components/puzzle/result-scenes/media/vaze.webp) | 313–424 | 381 | Kaķis ar asti aizķer vāzi. Replika parādās pēc kritiena. |
| [Dod ķepu!](../../components/puzzle/result-scenes/media/kepa.webp) | 425–542 | 491 | Maple ieliek ķepu Aleksa plaukstā. Pēc uzslavas Maple atvelk ķepu un maigi noliek to uz galda. |
| [Vēl vienu glāstu](../../components/puzzle/result-scenes/media/glasts.webp) | 543–660 | 625 | Mija noglāsta kaķim pieri un nogaida. Kaķis pieglauž vaigu viņas pirkstiem. |

Ainā **Dod ķepu!** Maple paceļ ķepu 455. kadrā un balsta to Aleksa plaukstā no 479. līdz 505. kadram. Mainot ainas tempu, šajā posmā pārvieto ķepas un plaukstas atslēgkadrus kopā. Ap 523. kadru ķepa atkal skar galdu. Plecs vēl nedaudz noslīd, kamēr ķepa paliek uz vietas.

### Trīs ikdienas joki

[Blender darba fails](ikdiena/ikdiena.blend) satur trīs ainas ar caurspīdīgu fonu, 768 × 432 pikseļiem un 30 kadriem sekundē. Visas atrodamas cilnē **Ikdienas ainas**. Repliku kadri tabulā skaitīti no katras ainas sākuma.

| Aina | Kadri Blender failā | Priekšskatījuma kadrs | Jautājums vai uzruna → atbilde | Kad parādās |
| --- | ---: | ---: | ---: | --- |
| [Kas tur ir?](../../components/puzzle/result-scenes/media/kaste.webp) | 1–115 | 60 | 10 → 58 | Pareiza atbilde |
| [Kopbilde](../../components/puzzle/result-scenes/media/kopbilde.webp) | 116–235 | 222 | 6 → 78 | Līmeņa noslēgums |
| [Brokastis](../../components/puzzle/result-scenes/media/brokastis.webp) | 236–355 | 275 | 65 → 94 | Katrs trešais uzdevums |

Kastes atloki sakustas pirms ausu parādīšanās. Kopbildē abi cilvēki mēģina palikt kadrā, kamēr kaķis tuvojas objektīvam. Brokastīs Maple vispirms pārbauda bļodu un tad ar skatienu lūdz Aleksa atļauju. Kopbildes eksportam izmanto `--bust`, lai apakšmalu noapaļotu tāpat kā pārējos tuvplānos.

Duolingo [restorāna ainā un mācību starpainās](https://blog.duolingo.com/building-character/) var redzēt, kā ikdienas situācijai piešķirt negaidītas beigas. [Zari animācijas tapšanā](https://blog.duolingo.com/duolingo-art-intern-animation-case-study/) redzamas skices un galvenās pozas. Šeit joku veido pauze starp notikumu un otra tēla reakciju.

### Pavada, modinātājs un robots

[Blender darba failā](ikdiena/pavada-modinatajs-robots.blend) ir trīs ainas ar caurspīdīgu fonu, 768 × 432 pikseļiem un 30 kadriem sekundē. Kadru diapazons un priekšskatījums attiecas uz visu failu. Repliku kadrus skaita no katras ainas sākuma.

| Aina | Kadri Blender failā | Priekšskatījuma kadrs | Pirmā replika → turpinājums | Kad parādās |
| --- | ---: | ---: | ---: | --- |
| [Pastaiga?](../../components/puzzle/result-scenes/media/pavada.webp) | 1–128 | 72 | 9 → 81 | Katrs trešais uzdevums |
| [Vēl piecas minūtes](../../components/puzzle/result-scenes/media/modinatajs.webp) | 129–252 | 221 | 24 → 80 | Pareiza atbilde |
| [Kaķis pie stūres](../../components/puzzle/result-scenes/media/robots.webp) | 253–380 | 345 | 25 → 85 | Līmeņa noslēgums |

Tuvplānu “Pastaiga?” eksportē ar `--bust`. Mija pabeidz teikumu tikai tad, kad Maple jau atnesusi pavadu. Ja turpinājums sākas ar daudzpunkti, statiskajā skatā parādās viss teikums. Modinātāja cipari mainās brīdī, kad kaķis ar zodu nospiež pogu. Kad robots brauc atpakaļ, čība paliek pie Maple ķepām.

### Trīs ainas bez vārdiem

Tēli un priekšmeti veido joku bez runas burbuļiem. Vēja brāzma un Piena ūsas ir [Blender darba failā](ikdiena/teniss-cepure-usas.blend) ar 30 kadriem sekundē un 768 × 432 kadru. Badmintona zvaigzni veido [ainu ģenerators](ikdiena/serija.py) 640 × 480 kadrā. Darba failā palikusi tās vecā versija, ko lietotne vairs neizmanto.

| Aina | Kadri Blender failā | Priekšskatījuma kadrs | Kad parādās |
| --- | ---: | ---: | --- |
| [Badmintona zvaigzne](../../components/puzzle/result-scenes/media/teniss.webp) | 1–138, ģenerators | 126 | Līmeņa noslēgums |
| [Vēja brāzma](../../components/puzzle/result-scenes/media/cepure.webp) | 139–272 | 247 | Katrs trešais uzdevums |
| [Piena ūsas](../../components/puzzle/result-scenes/media/usas.webp) | 273–408 | 385 | Pareiza atbilde |

Badmintonā Alekss un Mija ar raketēm rokās apmainās ar sitieniem, un kaķis tiesneša krēslā seko volānam ar galvu. Pēdējo sitienu noķer Maple. Cepures nags un pārējās detaļas visa lidojuma laikā kustas kopā. Putas paliek uz kaķa un Mijas sejas katram pēc sava malka. Visas trīs ainas var atrast cilnē **Ikdienas ainas**.

### Septiņpadsmit jaunākās ainas

Visas veido [ainu ģenerators](ikdiena/serija.py) 640 × 480 kadrā ar 30 kadriem sekundē.

| Aina | ID | Kadru skaits | Galerijas kadrs | Kad parādās | Kas notiek |
| --- | --- | ---: | ---: | --- | --- |
| Badmintona zvaigzne | `teniss` | 138 | 126 | Līmeņa noslēgums | Divi spēlētāji, tiesnesis kaķis un Maple, kas noķer volānu. |
| Uzvaras deja | `deja` | 118 | 104 | Līmeņa noslēgums | Alekss un Mija dejo katrs savus soļus un roku kustības, dzīvnieki griežas līdzi. |
| Kur trešais? | `zonglieris` | 122 | 110 | Katrs trešais uzdevums | Alekss žonglē ar trim apelsīniem, un viens pazūd. |
| Lielais burbulis | `burbuli` | 120 | 80 | Izlabota kļūda | Pirmais burbulis pārplīst. Ar otro Mija nesteidzas. |
| Pūķis ar pilotu | `pukis` | 118 | 72 | Izaicinājuma noslēgums | Mija tur auklu, un kaķis lido līdzi pūķim. |
| Pankūkas salto | `salto` | 120 | 104 | Beidzies laiks | Pankūka uzlido un nokrīt ne tur, kur vajag. |
| Zem viena jumta | `lietus` | 118 | 96 | Beigušās dzīvības | Visi četri nogaida lietu zem viena lietussarga. |
| Saules zaķītis | `zakitis` | 118 | 104 | Atrisināts uzdevums | Alekss ar pulksteni laiž saules zaķīti pa tāfeli, un kaķis to ķer. |
| Papīra lidmašīna | `lidmasina` | 118 | 104 | Atrisināts uzdevums | Aleksa lidmašīna apmet loku un nosēžas Maplei uz galvas. |
| Pienenes pūkas | `pienene` | 118 | 76 | Atrisināts uzdevums | Mija nopūš pieneni, kaķis nošķaudās, un pūkas nosēžas Mijai uz cepures. |
| Garā šalle | `salle` | 118 | 98 | Atrisināts uzdevums | Mija ada šalli, kas kļūst arvien garāka. |
| Otra čība | `cibas` | 124 | 104 | Atrisināts uzdevums | Maple atnes Aleksam vienu čību. Otrā sēž kaķis. |
| Sniegavīra deguns | `sniegavirs` | 126 | 110 | Atrisināts uzdevums | Alekss un Mija meklē sniegavīram degunu. |
| Pēdējais gabaliņš | `gabalins` | 118 | 84 | Izlabota kļūda | Gabaliņš neder, līdz Mija to pagriež. |
| Kāršu namiņš | `namins` | 118 | 104 | Izlabota kļūda | Maples aste sagāž namiņu. Alekss to uzceļ vēlreiz. |
| Kalna virsotne | `kalns` | 118 | 92 | Izaicinājuma noslēgums | Visi četri sasniedz virsotni, un Alekss atver karogu. |
| Mazais orķestris | `orkestris` | 124 | 104 | Izaicinājuma noslēgums | Katrs spēlē savu instrumentu, un solists vēl dzied. |

### Rokas un ķepas

[hands.py](hands.py) pārvalda visas rokas un kaķa priekšķepas. Priekšmeti nekustas paši. Cilvēki tos paņem, pagrūž vai pagriež ar roku, dzīvnieki ar ķepu vai purnu.

- `gesture()` failā [serija.py](ikdiena/serija.py) ved roku pa pieturām `(kadrs, vieta, īkšķa virziens, plaukstas virziens)`. Pēc tam `ease_arms()` atrod dabisku elkoņa vietu, lai tas neliecas atpakaļ un nepārlec uz otru pusi.
- Ja abi strādā pie priekšmeta starp viņiem, katrs izmanto ārējo roku: Alekss labo (`-1`), Mija kreiso (`1`). Ar `heading` pagriez ķermeni pret priekšmetu, tad piedurkne neaizsedz seju.
- Ja ceļā ir dēlis, vāks vai galds, ainas sākumā norādi elkoņa virzienu vārdnīcā `ELBOWS`. Citādi apakšdelms var iziet cauri priekšmetam.
- `paw()` ved kaķa ķepu. Kāja liecas vienā lokā, krūšu apkaklīte paliek vietā. Ar `into` norādi, uz kuru pusi vērsta pēda, piemēram, lejup uz pogu vai sānis pret plaukstu. Mērķi liec ap 40 vienību no pleca, citādi kāja saburzās krūšu priekšā.
- `hands.audit()` izdrukā kadrus, kuros elkonis vai plauksta saliekta tā, kā cilvēks nevar, vai augšdelms iespiests krūtīs.

Pirms krāsu rendera uztaisi pelēku kustības pārbaudi un apskati kontaktus tuvplānā. Lielais renders sākas tikai pēc tam.

### Kā pievienot vēl vienu ainu

Blender laika joslā katrai sekundei ir 30 kadri. Eksportā katram kadram var būt savs ilgums. Pirms eksportēšanas [laika tabulā](../../components/puzzle/result-scenes/timing.js) pievieno ainas ID un kadru numurus pārī ar ilgumu milisekundēs. Piemēram, `[1, 42, 12, 23, 19, 40]` nozīmē, ka kustība līdz 12. kadram paātrinās, tad līdz 19. kadram palēninās. Numerācija katrā ainā sākas ar 1. Katrai darbībai izvēlies savu tempu.

[Eksporta rīks](../../.agents/skills/brainpet-2d-animation/scripts/pack_scene.mjs) ieraksta ilgumus WebP failā. Lai mainītu tikai ritmu, kopijai ar sākotnējo faila nosaukumu izmanto [laika redaktoru](../../.agents/skills/brainpet-2d-animation/scripts/retime_scene.mjs). Repliku un atkārtošanas pogas laiku lietotne aprēķina no tās pašas tabulas. Pārbaudi `node scripts/check-result-scenes.mjs` un noskaties rezultātu tālrunī.

1. Blender faila darba kopijā paslēp objektus ar prefiksu `Fons ·` visā kadru diapazonā. Ieslēdz **Film → Transparent** un renderē PNG RGBA kadrus ar 30 kadriem sekundē. Sākotnējiem tuvplāniem izmanto 768 × 432 pikseļus un pārbaudi silueta apakšmalu. Stāvošajiem tēliem saglabā 640 × 640 pikseļus. Ainām ar bumbiņu un vāzi eksportē kadra centrālos 640 × 400 pikseļus, abām ainām pie galda izmanto 640 × 480 pikseļus. Skatīt [eksporta piemēru](../../.agents/skills/brainpet-2d-animation/references/result-scenes.md).
2. Saglabā animāciju ar caurspīdīgu fonu [media](../../components/puzzle/result-scenes/media/) kā `<id>.webp` ar vienu atskaņošanas reizi. Saglabā arī vienu izteiksmīgu kadru kā `<id>-still.webp` galerijai un samazinātas kustības režīmam.
3. [Ainu katalogā](../../components/puzzle/result-scenes/catalog.ts) pievieno unikālu `id`, abus failu ceļus un kadru skaitu `frames`. Lauks `moment` nosaka, kad aina parādās. Izvēlies `solved` pareizai atbildei, `recovered` izlabotai kļūdai, `milestone` katram trešajam uzdevumam, `retry` laika beigām, `encouragement` atkārtotām kļūdām, `outOfLives` atelpai bez dzīvībām, `challenge` pabeigtam izaicinājumam vai `level` līmeņa beigām. Galerija un spēle variantus nolasa no viena saraksta.
   Laukā `aspectRatio` norādi eksportētā attēla platuma un augstuma attiecību. Noklusējums ir `16 / 9`. Pievieno `fullBody: true`, ja tēli redzami pilnā augumā, un `everyday: true`, ja aina rāda notikumu no ikdienas. Replikas parādīšanos var pieskaņot darbībai ar `speechFrame`, skaitot no ainas pirmā kadra. Piemēram, vāzes ainā 57. kadrs atbilst 369. kadram Blender failā.
4. Ar `speaker` norādi, kurš runā. Izvēlies `solo` replikai blakus tēlam, `center` replikai virs tā, `left` vai `right` grupai atkarībā no runātāja atrašanās vietas. Režīmā `exchange` tēls labajā pusē sāk sarunu, un tēls kreisajā pusē atbild. Atbildes tekstu glabā zem atslēgas `<id>-reply`. Replikas zīmē [rezultātu ekrāns](../../components/puzzle/result-scenes/ResultScene.tsx), tāpēc tulkojumiem var izmantot vienu animācijas failu.
   Atbildes sākumu nosaka `replyFrame`. Noklusējums ir 40. kadrs. Ja tas pats tēls pēc darbības saka vēl vienu īsāku repliku, norādi tās sākuma kadru laukā `followUpFrame` un pievieno tulkojumu ar atslēgu `<id>-follow-up`. Piemēram, 65. kadrā Alekss uzslavē Maple. Samazinātas kustības režīmā kopā ar priekšskatījuma kadru redzama uzslava.
5. Pievieno nosaukumu un repliku zem `developer.resultScenes.names` un `resultScenes.speech` failos `locales/lv.json`, `locales/en.json` un `locales/ru.json`. Ainām bez vārdiem izvēlies `speaker: 'silent'`, izlaid repliku un tās laika parametrus un pievieno īsu darbības aprakstu ekrānlasītājam zem `resultScenes.descriptions`. Palaid `node scripts/check-result-scenes.mjs` un `node scripts/check-puzzle-replay.mjs`. Pārbaudi ainu galerijā un parastās spēles notikumā. [Novērtē](vertejums.md) visus septiņus kritērijus, katru vismaz ar 96 no 100.

## Tēlu proporcijas un kaķa lēciens

[Rediģējamais Blender fails](locitavas/locitavas.blend)

Salīdzinājumā pa kreisi ir versija “Kustība”, pa labi jaunā versija. Lēciens redzams divreiz lēnāk, pārējie tuvplāni atskaņojas sākotnējā ātrumā. Pilnajā video visas ainas ir normālā ātrumā ar 30 kadriem sekundē.

| Aina | Kadri Blender failā | Kas mainīts |
| --- | ---: | --- |
| Maple | 1–80 | Apaļāka galvas augšdaļa, kompaktāks purns un garākas, pie vaigiem piegulošas ausis. |
| Kaķa lēciens | 81–144 | Kaķis sāk stāvus. Ķepas saglabā savu formu, bet kājas saliecas locītavās. |
| Alekss un Mija | 145–236 | Sākotnējā saskatīšanās saglabāta bez izmaiņām. |
| Mija un Maple | 237–331 | Pārveidotais purns un acis redzamas skatā no sāniem. |
| Alekss un kaķis | 332–427 | Noapaļoti vaigi, mīkstāka zoda līnija un mainītas ausu proporcijas. |
| Alekss un Maple | 428–526 | Sasverot galvu, ausis tagad krīt gar vaigiem. |
| Mija un kaķis | 527–631 | Jaunās sejas proporcijas un acu novietojumu var redzēt virs galda malas. |

Lēcienam izmanto skeletu **K · Lēciens**. Priekšķepas ir pie zemes līdz 92. kadram, pakaļķepas līdz 95. kadram. Piezemējoties priekšķepas skar grīdu 109. kadrā un pakaļķepas 110. kadrā. Pāru ainās kaķim ir atsevišķa sēdpoza. Izstrādātāja režīmā ir pieejamas visu septiņu ainu kopijas.

Nākamo ainu veidošanai izmanto projekta prasmi [`$brainpet-2d-animation`](../../.agents/skills/brainpet-2d-animation/SKILL.md). Tajā ir arī [ģeneratora piemērs](../../.agents/skills/brainpet-2d-animation/references/result-scenes.md#build-a-new-everyday-scene), pozu apskate un ķepu un pēdu balsta pārbaudes. Oriģinālie proporciju un tekstūru paraugi ir saglabāti katram tēlam atsevišķi — [kaķis](references/cat.png), [Maple](references/maple.png), Alekss un Mija.
