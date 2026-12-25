# Ielādes ainas pārbaude

No BrainPet projekta saknes palaidiet `bash prototypes/characters-2d/loading/render-loading.sh <tukša-izvades-mape>`. Vajadzīgs Blender 5, Node.js, sharp 0.35 un @napi-rs/canvas. Blender komandas ceļu var norādīt ar `BLENDER`. Tēlus ģenerē [tas pats skripts](../cafe-cast.py), ko izmanto rezultātu ainām. [Attēli un pārbaudes](../cafe/README.md). Atsevišķi uzstādītiem Node.js moduļiem var iestatīt NODE_PATH. Lai audekla bibliotēku uzstādītu atsevišķi, projekta saknē izpildi

```sh
dir=$(mktemp -d)
npm install --prefix "$dir" @napi-rs/canvas@1.2.1
NODE_PATH="$dir/node_modules" bash prototypes/characters-2d/loading/render-loading.sh "$dir/animacija"
```

Noklusējums ir 16 paraugi vienam pikselim. Palieliniet SAMPLES, ja vajag tīrāku attēlu.

Eksports izmanto projekta ielādes ievada un gaidīšanas skatuves un sākotnējo WebP kadru laikus. Tas ģenerē trīs WebP failus, Blender kadrus un pārskata attēlu atsevišķā mapē. Ievada 136. kadrs kalpo kā attēls samazinātas kustības režīmam. Ievada pirmie divi kadri ir gandrīz caurspīdīgi, jo kaķa ausis tikai sāk parādīties. Pārbaude salīdzina video izmērus, kadrus, ilgumu, cilpas un caurspīdību, kā arī ievada pēdējo un gaidīšanas pirmo kadru pirms saspiešanas.
