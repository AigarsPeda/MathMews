# Aleksa un Mijas sejas

[Sejas pirms un pēc](household-faces.mp4) · [Gaita pilnā augumā](household-friendly-walk.mp4) · [Rediģējamie modeļi](../../prototypes/household/faces.blend)

![Alekss un Mija sasveicinoties](household-faces.webp)

## Ko salīdzināt

| Laiks video | Ko var redzēt |
| --- | --- |
| 0–4,8 s | Abi no mierīgas izteiksmes pāriet smaidā. Vaigi paceļas līdz ar mutes kaktiņiem un acis nedaudz samiedzas. |
| 4,8–12,3 s | Aleksa iepriekšējā un jaunā seja vienā leņķī. Profilā redzama pieres, deguna, lūpu un zoda līnija. |
| 12,3–19,8 s | Mijas salīdzinājums. Ieslīpi redzama pāreja no vaiga uz mutes kaktiņu un žokli. |
| 19,8–24,4 s | Sākotnējais dienas tērps un tagadējais izskats. Acis un frizūru vairs neaizsedz brilles un cepure. |
| 24,4–28,4 s | Mierīgā izteiksme gaitā. |

[Ikdienas izteiksme trīs skatos](household-face-profiles.webp) · [Smaids trīs skatos](household-smiles.webp)

Sejas video izmanto eksportētos spēles GLB modeļus, spēles kustību paraugus un sejas vadības funkciju. Tuvplāniem kamera pagriežas ap modeli. Apgaismojums un fons ir veidoti salīdzinājumam. Telefona spēles ainā ēnas un krāsas var atšķirties.

## Kā veidota seja

Par sākumpunktu izmantojām [Blender Studio kolekcijas Human Base Meshes](https://mirror.blender.org/demo/asset-bundles/human-base-meshes/) brīvi lietojamo galvu “Head - Stylized” no 1.4.1 versijas (CC0). Abiem tēliem atsevišķi pielāgota galvas forma, žoklis un lūpu augstums. Acis, mati un uzacis modelēti BrainPet tēliem.

![Aleksa un Mijas Blender režģi no priekšas un sāniem](household-face-mesh.webp)

Attēlā krāsas izceļ apvidus uz modeļu faktiskā režģa. Plakstiņi un kakls ir atsevišķas virsmas. Lūpu iekšmalas miera stāvoklī pārklājas, lai zobi neparādītos caur aizvērtu muti. Augšzobi veidoti atsevišķi un paliek vietā, kad lūpas paveras. Mutes kaktiņi atkāpjas gar vaigiem. Aleksa smaids vienā pusē paceļas nedaudz augstāk, un reizē paceļas arī vaigs un uzacs. Mijai lūpu loks ir apaļāks.

## Žoklis un kakls

Profilā salīdzini žokļa līniju no auss līdz zodam. [Proko pamācībā](https://www.proko.com/course-lesson/how-to-draw-the-head-side-view) parādīts, kā slīpumu ietekmē galvas pagrieziens un individuālās proporcijas. Zoda priekšējo malu abiem tēliem tuvina apakšlūpas līnijai. Pāreja zem lūpas saglabā ieliekumu. Paverot muti, zods seko žoklim. Par atskaites punktu izmantota arī [Blender Studio pieeja mīmikai](https://studio.blender.org/blog/proposal-facial-rigging-with-shape-keys/).

Spēles miera pozā mēri atstarpi starp zodu un apkakles priekšējo malu pret galvas augstumu ar matiem. Dienas tērpā tā ir 11,3% Aleksam un 12,9% Mijai. Apkakles priekšmala ir pielocīta tuvāk kaklam, lai galvu varētu noliekt. Ja maini šo modeli, pārbaudi abus tērpus, smaidu noliecot galvu un saskari ar krūzi un zobu suku.

## Mīmikas pārbaude

Spēles funkcija [`facialPose`](../../utils/native-household-gestures.ts) pārejā uz sveicienu pakāpeniski maina četrus formas koeficientus. Plakstiņi seko vaigu pacēlumam līdz mirkšķināšanai.

| Izteiksme | Smile | CheekLift | BrowLift | PartLips |
| --- | ---: | ---: | ---: | ---: |
| Miers ikdienā | 0,20 | 0,17 | 0,10 | 0 |
| Sveiciens | 0,75 | 0,6375 | 0,46 | 0,54 |
| Miegs vai lūpu saskare ar priekšmetu | 0 | 0 | 0 | 0 |

Pārbaudot lūpas, skaties arī pusprofilu un kadru pārejas vidū. Aizvērtai mutei jānosedz zobi. Smaidā vaigiem jāpaceļas bez dziļas krokas pie nāsīm. Mirkšķinot jāpazūd arī acs atspīdumam. Pārbaudes skripts `check-household-poses.mjs` pārbauda pāreju uz sveicienu un atpakaļ pie 30, 60 un 120 kadriem sekundē.

## Piemēri un pārbaude

- [Blender Artists tēlu veidošanas piemēros](https://blenderartists.org/t/easy-beginner-sculpting-tutorial-stylized-character-face-blender/1388292) un [Kali Group tēlu pārī](https://www.behance.net/gallery/191554039/Character-Design-for-Kali-Group) salīdzinājām acu atvērumu, uzacu loku, vaigu apjomu un smaida formu.
- [Blender Studio sejas vadības piemērs](https://studio.blender.org/blog/proposal-facial-rigging-with-shape-keys/) parāda, kā kombinēt vairākas modelētas sejas formas. Spēlē mutes kaktiņus, vaigus, uzacis un lūpu atvērumu vada atsevišķi. Sarunā atvērums mainās runātāja replikas laikā. Kustība ir stilizēta, bez atsevišķu skaņu sinhronizācijas.
- [Melindas Ozelas smaida skaidrojums](https://melindaozel.com/building-smiles-the-right-way/) palīdz pārbaudīt mutes kaktiņu kustību trīs dimensijās. Skatoties no sāna, kaktiņi virzās arī atpakaļ gar vaigu.

Pēc izmaiņām [atkārtoti eksportē abus modeļus un pārbaudi spēles pozas](../../prototypes/household/README.md). Skaties mierīgu seju, starpstāvokli un smaidu gan ar atvērtām, gan aizvērtām acīm. Pārbaudi arī krūzes, karotes un zobu sukas novietojumu pie lūpām.
