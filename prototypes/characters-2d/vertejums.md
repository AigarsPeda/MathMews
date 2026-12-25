# 2D animāciju vērtējums

[Aleksa un Mijas reakciju un ielādes vērtējums](cafe/README.md) aptver spēles pašreizējos tēlus. Zemāk saglabāti agrāko versiju vērtējumi.

Katrai ainai visos septiņos kritērijos jāsaņem vismaz 96 no 100 punktiem pirms noapaļošanas. Vidējais vērtējums apkopo rezultātu. Ja kaut viens kritērijs nesasniedz 96, aina vēl jālabo.

Šis ir vizuāls pašvērtējums pēc [projekta vadlīnijām](../../.agents/skills/brainpet-2d-animation/SKILL.md). Bultiņa rāda, kā atzīme mainījās pēc labojuma. Laiks skaitīts no katras ainas sākuma. Vērtējums par redzamību aptver sejas, ķepas, rokas un to saskari ar priekšmetiem kadrā. Ritmā vērtēju ieskrējienu, palēninājumu, pauzes un reakcijas laiku. Kadru skaits vai ilgums pats par sevi nenosaka atzīmi.

[Sešu laboto ainu ieraksts](ikdiena/sesas-ainas-lietotne-lv.mp4) · [Atskaņošanas un teksta laika vērtējumi pirms un pēc labojumiem](parbaude-lietotne.md)

[Android pārbaude visām 52 ainām](parbaude-android.md) · [Ieraksts ar 52 nodaļām](ikdiena/parbaude-android-lv.mp4)

## Aleksa un Mijas atjaunotās ainas

Vērtēju jaunā eksporta kadrus un nekustīgos attēlus. Šajā tabulā ir mans vizuālais vērtējums par animācijām. Piecu AI vērtētāju padome atsevišķi vērtēja abu seju modeļus. Kadri skaitīti no 1 katras ainas sākumā. Ielādes ievadam ir 30 kadri sekundē un turpinājumam 15. Rezultātu ainās atsevišķu kadru ilgums atšķiras.

iPhone 17 simulatorā latviešu valodā pārbaudīju spēles ielādes skatu, izvēlni un visas 31 rezultātu animācijas ar Aleksu vai Miju. Testa skatā palaidu spēles komponentus ar testa datiem. Katrai ainai XCTest sagaidīja pogu “Atskaņot vēlreiz”, nospieda to un pārbaudīja, vai poga pazūd un pēc atkārtojuma atgriežas. Visas 31 pārbaudes izdevās. Šī pārbaude attiecas uz atskaņotāju. Puzles atrisināšanu, līmeņa pabeigšanu un pāreju starp ainām pārbauda atsevišķi automatizētie testi.

Visiem eksportiem pārbaudīti izmēri, caurspīdīgums, kadru skaits, atskaņošanas ilgumi un atkārtošanās režīms. Visiem rezultātu klipiem saglabāts sākotnējais katra kadra ilgums. Tādējādi replikas sākas tajos pašos animācijas kadros. Atsevišķi teksta parādīšanās laiku telefonā šajā pārbaudē nemērīju. Spēlē ir vēl 21 aina ar dzīvniekiem un rekvizītiem. To faili nav mainīti. Iepriekšējo Android pārbaudi šajā reizē neatkārtoju.

