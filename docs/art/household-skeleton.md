# Aleksa un Mijas plaukstas un mugurkauls

[Satvēriena salīdzinājums](../../prototypes/household/cafe/hand-skeleton.mp4) rāda vienu un to pašu Aleksa plaukstu divos satvērienos pirms un pēc skeleta izmaiņām. Izmantotas spēles GLB virsotnes, virsmu normāles, formas un kaulu svari. Tuvplāns ir renderēts atsevišķi no spēles. Tas ļauj saskatīt, kā vecajā satvērienā pirkstu gali saplaka.

## Kā skelets darbojas spēlē

- [Ķermeņa modelim](../../utils/household-dynamics.ts) ir 64 asis. Sešas apraksta ķermeņa un kakla kopējo kustību. Katrā pusē ir 14 lielo locītavu un 15 plaukstas pirkstu asis. No iepriekšējās versijas izņemtas abas kopējās pirkstu asis. 316 muskuļu un cīpslu vienības un 252 pasīvās joslas iedarbojas uz jaunajām asīm.
- [Pirkstu skeletā](../../scripts/3d/resident_fingers.py) ir četras trīs falangu ķēdes un īkšķa delnas kauls ar divām falangām katrā plaukstā. Katru ķēdi pievieno esošajai plaukstas pamatnei. Katrā GLB ir 30 papildu kaulu mezgli. Katras plaukstas 2474 virsotnēm ir līdz četrām ietekmēm. Plaukstas pamatnes un citu animāciju ceļi saglabāti.
- [Mugurkaula aprēķins](household-vertebrae.md) sadala rumpja un kakla kopējos leņķus pa 25 locītavām. Katram līmenim ir trīs leņķi, seši muskuļu pāri un deviņas elastīgas joslas. Kopā ir 300 lokālas vilces un 225 joslas. Tas ir tā paša ķermeņa detalizētāks apraksts. Šos skaitļus nevar pieskaitīt ķermeņa tabulai kā papildu unikālus anatomiskus muskuļus un saites. Vietējos spēka momentus atkārtoti nepieskaita visa rumpja momentiem.
- [Spēles atskaņotājs](../../components/pet/native/NativeHousehold.tsx) saglabā katra iemītnieka mugurkaula stāvokli starp kadriem un ievada rokās nestu svaru ņūtonos. Mugurkaula leņķi kustina četrus esošos virsmas vadības punktus. Pirkstu locītavām izmanto aktuālo satvērienu pēc pārejas starp pozām. Tās pašas leņķu vērtības saņem arī slodzes aprēķins. Datora tastatūras gadījumā rādītājpirksts un vidējais pirksts pārmaiņus saliecas, kad plauksta nolaižas.

## Kustību detaļas

[Salīdzinājums pirms un pēc izmaiņām](../../prototypes/household/cafe/resident-movement.mp4) rāda Aleksa atspērienu četrkārtīgā palēninājumā, mājienu divkārtīgā palēninājumā un Mijas runu parastā ātrumā. Katrā pusē izmantots tas pats klipa laiks. Attēls iegūts no spēles modeļu virsotnēm, materiālu krāsām, kaulu matricām un izteiksmju svariem atsevišķā renderētājā. Tālruņa apgaismojums un kameras attālums var atšķirties.

