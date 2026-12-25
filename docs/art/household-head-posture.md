# Kā galva balstās uz kakla, kad Alekss un Mija iet

[Spēles tēli kustībā, 22 s](household-natural-walk.mp4) · [Pirms un pēc ar cilvēka kustības paraugu, 51 s](household-head-posture.mp4) · [Animētais Blender modelis](../../prototypes/household/anatomy.blend)

**Sānskatā galva izskatījās izbīdīta uz priekšu, jo pleci bija zemu un soļa laikā pārāk tālu aiz galvas.** To pastiprināja stāvais pakausis, cepures nags un zemais punkts, ap kuru griezās galva. Tagad pleci kustas tuvāk krūškurvim. Lai novērtētu rezultātu arī zem matiem un apģērba, saliku vienu un to pašu soļa brīdi četros skatos.

![Aleksa un Mijas profils pirms un pēc, atsevišķi parādot galvaskausu, kaklu, plecus un muskuļu apjomus](household-head-posture.webp)

## Kur skatīties video

| Laiks | Ko vērot |
| --- | --- |
| 0 s | Abi tēli iet 3,70 m. Katrā pārī iepriekšējā versija ir pa kreisi. |
| 5,5 un 10,4 s | Aleksa un Mijas pakausis, ausis, zods, kakla līnija un pleci palēninājumā. |
| 15,3 un 21,3 s | Vidū ir cilvēka kustības ieraksts CMU 35_01. Soļa fāzes sakrīt. Slīpā līnija savieno plecu vidu un galvas locītavu. |
| 27,3 s | Soļošana ar 82 % no ierastā ātruma. |
| 32,5 un 39,4 s | Pagrieziens no augšas un iešana ieslīpā skatā. |
| 44,9 s | Skrējiens palēninājumā. |

Video veidoti no spēles GLB modeļiem un kustību aprēķiniem, ieskaitot pēdu novietojumu, roku korekcijas un apģērba deformācijas. Kamera seko katram tēlam atsevišķi. Apgaismojums un ēnojums atšķiras no telefona. Sākuma versija ņemta no darba mapes pirms šīs pārbūves.

## Ko mainīju

- **Galvaskauss un kakls.** Pārveidoju pakauša izliekumu, pāreju uz žokli un kakla augšdaļu. Pārvietoju ausis tuvāk pakausim, galvas rotācijas centru pacēlu par 4,36 cm. Saglabāju acu augstumu miera pozā. Pielāgoju Aleksa matus un cepures nagu, Mijas matu apakšmalu un abu tēlu nakts variantus.
- **Pleci un rokas.** Pacēlu plecu locītavas Aleksam par 6,70 cm, Mijai par 5,63 cm. Pavirzīju katru plecu uz āru attiecīgi par 1,01 un 0,84 cm. Gala variantā arī elkoņi ir par 2,01 un 1,47 cm augstāk. Pārveidoju piedurknes ap plecu, augšdelmu un elkoni. Samazināju plecu vilkšanu atpakaļ, kad rokas iet gar gurniem.
- **Stāja un kustība.** Soļa laikā galva daļēji kompensē krūškurvja svārstības. Lēnajai un ierastajai gaitai šī korekcija atšķiras. Pārbaudīju arī skatiena maiņu, pagriezienus, skrējienu, lēcienu, māšanu, apsēšanos, piecelšanos un gulētiešanu.
- **Saskare ar priekšmetiem.** Lūpu, briļļu un acu novietojumu rēķinu no jaunā galvas balsta. Pielāgoju krūzes un karotes trajektorijas, elkoņa kustību pie izlietnes un ledusskapja durvīm, kā arī rokas atgriešanos zem segas.

## Mērījumi sānskatā

