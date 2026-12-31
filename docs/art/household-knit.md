# Mijas adīto piedurkņu pielāgošana

Ar vienu komandu var mainīt Mijas garo piedurkņu piegriezumu un krokojumu, saglabājot esošo roku skeletu, apģērba šuves un animācijas. Rīks izmanto spēles mobilā modeļa kopiju. Blender veido tikai četras piedurknes.

## Pirmais izmēģinājums

No projekta saknes palaid `npm run sleeves:preview`. Vajadzīgs Blender ar glTF eksportētāju un projekta Node atkarības. Pārbaudīts ar Blender 5.3.1. Ja Blender nav standarta vietā, norādi izpildfailu vides mainīgajā `BLENDER`.

Komanda izdrukā pagaidu mapi. Tajā ir `mia.glb` ar abiem apģērbiem un `elbows.png` ar septiņām mājiena pozām no priekšas un slīpi. Pelēkais materiāls ļauj pamanīt stūrus un iespiedumus. Spēlē jāpārbauda arī adījuma raksts un telpas gaisma. Attēls rāda tikai roku, ar kuru Mija māj, mērījumi aptver abas rokas.

## Cits adījums bez izmaiņām kodā

Saglabā šādu izmēģinājuma profilu kā `cotton.json` un palaid `npm run sleeves:preview -- cotton.json`.

```json
{
  "DAY": { "fold_depth": 7.4, "secondary": 0.55, "shadow": 0.14, "taper": 0.2 }
}
```

Var mainīt `DAY`, `NIGHT` vai abus. Nenorādītie lauki izmanto attiecīgā apģērba [pamata iestatījumus](../../scripts/3d/sleeve_fit.py). Profils darbojas vienā Blender procesā. Priekšskatījums nepārraksta spēles modeli.

| Lauks | Ko maina |
| --- | --- |
| `taper` | Lielāka vērtība sašaurina piedurkni pie elkoņa. |
| `bend_radius` | Lielāka vērtība izlīdzina garāku posmu ap locītavu. |
| `fold_depth`, `fold_width` | Galvenās krokas dziļums un platums modeļa mērvienībās. |
| `bias` | Krokas slīpums. Zīme maina slīpuma virzienu. |
| `secondary` | Otrās krokas relatīvais dziļums no 0 līdz 1. |
| `return_width` | Otrās krokas ēnojuma platums attiecībā pret pirmo. Lielāks skaitlis dod platāku, mīkstāku pāreju. |
| `travel` | Cik izteikti otra kroka pārvietojas, kad elkonis saliecas un atkal iztaisnojas. |
| `slip` | Cik daudz izlīdzināt valdziņu attālumus. Pie 0 pārdale ir izslēgta. |
| `normal_radius` | Cik plašā joslā mīkstināt gaismas pārejas. |
| `relief` | Cik izteiktas gaismas pārejas radīt uz saliektā auduma. Lai pārbaudītu pašu formu, iestati 0. |
| `contact` | Vietējais tonējums elkoņa iekšpusē. Tas paliek audumā arī atliektā rokā. |
| `shadow` | Sākotnēji iekrāsotās ēnas daļa. Pārāk liela vērtība atstāj tumšas svītras arī atliektā rokā. |

Vispirms pielāgo siluetu, pēc tam krokas un tikai beigās ēnojumu. Salīdzini elkoņa ārmalu pirmajā mājienā, iekšmalu otrajā un pāreju uz taisnu roku. Pārbaudi arī [kustību ar adījuma faktūru](../../prototypes/household/cafe/mia-elbow.mp4).

## Pārbaude un ieviešana

