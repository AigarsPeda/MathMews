# Alekss un Mija

[Salīdzinājuma attēls](cafe.png) · [Skats pilnā augumā](standing.png) · [Rediģējamā Blender aina](residents.blend)

Šie ir spēles 3D dzīvokļa un tā izvēlņu tēli. Sejas, mati, cepures, brilles, apģērbs, rokas un apavi veidoti no jauna pēc lietotāja iesniegtā attēla. No spēles izmantota locītavu un animācijas saskarne, lai tēli varētu izpildīt dzīvokļa darbības. Dienas tērpam ir brilles un cepure. Nakts tērpam ir atsevišķa frizūra un redzamas acis.

2D ainu pārbaudei sagatavoti [Aleksa](alex-views.png) un [Mijas](mia-views.png) paraugi vienādā mērogā. Katra figūra redzama no priekšpuses, trīs ceturtdaļu pagriezienā, profilā un no aizmugures. Šie paši tēli redzami [31 rezultātu animācijā un ielādē](../../characters-2d/cafe/README.md).

## Vērtēšanas padome

Trīs MI vērtētāji katrs savā jomā salīdzināja abus cilvēkus ar lietotāja attēlu. Katrs redzēja paraugu un attiecīgās kārtas renderējumu. Pirmajā kārtā tēli stāvēja. No otrās kārtas viņi sēdēja, lai varētu salīdzināt arī apģērba kritumu un roku novietojumu. Suns, fons un rekvizīti vērtējumā neietilpst. Sols un krūzes ir tikai studijas ainā.

Kopvērtējums ir trīs neatkarīgo vērtējumu aritmētiskais vidējais. Slieksnis ir 97 no 100 pirms noapaļošanas. Rezultāts raksturo vizuālu līdzību studijas kadrā. Tas ir subjektīvs vērtējums, un tas neizsaka sakritības procentu vai spēles veiktspēju.

| Kārta | Sejas | Apģērbs | Materiāli | Vidēji |
| --- | ---: | ---: | ---: | ---: |
| 1 | 86 | 83 | 79 | 82,67 |
| 2 | 94 | 90 | 87 | 90,33 |
| 3 | 96 | 93 | 90 | 93 |
| 4 | 97 | 95 | 93 | 95 |
| 5 | 97 | 96 | 95 | 96 |
| **6** | **98** | **97** | **96** | **97** |

### Sestās kārtas pamatojums

| Joma | Kritēriji un piešķirtie punkti | Atlikušās atšķirības |
| --- | --- | --- |
| Sejas | Galvas forma 19/20, vaibsti 19/20, brilles 20/20, cepures un mati 20/20, izteiksme un aksesuāri 20/20 | Aleksam nedaudz izteiktāka žokļa līnija. Ēnas zem brillēm dziļākas un uzacis asāk iezīmētas. |
| Apģērbs | Siluets 20/20, virsdrēbes un apkakle 24/25, piedurknes un plaukstas 15/15, bikses 19/20, potītes un apavi 19/20 | Paraugā Aleksa atloki krīt brīvāk, Mijas bikšu staru iekšējās krokas ir plūstošākas un apavu mēlītes redzamākas. |
| Materiāli | Krāsas 29/30, apjoma veidojums 24/25, materiālu atšķiramība 19/20, salasāmība mazā izmērā 15/15, apdare 9/10 | Paraugā mazāk sārti vaigi, neregulārākas elkoņu krokas un izteiktāka vertikālā ieloce Mijas biksēs. |

Pēc Aleksa pakauša izlīdzināšanas visi trīs vērtētāji vēlreiz salīdzināja gala kadru ar paraugu un apstiprināja sestās kārtas punktus. Pakauša virsmu pārbaudījām atsevišķi profilā un no aizmugures.

Atkārtotai vērtēšanai katram vērtētājam dod sākotnējo paraugu un jaunu attēlu no tās pašas kameras. Pirms rezultātu apkopošanas katrs iesniedz savas jomas punktus un apraksta redzamās atšķirības. Sākotnējais lietotāja attēls projektā nav iekļauts.

## Spēles failu pārbaude

[iPhone 15 simulatora dienas skats](filament-day.png) · [Nakts skats](filament-night.png)

Abi ekrānattēli uzņemti atsevišķā testa ainā ar spēles GLB failiem, `useHouseholdActor`, apģērba kustību aprēķiniem un Filament noklusējuma apgaismojumu. Dzīvokļa telpās apgaismojums un kameras leņķis atšķiras. Padomes punkti attiecas uz studijas kadru.

Kustību testi aptvēra 328 sēdus pozas, 60 uzrāpšanās epizodes un abu tērpu maiņu. 3,7 metru iešanas testā abiem tēliem atbalsta pēdas nobīde bija 0,00 mm ar divu zīmju precizitāti. 50 īsos pārgājienos un pagriezienos katram tēlam lielākā atbalsta pēdas nobīde bija 0,05 mm. Šie mērījumi iegūti automatizētajos GLB kustību testos.

## Modeļu izveide

Spēles failus veido [cafe_models.py](../../../scripts/3d/cafe_models.py) un [render-cafe.py](../../../scripts/3d/render-cafe.py). Blender ainā var rediģēt abas figūras, materiālus un seju izteiksmes. Tā ir neitrāla darba aina ar paslēptām nakts tērpu detaļām. Lai izmaiņas saglabātos pēc nākamā eksporta, tās jāveic ģenerēšanas skriptā. GLB eksportā kustību laika joslu pievieno [household_motion.py](../../../scripts/3d/household_motion.py).

Komandas palaiž no projekta saknes ar Blender 5.3. Mainīgais `HOUSEHOLD_REVIEW` nosaka attēlu un Blender ainas izvades mapi. Režīmi `portraits` un `mobile` vienmēr raksta spēles [tēlu mapē](../../../assets/3d/household/cafe/).

```sh
export HOUSEHOLD_REVIEW="$PWD/prototypes/household/cafe"
export CAFE_SAMPLES=32
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-cafe.py -- seated
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-cafe.py -- standing save
CAFE_SAMPLES=24 blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-cafe.py -- turnarounds
CAFE_SAMPLES=48 blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-cafe.py -- portraits
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-cafe.py -- mobile
HOUSEHOLD_REVIEW=/tmp/bp-cafe blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-cafe.py -- heads
```

Spēlē Filament gaisma un vienkāršotie materiāli atšķiras no studijas Cycles apgaismojuma. Režīms `heads` ļauj atsevišķi pārbaudīt sejas ar brillēm un bez tām, profilu, pakausi, smaidu un mirkšķināšanu. Pēc eksporta pārbauda abus tērpus un kustības.

```sh
node scripts/check-household.mjs
node scripts/check-household-poses.mjs
node scripts/check-household-bedtime.mjs
node scripts/check-household-layouts.mjs
node scripts/check-household-seating.mjs
node .agents/skills/brainpet-animation/scripts/review-walk.mjs
node scripts/check-native-menus.mjs
npm run typecheck
```