| Aina | Stils | Sižets | Kustība | Emocijas | Mijiedarbība | Redzamība | Ritms | Vidēji | Pārbaudītā darbība |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| [Paslēpes](../../components/branding/media/paslepes.webp) | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 | Kaķa ausis parādās ievadā. Pēc kārtas pievienojas Alekss un Mija, tad Maple. 136. kadrā salasāmas visas četras sejas. |
| [Elpa](../../components/branding/media/paslepes-idle.webp) | 98 | 97 | 97 | 98 | 96 | 98 | 97 | 97,3 | 1. kadrs turpina ievada 144. kadru. Gaidot katrs mirkšķina citā laikā. Mijas zirgaste paliek aiz pleca. |
| [Alekss un Mija](../../components/puzzle/result-scenes/media/alekss-mija.webp) | 98 | 98 | 98 | 98 | 99 | 99 | 98 | 98,3 | Ap 45. kadru abi saskatās. Pēc īsas pauzes Mija atsāk skatīties uz spēlētāju. Nekustīgais attēls pārcelts uz 45. kadru. |
| [Mija un Maple](../../components/puzzle/result-scenes/media/mija-maple.webp) | 98 | 96 | 97 | 98 | 97 | 98 | 97 | 97,3 | Ap 48. kadru Mija liec galvu pret Maple. Zods neskārās apkaklei, stāvus viņa atgriežas līdz 95. kadram. |
| [Alekss un kaķis](../../components/puzzle/result-scenes/media/alekss-kakis.webp) | 98 | 97 | 97 | 98 | 97 | 97 | 97 | 97,3 | Ap 48. kadru kaķis aizver acis un pieglaužas. Ausis un matu līnija saglabā savu kontūru. |
| [Alekss un Maple](../../components/puzzle/result-scenes/media/alekss-maple.webp) | 98 | 97 | 97 | 98 | 97 | 98 | 97 | 97,4 | Ap 75. kadru abi noliec galvu. Starp sejām paliek neliela atstarpe. |
| [Mija un kaķis](../../components/puzzle/result-scenes/media/mija-kakis.webp) | 98 | 97 | 97 | 98 | 97 | 97 | 97 | 97,3 | Ap 53. kadru Mija un kaķis saskatās virs galda. Aiz galda apzināti redzama tikai ķermeņa augšdaļa. |
| [Dod pieci!](../../components/puzzle/result-scenes/media/dod-pieci.webp) | 98 | 99 | 97 | 98 | 98 | 98 | 98 | 98,0 | Plaukstas saskaras 43. kadra tuvumā. Pēc sitiena rokas atdalās, pēdas paliek uz zemes. |
| [Mājiens](../../components/puzzle/result-scenes/media/majiens.webp) | 97 | 97 | 97 | 98 | 97 | 98 | 97 | 97,3 | Ap 28. kadru Mija paskatās uz Maple un ap 55. kadru pamāj. Plauksta neaizsedz acis. |
| [Dod ķepu!](../../components/puzzle/result-scenes/media/kepa.webp) | 97 | 98 | 97 | 98 | 98 | 97 | 97 | 97,4 | Ap 60. kadru Maple uzliek ķepu uz Aleksa plaukstas. Noliecoties viņš skatās uz ķepu. |
| [Vēl vienu glāstu](../../components/puzzle/result-scenes/media/glasts.webp) | 98 | 98 | 97 | 98 | 98 | 97 | 97 | 97,6 | Ap 30. kadru Mija noglāsta kaķa galvu. Ap 89. kadru kaķis pats sniedzas pēc nākamā glāsta. |
| [Kopbilde](../../components/puzzle/result-scenes/media/kopbilde.webp) | 98 | 98 | 97 | 98 | 98 | 97 | 97 | 97,6 | Ap 60. kadru kaķis ienāk abu tēlu vidū un aizsedz plecus. 107. kadrā visas sejas ir redzamas. |
| [Brokastis](../../components/puzzle/result-scenes/media/brokastis.webp) | 98 | 98 | 96 | 97 | 97 | 98 | 98 | 97,4 | 40. kadra tuvumā Alekss seko maizes šķēlei ar skatienu. Pēc kritiena abi skatās uz bļodu. |
| [Pastaiga?](../../components/puzzle/result-scenes/media/pavada.webp) | 97 | 98 | 97 | 98 | 97 | 98 | 97 | 97,4 | Ap 33. kadru Maple pazūd aiz apakšmalas un ap 65. kadru atgriežas ar pavadu. Mija seko ar skatienu. |
| [Vēl piecas minūtes](../../components/puzzle/result-scenes/media/modinatajs.webp) | 98 | 98 | 97 | 98 | 97 | 98 | 98 | 97,7 | Ap 63. kadru Alekss skatās uz kaķi. Līdz 94. kadram kaķis atkal guļ. Pulksteņa cipari paliek redzami. |
| [Mačbumba](../../components/puzzle/result-scenes/media/teniss.webp) | 98 | 99 | 97 | 98 | 98 | 96 | 97 | 97,6 | Ap 70. kadru bumba sasniedz Maple purnu. Abi cilvēki tai seko ar galvu. Raketes un bumba neaizsedz cilvēku sejas. |
| [Vēja brāzma](../../components/puzzle/result-scenes/media/cepure.webp) | 98 | 98 | 97 | 98 | 98 | 97 | 98 | 97,7 | 1. kadrā cepure ir rekvizīts. Kad ventilators to nopūš, atsedzas Aleksa frizūra. Ap 68. kadru cepure nolaižas uz Maple acīm. |
| [Piena ūsas](../../components/puzzle/result-scenes/media/usas.webp) | 98 | 98 | 97 | 98 | 97 | 97 | 97 | 97,4 | Ap 81. kadru krūze uz īsu brīdi aizsedz muti. 97. un 108. kadrā putas seko lūpai. Iepriekš tās pacēlās līdz acīm, redzamību vērtēju ar 81. |
| [Miegainais treneris](../../components/puzzle/result-scenes/media/treneris.webp) | 97 | 99 | 96 | 97 | 97 | 97 | 97 | 97,1 | Ap 58. kadru Alekss ritmiski turpina skrējienu, kamēr kaķim aizkrīt acis. Pagriežoties rokas paliek zem sejas. |
| [Lēciens ar ausīm](../../components/puzzle/result-scenes/media/aukla.webp) | 98 | 97 | 96 | 97 | 96 | 97 | 96 | 96,7 | 55. kadrā redzama auklas aizmugurējā daļa. 74. kadra lēcienā zirgaste un aukla atdalās, Mijas skatiens paliek redzams. |
| [Pastaiga uz riteņiem](../../components/puzzle/result-scenes/media/taksometrs.webp) | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 | Ap 59. kadru Mija atskatās uz pasažieriem un turpina vilkt ratiņus. Skatiens atgriežas kustības virzienā. |
| [Klusā stunda](../../components/puzzle/result-scenes/media/snauda.webp) | 98 | 98 | 97 | 99 | 97 | 97 | 98 | 97,7 | Ap 62. kadru abi jau snauž, galvas sasvērtas viena pret otru. Zodi paliek virs apkaklēm un abi silueti ir nošķirami. |
| [Kā divas ūdens lāses](../../components/puzzle/result-scenes/media/dvini.webp) | 99 | 99 | 97 | 98 | 98 | 98 | 98 | 98,1 | 27. kadrā virs avīzes parādās matu gali. 53. un 78. kadrā abi ar līdzīgajām frizūrām pamīšus noliec galvu. Pirms labojuma brilles bija tikai Maple, tāpēc salīdzinājums ar spoguli īsti nederēja. |
| [Lieks pirkums](../../components/puzzle/result-scenes/media/soma.webp) | 98 | 98 | 96 | 97 | 97 | 97 | 97 | 97,1 | Ap 57. kadru Mija skatās uz kaķi, kas izslējies no somas. Nākamajā kustībā somas izšūpojas un kaķis mazliet iegrimst. |
| [Piespēle sev](../../components/puzzle/result-scenes/media/futbols.webp) | 98 | 99 | 97 | 98 | 97 | 97 | 98 | 97,7 | 58. kadrā bumba ir augstu gaisā. Pēc pieskāriena 70. kadrā tā nostājas uz matiem. 87. kadrā vairs nav redzama agrākā sprauga. |
| [Kur ir augša?](../../components/puzzle/result-scenes/media/glezna.webp) | 98 | 99 | 98 | 99 | 98 | 99 | 97 | 98,3 | Ap 26. kadru Mija skatās uz apgriezto gleznu un sasver galvu. Kad glezna nostājas taisni, viņa pagriežas un pasmaida. |
| [Ar ieskrējienu](../../components/puzzle/result-scenes/media/vilciens.webp) | 98 | 98 | 97 | 98 | 97 | 98 | 98 | 97,7 | Ap 29. kadru lokomotīve pirmajā piegājienā netiek pāri kalnam. Otrajā mēģinājumā ap 85. kadru Aleksa skatiens seko tai lejup. |
| [Vēl vienu lappusi](../../components/puzzle/result-scenes/media/gramata.webp) | 98 | 98 | 97 | 99 | 98 | 98 | 97 | 97,9 | Ap 57. kadru Mija nolaiž grāmatu un pievēršas kaķim. 83. kadrā zods skaidri redzams virs grāmatas, kaķis jau snauž. |
| [Lācis krūzē](../../components/puzzle/result-scenes/media/kakao.webp) | 98 | 98 | 98 | 99 | 97 | 99 | 98 | 98,1 | Ap 27. kadru Alekss ieskatās krūzē. Kad 54. kadrā iznirst lācis, skatieni satiekas. Beigās abi pagriežas uz priekšu. |
| [Margrietiņas](../../components/puzzle/result-scenes/media/margrietinas.webp) | 98 | 99 | 97 | 98 | 97 | 98 | 97 | 97,7 | No 60. līdz 90. kadram Mija paceļ zodu, sekojot garākajam ziedam. Auskari paliek zem ausīm, smaids turpinās pēc acu atvēršanas. |
| [Divi cipari](../../components/puzzle/result-scenes/media/cipari.webp) | 98 | 99 | 97 | 98 | 99 | 98 | 98 | 98,1 | 57. kadrā deviņnieku nomainījusi nulle. 85. kadrā jau ir desmit, un abi saskatās virs cipariem. |
| [Ķirsis uz tortes](../../components/puzzle/result-scenes/media/torte.webp) | 98 | 99 | 98 | 98 | 98 | 97 | 97 | 97,9 | Ap 34. kadru ķirsis uzlec starp abām sejām, līdz 67. kadram nonāk Maple uz galvas. Abi pagriežas ķirša virzienā. |
| [Simt dienu izrāde](../../components/puzzle/result-scenes/media/simts.webp) | 97 | 99 | 97 | 98 | 98 | 97 | 97 | 97,6 | 1. kadrā skatuvi aizsedz aizkars. 83. kadrā abi dzīvnieki parādās nullēs. Nekustīgo attēlu no 151. kadra ar Aleksa mirkšķi pārcēlu uz 160. kadru. Gaismā uz sejām paliek smalks grauds. |

