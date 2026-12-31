/**
 * Could a real body do this? Checks every frame of a scene in about ten seconds, without rendering:
 *   node prototypes/characters-2d/parbaudi-kustibas.cjs namins kalns
 *   node prototypes/characters-2d/parbaudi-kustibas.cjs --all
 * The rules and their own tests are in kermenis.py.
 */
const { spawn, spawnSync } = require('node:child_process')
const path = require('node:path')
const { shots, generated } = require('./render-reactions.cjs')

const here = 'prototypes/characters-2d'
const wanted = process.argv.slice(2)
const ids = wanted.includes('--all') ? Object.keys(shots) : wanted
const unknown = ids.filter((id) => !shots[id])
if (!ids.length || unknown.length) throw Error(unknown.length ? 'Unknown scene ' + unknown : 'Specify scenes or --all')
if (spawnSync('python3', [path.join(here, 'kermenis.py')], { stdio: 'inherit' }).status) process.exit(1)

function check(id) {
  const [timeline, first, last] = shots[id]
  const args = ['-t', '3', '-b', path.join(here, timeline + '.blend'), '--python-exit-code', '1']
  if (generated[id]) args.push('-P', path.join(here, 'ikdiena/serija.py'))
  args.push('-P', path.join(here, 'cafe-cast.py'))
  if (generated[id]) args.push('--', id)
  const env = { ...process.env, BODY_CHECK: `${first} ${last || 9999} only`, PYTHONDONTWRITEBYTECODE: '1' }
  return new Promise((done) => {
    const job = spawn(process.env.BLENDER || 'blender', args, { env })
    let log = ''
    for (const pipe of [job.stdout, job.stderr]) pipe.on('data', (text) => (log += text))
    job.on('close', (code) => {
      const lines = log.split('\n').filter((line) => line.startsWith('BODY'))
      const fine = code === 0 && lines.length > 0
      console.log((lines.length ? lines.map((line) => line.replace(/^BODY [^:]*/, id)) : [id + ': the check itself failed', log.slice(-1500)]).join('\n'))
      done(fine)
    })
  })
}

async function main() {
  const queue = [...ids]
  const bad = []
  const work = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) if (!(await check(id))) bad.push(id)
  }
  await Promise.all([1, 2, 3].map(work))
  console.log(bad.length ? `${bad.length} of ${ids.length} scenes need work: ${bad.join(' ')}` : `${ids.length} scenes: a real body could do all of it`)
  process.exitCode = bad.length ? 1 : 0
}
main()
