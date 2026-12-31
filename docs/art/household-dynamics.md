# Alekss un Mija slodzē

[Pašreizējā simulācija, gaitas mērījumi un video](household-anatomy.md) aizstāj šeit aprakstīto 84 grupu modeli.

2026. gada 28. decembris. 3D dzīvokļa tēlu kustības.

## Kā darbojas modelis

Katram tēlam ir 36 kustību asis. Trīs raksturo rumpi un trīs kaklu. Katrā pusē ir 15 asis — gūža (3), celis (1), potīte (3), plecs (3), elkonis (1), plauksta kopā ar apakšdelma pagriešanu (3) un pirkstu satvēriens (1). Katrai asij ir divas pretēji darbojošās muskuļu grupas un pasīva saišu pretestība abos kustības galos.

Papildus katrā pusē ir trīs muskuļu grupu pāri, kas iedarbojas uz divām locītavām. Tie saista gūžu ar celi, potīti ar celi un elkoni ar plecu. Kopā sanāk 42 pāri jeb 84 funkcionālas muskuļu grupas. Piemēram, iztaisnojot celi, mainās arī augšstilba mugurējās grupas šķiedru garums. Kopējo leņķi un ātrumu nosaka abu locītavu ieguldījumi `q₁ + r q₂`. Abām locītavām pievadītie spēka momenti ir `M` un `r M`. Šo muskuļu spēka momentu atskaitām no pārējām grupām vajadzīgā momenta. Saišu pretestību katrai locītavai aprēķinām tikai vienreiz. Koeficienti 0,74, 0,38 un −0,46 ir aplēses. Ikru grupas pretējais virziens ir matemātisks tuvinājums.

1. Animācijas un saskares aprēķini nosaka paredzēto pozu. [Slodzes aprēķins](../../utils/native-household-dynamics.ts) nolasa tēla locītavu novietojumu pēc pēdu un plaukstu korekcijām. Vertikālā ass ir Y, uz priekšu ir +Z. Lokālās rotācijas izsakām radiānos, kreisās un labās puses sānu kustības salīdzinām spoguļattēlā. Elkoņa saliekumu mēra starp abiem rokas posmiem, taisnai rokai tas ir 0°.
2. Smaguma spēks, aptuvenā grīdas reakcija, rokās turētā masa un posmu leņķiskais paātrinājums nosaka vajadzīgos spēka momentus. Tēla pagriešana telpā saglabā lokālās slodzes. Brīva pēda nenes ķermeņa svaru. Apsēžoties slodze uz kājām mazinās, guļus muguru atbalsta matracis. Satvēriena laikā priekšmeta masa sadalās starp rokām atbilstoši saskarei.
3. [Muskuļa un cīpslas aprēķins](household-muscle.md) ar soli līdz 1/120 s nosaka sasprindzinājumu un nogurumu. Pirmajā pozā cīpslas stabilizējam 0,3 simulētās sekundēs, kuras neieskaitām nogurumā. Stiprums un saišu pretestība ir atsevišķi parametri. Samazinot spēku, saites nekļūst vājākas.
4. [Ķermeņa aprēķins](../../utils/household-dynamics.ts) pārvērš trūkstošo vai lieko spēka momentu nelielā leņķa korekcijā nākamajam kadram. Tā ietekmē brīvās rokas, pirkstus, galvu, rumpi un iegurni. Kāju nogurums var samazināt gaitas tempu ne vairāk kā par 24 %. To ņem vērā arī prognozējot ceļu krustošanos. Nogurušam tēlam, sniedzoties pie plaukta, rumpis vairāk noliecas uz priekšu. Pēdu vai priekšmetu satvēriena mērķus pēc tam precizē ar inverso kinemātiku.
5. [Dzīvoklis](../../components/pet/native/NativeHousehold.tsx) katram tēlam glabā atsevišķu stāvokli pāri darbību maiņām. Ārpus kadra pozu nolasa retāk, aptuveni 15 reizes sekundē. Apturētā spēlē un samazinātas kustības režīmā aprēķinu nevirza uz priekšu. Atkārtoti ielādējot modeli, nogurums sākas no nulles. Spēles pulksteņa paātrinājums nepaātrina fizioloģiju.

## Avoti un aplēses