## Iepriekšējo versiju pārbaudes

Turpmākās sadaļas dokumentē agrākos salīdzinājumus un ierakstus. Tajos redzams arī tālaika tēlu izskats. Saites uz spēles WebP failiem vienmēr atver aktuālo versiju.

## Ielādes ekrāns

Šīs abas ainas seko spēles ielādei. Ievadu rāda vienu reizi, un lēnākas ielādes laikā turpina tikai grupas kustību. Dialoga un atkārtošanas pogas nav. Kad spēle gatava, tai var piekļūt jebkurā kadrā.

| Aina | Stils | Sižets | Kustība | Emocijas | Mijiedarbība | Redzamība | Ritms | Vidēji |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Paslēpes](../../components/branding/media/paslepes.webp) | 98 | 98 | 96 | 98 | 97 | 97 | 97 | 97,3 |
| [Elpa](../../components/branding/media/paslepes-idle.webp) | 98 | 97 | 97 | 97 | 96 | 98 | 97 | 97,1 |

**Paslēpes** ilgst 4,8 sekundes. Pirmais kadrs ir pilnīgi caurspīdīgs. 2.–5. kadrā parādās ausis. 8. kadrā var redzēt acis. Kaķis paātrina kustību, 13. kadrā paceļas līdz augstākajam punktam un 14.–18. kadrā pamirkšķina un mazliet nosēžas. Skatiens pa kreisi un pēc tam pa labi ievada Aleksa un Mijas parādīšanos. 31. un 61. kadrā ūsas nesaplūst ar brillēm un auskariem. 84.–95. kadrā kaķis pieliecas, un Maple paceļ galvu starp tā ausīm. 113.–123. kadrā kaķis apmierināti aizver acis. Liektā mala aizsedz ķermeņa lejasdaļu, kaķis aizsedz Maple krūtis. Salīdzinājumā ar “Kopbildi” draugi seko cits citam ar garākām pauzēm.

**Elpa** ilgst sešas sekundes. Kadru numuri attiecas uz 15 kadru sekundē eksportu. 1. kadrs turpina ievada 144. kadru. Ap 12. kadru kaķis ieklausās, Mija nedaudz noliecas un 18. kadrā Maple mirkšķina acis. 33.–40. kadrā kaķis pamirkšķina un Alekss pamāj. Ap 57. kadru pakustas kaķa auss, 75.–77. kadrā seko lēnāks mirkšķis. Pie 90. un 1. kadra savienojuma galvas paliek vienā augstumā un elpošana turpinās. Ievada uznācieni beidzas, skatieni un nelielie galvas pagriezieni atšķiras gan no tiem, gan no abu cilvēku kopīgā žesta ainā “Alekss un Mija”. Nav paredzēta fiziska saskare. Saglabājas tāds pats kadrējums un seju redzamība kā ievada beigās.

**iPhone 15 simulators, angļu valoda.** Izstrādes versijas ierakstā laiku skaitu no ielādes fragmenta sākuma. Redzams piparmētru krāsas fons un tukša josla. Ap 0,35 s parādās ausis un virsraksts, ap 0,55 s acis, ap 0,95 s kaķis pamirkšķina. Aiz tā vispirms parādās Alekss, tad Mija un Maple. Ap 7,1 s spēle atveras ar trim aizpildītām izvēles kartītēm. Iepriekšējā pārbaudē ar saglabātu spēli pēc ielādes uzreiz bija redzama istaba. Ievada plūdumu vērtēju ar 96, gaidīšanas ciklu ar 97 un pāreju ar 98 no 100. Abās platformās ievads atsākas tikai nākamajā palaišanas reizē. Dialoga un atkārtošanas pogas laiks te nav jāvērtē.

**Android, pirmā palaišana angļu valodā.** Pixel 9 emulatorā ar programmatūras grafiku pārbaudīju lietotnes laidiena versiju. Laiks skaitīts no sistēmas ieraksta sākuma. Iepriekš 12,61 s brīdī pazuda kopbilde un 25,61 s brīdī kaķu izvēle vēl bija tukša. Tagad 2,85 s brīdī redzama kaķa seja, ap 8,8 s uz tā paša zīmēšanas laukuma sākas gaidīšanas cikls. Pārbaudot 730 kadrus, no kaķa parādīšanās līdz izvēlei neatradu tukšu kadru. Tieši 29,81 s brīdī jau pirmajā izvēles kadrā redzamas visas trīs kažoka krāsas. Tēli turpina elpot arī tad, kad josla vairs nekustas. Ap 24,4 s emulatora ierakstā redzama īsa aizture. Ievada plūdumu vērtēju ar 96, gaidīšanas ciklu ar 96 un pāreju ar 98 no 100. Fiziskā ierīcē ātrums vēl nav mērīts.

## Lietotnes 52 ainas

