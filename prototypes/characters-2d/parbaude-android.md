# 52 rezultātu animācijas Android emulatorā

[Skatīties visas ainas ar 52 nodaļām](ikdiena/parbaude-android-lv.mp4) · [Salīdzināt replikas pirms un pēc labojuma](../../docs/qa/result-scenes/android-replikas.png) · [Ainu žesti, saskares brīži un apzinātie aizsegumi](vertejums.md#brīži-kas-ietekmēja-vērtējumu)

**Manā vizuālajā vērtējumā 52 no 52 ainām sasniedza vismaz 96/100 katrā piemērojamajā kritērijā.** Pārbaudīju latviešu versiju Pixel 9 emulatorā ar Android 16 (API 36), ekrānu 1080 × 2424 un noklusējuma burtu izmēru. Izmantoju izstrādes būvējumu un lietotnes rezultātu logu ar testa datiem. Pārbaude neaptver fiziskus tālruņus, citas valodas vai visas spēles pārejas.

## Ko laboju

- Sākotnējā pārbaudē 17 no pirmajām 24 ainām, nospiežot atkārtošanas pogu, tēli pazuda uz 1–4 ieraksta kadriem. Šajās ainās atskaņošanu vērtēju zem 96. [Kaķa lēciena salīdzinājumā](../../docs/qa/result-scenes/android-atkartojums.png) augšējā rindā redzama agrākā pāreja, apakšējā labotā. Kadri atlasīti ap brīdi, kad pazūd atkārtošanas poga (−67, 0, +33 un +117 ms). Android tagad izmanto [kadru atskaņotāju](../../components/puzzle/result-scenes/FramePlayer.tsx) visām 52 animācijām. Pēdējais attēls paliek ekrānā, līdz ir gatavs jaunais pirmais kadrs. Attēls, teksts un atkārtošanas poga seko vienai laika skalai.
- Divās ainās Android paslēpa jautājuma beigas, tāpēc replikas nesasniedza 96. Pēc [burbuļu platuma labojuma](../../components/puzzle/result-scenes/ResultScene.tsx) Mija jautā “Tu arī gribi pamēģināt?”, savukārt Maple jautā “Tu tīri grīdu?”. Salīdzinājumā pa kreisi ir agrākais ieraksts, pa labi labotais. Pārbaudīju visas 16 ainas ar diviem runātājiem un visas 26 ainas ar vienu burbuli virs tēla kreisajā vai labajā pusē.
- Kaķa un Maple solo skatos saglabāju iepriekšējo kadrējumu. Tēlu zīmējumi, WebP faili un kustību ilgumi palika nemainīti.

## Kā pārbaudīju

Pārbaudīju katras ainas pirmo atskaņojumu un atkārtojumu ar pogu. 49 ainās pārbaudīju 68 replikas, ieskaitot atbildes un frāžu turpinājumus. Atkārtoti palaidu lietotni un abos atskaņojumos pārliecinājos par iepriekš nogriezto vārdu redzamību. Salīdzināju žestus, kontaktus un teksta parādīšanos, svarīgos brīžus apskatīju arī pusātrumā. 60 kadru sekundē ierakstos pārbaudīju, vai tēli pazūd pārejā un vai pēc pogas parādīšanās turpinās darbība. Pēc labojumiem nevienā no 52 pārbaudītajām pārejām šo kļūdu neredzēju. Video apkopo atkārtojumus parastā ātrumā ar kadrējumu ap rezultātu logu.

Atsevišķi pārbaudīju visas [10 mazā skata ainas](../../docs/qa/result-scenes/android-mazais-skats.png) pēc laika beigām, vairākām kļūdām un pēdējās dzīvības zaudēšanas. Izmantoju spēles komponentu ar tādu pašu sānu atkāpi kā puzles ekrānā. Katra aina tika atskaņota divreiz. Visas replikas bija izlasāmas un neaizsedza tēlus.

Pēc izstrādes lietotnes palaišanas reizēm bija īsa aizture. Kaķa lēcienā, Mijas un kaķa ainā un lidojumā, pārbaudot vēlreiz, tā neatkārtojās. Vērtējums raksturo redzamo kustību, un no šī testa nevar secināt stabilu kadru ātrumu uz visām ierīcēm.

[Automātiskie testi](../../scripts/check-result-scenes.mjs) pārbauda platformas izvēli un katras ainas beigas pie 60 un 120 Hz, arī ar 1,5 s aizturi. Tie atsevišķi pārbauda frāžu turpinājumu skaitu un to kadrus.

## Vērtējumi

Pirmie septiņi vērtējumi sakrīt ar [animāciju failu vērtējumiem](vertejums.md). Tos saglabāju pēc salīdzinājuma lietotnes izmērā. Vidējais ir šo septiņu atzīmju aritmētiskais vidējais. Android atskaņošanas vienmērību un repliku salasāmību īstajā brīdī vērtēju atsevišķi. Katram kritērijam piemēroju 96 punktu slieksni pirms noapaļošanas.

“Sākums” norāda nodaļas laiku video. “Teksts, s” ir aptuvenais brīdis sekundēs no attiecīgā atkārtojuma sākuma, kad burti kļūst salasāmi. Par orientieri izmantoju aptuveni trīs ceturtdaļas no pilnā burtu kontrasta vismaz divos secīgos ieraksta kadros. Slīpsvītra atdala atbildi vai frāzes turpinājumu. Trijās ainās bez runas domuzīme apzīmē nepiemērojamu kritēriju.

| Sākums | Aina | Stils | Sižets | Kustība | Emocijas | Mijiedarbība | Redzamība | Ritms | Vidēji | Atskaņošana | Replika | Teksts, s |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0:00 | Kaķa lēciens | 97 | 97 | 97 | 96 | 98 | 98 | 97 | 97,1 | 96 | 97 | 0,27 |
| 0:03 | Mija un kaķis | 97 | 97 | 97 | 97 | 96 | 97 | 97 | 96,9 | 96 | 97 | 0,82 |
| 0:07 | Mija un Maple | 97 | 96 | 97 | 98 | 97 | 98 | 97 | 97,1 | 97 | 97 | 0,25 |
| 0:10 | Alekss un Mija | 98 | 98 | 98 | 97 | 99 | 99 | 98 | 98,1 | 97 | 98 | 0,28 / 1,43 |
| 0:14 | Maple | 97 | 97 | 96 | 97 | 96 | 98 | 96 | 96,7 | 96 | 97 | 0,27 |
| 0:17 | Alekss un kaķis | 97 | 97 | 97 | 98 | 97 | 96 | 97 | 97,0 | 97 | 98 | 0,25 |
| 0:21 | Alekss un Maple | 97 | 97 | 97 | 97 | 98 | 98 | 98 | 97,4 | 97 | 97 | 1,57 |
| 0:25 | Kurš ķers? | 97 | 98 | 97 | 97 | 98 | 97 | 98 | 97,4 | 97 | 97 | 0,27 / 1,35 |
| 0:28 | Dod pieci! | 96 | 98 | 97 | 96 | 98 | 98 | 97 | 97,1 | 97 | 97 | 0,28 / 1,42 |
| 0:32 | Mājiens | 96 | 97 | 97 | 97 | 97 | 98 | 97 | 97,0 | 96 | 97 | 1,23 |
| 0:36 | Dod ķepu! | 96 | 98 | 97 | 96 | 97 | 97 | 97 | 96,9 | 97 | 98 | 0,25 / 2,30 |
| 0:41 | Kaķis un vāze | 97 | 99 | 96 | 98 | 97 | 98 | 98 | 97,6 | 96 | 98 | 2,00 |
| 0:45 | Vēl vienu glāstu | 97 | 97 | 96 | 97 | 97 | 97 | 98 | 97,0 | 96 | 98 | 1,73 |
| 0:50 | Kas tur ir? | 98 | 98 | 97 | 98 | 96 | 98 | 98 | 97,6 | 96 | 97 | 0,42 / 2,07 |
| 0:54 | Kopbilde | 98 | 99 | 97 | 98 | 98 | 97 | 98 | 97,9 | 96 | 98 | 0,28 / 2,65 |
| 0:58 | Brokastis | 97 | 98 | 96 | 98 | 97 | 98 | 98 | 97,4 | 97 | 97 | 2,27 / 3,28 |
| 1:03 | Pastaiga? | 97 | 98 | 96 | 98 | 97 | 97 | 97 | 97,1 | 97 | 97 | 0,40 / 2,73 |
| 1:08 | Vēl piecas minūtes | 98 | 99 | 97 | 97 | 98 | 97 | 97 | 97,6 | 98 | 98 | 0,78 / 2,72 |
| 1:12 | Kaķis pie stūres | 97 | 98 | 97 | 98 | 97 | 98 | 96 | 97,3 | 97 | 97 | 0,90 / 2,87 |
| 1:17 | Mačbumba | 97 | 99 | 97 | 98 | 98 | 96 | 97 | 97,4 | 96 | — | — |
| 1:22 | Vēja brāzma | 98 | 98 | 97 | 98 | 98 | 96 | 98 | 97,6 | 97 | — | — |
| 1:26 | Piena ūsas | 98 | 99 | 96 | 98 | 97 | 97 | 97 | 97,4 | 97 | — | — |
| 1:31 | Miegainais treneris | 97 | 99 | 96 | 97 | 97 | 97 | 96 | 97,0 | 96 | 97 | 0,62 / 2,50 |
| 1:35 | Lēciens ar ausīm | 97 | 97 | 96 | 97 | 96 | 96 | 96 | 96,4 | 96 | 97 | 2,27 |
| 1:39 | Pastaiga uz riteņiem | 98 | 98 | 96 | 97 | 97 | 97 | 96 | 97,0 | 96 | 97 | 2,28 |
| 1:43 | Kurš uzvarēja? | 98 | 99 | 97 | 98 | 97 | 97 | 98 | 97,7 | 97 | 98 | 0,33 / 2,05 |
| 1:48 | Tieši grozā | 97 | 98 | 97 | 98 | 97 | 97 | 97 | 97,3 | 98 | 98 | 2,28 |
| 1:51 | Klusā stunda | 98 | 98 | 97 | 98 | 98 | 97 | 98 | 97,7 | 97 | 97 | 3,63 |
| 1:56 | Cepums gaisā | 98 | 98 | 97 | 97 | 97 | 97 | 97 | 97,3 | 97 | 98 | 2,18 |
| 2:00 | Šedevrs | 98 | 99 | 96 | 97 | 97 | 97 | 97 | 97,3 | 97 | 97 | 2,37 |
| 2:04 | Kā divas ūdens lāses | 98 | 99 | 97 | 98 | 97 | 98 | 98 | 97,9 | 96 | 98 | 1,48 / 2,60 |
| 2:08 | Kutina! | 98 | 97 | 97 | 98 | 97 | 98 | 98 | 97,6 | 98 | 98 | 2,32 |
| 2:11 | Peļu medības | 97 | 97 | 96 | 98 | 96 | 98 | 98 | 97,1 | 97 | 97 | 2,70 |
| 2:15 | Lieks pirkums | 98 | 98 | 96 | 97 | 96 | 98 | 97 | 97,1 | 97 | 98 | 1,88 |
| 2:19 | Piespēle sev | 97 | 98 | 96 | 97 | 96 | 98 | 97 | 97,0 | 96 | 97 | 2,73 |
| 2:23 | Šķībais tornis | 98 | 98 | 97 | 98 | 97 | 98 | 97 | 97,6 | 97 | 98 | 0,87 |
| 2:27 | Pēdējais ķeglis | 97 | 98 | 96 | 98 | 97 | 99 | 98 | 97,6 | 97 | 97 | 1,02 |
| 2:31 | Kur ir augša? | 98 | 98 | 97 | 97 | 97 | 98 | 97 | 97,4 | 98 | 97 | 0,85 |
| 2:35 | Ar ieskrējienu | 98 | 99 | 97 | 97 | 97 | 98 | 98 | 97,7 | 98 | 98 | 1,70 |
| 2:39 | Vēl vienu šūpienu | 98 | 97 | 97 | 98 | 97 | 97 | 97 | 97,3 | 97 | 98 | 0,52 |
| 2:43 | Lipīgās žāvas | 98 | 98 | 97 | 98 | 96 | 98 | 97 | 97,4 | 97 | 98 | 1,57 |
| 2:48 | Vēl vienu lappusi | 98 | 98 | 96 | 97 | 98 | 97 | 97 | 97,3 | 96 | 97 | 2,22 |
| 2:52 | Lācis krūzē | 98 | 98 | 97 | 97 | 96 | 98 | 98 | 97,4 | 98 | 97 | 1,75 |
| 2:56 | Trīs kamoli | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 | 96 | 97 | 2,35 |
| 3:00 | Piektā pankūka | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 | 97 | 98 | 2,25 |
| 3:04 | Margrietiņas | 98 | 97 | 97 | 98 | 97 | 98 | 98 | 97,6 | 97 | 97 | 2,55 |
| 3:08 | Divi cipari | 98 | 99 | 97 | 98 | 98 | 98 | 97 | 97,9 | 97 | 98 | 1,45 / 2,73 |
| 3:13 | Līdzsvars | 98 | 97 | 97 | 98 | 98 | 98 | 97 | 97,6 | 98 | 97 | 0,60 / 2,67 |
| 3:17 | Pirmais lidojums | 97 | 98 | 96 | 97 | 97 | 97 | 97 | 97,0 | 96 | 97 | 0,65 / 2,15 |
| 3:21 | Ķirsis uz tortes | 98 | 99 | 97 | 98 | 98 | 97 | 98 | 97,9 | 97 | 98 | 0,50 / 2,57 |
| 3:26 | Ātrākais gliemezis | 98 | 98 | 96 | 98 | 97 | 98 | 97 | 97,4 | 97 | 98 | 1,88 / 3,63 |
| 3:31 | Simt dienu izrāde | 98 | 99 | 97 | 98 | 99 | 97 | 98 | 98,0 | 96 | 97 | 2,75 / 4,47 |