1. [Pārbaude](../../scripts/check-household-sleeves.mjs) izmanto spēles laika soli 1/60 s, rokas un mugurkaula transformācijas, šuvju punktus un deformācijas svarus. Tā iziet cauri mājienam un stiepšanās kustībai, ieskaitot pāreju uz nākamo pozu. Esošo spēles modeli var pārbaudīt atsevišķi ar `npm run sleeves:check`.
2. Adījumam atļautais garenmalas garums ir 55–125 % no sākuma garuma. Elkoņa šķērsgriezuma laukums drīkst mainīties par 9 %. Šuves spraugai jābūt mazākai par 0,01 mm. Lai pamanītu pārāk asu locījumu, tests gar katru valdziņu kolonnu dala divu blakus malu vidējo garumu ar pagrieziena leņķi radiānos. Šim piegriezumam mazākais pieļaujamais liekuma rādiuss ir 10 mm. Mājienā tas bija 4,5 mm pirms izmaiņām, tagad džemperim tas ir 14,9 mm un pidžamai 15,6 mm. Tā pārbauda arī aproces un pleca stiprinājumus, iekrāsoto ēnu kontrastu, saplakušus trijstūrus un virsmas virziena maiņu. Šīs robežas izvēlētas šim modelim. Tās neraksturo konkrētas dzijas laboratorijas mērījumus un neizslēdz visas iespējamās auduma pašsadursmes.
3. Apstiprinātās vērtības saglabā attiecīgajā `KnitFit` profilā. Atkārto priekšskatījumu bez JSON faila. Pēc vizuālās pārbaudes atjaunini [mobilo modeli](../../assets/3d/household/cafe/mia.glb) no šīs kopijas. Pārbaudi arī `node scripts/check-household.mjs --strict`, `node scripts/check-household-detail.mjs --strict` un `node scripts/check-household-bedtime.mjs --strict`.

Ātrais ceļš der tāda paša tipa garajām piedurknēm ar kopīgu UV režģi, pleca un aproces stiprinājumiem un sešām esošajām deformācijām. Citu piegriezumu, piemēram, īsās piedurknes, jaku ar oderi vai citas formas ķermeni, vispirms izveido [pilnajā modelī](../../scripts/3d/cafe_models.py). Mainot skeletu, materiālus vai tekstūru komplektu, izmanto pilno eksportu.

## Kāpēc krokas veido šādā secībā

- Blender [Corrective Smooth](https://docs.blender.org/manual/en/latest/modeling/modifiers/deform/corrective_smooth.html) apraksta formas izlīdzināšanu pēc deformācijas. Eksportētājs izlīdzina saliekto formu, ņemot vērā attālumu starp auduma gredzeniem. Tad tas veido lokālās krokas un atjauno apjomu.
- [Wrinkle Meshes](https://matthias-research.github.io/pages/publications/wrinkleMeshes.pdf) un [TailorNet](https://virtualhumans.mpi-inf.mpg.de/tailornet/) atdala apģērba lielo formu no smalkajām krokām. Šeit izmantojam šo principu ar ģeometriskām korekcijām. Valdziņu attālumus pārdalām gar auduma līknēm, galus atstājot vietā. Smalko kroku ēnojumu aprēķinām uz atsevišķas pagaidu virsmas. No tās uz piedurkni pārnesam tikai virsmas normāļu izmaiņas. Tas ļauj izcelt kroku, vēl vairāk nesaspiežot valdziņus. Spēles ierīce sajauc jau sagatavotas [formas](https://docs.blender.org/manual/en/latest/animation/shape_keys/introduction.html).
- Jaunam, brīvākam piegriezumam Blender vidē var sākt ar vienkāršu auduma virsmu, [nostiprināt šuves](https://docs.blender.org/manual/en/latest/physics/cloth/settings/shape.html), atsevišķi pielāgot [lieci un pretestību saspiešanai](https://docs.blender.org/manual/en/latest/physics/cloth/settings/physical_properties.html) un pārnest kustību uz detalizēto apģērbu ar [Surface Deform](https://docs.blender.org/manual/en/latest/modeling/modifiers/deform/surface_deform.html). Šim adījumam nav vajadzīga auduma fizikas simulācija katrā spēles kadrā.
