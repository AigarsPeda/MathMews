# Aleksa un Mijas apģērbs pagriezienā

Kad gurni un krūškurvis pagriezās kopā, krekla mala varēja pacelties, taču tās vērpe pret ķermeni bija nulle. Tagad [auduma aprēķins](../../utils/household-fabric.ts) izmanto arī četru stiprinājumu paātrinājumu pa pieskari. Pretējo punktu starpība atdala rotāciju no pārvietošanās. Pozitīvā pagriezienā ap vietējo Y asi priekšpuse virzās uz +X, bet labā mala inerces dēļ paliek tuvāk +Z. [Apģērba vērpes aprēķins](../../utils/native-household-cloth.ts) izmanto esošās gurnu formas, kuru pilnā amplitūda žaketei ir 0,117 rad un džemperim 0,138 rad. Apstājoties mala turpina kustību un atgriežas līdzsvarā.

[Baraff un Witkin, *Large Steps in Cloth Simulation* (1998), 4.4. un 4.5. sadaļa](https://www.cs.cmu.edu/~baraff/papers/sig98.pdf) apraksta gaisa pretestību virsmas normāles virzienā un atsevišķu deformāciju slāpēšanu. Spēlē katrai no četrām malām izmantojam ātruma komponenti pa normāli. Pretestības paātrinājums ir 0,65 reiz ātruma kvadrāts, nepārsniedzot 1,5 m/s². Vērpei izmantojam 38 % no aprēķinātā leņķiskā paātrinājuma un ierobežojam tā ieguldījumu līdz 32 % no formas amplitūdas. Šie koeficienti ir izvēlēti spēlei. Rakstā nav izmērīta konkrēto apģērbu pretestība vai vērpe. Pilnībā atbalstot kreklu klēpī vai guļot, papildu ietekme izzūd.

## Atkārtojama pārbaude

`node scripts/check-household-hem.mjs` ielādē abu tēlu GLB un atstāj nemainīgu pirmo pozu, lai nošķirtu ķermeņa pārvietošanos no soļa. Paātrinājums līdz 1 m/s un bremzēšana ilgst katrs 0,4 s. Pēc apstāšanās tēls pagriežas par 90° 0,6 sekundēs. Abos virzienos leņķis šķērso ±π. Tabulā ir rezultāti milimetros pie 60 kadriem sekundē pirms un pēc izmaiņas.

| Tēls un apģērbs | Aizmugure sākot kustību | Aizmugure pie 1 m/s | Priekšpuse bremzējot | Atpalikšana pagriezienā | Kustība pēc pagrieziena |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alekss, žakete | 3,75 → 4,28 | 0,06 → 1,00 | 3,61 → 3,51 | 0 → 2,47 | 0 → 2,51 |
| Mija, džemperis | 6,47 → 7,11 | 0,10 → 1,67 | 6,25 → 5,87 | 0 → 3,72 | 0 → 3,72 |
| Alekss, pidžama | 8,43 → 9,11 | 0,13 → 2,15 | 8,13 → 7,58 | 0 → 4,91 | 0 → 4,88 |
| Mija, pidžama | 8,43 → 9,11 | 0,13 → 2,15 | 8,13 → 7,58 | 0 → 4,12 | 0 → 4,09 |

Pirmie trīs mērījumi ir malas atsperes pārvietojums ar 35 mm pilnu gājienu. Pēdējie divi izmanto GLB formas `Right hip` lielāko +Z nobīdi apģērba lokālajās koordinātēs un vērpes svaru. Tie mēra tikai vērpes ieguldījumu pirms ādas deformācijas. Vienmērīgās kustības paraugs ir pie 1,3 s, pārējie ir attiecīgā posma maksimumi. Pie 30, 60 un 120 kadriem sekundē lielākā starpība starp vienādiem mērījumiem pēc izmaiņas bija 0,10 mm pēc noapaļošanas. Gaitu ar soļiem, plaukstu atstarpes, pārģērbšanos un matrača kontaktu pārbauda `node scripts/check-household-bedtime.mjs`.

1,8 m gājienā ar aptuveni 164° pagriezienu mazākā sānu atstarpe starp roku un apģērbu Aleksam mainījās no 17,4 uz 17,2 mm dienas tērpā un no 28,1 uz 28,3 mm pidžamā. Mijai tā palika 12,7 mm dienas tērpā un mainījās no 29,2 uz 29,3 mm pidžamā. Pārbaude nolasa virsmu ik pēc trim kadriem pie 60 kadriem sekundē. Mazākā krekla atstarpe līdz matracim abās gultās kopā palika 6,80 mm Aleksam un 6,84 mm Mijai.

Abu tēlu dienas un nakts modeļos mati ietilpst galvas virsmā. Brīvos matu galus tagad kustina atsevišķs kauls `HairTips`. [Matu svaru sadalījums un kustības pārbaude](household-conversation.md#matu-kustība).
