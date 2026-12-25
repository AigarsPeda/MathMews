/**
 * From the BrainPet project root, using the current source catalog as reference:
 *   node prototypes/characters-2d/render-reactions.cjs /path/to/preview --check
 *   node prototypes/characters-2d/render-reactions.cjs /path/to/preview alekss-mija gramata
 *   node prototypes/characters-2d/render-reactions.cjs /path/to/preview --all
 * BLENDER and FFMPEG may specify executable paths. PORTRAIT_SOURCE may override
 * the apartment's faces.blend. Rendered frames remain in the output directory.
 * --encode-only reuses an existing export of PNG sequences from the same model.
 * All output is staged. This script never installs files in the live catalog.
 */
const { strict: assert } = require('node:assert')
const { createRequire } = require('node:module')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')
const req = createRequire(path.resolve('package.json'))
const sharp = req('sharp')
const { frameTimes } = req('./components/puzzle/result-scenes/timing.js')
const { values, positionals: [dest, ...selection] } = parseArgs({
  allowPositionals: true, options: { all: { type: 'boolean' }, check: { type: 'boolean' },
    'encode-only': { type: 'boolean' }, samples: { type: 'string', default: '16' } },
})
const sampleCount = Number(values.samples)
assert(Number.isInteger(sampleCount) && sampleCount > 0 && sampleCount <= 4096)
assert(dest && (values.all || values.check || selection.length), 'Specify an output folder and --all, --check, or scene IDs')
const project = 'prototypes/characters-2d'
const catalog = 'components/puzzle/result-scenes'
const media = path.resolve(catalog, 'media')
const stage = path.resolve(dest)
fs.mkdirSync(stage, { recursive: true })
const output = path.join(stage, 'media')
fs.mkdirSync(output, { recursive: true })
const catalogPath = fs.realpathSync(media)
for (const dir of [stage, output]) {
  const resolved = fs.realpathSync(dir)
  assert(resolved !== catalogPath && !resolved.startsWith(catalogPath+path.sep), 'Use a separate preview directory')
}
const full = 'pilna-auguma/pilna-auguma'
const duo = 'locitavas/locitavas'
const daily = 'ikdiena/ikdiena'
const clock = 'ikdiena/pavada-modinatajs-robots'
const tennis = 'ikdiena/teniss-cepure-usas'
// Multi-shot timelines use global, inclusive frame numbers. Keep the original
// close-up poster poses except for the duet. Move 184 to 189 after Mia finishes blinking.
const shots = {
  'alekss-mija': [duo,145,236,189,'bust'], 'mija-maple': [duo,237,331,296,'bust'],
  'alekss-kakis': [duo,332,427,379,'bust'], 'alekss-maple': [duo,428,526,484,'bust'],
  'mija-kakis': [duo,527,631,590,'bust'],
  'dod-pieci': [full,103,204,145], majiens: [full,205,312,265],
  kepa: [full,425,542,491,'table'], glasts: [full,543,660,625,'table'],
  kopbilde: [daily,116,235,222,'bust'], brokastis: [daily,236,355,275],
  pavada: [clock,1,128,72,'bust'], modinatajs: [clock,129,252,221],
  teniss: [tennis,1,138,114], cepure: [tennis,139,272,247], usas: [tennis,273,408,385],
}
// In the 100-day scene, Alex blinks at 151 and both face the camera at 160.
const generated = {
  treneris: 79, aukla: 74, taksometrs: 70, snauda: 111, dvini: 76, soma: 69, futbols: 87,
  glezna: 72, vilciens: 74, gramata: 83, kakao: 86, margrietinas: 95, cipari: 80, torte: 112, simts: 160,
}
const entries = fs.readFileSync(path.join(catalog,'catalog.ts'),'utf8')
const counts = Object.fromEntries([...entries.matchAll(/\{ id: '([a-z0-9-]+)',[^}]*?\bframes: (\d+)/g)].map(m=>[m[1],+m[2]]))
for (const [id, poster] of Object.entries(generated)) shots[id] = [full,1,counts[id],poster]
const ids = selection.length && !values.all ? [...new Set(selection)] : Object.keys(shots)
for (const id of ids) assert(Object.hasOwn(shots,id), 'Unknown human scene '+id)
function run(command, args, log) {
  const fd = log && fs.openSync(log, 'w')
  try {
    const result = spawnSync(command, args, { stdio: fd ? ['ignore',fd,fd] : 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) throw Error(command+' exited with '+result.status+(log ? ' — see '+log : ''))
  } finally { if (fd) fs.closeSync(fd) }
}
async function metadata(dir, id) {
  const clip = await sharp(path.join(dir,id+'.webp'), { animated:true }).metadata()
  const still = await sharp(path.join(dir,id+'-still.webp')).metadata()
  assert(clip.hasAlpha && still.hasAlpha && clip.loop===1 && !still.delay, id+' output transparency, playback or poster invalid')
  const times = frameTimes(id,counts[id])
  assert.equal(clip.pages, counts[id], id)
  assert.deepEqual(clip.delay, times.slice(1).map((t,j)=>t-times[j]), id+' exposure map')
  return { w:clip.width, h:clip.pageHeight, pw:still.width, ph:still.height, delays:clip.delay, ms:times.at(-1) }
}
function retime(file, delays) {
  const b = fs.readFileSync(file)
  assert(b.toString('ascii',8,12)==='WEBP' && b.readUInt32LE(4)+8===b.length)
  let n = 0
  for (let i=12; i<b.length;) {
    const size = b.readUInt32LE(i+4)
    assert(i+8+size <= b.length)
    if (b.toString('ascii',i,i+4)==='ANMF') {
      assert(size>=16 && n<delays.length)
      b.writeUIntLE(delays[n++],i+20,3)
    }
    i += 8 + size + size%2
  }
  assert.equal(n, delays.length, file+' changed frame count')
  fs.writeFileSync(file,b)
}
function render(id, frames) {
  const [timeline, first, last] = shots[id]
  const source = path.join(project, timeline+'.blend')
  const script = ['import bpy', 's=bpy.context.scene', 's.render.resolution_percentage=100',
    's.render.image_settings.file_format="PNG"', 's.render.image_settings.color_mode="RGBA"',
    's.render.image_settings.compression=11', 's.render.use_persistent_data=True',
    's.eevee.taa_render_samples='+sampleCount, 's.frame_step=1']
  if (timeline===duo) script.push('s.render.resolution_x=768','s.render.resolution_y=432')
  const args = ['-t','3','-b',source,'--python-exit-code','1']
  if (generated[id]) args.push('-P',path.join(project,'ikdiena/serija.py'))
  args.push('-P',path.join(project,'portrait-cast.py'),'--python-expr',script.join(';'),
    '-o',path.join(frames,'####'),'-f',first+'..'+last)
  if (generated[id]) args.push('--',id,path.join(stage,'built'))
  fs.mkdirSync(frames,{recursive:true})
  run(process.env.BLENDER || 'blender',args,path.join(stage,id+'.log'))
}
async function encode(id, frames, ref) {
  const [timeline, first,last,poster,kind] = shots[id]
  const png = n=>path.join(frames, String(n).padStart(4,'0')+'.png')
  for (let i=first;i<=last;i++) assert(fs.existsSync(png(i)),'Missing frame '+png(i))
  const raw = await sharp(png(first)).metadata()
  assert(raw.hasAlpha, id+' Blender output lacks transparency')
  const {w,h,pw,ph,delays} = ref
  let filters = '[0:v]format=rgba,'
  if (kind==='table') {
    assert.equal(raw.width,w); assert(raw.height>=h)
    filters += 'crop='+w+':'+h+','
  } else if (raw.width!==w || raw.height!==h) {
    assert(timeline===duo && raw.width*h===raw.height*w, id+' unexpected framing')
    filters += 'scale='+w+':'+h+':flags=lanczos,format=rgba,'
  }
  if (kind==='bust') {
    // Match the rounded matte in the gameplay close-ups and retain partial alpha.
    filters += "split[rgb][matte];[matte]alphaextract,geq=lum='p(X,Y)*clip((H-6-Y-106*pow(abs(2*X/W-1),2.6))/2,0,1)'[mask];[rgb][mask]alphamerge,format=rgba,"
  }
  filters += "split[clip][poster];[poster]select='eq(n,"+(poster-first)+")'"
  if (pw!==w || ph!==h) filters += ',scale='+pw+':'+ph+':flags=lanczos'
  filters += '[still]'
  const tmp = fs.mkdtempSync(path.join(stage,'.encoding-'))
  const video = id+'.webp', still = id+'-still.webp'
  try {
    run(process.env.FFMPEG || 'ffmpeg', ['-loglevel','error','-threads','3','-filter_complex_threads','3',
      '-framerate','30','-start_number',String(first),'-i',path.join(frames,'%04d.png'),
      '-filter_complex',filters,'-map','[clip]','-frames:v',String(last-first+1),'-an',
      '-c:v','libwebp_anim','-quality',timeline===duo?'78':'81','-compression_level','4','-loop','1',path.join(tmp,video),
      '-map','[still]','-frames:v','1','-c:v','libwebp','-quality',timeline===duo?'88':'89',path.join(tmp,still)])
    retime(path.join(tmp,video),delays)
    assert.deepEqual(await metadata(tmp,id),ref,id+' dimensions or timings changed')
    // Decode all frames as well. A valid header alone does not ensure a playable asset.
    const decoded = await sharp(path.join(tmp,video),{animated:true}).extractChannel(3).raw().toBuffer()
    for (let j=0;j<delays.length;j++) {
      const alpha=decoded.subarray(j*w*h,(j+1)*w*h)
      assert(alpha.includes(0) && alpha.includes(255), id+' empty or opaque frame '+(j+first))
    }
    for (const name of [video,still]) fs.renameSync(path.join(tmp,name),path.join(output,name))
  } finally { fs.rmSync(tmp,{recursive:true,force:true}) }
}
async function main() {
  const refs={}
  for (const id of ids) {
    const [timeline,first,last,poster] = shots[id]
    assert.equal(last-first+1,counts[id],id+' frame range')
    assert(poster>=first && poster<=last && fs.existsSync(path.join(project,timeline+'.blend')),id+' source')
    refs[id]=await metadata(media,id)
  }
  console.log(ids.length+' verified sources, '+ids.reduce((sum,id)=>sum+counts[id],0)+' frames')
  if (values.check) return
  for (const id of ids) {
    const frames = path.join(stage,id)
    if (!values['encode-only']) render(id,frames)
    await encode(id,frames,refs[id])
    console.log(id,counts[id]+' frames',refs[id].ms+' ms',refs[id].w+'×'+refs[id].h, 'verified')
  }
}
main().catch(e=>{ console.error(e);process.exitCode=1 })