- **Pleci.** Katrā pusē [lāpstiņu un atslēgas kaulu](household-shoulders.md) kustina 11 muskuļu daļas. Katrai ir savs nogurums. Kustībai seko dienas un nakts apģērbs. Satvēriena laikā elkonis un plauksta tiek aprēķināti pēc pleca pārvietošanas. Brīva mājiena laikā roka seko plecam. Atbalstam uz plaukstas izmanto atsevišķu pozu.
- **Pēdas.** [Pēdas velves pētījumā](https://pmc.ncbi.nlm.nih.gov/articles/PMC11826301/) ar datortomogrāfiju pētīja sešu vīriešu statiskas pozas. Diskusijā minētie vidēji 35° atspērienā ejot izmantoti par orientieri īkšķa saliekuma robežai. Katras pēdas velve, īkšķis un pārējie pirksti kustas ar atšķirīgu amplitūdu. Apava purngals saglabā kājas novietošanas aprēķina atbalsta punktu. Pēdai paceļoties, saliekums mazinās. Kustību nosaka zoles leņķis un pacēlums. Atsevišķu pirkstu spiedienu uz grīdu nemēra.
- **Elpa.** [83 dalībnieku pētījumā](https://pubmed.ncbi.nlm.nih.gov/30967355/) guļus palielinājās vēdera ieguldījums elpošanā. Spēlē guļus samazinās krūškurvja augšdaļas kustība un palielinās apakšējās daļas kustība. Abi vadības punkti ietekmē apģērbu zem apkakles. Pēc iešanas elpošanas temps pakāpeniski atgriežas miera stāvoklī. Frekvence, amplitūda un atjaunošanās laiks ir spēles iestatījumi.
- **Seja.** [Pētījumā par mīmiku](https://pubmed.ncbi.nlm.nih.gov/20333273/) apzināta uzacu pacelšana bija ātrāka un īsāka par spontānu kustību. Sveicienā uzacis paceļas ātrāk par vaigiem un pēc tam atslābst. Runas laikā lūpas aizveras frāžu starplaikos. Žoklis kustina zodu atbilstoši mutes atvērumam. Runas ritms ir stilizēts, bez audio fonēmu atpazīšanas.

[Modeļa eksports](../../scripts/3d/resident_spine.py) pievieno abiem tērpiem kopīgas locītavas. [Spēles aprēķins](../../utils/native-household-detail.ts) tās kustina pēc kāju un mugurkaula pozas noteikšanas. Samazinātu kustību režīms atjauno neitrālu pozu. Ar `node scripts/check-household-detail.mjs` var pārbaudīt apavu, zeķu, žokļa un krūškurvja virsotnes un pārejas pie 30, 60 un 120 Hz.

## Plaukstas dati un izvēles

[Hume u.c.](https://pubmed.ncbi.nlm.nih.gov/2324451/) 11 ikdienas darbībās vidēji novēroja 61°, 60° un 39° saliekumu pirkstu MCP, PIP un DIP locītavās un 21° un 18° īkšķa MCP un IP locītavās. Tie ir funkcionālie leņķi, nevis maksimālā kustības amplitūda. [Spēles iestatījumi](../../constants/household-fingers.json) ir papildu grādi pret jau ieliektu, stilizētu plaukstu. Īkšķa pamatnei ir viena apvienota opozīcijas ass. Pārējiem pirkstiem pozitīva saliekšana griež pirkstu uz plaukstas pusi. GLB telpā tas ir pagrieziens ap Z ar pretēju zīmi katrai rokai. Īkšķis griežas ap X.

[Franko u.c., 2011, rezultāti un 1. tabula](https://pmc.ncbi.nlm.nih.gov/articles/PMC3124620/) sešās donoru plaukstās izmērīja cīpslu spēka plecus. Dziļajam saliecējam MCP diapazons bija 12,9–15,5 mm, PIP 8,6–11,8 mm un DIP 7,0–8,7 mm. Virspusējam saliecējam MCP bija 12,5–16,8 mm un PIP 6,8–9,1 mm. Izvēlējos attiecīgi 14, 10 un 7,8 mm un 15 un 8 mm. Virspusējais saliecējs nešķērso gala locītavu. Dziļā saliecēja vilce ir viena visām trim locītavām.

[Pētījumā par cilindru satveršanu](https://pubmed.ncbi.nlm.nih.gov/2033951/) četri dalībnieki satvēra piecu izmēru cilindrus. Mainoties diametram, mainījās galvenokārt MCP un PIP leņķi. Spēlē izmantotas divas pielāgotas satvēriena formas. Kauli veic pamatkustību, bet atlikusī virsmas korekcija pievelk īkšķi un sakļauj pirkstus. Precīzie leņķi, satvērienu slodzes sadalījums, pirkstu saišu pretestība, taustiņsitienu laiki un korekciju svari ir spēles aplēses. Priekšmetu satvēriena mērķi paliek plaukstas līmenī. Katram priekšmetam nav individuāla pirkstu spilventiņu sadursmju aprēķina.

## Atsevišķa spēka pārbaude

Funkcijas `stepBody` sestais parametrs var saturēt `muscleScale` un `bandScale`. Katras vērtības indekss atbilst attiecīgi `MUSCLES` vai `LIGAMENTS` ierakstam. Vieninieks saglabā spēku, nulle izslēdz konkrētās vienības vilci. Izlaistām vērtībām izmanto vieninieku. Mugurkaulā `stepVertebrae` ievadē ir tādi paši lauki, kuru indeksu veido līmeņa numurs, reizināts ar vienību skaitu līmenī, plus konkrētās vienības numurs. Secība dota `VERTEBRAL_JOINTS`, `VERTEBRAL_MUSCLES[līmenis]` un `VERTEBRAL_LIGAMENTS`. Šīs vadīklas ir pieejamas kodā un testos.

No projekta saknes palaid

```sh
node scripts/check-household-fingers.mjs
node scripts/check-household-vertebrae.mjs
node scripts/check-household-anatomy.mjs
node scripts/check-household-ligaments.mjs
node scripts/check-household-dynamics.mjs
node scripts/check-household-bedtime.mjs
node scripts/check-household.mjs
```

Pārbaudes aptver viena pirksta kustības ietekmi uz blakus pirkstiem, vienas cīpslas un saites izslēgšanu, virsmas atgriešanos sākumpozā, galvas novietojumu un kustības pie 30, 60 un 120 Hz. Atsevišķi pārbauda apģērbu, gultu, atvilktni un priekšmetu satvēriena punktus. Testi izmanto GLB un kustību aprēķinus ārpus telefona.

## Robežas

Pirkstu sānkustības, visas īkšķa rotācijas, atsevišķi plaukstas un pēdas sīkie kauli, lāpstiņas un atslēgas kaula kustību ķēde, ribas, seja un mēle joprojām nav pilnīgi modelētas. Mugurkaula lokālās vilces pārstāv grupas, un to aktivācija nav atsevišķs noguruma aprēķins katrai muguras muskuļa šķiedrai. Skriemeļiem nav atsevišķas redzamas ģeometrijas. Šis ir spēles modelis ar daļēju anatomijas pārklājumu.