| Aina | Stils | Sižets | Kustība | Emocijas | Mijiedarbība | Redzamība | Ritms | Vidēji |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Kaķa lēciens](../../components/puzzle/result-scenes/media/kakis.webp) | 97 | 97 | 97 | 96 | 98 | 98 | 97 | 97,1 |
| [Mija un kaķis](../../components/puzzle/result-scenes/media/mija-kakis.webp) | 93 → 97 | 95 → 97 | 97 | 97 | 95 → 96 | 97 | 97 | 96,9 |
| [Mija un Maple](../../components/puzzle/result-scenes/media/mija-maple.webp) | 97 | 96 | 97 | 98 | 97 | 98 | 97 | 97,1 |
| [Alekss un Mija](../../components/puzzle/result-scenes/media/alekss-mija.webp) | 98 | 98 | 98 | 97 | 99 | 99 | 98 | 98,1 |
| [Maple](../../components/puzzle/result-scenes/media/maple.webp) | 97 | 97 | 96 | 97 | 96 | 98 | 96 | 96,7 |
| [Alekss un kaķis](../../components/puzzle/result-scenes/media/alekss-kakis.webp) | 94 → 97 | 97 | 95 → 97 | 98 | 92 → 97 | 96 | 97 | 97,0 |
| [Alekss un Maple](../../components/puzzle/result-scenes/media/alekss-maple.webp) | 97 | 94 → 97 | 97 | 97 | 98 | 98 | 98 | 97,4 |
| [Kurš ķers?](../../components/puzzle/result-scenes/media/bumba.webp) | 95 → 97 | 98 | 94 → 97 | 95 → 97 | 94 → 98 | 97 | 98 | 97,4 |
| [Dod pieci!](../../components/puzzle/result-scenes/media/dod-pieci.webp) | 96 | 98 | 94 → 97 | 96 | 95 → 98 | 98 | 97 | 97,1 |
| [Mājiens](../../components/puzzle/result-scenes/media/majiens.webp) | 95 → 96 | 95 → 97 | 91 → 97 | 97 | 95 → 97 | 98 | 97 | 97,0 |
| [Dod ķepu!](../../components/puzzle/result-scenes/media/kepa.webp) | 96 | 98 | 97 | 96 | 97 | 97 | 97 | 96,9 |
| [Kaķis un vāze](../../components/puzzle/result-scenes/media/vaze.webp) | 97 | 99 | 96 | 98 | 97 | 98 | 98 | 97,6 |
| [Vēl vienu glāstu](../../components/puzzle/result-scenes/media/glasts.webp) | 97 | 97 | 96 | 97 | 97 | 97 | 98 | 97,0 |
| [Kas tur ir?](../../components/puzzle/result-scenes/media/kaste.webp) | 98 | 98 | 97 | 98 | 96 | 98 | 98 | 97,6 |
| [Kopbilde](../../components/puzzle/result-scenes/media/kopbilde.webp) | 98 | 99 | 97 | 98 | 98 | 92 → 97 | 98 | 97,9 |
| [Brokastis](../../components/puzzle/result-scenes/media/brokastis.webp) | 97 | 98 | 96 | 98 | 97 | 98 | 98 | 97,4 |
| [Pastaiga?](../../components/puzzle/result-scenes/media/pavada.webp) | 97 | 98 | 96 | 98 | 97 | 97 | 97 | 97,1 |
| [Vēl piecas minūtes](../../components/puzzle/result-scenes/media/modinatajs.webp) | 98 | 99 | 97 | 97 | 98 | 97 | 97 | 97,6 |
| [Kaķis pie stūres](../../components/puzzle/result-scenes/media/robots.webp) | 97 | 98 | 97 | 98 | 97 | 98 | 96 | 97,3 |
| [Mačbumba](../../components/puzzle/result-scenes/media/teniss.webp) | 97 | 99 | 97 | 98 | 98 | 96 | 97 | 97,4 |
| [Vēja brāzma](../../components/puzzle/result-scenes/media/cepure.webp) | 98 | 98 | 97 | 98 | 98 | 96 | 98 | 97,6 |
| [Piena ūsas](../../components/puzzle/result-scenes/media/usas.webp) | 98 | 99 | 96 | 98 | 97 | 97 | 97 | 97,4 |
| [Lieks pirkums](../../components/puzzle/result-scenes/media/soma.webp) | 98 | 98 | 96 | 97 | 96 | 76 → 98 | 97 | 97,1 |
| [Piespēle sev](../../components/puzzle/result-scenes/media/futbols.webp) | 97 | 98 | 96 | 97 | 96 | 98 | 97 | 97,0 |
| [Kā divas ūdens lāses](../../components/puzzle/result-scenes/media/dvini.webp) | 98 | 99 | 97 | 98 | 97 | 98 | 98 | 97,9 |
| [Kutina!](../../components/puzzle/result-scenes/media/marite.webp) | 98 | 97 | 97 | 98 | 97 | 90 → 98 | 98 | 97,6 |
| [Peļu medības](../../components/puzzle/result-scenes/media/pele.webp) | 97 | 97 | 96 | 98 | 96 | 98 | 98 | 97,1 |
| [Cepums gaisā](../../components/puzzle/result-scenes/media/cepums.webp) | 98 | 98 | 97 | 97 | 97 | 86 → 97 | 97 | 97,3 |
| [Šedevrs](../../components/puzzle/result-scenes/media/portrets.webp) | 98 | 99 | 96 | 97 | 97 | 97 | 97 | 97,3 |
| [Pastaiga uz riteņiem](../../components/puzzle/result-scenes/media/taksometrs.webp) | 98 | 98 | 96 | 97 | 97 | 97 | 96 | 97,0 |
| [Klusā stunda](../../components/puzzle/result-scenes/media/snauda.webp) | 98 | 98 | 97 | 98 | 98 | 97 | 98 | 97,7 |
| [Miegainais treneris](../../components/puzzle/result-scenes/media/treneris.webp) | 97 | 99 | 96 | 97 | 97 | 97 | 96 | 97,0 |
| [Lēciens ar ausīm](../../components/puzzle/result-scenes/media/aukla.webp) | 97 | 97 | 96 | 97 | 96 | 89 → 96 | 96 | 96,4 |
| [Kurš uzvarēja?](../../components/puzzle/result-scenes/media/kauss.webp) | 98 | 99 | 97 | 98 | 97 | 97 | 98 | 97,7 |
| [Tieši grozā](../../components/puzzle/result-scenes/media/grozs.webp) | 97 | 98 | 97 | 98 | 97 | 97 | 97 | 97,3 |
| [Šķībais tornis](../../components/puzzle/result-scenes/media/tornis.webp) | 98 | 98 | 97 | 98 | 97 | 98 | 97 | 97,6 |
| [Pēdējais ķeglis](../../components/puzzle/result-scenes/media/keglis.webp) | 97 | 98 | 96 | 98 | 97 | 99 | 98 | 97,6 |
| [Kur ir augša?](../../components/puzzle/result-scenes/media/glezna.webp) | 98 | 98 | 97 | 97 | 97 | 98 | 97 | 97,4 |
| [Ar ieskrējienu](../../components/puzzle/result-scenes/media/vilciens.webp) | 98 | 99 | 97 | 97 | 97 | 98 | 98 | 97,7 |
| [Vēl vienu šūpienu](../../components/puzzle/result-scenes/media/supoles.webp) | 98 | 97 | 97 | 98 | 97 | 97 | 97 | 97,3 |
| [Lipīgās žāvas](../../components/puzzle/result-scenes/media/draugs.webp) | 98 | 98 | 97 | 98 | 96 | 98 | 97 | 97,4 |
| [Vēl vienu lappusi](../../components/puzzle/result-scenes/media/gramata.webp) | 98 | 98 | 96 | 97 | 98 | 97 | 97 | 97,3 |
| [Lācis krūzē](../../components/puzzle/result-scenes/media/kakao.webp) | 98 | 98 | 97 | 97 | 96 | 98 | 98 | 97,4 |
| [Trīs kamoli](../../components/puzzle/result-scenes/media/kamoli.webp) | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 |
| [Piektā pankūka](../../components/puzzle/result-scenes/media/pankukas.webp) | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 |
| [Margrietiņas](../../components/puzzle/result-scenes/media/margrietinas.webp) | 98 | 97 | 97 | 98 | 97 | 98 | 98 | 97,6 |
| [Divi cipari](../../components/puzzle/result-scenes/media/cipari.webp) | 98 | 99 | 97 | 98 | 98 | 98 | 97 | 97,9 |
| [Līdzsvars](../../components/puzzle/result-scenes/media/lidzsvars.webp) | 98 | 97 | 97 | 98 | 98 | 98 | 97 | 97,6 |
| [Pirmais lidojums](../../components/puzzle/result-scenes/media/lidojums.webp) | 97 | 98 | 96 | 97 | 97 | 97 | 97 | 97,0 |
| [Ķirsis uz tortes](../../components/puzzle/result-scenes/media/torte.webp) | 98 | 99 | 97 | 98 | 98 | 94 → 97 | 98 | 97,9 |
| [Ātrākais gliemezis](../../components/puzzle/result-scenes/media/sacikstes.webp) | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 |
| [Simt dienu izrāde](../../components/puzzle/result-scenes/media/simts.webp) | 98 | 99 | 97 | 98 | 99 | 97 | 98 | 98,0 |

