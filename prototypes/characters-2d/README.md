# Reakcijas pēc puzlēm

[Desmit ainas pirms un pēc labojumiem](ikdiena/ritms-pirms-un-tagad.mp4) · [Visas 52 ainas un abi prototipi](ikdiena/ritms-visas.mp4) · [Vērtējumi septiņos kritērijos](vertejums.md)

Šajos arhīva video redzams kustību ritms ar iepriekšējām sejām. Aktuālais izskats redzams [spēles ainu tabulā](vertejums.md#aleksa-un-mijas-atjaunotās-ainas). Kreisajā pusē salīdzinājumā ir iepriekšējā versija, labajā pusē redzami labojumi. Lietotnē visas ainas ir ar caurspīdīgu fonu. Zemāk pie atsevišķām ainu grupām saglabāti arī agrākie ieraksti.

## Aleksa un Mijas portreti

[Rediģējamie modeļi](../household/faces.blend) ir kopīgi dzīvoklim, izvēlnēm un animācijām. Ainu avotfailos saglabāti iepriekšējie kustību vadības objekti. [Portretu skripts](portrait-cast.py) izpildes laikā pārņem mīmiku, aizstāj galvas, pielāgo kaklus un saglabā rekvizītus. Cepure parādās tikai ainā “Vēja brāzma”. “Piena ūsās” putas seko augšlūpai, un ainā “Kā divas ūdens lāses” Maple atdarina Aleksa frizūru. Iepriekšējo prototipu video zemāk rāda kustību izstrādes vēsturi.

Lai atjaunotu spēles failus, palaid no projekta saknes. Nepieciešams Blender 5, FFmpeg ar libwebp un projekta Node.js atkarības. Izpildfailu ceļus var norādīt ar `BLENDER` un `FFMPEG`. Ielādes ainai ir [papildu instrukcijas](loading/README.md).

```sh
dir=prototypes/characters-2d
out=$(mktemp -d)
node "$dir/render-reactions.cjs" "$out/results" --all
bash "$dir/loading/render-loading.sh" "$out/loading"
"${BLENDER:-blender}" -b --factory-startup --python-exit-code 1 -P scripts/3d/render-household-faces.py -- --humans-only
```

Vienas ainas pārbaudei aizstāj `--all` ar tās ID. Ar `--check` var pārbaudīt avotus bez renderēšanas. Pārskati video un nekustīgos kadrus pirms attiecīgo WebP pāru pārnešanas no `results/media` uz `components/puzzle/result-scenes/media` un ielādes failu pārnešanas uz `components/branding/media`. Skripti pēc noklusējuma izmanto 16 paraugus vienam pikselim. Kopā tie atjauno 31 rezultātu animāciju ar cilvēkiem un abas ielādes ainas. Atjauno palaišanas resursu kontrolsummas [reģistrā](../../scripts/3d/branding-source.json) un pārbaudi ar `npm run test:startup` un `node scripts/check-result-scenes.mjs`.

## Ainas lietotnē

[Parastajā spēlē](../../app/play.tsx) ir aktīvas visas 52 [kataloga ainas](../../components/puzzle/result-scenes/catalog.ts). Izstrādātāja režīms tām nav jāieslēdz. Rezultāta logā spēlētājs var turpināt uzreiz. Samazinātas kustības režīmā vispirms redzams statisks kadrs ar manuālas atskaņošanas pogu.

[Parastās spēles rezultāts pēc izlabotas kļūdas iPhone 15 simulatorā](../../docs/qa/result-scenes/parasta-spele-lv.png) · [Sēdus pozu salīdzinājums](ikdiena/mebeles-pirms-un-tagad.mp4)

| Notikums | Ainas |
| --- | ---: |
| Pareiza atbilde, katrs trešais uzdevums un izlabota kļūda | 12 + 6 + 3 |
| Līmeņa pabeigšana | 8 |
| Izaicinājuma pabeigšana | 4 |
| Beidzies laiks | 2 |
| Atkārtotas kļūdas | 4 |
| Beigušās dzīvības | 4 |
| Dienu sērija | 9 |

Izstrādes versijā galerijai atver **Iestatījumi → Izstrādātāja režīmi → Izvēlēties testa ekrānu**. Meklē `result-scenes`, ieslēdz **Rezultātu animācijas** un spied **Atvērt testa ekrānu**.

- Pieskaries ainai, lai to redzētu spēles rezultātu logā. Animāciju var atkārtot vai uzreiz turpināt. Ja ierīcē samazināta kustība, animāciju var palaist ar atskaņošanas pogu.
- Ar **Izspēlēt 3 uzdevumus** vari izmēģināt īsu līmeni. Šī līmeņa progress, monētas un dzīvības paliek izmēģinājuma sesijā.
- Galerija un izmēģinājuma līmenis nemaina parastās spēles ainu secību. Izslēdzot režīmu, spēles ainas paliek pieejamas.

Ja laiks beidzas uzdevuma gaitā, aina parādās pie izaicinājuma atkārtotas sākšanas. Ja rezultāts jau atvērts, aina nomainās šajā logā. Pēdējās dzīvības zaudēšanai ir priekšroka. Ja atbilde ir pareiza, vispirms parādās tikko sasniegtās dienu sērijas īpašā aina, ja tāda paredzēta. Citādi priekšroka ir izaicinājuma noslēgumam, tad līmeņa noslēgumam, izlabotai kļūdai un tad katram trešajam uzdevumam. Pārējos gadījumos parādās viena no pareizās atbildes ainām. Nepareiza atbilde uzdevuma gaitā joprojām ļauj labot kļūdu uz vietas.

### Dienu sērija

[3.–30. dienas ainas](ikdiena/dienu-serija-lv.mp4) · [50. un 100. dienas ainas](ikdiena/dienu-serija-50-100-lv.mp4) · [30. dienas rezultātu logs](../../docs/qa/result-scenes/dienu-serija-ekrans.png) · [50. diena telefonā](../../docs/qa/result-scenes/50-dienas.png) · [100. diena telefonā](../../docs/qa/result-scenes/100-dienas.png)

Cilnē **Dienu sērija** var uzreiz atvērt katru ainu. **Izmēģināt 3. dienu** sāk atsevišķu spēli ar divām secīgām dienām līdz vakardienai. Atrisini pirmo puzli, lai ieraudzītu trešās dienas ainu. Atrisini nākamo, lai redzētu parasto puzles rezultātu. Izmēģinājums neietekmē saglabāto sēriju.

Spēle pārbauda, vai ar pareizu atbildi mainījusies pēdējās atrisinātās puzles vietējā kalendāra diena. Izmanto spēles jau saglabāto sērijas garumu. Ja reizē pabeigts līmenis vai izaicinājums, rezultātu logā saglabājas tā virsraksts un balvas. Tiek rādīta tikai viena animācija.

| Diena | Aina | ID | Kadru skaits | Galerijas kadrs | Repliku sākuma kadri |
| ---: | --- | --- | ---: | ---: | --- |
| 3 | Trīs kamoli | `kamoli` | 109 | 88 | 76 |
| 5 | Piektā pankūka | `pankukas` | 112 | 86 | 73 |
| 7 | Margrietiņas | `margrietinas` | 119 | 95 | 72 |
| 10 | Divi cipari | `cipari` | 112 | 80 | 40, 76 |
| 14 | Līdzsvars | `lidzsvars` | 116 | 64 | 17, 79 |
| 21 | Pirmais lidojums | `lidojums` | 117 | 74 | 14, 65 |
| 30 | Ķirsis uz tortes | `torte` | 132 | 112 | 14, 82 |
| 50 | Ātrākais gliemezis | `sacikstes` | 144 | 123 | 60, 110 |
| 100 | Simt dienu izrāde | `simts` | 165 | 160 | 85, 136 |

Pēc 30. dienas svētku aina parādās ik pēc desmit dienām. 50. un 100. dienā spēlētājam ir īpaša izrāde, un pārējo ainu secība uz šo dienu apstājas. 40. dienā parādās kamoli, 60. dienā pankūkas, 70. dienā margrietiņas, 80. dienā šūpoles, 90. dienā lidmašīna un 110. dienā torte. 120. dienā secība sākas no jauna. Skaitītājs ar 10, sacīkšu auto ar 50 un skatuve ar 100 parādās tikai attiecīgajā dienā. Dienu skaitu un replikas lietotne rāda atsevišķi no caurspīdīgā WebP.

Jaunu ainu pievieno [katalogam](../../components/puzzle/result-scenes/catalog.ts) ar `moment: 'streak'` un `streakDay`. Ja sižetā redzams konkrēts dienu skaits, norādi `exactDayOnly: true`. Pievieno tulkojumus un atjaunini [atlases pārbaudi](../../scripts/check-result-scenes.mjs). Izmanto [Blender ģeneratoru](ikdiena/serija.py) un tālāk aprakstīto eksporta piemēru ar izvēlētās ainas ID un kadriem.

### Astoņas ainas spēles laikā

[Visas astoņas ar latviešu replikām](../../docs/qa/result-scenes/atbalsts-lv.mp4) · [Pēc kļūdām](../../docs/qa/result-scenes/pec-kludam-lv.mp4) · [Bez dzīvībām](../../docs/qa/result-scenes/atelpa-lv.mp4)

Spēles skati no iPhone 15 simulatora — [otrā kļūda](../../docs/qa/result-scenes/pec-kludam-ekrans.png) un [pēdējā dzīvība](../../docs/qa/result-scenes/atelpa-ekrans.png).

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

[Video ar latviešu replikām](../../docs/qa/result-scenes/rezultati-lv.mp4) · [Uzdevumi](../../docs/qa/result-scenes/uzdevumi.mp4) · [Līmeņi](../../docs/qa/result-scenes/limeni.mp4) · [Izaicinājumi](../../docs/qa/result-scenes/izaicinajumi.mp4)

Sesijā katrs rezultāta veids izmanto visas savas ainas, tad atgriežas pie senāk rādītās. Galerija, atkārtota viena rezultāta atvēršana un atkārtošanas poga secību nemaina. Aizverot lietotni, vēsture dzēšas.

| Rezultāts | Iepriekš | Pievienots | Kopā |
| --- | ---: | ---: | ---: |
| Pareiza atbilde | 6 | 6 | 12 |
| Katrs trešais uzdevums | 5 | 1 | 6 |
| Izlabota kļūda | 3 | 0 | 3 |
| Beidzies laiks | 2 | 0 | 2 |
| Līmeņa noslēgums | 6 | 2 | 8 |
| Izaicinājuma noslēgums | 0 | 4 | 4 |

Diviem desmit uzdevumu līmeņiem bez kļūdām vajag līdz 12 parastajām un sešām katra trešā uzdevuma ainām. Bez taimera izaicinājums noslēdzas astotajā solī un līmenis desmitajā. Ar taimeri izaicinājums aptver pēdējos trīs uzdevumus. Tā noslēgumā ir viena izaicinājuma aina, un līmeņa balvas saglabājas. Ja bieži jālabo kļūdas vai beidzas laiks, attiecīgā īsā grupa atkārtojas ātrāk.

[Blender ainu ģenerators](ikdiena/serija.py) izmanto esošos tēlus, saglabā katrai ainai atsevišķu rediģējamu failu ar laika atzīmēm un atstāj sākotnējo skatuvi neskartu. Katra aina sākas ar 1. kadru, attēla izmērs ir 640 × 480 ar caurspīdīgu fonu, ātrums ir 30 kadri sekundē.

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
"${BLENDER:-blender}" -b "$base/pilna-auguma/pilna-auguma.blend" --python-exit-code 1 \
  --python "$base/ikdiena/serija.py" -- treneris "$out"
"${BLENDER:-blender}" -b "$out/treneris.blend" --python-exit-code 1 -P "$base/portrait-cast.py" -o "$out/kadri/####" -a
node .agents/skills/brainpet-2d-animation/scripts/pack_scene.mjs \
  --frames "$out/kadri" --out "$out/media" --range 1-114 --still 79 --id treneris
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

[Blender darba failā](ikdiena/teniss-cepure-usas.blend) visas trīs ainas ir vienā laika joslā ar 30 kadriem sekundē un caurspīdīgu fonu. Eksportē visu 768 × 432 kadru. Tēli un priekšmeti veido joku bez runas burbuļiem.

| Aina | Kadri Blender failā | Priekšskatījuma kadrs | Kad parādās |
| --- | ---: | ---: | --- |
| [Mačbumba](../../components/puzzle/result-scenes/media/teniss.webp) | 1–138 | 114 | Līmeņa noslēgums |
| [Vēja brāzma](../../components/puzzle/result-scenes/media/cepure.webp) | 139–272 | 247 | Katrs trešais uzdevums |
| [Piena ūsas](../../components/puzzle/result-scenes/media/usas.webp) | 273–408 | 385 | Pareiza atbilde |

Tenisā pārējie vēl brīdi seko iedomātai bumbiņai pēc tam, kad Maple to noķērusi. Cepures nags un pārējās detaļas visa lidojuma laikā kustas kopā. Putas paliek uz kaķa un Mijas sejas katram pēc sava malka. Visas trīs ainas var atrast cilnē **Ikdienas ainas**.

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

[Skatīties sešu ainu salīdzinājumu](locitavas/salidzinajums.mp4) · [Visas septiņas ainas](locitavas/visas-ainas.mp4) · [Rediģējamais Blender fails](locitavas/locitavas.blend)

Salīdzinājumā pa kreisi ir versija “Kustība”, pa labi jaunā versija. Lēciens redzams divreiz lēnāk, pārējie tuvplāni atskaņojas sākotnējā ātrumā. Pilnajā video visas ainas ir normālā ātrumā ar 30 kadriem sekundē.

| Aina | Kadri Blender failā | Kas mainīts |
| --- | ---: | --- |
| [Maple](locitavas/maple.mp4) | 1–80 | Apaļāka galvas augšdaļa, kompaktāks purns un garākas, pie vaigiem piegulošas ausis. |
| [Kaķa lēciens](locitavas/kakis.mp4) | 81–144 | Kaķis sāk stāvus. Ķepas saglabā savu formu, bet kājas saliecas locītavās. |
| [Alekss un Mija](locitavas/alekss-mija.mp4) | 145–236 | Sākotnējā saskatīšanās saglabāta bez izmaiņām. |
| [Mija un Maple](locitavas/mija-maple.mp4) | 237–331 | Pārveidotais purns un acis redzamas skatā no sāniem. |
| [Alekss un kaķis](locitavas/alekss-kakis.mp4) | 332–427 | Noapaļoti vaigi, mīkstāka zoda līnija un mainītas ausu proporcijas. |
| [Alekss un Maple](locitavas/alekss-maple.mp4) | 428–526 | Sasverot galvu, ausis tagad krīt gar vaigiem. |
| [Mija un kaķis](locitavas/mija-kakis.mp4) | 527–631 | Jaunās sejas proporcijas un acu novietojumu var redzēt virs galda malas. |

Lēcienam izmanto skeletu **K · Lēciens**. Priekšķepas ir pie zemes līdz 92. kadram, pakaļķepas līdz 95. kadram. Piezemējoties priekšķepas skar grīdu 109. kadrā un pakaļķepas 110. kadrā. Pāru ainās kaķim ir atsevišķa sēdpoza. Izstrādātāja režīmā ir pieejamas visu septiņu ainu kopijas.

Nākamo ainu veidošanai izmanto projekta prasmi [`$brainpet-2d-animation`](../../.agents/skills/brainpet-2d-animation/SKILL.md). Tajā ir arī [ģeneratora piemērs](../../.agents/skills/brainpet-2d-animation/references/result-scenes.md#build-a-new-everyday-scene), pozu apskate un ķepu un pēdu balsta pārbaudes. Oriģinālie proporciju un tekstūru paraugi ir saglabāti katram tēlam atsevišķi — [kaķis](references/cat.png), [Maple](references/maple.png), [Alekss](references/alex.png) un [Mija](references/mia.png).

## Atjaunotie prototipi

[Blender failā](kopa/kopa.blend) abas ainas ir vienā laika joslā ar 30 kadriem sekundē un caurspīdīgu fonu. Video priekšskatījumos izmantots gaišs fons. Šīs ainas vēl nav pievienotas lietotnes katalogam.

| Aina | Kadri | Darbība |
| --- | ---: | --- |
| [Plecu pie pleca](kopa/izdodas.mp4) | 1–92 | Maple pieliecas, kaķis atsaucas, un abi uz brīdi aizver acis. |
| [Finišs uz soliņa](kopa/finiss.mp4) | 93–200 | Mija un Alekss saskatās un viens pēc otra paceļ krūzītes. Kaķis un Maple seko kustībai ar skatienu. |

## Kustība · galva un pleci

[Visas septiņas ainas](kustiba/visas-ainas.mp4) · [Četri palēnināti tuvplāni](kustiba/tuvplani.mp4) · [Pilns salīdzinājums](kustiba/salidzinajums.mp4) · [Blender fails](kustiba/kustiba.blend)

Abos salīdzinājumos pa kreisi redzama versija “Skatieni”, pa labi jaunā versija “Kustība”. Tuvplānos kustība ir divreiz lēnāka. Ik pēc trim sekundēm mainās tēls. Vispirms redzams Alekss, tad Mija, kaķis un Maple.

| Aina | Kadri Blender failā | Kam pievērst uzmanību |
| --- | ---: | --- |
| [Maple](kustiba/maple.mp4) | 1–80 | Skatiens noslīd, tad galva sasveras un ausis paceļas. Siksniņa seko pleciem. |
| [Kaķa lēciens](kustiba/kakis.mp4) | 81–144 | Kaķis atsperas ar pakaļķepām un atšķirīgos brīžos pievelk priekšķepas. Pirms piezemēšanās krūtis nolaižas. |
| [Alekss un Mija](locitavas/alekss-mija.mp4) | 145–236 | Mija pagriežas pirmā. Kad Alekss atbild, pleci mazliet vēlāk seko galvas pagriezienam. |
| [Mija un Maple](kustiba/mija-maple.mp4) | 237–331 | Maple paceļ purnu pret Miju un sagaida viņas mājienu. |
| [Alekss un kaķis](kustiba/alekss-kakis.mp4) | 332–427 | Alekss pieliecas, kaķis pastiepjas pretī. Pieglaužoties kustas arī kaķa mugura. |
| [Alekss un Maple](kustiba/alekss-maple.mp4) | 428–526 | Alekss atkārto Maple galvas slīpumu uz abām pusēm. |
| [Mija un kaķis](kustiba/mija-kakis.mp4) | 527–631 | Virs galda malas parādās ausis. Mija pieliecas, un kaķis paceļ galvu, lai uz viņu paskatītos. |

Aleksam un Mijai žoklis un kakls veido vienu virsmu. Blender vadīklas “pleci” un “apkakles centrs” nosaka, kā kustas kakla pamatne. Kaķa galvai, kaklam un ķermenim atjaunota vienota virsma. Maple kakla un krūšu kažoks pieguļ siksniņai.

Video ir 1280 × 720 pikseļi ar 30 kadriem sekundē. Blender failā visas septiņas ainas ir vienā laika joslā. Tēlu vadīklas un tekstūras ir pašā failā. Šie 2D prototipi spēlē vēl nav integrēti.

## Skatieni · pārstrādātās ainas

[Visas septiņas ainas](skatieni/visas-ainas.mp4) · [Salīdzinājums ar iepriekšējām versijām](skatieni/salidzinajums.mp4) · [Rediģējamais Blender fails](skatieni/skatieni.blend)

| Aina | Kadri Blender failā | Kam pievērst uzmanību |
| --- | ---: | --- |
| [Maple](skatieni/maple.mp4) | 1–80 | Skatiens nokrīt, ausis noslīd. Maple atkal paskatās uz spēlētāju, ieklausās un pasmaida. |
| [Kaķis](skatieni/kakis.mp4) | 81–144 | Pirms lēciena kaķis pietupjas. Gaisā tas pievelk priekšķepas, pēc piezemēšanās atgūst līdzsvaru un lēni piemiedz acis. |
| [Alekss un Mija](skatieni/alekss-mija.mp4) | 145–236 | Mija uzsāk saskatīšanos, Alekss pamāj, Mija atbild. |
| [Mija un Maple](skatieni/mija-maple.mp4) | 237–331 | Maple nogaida līdz Mijas mājienam. Vispirms mainās purniņa izteiksme, pēc tam kustībā iesaistās viss augums. |
| [Alekss un kaķis](skatieni/alekss-kakis.mp4) | 332–427 | Alekss pieliecas, kaķis pats pastiepjas pretī, aizver acis un pieglaužas. |
| [Alekss un Maple](skatieni/alekss-maple.mp4) | 428–526 | Maple noliec galvu sāņus. Alekss atkārto kustību ar nelielu aizkavi. |
| [Mija un kaķis](skatieni/mija-kakis.mp4) | 527–631 | Vispirms redzamas ausis. Kaķis uz mirkli vilcinās, tad paskatās uz Miju un atkal paslēpjas. |

Salīdzinājumā pa kreisi ir iepriekšējā versija, pa labi jaunā. Ainas sākas reizē un saglabā savu sākotnējo ātrumu. Īsākās versijas pēdējais kadrs paliek redzams līdz nākamajai ainai.

Septiņi patstāvīgi 2D video veidoti ar ortogrāfisku kameru un animētiem Blender modeļiem. Visas ainas ir vienā laika joslā ar 30 kadriem sekundē. Marķieri norāda reakciju brīžus. Sejas izteiksmes un kaķa priekšķepu locījumus var rediģēt ar *Shape Keys*. Atskaņošanai reāllaikā izmanto MP4 failus. Šie prototipi spēlē vēl nav pieslēgti.

## Pāru ainas

[Skatīties visas četras ainas](pari/visas-ainas.mp4) · [Atvērt četru ainu Blender failu](pari/pari-2d.blend)

| Tēli | Kas notiek ainā | Kadri |
| --- | --- | --- |
| [Mija un Maple](pari/mija-maple.mp4) | Maple meklē Mijas skatienu. Kad viņa pamāj, Maple paceļ ausis, izbāž mēli un luncina asti. | 72 |
| [Alekss un kaķis](pari/alekss-kakis.mp4) | Alekss pieliecas. Kaķis pastiepjas pretī, aizver acis un pieglaužas. | 70 |
| [Alekss un Maple](pari/alekss-maple.mp4) | Maple ir nolaidis galvu. Alekss viņu iedrošina un pēc brīža atkārto Maple galvas slīpumu uz abām pusēm. | 72 |
| [Mija un kaķis](pari/mija-kakis.mp4) | Virs galda malas parādās ausis. Mija pieliecas, kaķis paskatās uz viņu, lēni piemiedz acis un atkal paslēpjas. | 78 |

Blender izvēlnē *Scene* izvēlies pāri un nospied atstarpes taustiņu. Visas četras ainas atskaņo ar 24 kadriem sekundē. Laika joslas marķieri norāda, kad viens tēls atsaucas otram. Katra 2D poza ir atsevišķā slānī. Mainot izteiksmes sākumu, vienlaikus pārvieto arī iepriekšējās pozas pēdējo redzamības atslēgkadru. Visas 88 tekstūras ir failā. Caurspīdīgam fonam grupai **Fons** izslēdz kameras ikonu.

Šīs ainas ir atsevišķi prototipi. Jaunās dzīvnieku sejas izteiksmes izmantotas tikai šeit. Spēle un iepriekšējās ainas nav mainītas.

## Pirmās piecas ainas

[Skatīties visas piecas ainas](reakcijas/visas-ainas.mp4) · [Atvērt piecu ainu Blender failu](reakcijas/reakcijas-2d.blend)

| Spēlētāja rezultāts | Žests | Ilgums |
| --- | --- | --- |
| [Pareizi](reakcijas/pareizi.mp4) | Kaķis īsi palecas, pievelk priekšķepas un piezemējas. | 1,5 s |
| [Vēlreiz](reakcijas/velreiz.mp4) | Maple paskatās lejup, paceļ galvu un ieklausās. | 1,75 s |
| [Pareizi pēc kļūdas](reakcijas/izdodas.mp4) | Maple pieliecas tuvāk. Kaķis pieglaužas, abi uz mirkli aizver acis. | 2,25 s |
| [Trīs pēc kārtas](reakcijas/tris.mp4) | Mija pirmā pagriežas pret Aleksu. Abi saskatās un viens otram pamāj ar galvu. | 2,75 s |
| [Finišs](reakcijas/finiss.mp4) | Visi četri uz soliņa. Alekss un Mija saskatās, tad paceļ krūzītes par godu spēlētājam. | 3 s |

Izvēlies ainu Blender izvēlnē *Scene* augšējā labajā stūrī. Nospied atstarpes taustiņu, lai sāktu vai apturētu atskaņošanu. Ainas ir neatkarīgas. Katrai ir savi laika joslas marķieri, kadru diapazons un izvades faila prefikss. Visas 35 tekstūras ir failā. Kaķa lēcienam ir sešas ķepu pozas, un katra cilvēka galvas pagriezienam ir septiņi leņķi. Mainot šo kustību ātrumu, pārvieto attiecīgo slāņu redzamības atslēgkadrus kopā.

Īsām atbildēm paredzēts viens žests, bet atbilžu sērijai un finišam atvēlēts laiks tēlu mijiedarbībai. Šo dalījumu iedvesmoja [Duolingo piemēri par tēliem un starpainām](https://blog.duolingo.com/building-character/). Mūsu tēli emocijas izsaka ar skatienu, pozu un reakcijas laiku. Spēlei šie prototipi vēl nav pieslēgti.

## Pirmais finiša izmēģinājums

[Skatīties video](finish.mp4) · [Atvērt Blender failu](finish-2d.blend) · [Salīdzināt ar ilustrāciju](textured/group.png)

![Kaķis, Alekss, Mija un Maple uz soliņa](finish.webp)

Trīs sekunžu reakcija pēc veiksmīgas puzles. Maple ieklausās, Mija un Alekss paceļ krūzītes, kaķis lēni piemiedz acis. Šis ir atsevišķs prototips. Spēle to pašlaik neatskaņo.

## Kā rediģēt

1. Atver `finish-2d.blend` Blender. Aina pārbaudīta ar Blender 5.3.1. Visas 17 attēlu tekstūras ir failā. Nospied atstarpes taustiņu, lai atskaņotu vai apturētu animāciju.
2. Objektu sarakstā *Outliner* izvērs tēla grupu. Objekts **pārvietot visu** vada visu tēlu. Atlasot atsevišķu slāni, ar **R** to var pagriezt, ar **G** pārvietot un ar **I** saglabāt atslēgkadru. Acis, plakstiņi un Maple ausis seko attiecīgajai galvai. Katra cilvēka apakšdelmi, plaukstas un krūze kustas kopā.
3. Laika joslas marķieri norāda žestu sākumu. Eksportē 1.–72. kadru ar 24 kadriem sekundē. 73. kadrā atkārtojas sākuma poza, lai ciklu varētu atskaņot bez pauzes.
4. Caurspīdīgam fonam *Outliner* izslēdz kameras ikonu grupai **Fons**. Lai iegūtu vienu tēlu, izslēdz arī pārējo tēlu grupu kameras ikonas. **F12** parāda vienu kadru. *Render → Render Animation* izvada PNG secību blakus failam mapē `renders`.

## Tēlu izskats

| Tēls | Ko saglabāt no parauga |
| --- | --- |
| [Kaķis](textured/cat.png) | Īsa, taisna, pieguloša spalva ar nevienmērīgu garumu un virzienu. Nepieļaut redzamu atkārtojumu. Balts purniņš un ķepas, sarkana siksniņa ar zelta zvaniņu. |
| [Maple](textured/maple.png) | Sīkas, dažāda lieluma aprikožu krāsas cirtas, nokarenas ausis, tumša siksniņa. |
| [Alekss](textured/alex.png) | Tumšs, matēts audums, gaišs adījums, apaļas brilles un vienlaidus cepures nags. |
| [Mija](textured/mia.png) | Meduskrāsas adījums ar baltām margrietiņām, džinsa faktūra, tumši mati un zelta auskari. |

Slāņi veidoti no [kaķa](../cat-model/cat-orange.blend) un [soliņa ainas](../household/household.blend) modeļiem, katru kustīgo daļu attēlojot ar ortogrāfisku kameru. Aizvērtie plakstiņi ir atsevišķi zīmējumi. Faktūra ir pielāgota šim apgaismojumam un atšķiras no paraugu ilustrācijām.

Šī slāņu kopa der nelieliem žestiem sēdus pretskatā. Ja vajadzīgs lēciens vai pagrieziens profilā, izveido jaunu pozu no 3D oriģināla. Pārvietojot tēlus uz cita fona, pielāgo arī ēnas grupā **Fons**.
