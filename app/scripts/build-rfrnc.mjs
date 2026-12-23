/**
 * Build rfrnc's catalog and thumbnails from a local Open UI checkout.
 *
 *   node scripts/build-rfrnc.mjs [path-to-open-ui]   (default: assets-src/open-ui)
 *
 * Open UI (github.com/21ar/open-ui) is ~5 GB of square 2000px posters and
 * H.264 recordings. None of that can ship inside Ribbit, and none of it is the
 * right shape for a feed anyway: a shot is a phone sitting in the middle of a
 * mostly empty square, so a grid of the raw posters is a grid of white margins.
 *
 * So this writes three things to public/rfrnc/:
 *
 *   index.json    everything the grid needs, and nothing it doesn't. The long
 *                 descriptions are most of the source catalog's weight and only
 *                 the detail view reads them, so they are split out.
 *   details.json  descriptions, keyed like the items. Fetched on first open.
 *   t/*.webp      thumbnails cropped to the phone (or left whole for motion,
 *                 which fills its frame), plus app icons under t/i/.
 *
 * The crop is found per poster rather than assumed: the background is whatever
 * colour the corner is, and the crop is the box around everything that isn't
 * it. The same box is written into the item so the detail view can crop the
 * video identically, which is what makes the card and the open view read as the
 * same object.
 *
 * Videos are not copied. They are served from jsDelivr pinned to the checkout's
 * commit, so a URL never changes under a cache; jsDelivr refuses files over
 * 20 MB, so those few go to raw.githubusercontent.com instead.
 *
 * Re-running only redoes thumbnails whose source poster is newer than the output.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const APP = path.resolve(import.meta.dirname, '..')
const SRC = path.resolve(process.argv[2] ?? path.join(APP, 'assets-src/open-ui'))
const OUT = path.join(APP, 'public/rfrnc')
const THUMB_W = 420
const ICON_W = 96
const JSDELIVR_MAX = 20 * 1024 * 1024
// sharp/libvips cannot open Windows paths past 260 chars, and Open UI's folder
// names run long; Node's fs can, so every image goes in as a buffer.
const read = (rel) => fs.readFileSync(path.join(SRC, 'library', rel))

const src = fs.readFileSync(path.join(SRC, 'design/catalog.js'), 'utf8')
const grab = (name, open, close) => {
  const m = src.match(new RegExp(`const ${name}=(\\${open}.*?\\${close});\\s*\\n`, 's'))
  if (!m) throw new Error(`catalog.js: no ${name}`)
  return JSON.parse(m[1])
}
const catalog = grab('catalog', '[', ']')
const icons = grab('icons', '{', '}')
const featured = grab('featured', '[', ']')
const sha = execFileSync('git', ['-C', SRC, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()

fs.mkdirSync(path.join(OUT, 't/i'), { recursive: true })

/** The box around everything that isn't the corner colour, in 0..1000 units. */
async function findCrop(buf) {
  const N = 200
  const { data } = await sharp(buf).removeAlpha().resize(N, N, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true })
  const bg = [data[0], data[1], data[2]]
  let x0 = N, y0 = N, x1 = -1, y1 = -1
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 3
      // 90 summed over RGB ignores the soft drop shadow the phones sit on
      if (Math.abs(data[o] - bg[0]) + Math.abs(data[o + 1] - bg[1]) + Math.abs(data[o + 2] - bg[2]) > 90) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return null
  const pad = 4
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad)
  x1 = Math.min(N - 1, x1 + pad); y1 = Math.min(N - 1, y1 + pad)
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  // a box this close to the whole frame is not a phone on a backdrop: keep it all
  if (w * h > N * N * 0.8) return null
  const k = 1000 / N
  return [Math.round(x0 * k), Math.round(y0 * k), Math.round(w * k), Math.round(h * k)]
}

const fresh = (out, from) => fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(from).mtimeMs
const slugOf = (s) => createHash('sha1').update(s).digest('hex').slice(0, 10)