## Divi atjaunoti prototipi ārpus lietotnes

| Aina | Stils | Sižets | Kustība | Emocijas | Mijiedarbība | Redzamība | Ritms | Vidēji |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Plecu pie pleca](kopa/izdodas.mp4) | 90 → 97 | 95 → 97 | 92 → 97 | 91 → 98 | 93 → 97 | 97 | 98 | 97,3 |
| [Finišs uz soliņa](kopa/finiss.mp4) | 92 → 97 | 94 → 97 | 90 → 96 | 93 → 97 | 91 → 97 | 97 | 96 | 96,7 |

Abiem prototipiem salīdzinājuma pamatā ir [pirmā pieglaušanās](reakcijas/izdodas.mp4) un [pirmais kopīgais tosts](reakcijas/finiss.mp4). Agrākās viena sižeta versijas saglabātas kā darba vēsture.

## Brīži, kas ietekmēja vērtējumu

| Aina | Laiks | Novērojums |
| --- | --- | --- |
| Kaķa lēciens | 0,96 s | Priekšķepas piezemējas vienu kadru pirms pakaļķepām. Pēc piezemēšanās kaķis atgūst līdzsvaru un piemiedz acis. |
| Mija un kaķis | 0,73 s | Mija pamana kaķi un uzdod jautājumu. Pie kadra malas vairs neparādās atrauts astes gals. |
| Mija un Maple | 1,92 s | Maple sagaida Mijas mājienu, paceļ ausis un atver muti. Prieks ir nolasāms arī bez teksta. |
| Alekss un Mija | 1,30 s | Mija pagriežas pirmā. Alekss paspēj sastapt viņas skatienu, pirms parādās atbilde. |
| Maple | 1,23 s | Pēc skatiena lejup Maple nedaudz sasver galvu un ieklausās. Skatiens atgriežas pie spēlētāja. |
| Alekss un kaķis | 1,56 s | Kaķis aizver acis un pieglaužas. Alekss pagriež galvu tā, ka cepures nags paliek pie kažoka virsmas. |
| Alekss un Maple | 1,46 s | Jautājums par atdarināšanu parādās, kad Maple sāk sasvērt galvu. Alekss atkārto kustību pēc nelielas pauzes. |
| Kurš ķers? | 0,55 s | Pirmā atsitiena brīdis. Sākumā kadrs ilgst 48 ms, tieši pirms trieciena 21 ms, nākamā loka virsotnē 40 ms. Bumba lido gar ūsām, abas acis paliek redzamas. Nākamie loki ir zemāki un īsāki. |
| Dod pieci! | 1,33 s | Rokas uzņem ātrumu līdz 40. kadram. Plaukstas satiekas 42. kadrā un brīdi turas kopā. Pēc tam elkoņi nolaižas un pirksti atslābst. |
| Mājiens | 1,93 s | Mija pamāj pirmā. Maple pārnes svaru un atbild ar divām kustībām, saliecot elkoni un ķepu. |
| Dod ķepu! | 2,83 s | Maple paceļ ķepu no plaukstas un liektā trajektorijā atgriež to uz galda. Plecs vēl nedaudz noslīd. |
| Kaķis un vāze | 1,89 s | Pēc astes pieskāriena vāze apgāžas. Zieds vēl šūpojas, kad kaķis mēģina izlikties nevainīgs. |
| Vēl vienu glāstu | 0,72 s un 2,73 s | Roka pirms pirmā glāsta piebremzē. Otrajā reizē kaķis pats sniedzas pretī un atbalsta vaigu pret pirkstiem. Acis aizveras pie pieskāriena. |
| Kas tur ir? | 0,38 s un 1,92 s | Vispirms sakustas kastes atloki. Maple sasver galvu. Kaķis paskatās uz Maple un atbild “Neviens.” Pirmajā versijā asti un ausis varēja redzēt jau sākumā. Tagad pirmās parādās ausis. Atloku kustība ir nedaudz pārspīlēta, lai žests būtu redzams telefonā. |
| Kopbilde | 2,52 s | Pēc pirmā skatiena kaķis strauji pietuvojas objektīvam. Alekss un Mija pašķiras agrāk, un kaķa ausis atstāj brilles redzamas arī tuvplānā. |
| Brokastis | 1,85 s un 2,13 s | Grauzdiņš piezemējas bļodā, viegli atlec un paliek ieslīpi. Maple vispirms skatās uz grauzdiņu, tad pagriežas pret Aleksu. Pēc bļodas pārbīdīšanas abas acis ir redzamas. Lidojuma tālums ir apzināts pārspīlējums. |
| Pastaiga? | 2,65 s | Maple atgriežas ar pavadu zobos. Kad Mija pabeidz teikumu, Maple nolaiž ausis un paskatās uz spēlētāju. Pavadas aizdare vēl brīdi šūpojas. Ātrais uznāciens ir ainas stilizētākā kustība. |
| Vēl piecas minūtes | 1,48 s un 2,29 s | Pēc pogas gājiena labojuma kaķa zods nospiež pogu tieši tad, kad cipari nomainās uz 07:05 un 07:10. Otrais spiediens atklāj joku jau pirms atbildes. Alekss un kaķis saskatās. |
| Kaķis pie stūres | 1,69 s un 2,76 s | Robots piestumj čību pie Maple ķepām un atkāpjas. Pēc ēnu un pagrieziena labojuma kaķis atbildot skatās uz Maple un stabili sēž uz robota. |
| Mačbumba | 2,39–3,25 s | Pēc sitiena bumbiņa aizlido strauji. Maple to satver ar muti un uz brīdi samiedz acis. Pārējie vēl seko iedomātajam lidojumam, līdz kaķis pamana, kur palikusi bumbiņa. |
| Vēja brāzma | 2,09–3,26 s | Cepure noslīd pār Maple acīm, un pēc īsas pauzes Maple pašūpo galvu un palūkojas uz Aleksu. Pēc matu un cepures kustības labojuma lidojuma sākumā zem auduma vairs neizspiežas matu šķipsnas. |
| Piena ūsas | 1,46 s un 3,78 s | Pēc kaķa pirmā malka Mija pasmaida. Kad abi saskatās, arī viņai ir rozā ūsas. Putas parādās pie krūzes malas. Mijas pieliekšanās ir īsa, jo lielāko daļu plecu kustības aizsedz krūze. |
| Lieks pirkums | 0,89 s un 1,77 s | Vispirms parādās ausis. Mija nogaida, kaķis strauji izslejas, un soma nedaudz iesvārstās. Abas roktura daļas paliek aiz purniņa arī pagriezienā pret Miju. |
| Piespēle sev | 0,93 s un 2,04 s | Apava purngals pieskaras bumbai. Saīsināju vēziena beigas un precizēju atsitienu, lai apakšstilbs nepārklātu bumbu. Otro triecienu uzņem cepure un Alekss mazliet ieliecas ceļos. |
| Kā divas ūdens lāses | 1,07 s | Aiz avīzes parādās otra tādu pašu briļļu pāra augšmala. Avīze atlokās līdz galdam, un abi noliec galvu vienā virzienā. |
| Kutina! | 1,39 s un 2,37 s | Mārīte nolaižas uz deguna, atstājot brīvu skatienu. Pēc īsas sastingšanas kaķis strauji nošķaudās. Acis aizveras jau pirms mārītes pacelšanās. |
| Peļu medības | 2,75 s | Kad uzvelkamā pele atkal pieripo, kaķis atraujas un piemiedz acis. Smieklīgākais ir tas, cik niecīgu attālumu pele veic otrajā reizē. |
| Cepums gaisā | 1,96 s | Maple līdzsvaro cepumu uz deguna. Skats no sāniem ļauj redzēt aci, metienu un atvērto muti. Cepums piebremzē augšā un iekrīt mutē, pirms Maple pagriežas. |
| Šedevrs | 2,14 s | Molberts pagriežas un apstājas ar nelielu pretkustību. Vispirms redzam kaulu, pēc tam mākslinieces skatienu uz mums. |
| Pastaiga uz riteņiem | 2,15 s | Mija ejot atskatās uz pasažieriem. Salāgoju soļus un riteņu kustību, atstāju vietu ratiņiem arī kadra sākumā. |
| Klusā stunda | 3,68 s | Mija un Alekss sasveras viens pret otru. Abu kājas paliek uz zemes. Kad abi un Maple iesnaužas, kaķis paceļ galvu. |
| Miegainais treneris | 1,79 s | Kaķim aizkrīt acis, kamēr Alekss turpina skriet. Ceļgalam saliecoties, bikšu stara lokās un atbalsta kāja seko lentei. |
| Lēciens ar ausīm | 1,73 s un 2,08 s | Aukla ātrāk pāriet pāri galvai un iziet zem kurpēm. Mijas brilles un Maple purniņš paliek redzami. Lēcienu temps pieaug, pēdējā lēcienā ir ilgāka pauze. Maple ausis paceļas ar aizkavi. |
| Kurš uzvarēja? | 1,85 s | Maple pamana ausis, tad no kausa paceļas kaķis. Labojot kausa aizsegu, atbrīvoju arī Maple ķepu kontūru. |
| Tieši grozā | 1,77 s | Bumba izkrīt caur tīkliņu un atsitas bļodā. Maple skatās tai līdzi un tikai pēc otrā atlēciena pagriežas pret skatītāju. |
| Šķībais tornis | 1,07 s | Kaķis mazliet novēloti noliec galvu līdzi tornim. Tagad jumts balstās uz koka zelmiņa, un svārstības līdz beigām norimst. |
| Pēdējais ķeglis | 0,66 s un 2,69 s | Bumba atsitas pret ķegli un atripo atpakaļ. Kad Maple jau aizgriezusies, ķeglis beidzot apgāžas. Pārbīdīju ķegli, lai viss kritiens ietilptu kadrā. |
| Kur ir augša? | 0,95 s un 2,02 s | Mija vispirms mēģina aplūkot apgriezto buru laivu, noliecot galvu. Kad rāmis apgriežas, Mija iztaisnojas un pasmaida. |
| Ar ieskrējienu | 0,83 s un 2,54 s | Lokomotīve pirmajā reizē apstājas nogāzē. Alekss ar skatienu pavada atkāpšanos un otro ieskrējienu. Katras ass augstums seko sliedes izliekumam. |
| Vēl vienu šūpienu | 0,73 s un 2,19 s | Kaķis vēlreiz atver acis, pirms ļaujas miegam. Nolaidu sēdekli mazliet zemāk un atvirzīju auklas no ausīm. Ķepas šūpojas līdzi sēdeklim. |
| Lipīgās žāvas | 1,92 s un 2,81 s | Maple nožāvājas un pieglaužas zaķim. Nolaidu ķepas līdz spilvenam. Zaķa auss viegli sasveras, kad Maple pieliek galvu. |
| Vēl vienu lappusi | 2,33 s | Mija nolaiž grāmatu un ierauga, ka klausītājs jau aizmidzis. Pirksti paliek redzami gar vāka malām, kaķa ķepas balstās uz paroces, un Mijas pēdas paliek uz grīdas. |
| Lācis krūzē | 0,84 s un 1,86 s | Vispirms parādās zefīra ausis. Alekss pieliecas un atliec galvu, kad iznirst lācītis. Samazināju pacēlumu, lai lācītis paliktu krūzē. |
| Trīs kamoli | 0,77 s un 2,39 s | Trešais kamols atsitas pret zemi un pēc mazākiem lēcieniem ieguļ starp abiem pārējiem. Pārcēlu pirmo lēcienu tālāk no kadra malas. Kaķis noskatās un tad pagriežas pret spēlētāju. |
| Piektā pankūka | 1,36 s un 1,76 s | Maple ar skatienu skaita pankūkas. Pēc piektās vēlreiz paskatās augšup un sagaida mellenes. Pankūkas un ogas kadrā ienāk no augšas. |
| Margrietiņas | 1,71 s un 2,49 s | Mija salīdzina ziedus ar margrietiņām uz sava džempera. Pēc pauzes izaug septītais, un Mija paceļ zodu, lai to ieraudzītu. |
| Divi cipari | 1,28 s un 2,21 s | Vispirms parādās nulle. Mija paskatās uz Aleksu, tad apgriežas arī kreisā plāksnīte un abi ierauga desmit. |
| Līdzsvars | 1,17 s un 3,48 s | Kad Maple nonāk lejā, kaķis sašķiebj galvu. Ķepas paliek uz sēdekļiem, katrs nākamais vēziens ir mazāks, un beigās abi skatās uz spēlētāju. |
| Pirmais lidojums | 0,80 s un 2,40 s | Paceļoties Maple skatās uz priekšu, bet augstākajā punktā pagriežas pret kaķi. Pacēlu abus sēdekļus, lai mala neaizsegtu purniņus, un novietoju astes kabīnē. |
| Ķirsis uz tortes | 1,14 s un 2,00 s | Ķirsis krīt uz tortes, uzlido virs Mijas brillēm un nosēžas Maple uz galvas. Tēliem atvēlēju vairāk vietas, loku pacēlu un pie virsotnes palēnināju lidojumu. |
| Ātrākais gliemezis | 1,44 s un 3,54 s | Bremzējot Maple sasveras uz priekšu. Pacēlu sēdekli, lai aiz stūres būtu redzams purniņš. Maple ar skatienu pavada gliemezi, un tikai pēc apdzīšanas mainās replika. |
| Simt dienu izrāde | 3,58 s un 4,27 s | Alekss, Mija un kaķis paklanās. Maple paskatās uz kaķi un paklanās, kad pārējie jau iztaisnojušies. Palielināju abus dzīvniekus un aiz nullēm pievienoju tumšu samtu, lai Maple kažoks atšķirtos no Mijas džempera. |
| Plecu pie pleca | 1,30 s | Maple pieliecas pirmā, kaķis atbild un abi uz brīdi aizver acis. Pēc tam Maple paskatās uz kaķi. |
| Finišs uz soliņa | 1,76 s | Mija sāk tostu, Alekss pievienojas. Elkoņi seko krūzītēm, bet abi dzīvnieki paceļ skatienu. |

