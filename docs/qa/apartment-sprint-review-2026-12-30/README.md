# Sprints un šķēršļi lielajā dzīvoklī

[Četru sekunžu skrējiens](sprint.mp4) · [Pirms un pēc](compare.png) · [Līkums divos skatos](bend.png) · [Iepriekšējais neatkarīgais vērtējums](../apartment-trail-2026-12-30/README.md)

## Kas redzams skrējienā

Salīdzinājuma augšējā rindā redzama iepriekšējā versija. Apakšējā rindā tajos pašos kadros kaķis jau ir nolaidis asti aiz gurniem. Par atskaites punktu izmantoju [E. Maibridža skrienoša kaķa fotogrāfijas](https://commons.wikimedia.org/wiki/File:A_cat_running._Photogravure_after_Eadweard_Muybridge,_1887._Wellcome_V0048771.jpg). Īstajam kaķim izstiepšanās fāzē galva un mugura veido gandrīz nepārtrauktu līniju. Spēles tēlam ir lielāka galva, un tās kustība uz augšu joprojām ir izteiktāka. Kopskatā gurnu izslīdēšana ir grūtāk pamanāma nekā tuvplānā.

[Spēles skrējiena dati](confirmed.log) sakrita ar video izmantotajām pozām visos 120 kadros. Blender atveidoja oranžā kaķa skeletu ik pēc diviem 60 Hz simulācijas soļiem. Video ilgums ir 4 s, trase ir 7,95 m gara. Tas nerāda telefona veiktspēju.

- [Gaitas pārbaudēs](gaits.log) maksimālais ātrums bija 3,50 m/s. Laikā no 1,1 līdz 1,5 s taisnē astes gala augstums no pamatnes atšķīrās ne vairāk kā par 20,7 mm.
- Līkuma vidū abos virzienos pie 30, 60 un 120 Hz ātrums bija 2,69–2,72 m/s. Ārējās pakaļķepas slīdējums bija 4,7–6,3 cm. Šie skaitļi raksturo spēles animāciju. [Kustības avoti un modeļa pieņēmumi](../../art/cat-motion-study.md)
- Labajā līkumā pie 30 Hz vienā bremzēšanas kadrā zem tuvākās ķepas bija 10,3 mm sprauga. Pirmā pakaļķepa tagad piezemējas 20 ms agrāk. Pārbaudītajos bremzēšanas kadros pie 30, 60 un 120 Hz vismaz viena ķepa atradās 1 mm robežās no grīdas. Taisnē un abos līkumos pie 24 Hz un mainīgiem intervāliem lielākā sprauga bija 0,42 mm. [Trīs krāsojumi](fluid.log) · [Pārejas](passage.log)

## Cilvēki, suns un mēbeles

[Sarežģīto trašu pārbaudē](challenges.log) izpildīti 50 maršruti. Atsevišķi pārbaudīti četri zīmējumi, 432 atgriešanās caur durvīm un abu virzienu pieejas katrai no četrām ailām. 28 maršrutos kaķis satiksmes dēļ neapstājās. Lielākais kopējais gaidīšanas laiks vienā no 50 trasēm bija 1,16 s. Pagriezieni uz vietas un gatavošanās lēcienam šajā skaitlī neietilpst.

| Situācija | Pirms labojuma | Pēc labojuma |
|---|---:|---:|
| Nakts, pie izlietnes pienāk otrs cilvēks | 25,2 s | 18,3 s |
| Diena, divi cilvēki dodas caur aili | 24,0 s | 18,3 s |
| Suns pie durvīm sāk iet pēc 7,2 s | 20,6 s | 16,5 s |
| Suns pie durvīm sāk iet pēc 8 s | 19,6 s | 16,5 s |

Cilvēks, kas stāv rindā, var palaist kaķi garām arī pēc pirmā gājēja aiziešanas. Suns paliek blakus ailei, kad kaķis tuvojas no otras puses. Ieskrienoties līkumā, suns savlaicīgi maina virzienu, ja kaķis tuvojas ieslīpi. Abiem skrienot tieši pretī, pārāk agra reakcija divās virtuves trasēs izraisīja atkārtotus apvedceļus. Pēc korekcijas abi mēģinājumi iekļāvās iepriekš noteiktajā laikā. Četrās 55,7 m trases versijās finišs sasniegts 35,7–36,8 s.

[Visas 16 satiksmes pārbaudes](traffic.log) izturētas. 83,8 m aplī caur sešām istabām kaķis sasniedza septiņus mērķus 62,67 s ar vienu apvedceļu un bez gaidīšanas. Kad dīvāna vidus bija aizņemts, kaķis izmantoja brīvo galu un atzveltni. Atsevišķā gadījumā, kur cilvēks stāvēja tieši uz finiša, pie 8 Hz kaķis gaidīja 2,63 s.

## Atkārtošana un robežas

Pārbaudēm izmanto `node scripts/check-apartment-trail-gaits.mjs`, `node scripts/check-apartment-trail-challenges.mjs` un `node scripts/check-apartment-trail-traffic.mjs`. Atsevišķu maršrutu var atkārtot ar nosaukumu, piemēram, `node scripts/check-apartment-trail-challenges.mjs dogAtBendLate`. TypeScript, ESLint mainītajiem failiem un `git diff --check` izturēti.

90 satiksmes mēģinājumos ar 114 objektiem pie 30, 60 un 120 Hz kustības aprēķina 95. procentile bija līdz 0,109 ms, apvedceļa meklēšanai līdz 4,68 ms. Mainītu izkārtojumu grupā ar bloķētiem lēcieniem meklēšanas 95. procentile bija 29,91 ms. Mērīts Node vidē. Retas aizķeršanās ir iespējamas. Kameras pārslēgšana uz fiziska tālruņa šoreiz nav mērīta.

[Autonomajā sadzīves pārbaudē](../apartment-sprint-2026-12-30/household-before.log) jau pirms izmaiņām Mija pietuvināja slotu sunim vairāk par atļauto. Šī atsevišķā problēma paliek atvērta. Video un žurnāli glabājas lokāli. Testu rezultāti nav neatkarīgs animācijas vērtējums.