- [Looft u. c. 2018, 4. tabula](https://pmc.ncbi.nlm.nih.gov/articles/PMC6092960/#T4) apkopo izometriskas slodzes datus. Parametrus izmantojam arī kustībā. Zemāk F un R mērvienība ir s⁻¹. Atpūtas reizinātājs palielina R, kad aktivācija ir zema.
- [178 cilvēku spēka mērījumi](https://pubmed.ncbi.nlm.nih.gov/21537927/) ar dinamometru aptver plecu, elkoni, plaukstu, gūžu, celi un potīti. Tie rāda lielu individuālo variāciju. [21 vīrieša muskuļu un cīpslu mērījumi](https://pubmed.ncbi.nlm.nih.gov/15972215/) liecina, ka šķiedru garumu nevar droši paredzēt no spēka pleca garuma. Spēles 76 un 61 kg masa, ķermeņa posmu masas, inerces, spēka pleci, kustību robežas un atšķirības starp tēliem ir modeļa parametri.
- [Pētījumā par nogurumu un sniegšanos](https://pubmed.ncbi.nlm.nih.gov/33831037/) 40 dalībniekiem salīdzināja kustības pirms un pēc atkārtotas roku slodzes vai atpūtas. Noguruma grupā samazinājās pleca pacēlums un palielinājās rumpja noliekšanās un rotācija. Tas pamato kompensācijas virzienu. Spēles leņķu un tempa izmaiņu lielumu izvēlējāmies animācijai.
- [Pētījums par piecelšanos](https://pubmed.ncbi.nlm.nih.gov/12957561/) 10 normālas ķermeņa masas dalībniekiem konstatēja lielāku maksimālo momentu gūžā nekā celī (0,98 un 0,38 Nm/kg). [Apakšējo ekstremitāšu modeļu analīze](https://pubmed.ncbi.nlm.nih.gov/22507351/) rāda, ka rezultāti ir jutīgi pret cīpslu un muskuļu parametriem. Šīs publikācijas pamato atsevišķu slodžu aprēķinu, bet spēle nav kalibrēta pret dalībnieku spēka platformu ierakstiem.

| Reģions | F | R | Atpūtas reizinātājs |
| --- | ---: | ---: | ---: |
| Potīte | 0,00589 | 0,00058 | 15 |
| Celis | 0,01500 | 0,00149 | 15 |
| Elkonis | 0,00912 | 0,00094 | 15 |
| Satvēriens | 0,00980 | 0,00064 | 30 |
| Pārējās grupas | 0,00970 | 0,00091 | 15 |

## Atkārtojama pārbaude

No projekta saknes palaid `node scripts/check-household-muscle.mjs --trace` un `node scripts/check-household-dynamics.mjs`. Pirmais skripts pārbauda vienu muskuļu pāri, otrais izmanto spēles GLB modeļus. Mērījumi ir simulācijas rezultāti.

| Pārbaude | Alekss | Mija |
| --- | ---: | ---: |
| Pleca nogurums pēc 45 s ar 1,55 kg kreisajā rokā | 8,0 % | 10,4 % |
| Pēc 65 s guļus | 3,3 % | 4,3 % |
| 3,7 m gājiens pie 30 kadriem sekundē | 4,90 s | 5,07 s |
| Pēc 40 s testa slodzes kreisajam celim | 5,40 s | 5,60 s |

Sniegšanās pārbaudē plaukstas mērķis ir 1,36 m augstu un 0,48 m uz priekšu. Šī ir speciāli veidota slodze. Atsevišķā testā celim uzdod −190 Nm un pēc tam atskaņo gājienu. Slodzes pārbaudē ar 1,1 kg bļodu abām plaukstām jāpaliek 5 mm robežās no satvēriena mērķiem. Gājienā pie 30, 60 un 120 kadriem sekundē pilnībā balstītas pēdas pārvietojumam starp kadriem jābūt mazākam par 0,5 mm. Katram tēlam pārbauda arī 32 animāciju intervālus ar soli līdz četriem avota kadriem. Intervālu pārbaude atklāj nederīgas skaitliskās vērtības, bet neapstiprina visas saskares ar mēbelēm.

## Ierobežojumi

Šis ir spēlei pielāgots visa ķermeņa modelis. Skeleta pamata kustību, ceļu un precīzos kontaktus joprojām nosaka animācijas un vadības kods. Pirksti satver kopā, pēda apavā ir stingra, saites ir apvienotas katras ass galos. Atsevišķi skriemeļi, katrs muskulis un tā anatomiskā piestiprināšanās vieta nav modelēti. Spēka pleci ir nemainīgi. Grīdas reakcija ir vertikāla aplēse, kas neietver visus trieciena un berzes spēkus. Nav veikta medicīniska validācija vai veiktspējas mērījumi fiziskā tālrunī.