## Pārbaudes

### Sešas ainas pēc atskaņotāja labojuma

Atkārtoti novērtēju “Kutina!”, “Kaķis pie stūres”, “Simt dienu izrāde”, “Ātrākais gliemezis”, “Mačbumba” un “Kurš ķers?”. Septiņu vizuālo kritēriju atzīmes un to vidējie rādītāji saglabāti augšējā tabulā. Pārbaudīju tēlu proporcijas, skatienus, saskari, redzamību un kustību ritmu gan pirmajā reizē, gan atkārtojumā. Piemēram, šķavas īsais grūdiens atšķiras no robota lēnās atkāpšanās, bet gliemeža apdzīšanai seko pauze pirms Maple reakcijas. Tenisā bumbiņa uz brīdi aizsedz Maple muti, kad suns to satver. Simtās dienas ainā nulles ierāmē dzīvnieku sejas un aizsedz ķermeņa lejasdaļu.

Uzlabojumi ir redzami [atskaņošanas un teksta laika vērtējumos](parbaude-lietotne.md). Tos pārbaudīju atsevišķi no septiņu kritēriju vidējā. Zemākā atzīme katrā piemērojamajā kritērijā ir vismaz 96.

### Sēdus pozas

[Abas ainas pirms un pēc labojuma](ikdiena/mebeles-pirms-un-tagad.mp4) · [Kadru salīdzinājums](ikdiena/mebeles.png)

