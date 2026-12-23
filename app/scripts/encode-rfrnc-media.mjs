/**
 * Re-encode every rfrnc recording for the web: at most 1080px, no audio
 * (the player is always muted), H.264 with the index up front so playback
 * starts at once. About a fifth of the originals' size and no visible loss at
 * the sizes rfrnc shows them.
 *
 *   node scripts/encode-rfrnc-media.mjs
 *
 * Writes assets-src/rfrnc-media/<key>.mp4. Resumable: finished files are skipped.
 */
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = path.resolve(import.meta.dirname, '..')
const library = path.join(root, 'assets-src/open-ui/library')
const out = path.join(root, 'assets-src/rfrnc-media')
fs.mkdirSync(out, { recursive: true })
const { items } = JSON.parse(fs.readFileSync(path.join(root, 'public/rfrnc/catalog.json'), 'utf8'))
// where each original lives, kept out of the published catalog (written by build-rfrnc.mjs)
const paths = JSON.parse(fs.readFileSync(path.join(root, 'assets-src/rfrnc-paths.json'), 'utf8'))
const todo = items.filter((it) => !fs.existsSync(path.join(out, `${it.key}.mp4`)))
console.log(`${items.length} recordings, ${items.length - todo.length} done, ${todo.length} to go`)

const VF = "scale=w='min(1080,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2"
let n = 0
let failed = 0
const queue = [...todo]
await Promise.all(
  Array.from({ length: Math.max(2, Math.floor(os.cpus().length / 3)) }, async () => {
    for (let it; (it = queue.shift()); ) {
      const dest = path.join(out, `${it.key}.mp4`)
      const tmp = dest + '.part.mp4'
      try {
        await run('ffmpeg', ['-y', '-v', 'error', '-i', path.join(library, paths[it.key]), '-an', '-vf', VF, '-c:v', 'libx264', '-preset', 'medium', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmp], { maxBuffer: 1e7 })
        fs.renameSync(tmp, dest)
      } catch (e) {
        failed++
        fs.rmSync(tmp, { force: true })
        console.log(`failed ${it.key}: ${String(e.stderr || e.message).split('\n')[0]}`)
      }
      if (++n % 50 === 0) console.log(`${n}/${todo.length}`)
    }
  }),
)
const total = fs.readdirSync(out).filter((f) => f.endsWith('.mp4') && !f.endsWith('.part.mp4'))
const bytes = total.reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0)
console.log(`done: ${total.length}/${items.length}, ${(bytes / 1e9).toFixed(2)} GB, ${failed} failed`)
