# Kaķa sprints un satiksme dzīvoklī

[Četru sekunžu video](sprint.mp4) · [Soļa fāzes](stride.png) · [Pagrieziens no augšas](bend.png) · [Iepriekšējais vērtējums](../apartment-trail-2026-12-30/README.md)

Video redzams viens un tas pats 7,95 m skrējiens divos skatos. Blender atveidoja spēles oranžā kaķa pozas. No 60 simulācijas soļiem sekundē ierakstīts katrs otrais. Pēc bremzēšanas izmaiņām vēlreiz iegūtās pozas sakrita ar visiem 120 ieraksta kadriem. [Maršruta dati](render.log) rāda arī precīzu finišu. Šis klips ļauj vērtēt kustību, taču telefona kadru biežums jāmēra uz ierīces.

## Ko mainīja kustībā

- **Sprints.** Kaķis izstiepj kaklu uz priekšu, tur galvu zemāk un ilgāk balstās uz ķepām. 7 m taisnē tas sasniedza 3,50 m/s. Pilnā ātrumā visas četras ķepas bija gaisā 33,9–34,8 % kadru. Iepriekš šis rādītājs bija 40–44 %. Vienas ķepas aprēķinātais atbalsta laiks palielinājās no 76 līdz 89 ms. [Taisnes tests](straight.log)
- **Pagrieziens.** Abos virzienos pie 30, 60 un 120 kadriem sekundē ātrums līkuma vidū bija 2,69–2,72 m/s. Tuvākais kadrs bija 2,9–4,4 cm no zīmētā viduspunkta. Gurni pagriezās uz āru par aptuveni 12°, ārējā pakaļķepa paslīdēja 4,6–6,4 cm. Slīdējums mazinās, kad ķepa atgūst saķeri. Uz taisnes slīdējuma efekts neieslēdzas. [Abu virzienu testi](gaits.log)
- **Bremzēšana.** Pie 24 kadriem sekundē vienā kadrā zem tuvākās ķepas bija 8,71 mm sprauga. Ja pēdējā atbalsta ķepa jāpaceļ, bet nākamā jau atrodas virs piezemēšanās vietas, kaķis var pārnest svaru līdz 10 ms agrāk. Atkārtotā pārbaudē lielākā sprauga 21 bremzēšanas kadrā bija 0,40 mm.

## Pārbaudes lielajā dzīvoklī

- [Sarežģītās trases](challenges.log) ietver 46 izpildītus maršrutus, četras atsevišķas zīmēšanas pārbaudes un 432 atgriešanās caur durvīm. Pārbaudīti arī maršruti ar virtuves salu, diviem dīvāniem un grāmatu plauktu.
- Pie bērnistabas durvīm 61 m trasē suns sāka kustību desmit dažādos laikos. Kaķis visus maršrutus pabeidza 40,3–43,4 sekundēs. Satiksmes dēļ tas katrā mēģinājumā stāvēja ne vairāk par 0,36 s. Suns pabeidz atkāpšanos pirms atgriešanās pie iepriekšējā mērķa.
- Pie vannasistabas durvīm pārbaudītas sešas suņa ierašanās reizes un divas situācijas ar cilvēkiem. Sunim sākot kustību pēc 6,1 s, kaķis gaidīja 1,16 s agrāko 4,50 s vietā. Pie 7,2 s suns atrada šaurāku izeju, un kaķis pabeidza trasi 20,6 s. Naktī pie izlietnes kaķis vēl gaidīja 2,84 s.
- [Satiksmes pārbaudē](traffic.log) 83,8 m maršruts šķērsoja sešas istabas. Kaķis sasniedza visus septiņus mērķus 62,71 sekundē ar vienu apvedceļu un bez pilnīgas apstāšanās satiksmes dēļ. Mazākais attālums starp tēlu atskaites punktiem bija 0,73 m. Atsevišķi pārbaudīti 40 bloķēti atspērieni un 28 aizņemtas piezemēšanās vietas.
- [Mēbeļu pārbaudēs](furniture.log) 432 vilcieni sasniedza izraudzīto mēbeli. Septiņos gadījumos aiz mēbeles nebija brīvas izejas, un maršruta beigas tika saīsinātas.
- Aizņemtā dīvāna testā kaķis izvēlējās brīvo galu, uzlēca uz atzveltnes un turpināja ceļu uz plauktu. Satiksmes dēļ tas stāvēja 0,03 s. [Kustības pārbaudes](motion.log) aptver arī pagriezienus, pārtraukumus un ķepu kontaktus visiem trim kaķa krāsojumiem.

## Veiktspēja

[Pārbaudīti visi 42 istabu pāri](routes.log). Kamēr lietotājs velk līniju, 95 % aprēķinu aizņēma līdz 2,43 ms. Pēc atlaišanas mediāna bija 1,97 ms, 95. procentile 13,48 ms un ilgākais aprēķins 45,97 ms. [Mainītu izkārtojumu testā](layouts.log) apvedceļa meklēšanas 95. procentile bija 28,89 ms. Paralēli citiem testiem tā sasniedza 56,59 ms. Mērījumi veikti Node vidē. Retas aizķeršanās ir iespējamas.

[Testu izpildes rezultāti](tests.log) rāda katras komandas izejas kodu. Nulle nozīmē sekmīgu izpildi. Testi nenosaka animācijas vizuālo vērtējumu.

## Avoti un robežas

[Maibridža fotosērijā](https://commons.wikimedia.org/wiki/File:A_cat_running._Photogravure_after_Eadweard_Muybridge,_1887._Wellcome_V0048771.jpg) redzama ķermeņa izstiepšanās, muguras izliekums un uz priekšu izvirzīta galva. [Wisleder un kolēģi](https://pubmed.ncbi.nlm.nih.gov/2340881/) filmēja trīs kaķus ātrumā no 0,35 līdz 3,5 m/s. [Smith un kolēģi](https://pubmed.ncbi.nlm.nih.gov/8359248/) salīdzināja rikšus un galopu vienā ātrumā. Ātrums vien neļauj spriest, vai ķepu kustība izskatās pēc galopa.

[English pētījumā](https://pubmed.ncbi.nlm.nih.gov/642016/) astoņiem kaķiem lāpstiņa vēzienā pārvietojās uz priekšu attiecībā pret krūškurvi, atbalsta laikā uz aizmuguri. Spēles modelī abu lāpstiņu vidējā pozīcija, sniedzoties uz priekšu, bija par 25,4–35,8 mm tālāk uz priekšu nekā atbalsta laikā. Attālumi, slīdējuma leņķis un ātruma ierobežojumi ir šā modeļa iestatījumi un mērījumi.

Atsevišķā autonomās sadzīves testā `node scripts/check-household.mjs --layouts --pets` Mija pietuvina slotu sunim vairāk, nekā pieļauj pārbaude. Tā pati kļūda atkārtojās [pirms izmaiņām](household-before.log) un [šīs pārbaudes laikā](household.log). Šis gadījums paliek neatrisināts.

Video un žurnālus glabā vietējā darbvietā. Projekta Git iestatījumi tos ignorē.