Iepriekšējā vērtējumā palaidu garām, ka kurpes abās ainās palika gaisā. Sola sēdekli nolaidu no 193,5 līdz 110 Blender vienībām, krēsla spilvena virsmu no 171,5 līdz 108. Kameras mērogs palika tāds pats. Kāju locījumu tagad aprēķina pēc gurnu augstuma un kāju garuma.

Pārbaudīju visas četras zoles 122 sola ainas kadros un abas Mijas zoles 112 krēsla ainas kadros. Neviena pēda neslīdēja, un zoles zemākais punkts no grīdas plaknes atšķīrās par mazāk nekā 0,1 attēla pikseli. Abas jaunās animācijas pārbaudīju arī iPhone 15 simulatorā līmeņa pabeigšanas un dzīvību izbeigšanās rezultātu logos.

### Redzamība un kustības ritms

[Desmit ainas pirms un pēc labojumiem](ikdiena/ritms-pirms-un-tagad.mp4) · [Visas 52 ainas un abi prototipi](ikdiena/ritms-visas.mp4)

- Pārskatīju visu ainu kadru secības. Tuvplānā pārbaudīju somas rokturi, lecamauklu, mārīti, cepumu, kaķa ausis kopbildē un ķirša lidojumu. Šīm sešām ainām pārzīmēju kustību vai mainīju kadrējumu Blender failos. Ainā “Vēja brāzma” cepure apzināti aizsedz Maple acis līdz galvas vēzienam.
- Pārbaudīju paātrinājumu, pieskārienus un atlaišanu palēninātās kadru secībās. Pārējām ainām saglabāju pozas un pielāgoju katras darbības tempu. Visu 5816 WebP kadru laiki sakrīt ar [lietotnes laika skalu](../../components/puzzle/result-scenes/timing.js). Prototipiem ir vēl 200 kadru.
- iPhone 15 simulatorā pārbaudīju “Lieks pirkums” un tā atkārtotu atskaņošanu, “Kurš ķers?”, “Dod pieci!”, “Lēciens ar ausīm”, “Cepums gaisā” un “Kutina!”. Atsevišķi pārbaudīju nekustīgo kadru un manuālo palaišanu 52 ainām trijās valodās.
- Zemāk saglabāti agrāko pārbaužu apraksti un iepriekšējie ieraksti. Aktuālais ritms ir abos šīs sadaļas video.

### Dienu sērija

[50. un 100. dienas ainas ar latviešu replikām](ikdiena/dienu-serija-50-100-lv.mp4)

