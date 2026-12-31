# Alekss un Mija

![Alekss un Mija no tuvuma](portraits.png)

[Apsēšanās un piecelšanās no diviem leņķiem](seated-motion.mp4) · [Pārtraukta apsēšanās normālā un palēninātā ātrumā](interrupted-seating.mp4) · [Saruna pirms un pēc izmaiņām](conversation.mp4) · [Skatieni un žesti trīs pozās](conversation.png) · [Kustību ritms un pārbaudes](../../../docs/art/household-conversation.md)

[Mijas elkonis mājiena laikā pirms un pēc labojuma](mia-elbow.mp4) · [Džempera un pidžamas tuvplāni](mia-elbow.png) · [Mija abos tērpos piecās mājiena pozās](mia-outfits.png) · [Kā pielāgot un pārbaudīt jaunu adījumu](../../../docs/art/household-knit.md)

[Pleci pirms un pēc labojuma](shoulder-comparison.png) · [Pirksti pirms un pēc labojuma](hand-comparison.png) · [Plecu kustības video](shoulder-motion.mp4) · [Skats pilnā augumā](standing.png) · [Sēdus](cafe.png) · [Aleksa pagriezieni](alex-views.png) · [Mijas pagriezieni](mia-views.png) · [Rediģējamā Blender aina](residents.blend)

[Aleksa rokas nolaišana parastā ātrumā un palēninājumā](arm-release.mp4) · [Pārtraukti žesti pirms un pēc labojuma](gesture-interruptions.mp4) · [Žestu atkārtošana un maiņa](gesture-restarts.mp4) · [Dienas apģērbs un pidžamas pirms un pēc labojumiem](outfit-comparison.png) · [Mijas piedurknes locījums](sleeve-folds.png) · [Piedurknes un otrā mājiena tuvplāns](gesture-details.png)

Šie ir spēles vienīgie Alekss un Mija. Tie paši tēli redzami dzīvoklī, izvēlnēs, [rezultātu animācijās un ielādē](../../characters-2d/cafe/README.md). Izskatu 2026. gada decembrī apstiprināja lietotājs. Stils ir mūsdienīgas ģimenes animācijas filmas tēls ar matētu ādu, matiem un audumu.

| Tēls | Kas nemainās |
| --- | --- |
| Alekss | Tumši viļņoti mati, caurspīdīgas brilles platā melnā ietvarā, īsa smalka bārda. Pelēka žakete ar augstu aizdari, krēmkrāsas adījums ar augstu apkakli, tumša cepure. |
| Mija | Tumši mati līdz žoklim ar sānu celiņu, bez brillēm, zelta riņķa auskari. Gaišs džemperis bez pogām, platas sarkanbrūnas bikses, gaiša cepure. |

Visi izskata lēmumi un vietu saraksts, kas jāatjauno pēc izmaiņām, ir prasmē [brainpet-cast](../../../.agents/skills/brainpet-cast/SKILL.md).

[Atspēriens, mājiens un runa](resident-movement.mp4) · [Pirkstu satvēriens](hand-skeleton.mp4) · [Skeleta uzbūve](../../../docs/art/household-skeleton.md) · [Roku vēziena salīdzinājums](household-motion-comparison.mp4) · [Muskuļi, saites un mērījumi](../../../docs/art/household-anatomy.md)

## Spēles faili

[Dienas skats iPhone 15 simulatorā](filament-day.png) · [Nakts skats](filament-night.png)

Telefona modelis ir tas pats tēls ar mazāk punktiem. Tajā ir trīs atšķirības no studijas attēla.

- Brillēm ir tikai ietvars, jo stikls spēles gaismā kļūst balts.
- Mati, žakete un cepure ir nedaudz gaišāki, Mijas bikses mierīgākā tonī. Spēles gaisma ir cietāka par studijas gaismu.
- Sejai ir sestā izteiksme `Bare`. Tā miega laikā paslēpj Aleksa brilles.

## Modeļu izveide

Spēles failus veido [cafe_models.py](../../../scripts/3d/cafe_models.py) un [render-cafe.py](../../../scripts/3d/render-cafe.py). Blender ainā var rediģēt abas figūras, materiālus un seju izteiksmes. Tā ir neitrāla darba aina ar paslēptām nakts tērpu detaļām un bez matu, bārdas un uzacu šķiedrām, ko skripts katru reizi izveido no jauna. Lai izmaiņas saglabātos pēc nākamā eksporta, tās jāveic ģenerēšanas skriptā. GLB eksportā kustību laika joslu pievieno [household_motion.py](../../../scripts/3d/household_motion.py).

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
node scripts/check-household-posture.mjs
node scripts/check-household-balance.mjs
node scripts/check-household-muscle.mjs --trace
node scripts/check-household-anatomy.mjs
node scripts/check-household-fingers.mjs
node scripts/check-household-vertebrae.mjs
node scripts/check-household-ligaments.mjs
node scripts/check-household-dynamics.mjs
node scripts/check-household-bedtime.mjs
node scripts/check-household-layouts.mjs
node scripts/check-household-seating.mjs
node .agents/skills/brainpet-animation/scripts/review-walk.mjs
node scripts/check-native-menus.mjs
npm run typecheck
```