Skaitļi ir vidējās vērtības kustības laikā. Ierasto gaitu mērīju 60.–240. kadrā pie 60 kadriem sekundē, izmantojot spēles aprēķinātās locītavu pozīcijas. Auss novietojumam izmantoju abu ausu centru viduspunktu. Tā salīdzinājumu mazāk ietekmē galvas pagrieziens. Pozitīvs attālums nozīmē, ka ausis ir priekšā plecu locītavu viduspunktam.

| Mērījums | Alekss pirms → pēc | Mija pirms → pēc |
| --- | ---: | ---: |
| Auss attālums uz priekšu ierastā gaitā | 12,46 → **5,86 cm** | 11,54 → **5,46 cm** |
| Auss attālums uz priekšu lēnā gaitā | 8,95 → **5,61 cm** | 8,71 → **5,47 cm** |
| Auss augstums virs pleciem ierastā gaitā | 32,19 → 26,14 cm | 28,15 → 23,14 cm |
| Līnijas no plecu vidus līdz galvas balstam slīpums pret vertikāli | 16,96° → **8,81°** | 17,74° → **8,98°** |
| Pašas galvas noliekums uz priekšu | 8,22° → 4,68° | 8,25° → 4,71° |
| Augšdelma daļa no rokas garuma līdz plaukstas locītavai | 50,95 → 52,87 % | 49,51 → 51,95 % |

