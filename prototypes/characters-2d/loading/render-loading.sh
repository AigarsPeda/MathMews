#!/usr/bin/env bash
# Run from the project root. Only files within a fresh preview directory are generated.
set -euo pipefail
out=${1:?Supply an empty preview directory}
mkdir -p "$out"
out=$(cd "$out"; pwd)
if [[ -e "$out/rise" || -e "$out/idle" || -e "$out/paslepes.webp" ]]; then echo "Use a fresh output directory" >&2; exit 1; fi
dir=prototypes/characters-2d
export SAMPLES=${SAMPLES:-16} PYTHONDONTWRITEBYTECODE=1
unset PORTRAIT_OUTPUT
for job in rise idle; do
    scene=ielade
    if [[ $job = idle ]]; then scene=elpa; fi
    mkdir "$out/$job"
    "${BLENDER:-blender}" -b -t 4 "$dir/pilna-auguma/pilna-auguma.blend" --python-exit-code 1 \
        -P "$dir/ikdiena/serija.py" -P "$dir/portrait-cast.py" \
        --python-expr 'import bpy, os; s=bpy.context.scene; s.eevee.taa_render_samples=int(os.environ["SAMPLES"]); s.render.resolution_percentage=100' \
        -o "$out/$job/####" -a \
        -- "$scene" "$out/$job" > "$out/$job.log" 2>&1 || { tail -25 "$out/$job.log"; exit 1; }
done
node "$(dirname "$0")/encode-loading.cjs" "$out"
node "$(dirname "$0")/check-loading.cjs" "$out"
