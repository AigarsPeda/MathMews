# Alekss un Mija spēles 2D ainās

![Visas 72 rezultātu ainas](ainas.png)

[Tēli un to izskats](../../household/cafe/README.md) · [Kustību vērtējumi](../vertejums.md) · [Ielādes eksports](../loading/README.md)

Rezultātu ainās un ielādes ekrānā redzami tie paši Alekss un Mija, kas dzīvo dzīvoklī. Daļā no 72 ainām ir tikai dzīvnieki un rekvizīti.

- [cafe-cast.py](../cafe-cast.py) pirms renderēšanas nomaina cilvēkus uz esošajiem kustību vadības objektiem. Rekvizīti, dzīvnieki, replikas un kadru laiki paliek iepriekšējie.
- Kadrus renderē Cycles ar portretu studijas gaismu, 24 paraugiem un trokšņu mazināšanu. Tāpēc āda, mati un audums ir tādi paši kā apstiprinātajos attēlos.
- Kaķim ir īsa, mīksta spalva, Maple ir cirtaina pūdeļa vilna. Kaķa žoklis ir izlīdzināts, lai uz tā nebūtu iespiedumu un tumšu plankumu.
- Ādai ir smalka tonējuma un reljefa grauda kārta. Mijas cepurei un abu adījumiem ir īss pūkojums. Aleksa cepure un žakete ir gludi austa vilna bez pūkām. Papīram, kokam un dārzeņiem ir pavisam vājš grauds.
- Pēc renderēšanas visai ainai pievieno [vieglu filmas graudu](../film-grain.cjs). Tas mainās ik pēc diviem kadriem un neskar caurspīdīgo fonu. Padome divreiz spēcīgāku graudu noraidīja, jo āda un somas izskatījās raupjas.
- Matiem ir mazāk, bet platāku šķiedru (`strands=0.3`). Atšķirību šajā izmērā neredz, bet kadrs top ātrāk.
- Elkoņi un ceļi liecas vienā lokā. Sasitot plaukstas un mājot, plaukstas ir atvērtas un tikai saskaras.
- Ainā “Vēja brāzmā” zem cepures ir pilna Aleksa frizūra. Tā parādās brīdī, kad cepure aizlido.

## Atjaunošana

[render-reactions.cjs](../render-reactions.cjs) renderē un saspiež ainas. Tas pārbauda katras ainas izmēru, kadru skaitu, ilgumu un caurspīdīgumu. [review-cafe.cjs](../review-cafe.cjs) no gatavā WebP izveido 20 kadru pārskatu. Pilna secība ir [kopīgajā aprakstā](../README.md#alekss-un-mija).
