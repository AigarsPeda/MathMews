# Ielādes ainas pārbaude

Ievadā (4,8 s) kaķēns pamana Aleksu un Miju, kuri ieskatās kadrā katrs no savas puses. Starp kaķēna ausīm parādās Maple (76. kadrs), uz brīdi paslēpjas (85.) un izlec augstāk (94.). Gaidīšanas cilpā (6 s) kaķēns sasver galvu, un pārējie pēc kārtas atkārto kustību. Abas ainas izmanto vienu un to pašu Aleksa un Mijas izvietojumu (`loading_resident`), kas pielāgots mazākajām galvām.

No BrainPet projekta saknes palaidiet `bash prototypes/characters-2d/loading/render-loading.sh <tukša-izvades-mape>`. Vajadzīgs Blender 5, Node.js un projekta sharp bibliotēka. Blender komandas ceļu var norādīt ar `BLENDER`. Tēlus ģenerē [tas pats skripts](../cafe-cast.py), ko izmanto rezultātu ainām. [Kas mainīts tēlos](../cafe/README.md).

Noklusējums ir 32 Cycles paraugi vienam pikselim ar trokšņu mazināšanu. Saspiešanas skripts pievieno [filmas graudu](../film-grain.cjs). Palieliniet SAMPLES, ja vajag tīrāku attēlu.

Eksports izmanto projekta ielādes ievada un gaidīšanas skatuves un sākotnējo WebP kadru laikus. Tas ģenerē trīs WebP failus, Blender kadrus un pārskata attēlu atsevišķā mapē. Ievada 136. kadrs kalpo kā attēls samazinātas kustības režīmam. Ievada pirmie divi kadri ir gandrīz caurspīdīgi, jo kaķa ausis tikai sāk parādīties. Pārbaude salīdzina video izmērus, kadrus, ilgumu, cilpas un caurspīdību, kā arī ievada pēdējo un gaidīšanas pirmo kadru pirms saspiešanas. Mājdzīvnieku matiņi abos eksportos guļ atšķirīgi, tāpēc ievada pēdējie desmit kadri pakāpeniski pāriet gaidīšanas kažokā.