- Abas ainas pārbaudīju iPhone 15 simulatorā. Atsevišķi pārskatīju bremzēšanu, apdzīšanu un abus paklanīšanās brīžus palēninājumā. Pārbaudīju visu 309 kadru robežas. Finiša karogs un gliemezis ienāk no pretējām kadra malām. No Blender ģeneratora atkārtoti izveidoju un salīdzināju abus galerijas kadrus.
- Pārbaudīju atlasi no 1. līdz 365. dienai, arī tad, kad sērijas diena sakrīt ar līmeņa vai izaicinājuma noslēgumu. Sērijai paredzētās ainas pēc kļūdas neparādās. Pārbaudīju arī manuālu atskaņošanu un samazinātas kustības režīma attēlus komponenta testā visām 52 ainām trīs valodās.

#### Pirmās septiņas sērijas ainas

- [Septiņas ainas ar latviešu replikām](ikdiena/dienu-serija-lv.mp4) un [30. diena rezultātu logā](../../docs/qa/result-scenes/dienu-serija-ekrans.png). Brīži tabulā skaitīti no katras atsevišķās ainas sākuma. Pārskatīju telefona izmēra ainas un palēninātus saskares fragmentus. Pārbaudīju visu 817 kadru siluetu robežas. No Blender avota atkārtoti izveidoju un salīdzināju visu septiņu ainu galerijas kadrus.
- iPhone 15 simulatorā atvēru visas septiņas ainas. Izmēģinājuma līmenī pirmā pareizā atbilde parādīja trīs kamolus un trešās dienas atzīmi. Pārbaudīju atskaņošanu vēlreiz. Nākamajā uzdevumā parādījās parastā pareizās atbildes aina. No pilna auguma cilnes pārbaudīju arī aizvēršanu animācijas laikā.
- Atlases tests aptver 1.–120. dienu un pārbauda arī līmeņa un izaicinājuma noslēgumu, kļūdas un atkārtošanās secību. Komponenta pārbaudē ar simulētu samazinātas kustības iestatījumu pārbaudīju attēlu un manuālu palaišanu 50 ainām trīs valodās, arī mainīgu dienu skaitu atkārtotajās ainās.

### Iedrošinājums un atelpa

- [Astoņas ainas ar latviešu replikām](../../docs/qa/result-scenes/atbalsts-lv.mp4). Vērtējumi attiecas uz pēdējo versiju. Pārskatīti telefona izmēra kadri, kā arī palēnināti fragmenti ap saskares brīžiem. Pārbaudītas visu 848 WebP kadru siluetu robežas. Visiem astoņiem Blender failiem no avota atkārtoti izveidots un salīdzināts galerijas kadrs.
- iPhone 15 simulatorā katru ainu atvēru no tās cilnes. Vienā izmēģinājuma uzdevumā pārbaudīju trīs nepareizas atbildes. Pirmā saglabāja standarta norādi, pēc otrās parādījās “Pēdējais ķeglis”, pēc trešās “Lipīgās žāvas”. Pārbaudīju arī atkārtotu atskaņošanu, atjaunošanās laiku un atrisinātā piemēra atvēršanu.
- Atlases tests pārbauda četrus secīgus iznākumus katrā jaunajā grupā, arī tad, kad iznākumi mijas. Tāpat pārbaudīta pēdējās dzīvības prioritāte un tas, ka laika atjauninājums neizvēlas jaunu klipu. Pārbaudīta manuāla palaišana un galerijas kadra izvēle 43 ainām trīs valodās, kopā 129 kombinācijās.

### Iepriekšējās 13 ainas

- [13 jaunās ainas ar replikām](../../docs/qa/result-scenes/rezultati-lv.mp4) un [bez teksta](../../docs/qa/result-scenes/visas-13-jaunas.mp4). Vērtējumi attiecas uz pēdējo versiju. Pārskatīti kustības posmi telefona izmērā, palēnināti saskares brīži un atsevišķi pārbaudīta sitiena un atlēciena secība.
- Pārbaudīti visi 1408 jaunie WebP kadri. Nevienā kadrā necaurspīdīgā silueta daļa neskar attēla ārmalu. No katra no jauna uzbūvētā Blender faila vēlreiz renderēts un ar oriģinālu salīdzināts galerijas kadrs.
- iPhone 15 simulatorā atvērtas visas 13 jaunās ainas. Pēc teksta pārcelšanas virs tēla vēlreiz pārbaudīts “Cepums gaisā” un “Kutina!”. Izmēģinājuma līmenī secīgi parādījās “Piena ūsas”, “Cepums gaisā” un “Kopbilde”.
- Atlases tests izspēlē divus secīgus līmeņus ar pareizām pirmajām atbildēm abos izaicinājuma režīmos. Katrā no abiem scenārijiem ir 20 atšķirīgas ainas. Pārbaudīta arī atkārtota atvēršana, prioritāte un katras grupas pilns cikls.
- Pārbaudīti visu 35 ainu nekustīgie kadri un manuāla palaišana visās trīs valodās, kopā 105 kombinācijas.

### Iepriekšējo sēriju pārbaudes

- Trīs ainas bez vārdiem pārbaudītas iPhone 15 simulatora rezultātu logā. Visām 22 ainām trīs valodās atsevišķi pārbaudīta nekustīgā kadra un manuālās palaišanas izvēle. Ainām bez vārdiem pārbaudīts arī attēla pieejamības apraksts.
- Izmēģinājuma līmeņa pirmajā rezultātā parādījās “Piena ūsas”. Varēja turpināt nākamo uzdevumu animācijas laikā. Trešā uzdevuma rezultātā parādījās Alekss un Maple ar repliku. Galerijā pārbaudīta arī “Mačbumbas” atkārtota atskaņošana.
- Pēc Blender faila atkārtotas atvēršanas salīdzināti 13 kadri, arī abu pāreju abās pusēs. Pārbaudīts, kā bumbiņa nonāk Maple zobos, kā cepure piezemējas un kad pēc katra malka parādās putas.
- iPhone 15 simulatorā pārbaudītas 13 sākotnējās ainas un abas trīs ikdienas ainu grupas ar latviešu replikām. Atkārtota atskaņošana un manuāla palaišana samazinātas kustības režīmā pārbaudīta ar ainām “Mājiens” un “Kas tur ir?”.
- Ainu “Kaķis pie stūres” izdevās atskaņot vēlreiz un atgriezties galerijā animācijas laikā. Ainai “Pastaiga?” pārbaudīts arī teikuma turpinājums angliski.
- Pēc kataloga papildināšanas izmēģinājuma līmeņa trešā uzdevuma rezultātā parādījās “Kopbilde”. Pārbaudīts, ka no rezultātu loga var turpināt arī animācijas laikā.
- Blender lēciena pārbaudē priekšķepas piezemējās 109. kadrā un pakaļķepas 110. kadrā. Pārbaudīti arī abu rediģējamo failu citu ainu kontrolkadri.