Pētījumā par [galvaskausa pamatni un kakla augšdaļu](https://www.sciencedirect.com/science/article/pii/S0021929006003289) pakauša kaula locītavvirsmas centrs bija vidēji 18,4 mm aiz ārējās auss ejas un 31,0 mm zem tās. Modeļiem šīs ejas vietu aptuveni aizstāj auss centrs. Galvas vietējās koordinātēs balsts tagad atrodas 20,1 mm aiz tā un 30,2 mm zem tā. Iepriekš šie attālumi bija 36,9 un 73,7 mm. Izmantoju vienu abu pušu kopīgu rotācijas centru. Īstā kaklā kustība sadalās starp vairākām locītavām.

Sešos viena cilvēka gājienos CMU 35_01–35_06 vidējais leņķis no plecu vidus līdz BVH galvas punktam bija 3,8–8,8°. Tas ir konkrēta ieraksta orientieris. Spēles un BVH locītavu definīcijas atšķiras, turklāt mainījās arī paša spēles galvas punkta vieta. Tāpēc vērtēju atsevišķi auss attālumu, galvas noliekumu un redzamo siluetu.

## Kur vēl ir atšķirības

Cilvēka paraugā rokas atšķiras vairāk nekā spēles tēliem. Ierastā gaitā kreisās plaukstas locītava priekšējā galapunktā sasniedz 27,1 % no rokas garuma Aleksam un 26,5 % Mijai. Cilvēka ierakstā tie ir 24,5 %. Labajā pusē šie skaitļi ir 27,1 %, 26,5 % un 27,7 %. Lēnajā gaitā kreisās rokas atšķirība ir lielāka, attiecīgi 19,3 %, 18,7 % un 13,8 % ierakstā 37_01.

Plecu pārbīde uz priekšu palielināja arī ierastās gaitas augšdelma slīpuma vidējo absolūto novirzi no 35_01. Aleksam tā mainījās no 2,6° uz 4,4°, Mijai no 2,9° uz 4,7°. Elkoņa saliekuma novirze abiem ir ap 1,7°. Saglabāju jaunās plecu pozīcijas, jo ar veco stāju galva abiem bija izteikti priekšā pleciem.

Šie plaukstas mērījumi atšķiras no [iepriekšējā roku salīdzinājuma](household-normal-arm-reach.md). Spēles punkti `Cup` un `Palm-1` atrodas plaukstas iekšpusē. Plaukstas locītavu tuvināju gar apakšdelma asi 15 modeļa vienības tuvāk elkonim Aleksam un 13,2 Mijai. Attālumu uz priekšu mēru no tās pašas puses gūžas, dalot ar augšdelma un apakšdelma garumu summu. Sānu apzīmējumi atbilst BVH un Blender skatam, kur kreisā roka ir `Sleeve1`. Spēles priekšmetu kodā šai rokai lietots nosaukums `right`.

## Kā pārbaudīt Blender failā

Atver [anatomy.blend](../../prototypes/household/anatomy.blend) un nospied atstarpes taustiņu. Abiem tēliem ir 181 kadrs ar 60 kadriem sekundē. Gaita rādīta uz vietas. Pie katra tēla vari paslēpt kolekciju **Muskuļu apjomi**, atstājot kaulus un locītavas. Tuvplānam izvēlies attiecīgā tēla kameru **Galvas un kakla sānskats** un aktivizē to ar Ctrl + ciparu tastatūras 0.

Galvas, plecu, elkoņu, gūžu, ceļu un pēdu kustības nāk no spēles. Pārbaudīju Blender kaulu sākumpunktus pret spēles datiem septiņos kadros katram tēlam. Kakla septiņu skriemeļu starppozīcijas, ribu loki, lāpstiņas un muskuļu apjomi ir shematiski. Tie palīdz apskatīt proporcijas. Spēles mobilajos failos šie palīgobjekti netiek ielādēti un muskuļu spēki netiek simulēti.

Pārbaudīju iešanu pie 30, 60 un 120 kadriem sekundē. Abiem tēliem 17 scenārijos salīdzinātās kāju un iegurņa transformācijas sakrita ar iepriekšējo versiju. Pēdu slīde taisnā gājiena atbalsta posmā bija 0,00 mm ar pārbaudes precizitāti. Pārbaudīju arī dienas un nakts apģērbu un abas gultas, ieskaitot pamošanos.

Lai no projekta saknes atjaunotu Blender pētījumu pēc nākamajām izmaiņām, izmanto aktuālos GLB failus un palaid šīs komandas.

```sh
study=$(mktemp -d)
node scripts/check-household-poses.mjs --anatomy="$study/walk.json"
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household_anatomy.py -- "$study/walk.json"
node scripts/check-household-bedtime.mjs
node scripts/check-household-bedtime.mjs --120hz
```

## Paraugi tālākam darbam

- [OpenStax galvaskauss](https://openstax.org/books/anatomy-and-physiology-2e/pages/7-2-the-skull), [mugurkauls](https://openstax.org/books/anatomy-and-physiology-2e/pages/7-3-the-vertebral-column), [plecu josla](https://openstax.org/books/anatomy-and-physiology-2e/pages/8-1-the-pectoral-girdle), [kakla muskuļi](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-3-axial-muscles-of-the-head-neck-and-back) un [plecu un roku muskuļi](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs) palīdz izsekot kaulu un muskuļu savienojumiem.
- [Ķermeņa segmentu garumu tabula](https://bionumbers.hms.harvard.edu/files/Weight%20and%20length%20of%20body%20segments%20in%20standard%20man%20and%20woman.pdf) palīdz pārbaudīt augšdelma un apakšdelma attiecību. Detalizētākai anatomijas apskatei Blender vidē noder [Z-Anatomy atlants](https://github.com/Z-Anatomy/Models-of-human-anatomy/).
- [Cilvēka gaita sānskatā](https://github.com/dksath/gait_recognition/blob/main/walking.mp4) un [Stanford OpenCap gaitas vizualizācija](https://www.opencap.ai/videos/walking.mp4) palīdz novērtēt kopējo kustību un ritmu.
- Skaitliskajiem salīdzinājumiem izmantoju [CMU Graphics Lab](https://mocap.cs.cmu.edu/) kustību ierakstus, [BVH failus](https://github.com/una-dinosauria/cmu-mocap) un [ierakstu sarakstu](https://github.com/una-dinosauria/cmu-mocap/blob/master/cmu-mocap-index-text.txt). Datubāzes izveidi atbalstīja NSF projekts Nr. 0196217.
