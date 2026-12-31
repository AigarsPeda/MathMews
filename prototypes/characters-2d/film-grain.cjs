/**
 * Fine film grain for the finished clips, so that smooth cloth, skin and fur do
 * not read as plastic. The pattern holds for two poses and then jumps, like
 * animation drawn on twos. Transparent pixels stay untouched.
 */
const { Buffer } = require('node:buffer')
const { createRequire } = require('node:module')
const path = require('node:path')
const sharp = createRequire(path.resolve('package.json'))('sharp')

async function filmGrain(w, h, strength = 2.4) {
  let seed = 7
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  const noise = Buffer.alloc(w * h)
  for (let i = 0; i < noise.length; i++) noise[i] = 128 + 70 * (next() + next() + next() - 1.5)
  // A slight blur gives specks the size of film grain instead of single pixels.
  const soft = await sharp(noise, { raw: { width: w, height: h, channels: 1 } }).blur(0.55)
    .toColourspace('b-w').raw().toBuffer()
  const mean = soft.reduce((a, b) => a + b, 0) / soft.length
  const spread = Math.sqrt(soft.reduce((a, b) => a + (b - mean) ** 2, 0) / soft.length)
  const tile = Float32Array.from(soft, v => (v - mean) / spread * strength)
  return (pixels, pose) => {
    const hold = pose >> 1
    const dx = hold * 211 % w, dy = hold * 137 % h
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (!pixels[i + 3]) continue
      const grain = tile[(y + dy) % h * w + (x + dx) % w]
      // Midtones carry the most grain, as on film. Whites of the eyes stay clean.
      const light = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 765
      const amount = grain * (0.35 + 2.6 * light * (1 - light))
      for (let c = 0; c < 3; c++) pixels[i + c] = Math.max(0, Math.min(255, Math.round(pixels[i + c] + amount)))
    }
    return pixels
  }
}
module.exports = { filmGrain }