const items = []
const details = {}
const tagIndex = new Map()
const tagId = (t) => {
  if (!tagIndex.has(t)) tagIndex.set(t, tagIndex.size)
  return tagIndex.get(t)
}

// crops are cached alongside the thumbnails so a re-run doesn't re-measure 2,500 posters
const cropCachePath = path.join(APP, 'assets-src/rfrnc-crops.json')
const cropCache = fs.existsSync(cropCachePath) ? JSON.parse(fs.readFileSync(cropCachePath, 'utf8')) : {}

const media = catalog.filter((r) => r.k !== 'apps' && r.p && r.v)
let done = 0
const queue = [...media]
async function worker() {
  for (let r; (r = queue.shift()); ) {
    const key = `${r.k}-${r.id}`
    const poster = path.join(SRC, 'library', r.p)
    const out = path.join(OUT, 't', `${key}.webp`)
    const buf = read(r.p)
    let crop = cropCache[key]
    if (crop === undefined || !fresh(out, poster)) {
      crop = r.k === 'motion' ? null : await findCrop(buf)
      cropCache[key] = crop
    }
    const meta = await sharp(buf).metadata()
    const W = meta.width, H = meta.height
    const box = crop
      ? { left: Math.round((crop[0] / 1000) * W), top: Math.round((crop[1] / 1000) * H), width: Math.round((crop[2] / 1000) * W), height: Math.round((crop[3] / 1000) * H) }
      : { left: 0, top: 0, width: W, height: H }
    if (!fresh(out, poster)) {
      await sharp(buf).extract(box).resize({ width: THUMB_W }).webp({ quality: 72, effort: 5 }).toFile(out)
    }
    const { dominant } = await sharp(out).stats()
    const vbytes = fs.statSync(path.join(SRC, 'library', r.v)).size
    items.push({
      key,
      k: r.k,
      id: r.id,
      n: r.n,
      t: r.t,
      c: r.c || '',
      g: (r.tags || []).map(tagId),
      // thumbnail aspect as height per 1000 of width: the grid lays out from this
      // before a single image has loaded
      a: Math.round((box.height / box.width) * 1000),
      x: crop || 0,
      s: Math.round((r.s || 0) * 10) / 10,
      v: r.v,
      big: vbytes > JSDELIVR_MAX ? 1 : 0,
      bg: `#${[dominant.r, dominant.g, dominant.b].map((n) => n.toString(16).padStart(2, '0')).join('')}`,
      d8: r.date || 0,
    })
    if (r.d) details[key] = r.d
    if (++done % 100 === 0) process.stdout.write(`\r${done}/${media.length}`)
  }
}
await Promise.all(Array.from({ length: 6 }, worker))
process.stdout.write(`\r${done}/${media.length}\n`)

// app icons, for the app row and the detail header
const apps = {}
for (const r of catalog.filter((r) => r.k === 'apps')) {
  apps[r.n] = { c: r.c || '', n: r.total || 0 }
  const p = icons[r.n]
  if (!p) continue
  const file = `${slugOf(r.n)}.webp`
  const out = path.join(OUT, 't/i', file)
  if (!fresh(out, path.join(SRC, 'library', p))) {
    await sharp(read(p)).resize(ICON_W, ICON_W, { fit: 'cover' }).webp({ quality: 80 }).toFile(out)
  }
  apps[r.n].i = file
}

items.sort((a, b) => b.d8 - a.d8)
const index = {
  sha,
  tags: [...tagIndex.keys()],
  featured: featured.filter((n) => apps[n]),
  apps,
  items: items.map(({ d8: _d8, ...it }) => it),
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index))
fs.writeFileSync(path.join(OUT, 'details.json'), JSON.stringify(details))
fs.writeFileSync(cropCachePath, JSON.stringify(cropCache))

const kb = (f) => Math.round(fs.statSync(path.join(OUT, f)).size / 1024)
console.log(`${items.length} items, ${Object.keys(apps).length} apps, ${tagIndex.size} tags @ ${sha.slice(0, 7)}`)
console.log(`index.json ${kb('index.json')} KB, details.json ${kb('details.json')} KB`)
