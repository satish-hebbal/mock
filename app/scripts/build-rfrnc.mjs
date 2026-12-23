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
 *   catalog.json  everything the grid needs, and nothing it doesn't. The long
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
import { execFile, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'

const APP = path.resolve(import.meta.dirname, '..')
const SRC = path.resolve(process.argv[2] ?? path.join(APP, 'assets-src/open-ui'))
const OUT = path.join(APP, 'public/rfrnc')
// the feed is three columns, so a card is ~420 CSS px wide; at this width the
// phone in it is drawn at the bezel PNG's own resolution
const THUMB_W = 584
// logos are drawn up to 62 CSS px (the search panel's trending row): 256 keeps
// them sharp on a 3x phone, and ICON_V moves their URLs when they're redone
const ICON_W = 256
const ICON_V = 2
// below this an original is too small to stay sharp there, and a better one is looked for
const SHARP_MIN = 180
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

/*
 * Thumbnails carry a version: bumping it rebuilds every one, and the client
 * asks for ?v=<version>, so a week of CDN cache on the old files can't serve
 * stale art. 2: standard phones re-framed in Ribbit's own bezel, crops centred.
 * 4: larger, for the three-column feed, and cut from the video's first frame.
 */
const THUMB_V = 4

/*
 * Ribbit's iPhone 17 Pro Max, as Shots draws it (src/shots/bezels.ts): a
 * 490x1000 PNG with the screen punched out at (25, 22), 440x956, radius 64.
 */
const BEZEL = { file: path.join(APP, 'public/bezzles/iPhone 17 Pro Max.png'), w: 490, h: 1000, sx: 25, sy: 22, sw: 440, sh: 956, r: 64 }

/*
 * Open UI shoots three quarters of its phones in one mockup, always in the
 * same place in the square: body from 297.5 to 702.5 across (so centred), the
 * drop shadow trailing right to ~721, and the screen at x 312.5-687.5,
 * y 93.8-906.3. Measured off the posters with a white screen. The crop finder
 * sees that mockup as a 485-500 wide box at (275, 55) because it includes the
 * shadow, which is also why those cards used to sit left of centre.
 *
 * Those get their screen cut out, inset a unit to drop the mockup's own black
 * edge, and put in Ribbit's bezel instead. The screen's aspect (810/373 =
 * 2.172) matches the 17 Pro Max's (2.173), so nothing is stretched.
 */
const OPENUI_SCREEN = [313.5, 95, 373, 810]

/*
 * The rest of the phones are close-ups of a bigger phone in the same frame,
 * cut off by the poster's edge: the top ~70% of the screen (box found at
 * y 85), or the bottom ~70% (box found at y 0). Its screen runs x 213.8-786.3
 * in both, from y 128.8 down in the first and up to y 871.3 in the second;
 * the height that is off the poster follows from the phone's aspect. Those
 * are drawn as the same close-up of our phone, cut at the same edge.
 */
const CLOSE_W = 571
const CLOSE_H = Math.round(CLOSE_W * 2.172)
const CLOSE_TOP = [214.5, 129.5, CLOSE_W, CLOSE_H]
const CLOSE_BOTTOM = [214.5, 870.5 - CLOSE_H, CLOSE_W, CLOSE_H]

/** Which of Open UI's phone mockups a measured box is, if any: the screen's rect and where the poster cuts it. */
function mockupOf(c) {
  if (!c) return null
  const [x, y, w, h] = c
  // the shadowless variant of the full phone measures narrower and shorter
  if (x === 275 && y === 55 && w >= 440 && w <= 500 && h >= 880 && h <= 925) return { screen: OPENUI_SCREEN, cut: null }
  if ((x === 165 || x === 160) && w >= 660 && w <= 770) {
    if (y === 85 && h === 915) return { screen: CLOSE_TOP, cut: 'bottom' }
    // a box the full height of the poster is a phone cut at both ends: not this one
    if (y === 0 && h >= 900 && h <= 980) return { screen: CLOSE_BOTTOM, cut: 'top' }
  }
  return null
}

/*
 * Every Apple Watch recording is shot in one mockup too, and nothing else has
 * its box. rfrnc carries no watch recordings at all, so these are dropped
 * before the catalog is written.
 */
const isWatch = (c) => !!c && c[0] === 155 && c[2] === 690

/** The framed thumbnail's geometry, in its own px: the phone on a transparent tile with room round it. */
const T = (() => {
  const W = THUMB_W
  const pw = Math.round(W * 0.84)
  const s = pw / BEZEL.w
  const ph = Math.round(BEZEL.h * s)
  const pad = Math.round(W * 0.08)
  const px = Math.round((W - pw) / 2)
  return {
    W,
    H: ph + pad * 2,
    phone: [px, pad, pw, ph],
    screen: [px + Math.floor(BEZEL.sx * s), pad + Math.floor(BEZEL.sy * s), Math.ceil(BEZEL.sw * s) + 1, Math.ceil(BEZEL.sh * s) + 1],
    r: Math.round(BEZEL.r * s),
  }
})()

/**
 * The rows of the framed canvas a mockup keeps: all of it for a whole phone,
 * or for a close-up, the side the poster shows, cut where the poster cuts.
 */
function keptRows({ screen: [, y, , h], cut }) {
  const [, sy, , sh] = T.screen
  if (cut === 'bottom') return [0, Math.round(sy + ((1000 - y) / h) * sh)]
  if (cut === 'top') {
    const top = Math.round(sy + ((0 - y) / h) * sh)
    return [top, T.H - top]
  }
  return [0, T.H]
}

/*
 * The posters are 800px squares, so a phone's screen in one is only 300px
 * across. The recordings are mostly 2000px and open on the same frame, so the
 * first frame is the sharper source. It is only used when it really is the
 * poster's picture (Motion's posters are designed covers, not frames) and has
 * more pixels; without ffmpeg everything falls back to the poster.
 *
 * ffmpeg has to seek in an MP4, so it can't be piped one, and it can't open
 * Open UI's longest paths on Windows: it reads a short-named copy instead.
 */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rfrnc-'))
const tiny = (b) => sharp(b).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer()
let sharper = 0
async function sharpest(key, video, poster, posterW) {
  const tmp = path.join(TMP, `${key}.mp4`)
  try {
    fs.writeFileSync(tmp, read(video))
    const { stdout } = await promisify(execFile)('ffmpeg', ['-v', 'error', '-i', tmp, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { encoding: 'buffer', maxBuffer: 1 << 27 })
    const m = await sharp(stdout).metadata()
    if (m.width <= posterW || Math.abs(m.width - m.height) > 2) return poster
    const [a, b] = await Promise.all([tiny(poster), tiny(stdout)])
    let d = 0
    for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i])
    if (d / a.length > 4) return poster
    sharper++
    return stdout
  } catch {
    return poster
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

/*
 * Some recordings open on a blank screen: an app still loading, a fade up from
 * white or black. Open UI's poster is that first frame, so the card would be
 * an empty phone. Each framed poster is measured on its screen (below the
 * status bar, clear of the rounded corners); if there is next to nothing on
 * it, a few later frames are measured too and the busiest one is used. Its
 * time goes into the item as `pt`, so the card's video starts there as well.
 * Choices are cached in assets-src/rfrnc-frames.json: a number is the frame's
 * time, null means the poster stays.
 */
// v2: every recording is judged on interface detail, not only blank ones
const framesPath = path.join(APP, 'assets-src/rfrnc-frames-v2.json')
const frameCache = fs.existsSync(framesPath) ? JSON.parse(fs.readFileSync(framesPath, 'utf8')) : {}
const BLANK = 6
async function screenDetail(buf, mock) {
  try {
    const { width: W, height: H } = await sharp(buf).metadata()
    const [x, y, w, h] = mock.screen
    const y0 = Math.max(0, y + h * 0.08), y1 = Math.min(1000, y + h * 0.95)
    const box = { left: Math.round(((x + w * 0.07) / 1000) * W), top: Math.round((y0 / 1000) * H), width: Math.round(((w * 0.86) / 1000) * W), height: Math.round(((y1 - y0) / 1000) * H) }
    if (box.height < 20 || box.width < 20) return 99
    // edges, not contrast: text, icons and controls are what a screen shows; haze, blur and photos score low
    const g = await sharp(buf).extract(box).flatten({ background: '#000' }).greyscale().resize(160, 160, { fit: 'fill' }).png().toBuffer()
    const edges = await sharp(g)
      .convolve({ width: 3, height: 3, kernel: [0, -1, 0, -1, 4, -1, 0, -1, 0], offset: 128 })
      .png()
      .toBuffer()
    return (await sharp(edges).stats()).channels[0].stdev
  } catch {
    return 99
  }
}
async function frameAt(tmp, t) {
  const { stdout } = await promisify(execFile)('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', tmp, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { encoding: 'buffer', maxBuffer: 1 << 27 })
  return stdout.length ? stdout : null
}
let relit = 0
let judged = 0
/** The busiest of a few frames after the start, with its time, or null if none has anything on it either. */
async function liveliest(key, video, mock, only) {
  const tmp = path.join(TMP, `${key}-f.mp4`)
  try {
    fs.writeFileSync(tmp, read(video))
    const { stdout } = await promisify(execFile)('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', tmp], { encoding: 'utf8' })
    const dur = Number(stdout.trim()) || 0
    const times = only != null ? [only] : [0.15, 0.3, 0.45, 0.6, 0.75].map((f) => +(dur * f).toFixed(2)).filter((t) => t > 0.3 && t < dur - 0.2)
    let best = null
    for (const t of times) {
      const f = await frameAt(tmp, t)
      if (!f) continue
      const m = await sharp(f).metadata()
      // a frame only stands in for the poster if it is laid out like one
      if (Math.abs(m.width - m.height) > 2) return null
      const d = await screenDetail(f, mock)
      if (!best || d > best.d) best = { buf: f, t, d }
    }
    return best
  } catch {
    return null
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

let bezelBuf = null
async function framedThumb(buf, W, H, mock, out) {
  const [x, y, w, h] = mock.screen
  const [sx, sy, sw, sh] = T.screen
  // the part of the screen that is on the poster, and where it lands on ours
  const y0 = Math.max(0, y), y1 = Math.min(1000, y + h)
  const top = Math.round(((y0 - y) / h) * sh)
  const tall = Math.round(((y1 - y0) / h) * sh)
  const piece = await sharp(buf)
    .extract({ left: Math.round((x / 1000) * W), top: Math.round((y0 / 1000) * H), width: Math.round((w / 1000) * W), height: Math.round(((y1 - y0) / 1000) * H) })
    .resize(sw, tall, { fit: 'fill' })
    .png()
    .toBuffer()
  const mask = Buffer.from(`<svg width="${sw}" height="${sh}"><rect width="${sw}" height="${sh}" rx="${T.r}" ry="${T.r}"/></svg>`)
  const screen = await sharp({ create: { width: sw, height: sh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } })
    .composite([{ input: piece, left: 0, top }, { input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer()
  bezelBuf ??= await sharp(BEZEL.file).resize(T.phone[2], T.phone[3], { fit: 'fill' }).png().toBuffer()
  const whole = await sharp({ create: { width: T.W, height: T.H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: screen, left: sx, top: sy },
      { input: bezelBuf, left: T.phone[0], top: T.phone[1] },
    ])
    .png()
    .toBuffer()
  const [from, rows] = keptRows(mock)
  await sharp(whole)
    .extract({ left: 0, top: from, width: T.W, height: rows })
    .webp({ quality: 74, alphaQuality: 80, effort: 6 })
    .toFile(out)
}

/**
 * Everything else keeps its own device, but the box is made symmetric about
 * the centre line, which is where every mockup is placed: what pushed the box
 * wider on the right was the shadow, not the device.
 */
function centred(c) {
  if (!c) return c
  const [x, y, w, h] = c
  return x < 500 && x + w > 1000 - x ? [x, y, 1000 - 2 * x, h] : c
}

const items = []
const paths = {}
const details = {}
const tagIndex = new Map()
const tagId = (t) => {
  if (!tagIndex.has(t)) tagIndex.set(t, tagIndex.size)
  return tagIndex.get(t)
}

// measured crops are cached so a re-run doesn't re-measure 2,500 posters
const cropCachePath = path.join(APP, 'assets-src/rfrnc-crops.json')
const cropCache = fs.existsSync(cropCachePath) ? JSON.parse(fs.readFileSync(cropCachePath, 'utf8')) : {}
const stampPath = path.join(OUT, 't/.version')
const stale = !fs.existsSync(stampPath) || fs.readFileSync(stampPath, 'utf8').trim() !== String(THUMB_V)

const media = catalog.filter((r) => r.k !== 'apps' && r.p && r.v)
let done = 0
let framedCount = 0
const queue = [...media]
async function worker() {
  for (let r; (r = queue.shift()); ) {
    const key = `${r.k}-${r.id}`
    const poster = path.join(SRC, 'library', r.p)
    const out = path.join(OUT, 't', `${key}.webp`)
    const rebuild = stale || !fresh(out, poster)
    let buf = read(r.p)
    let crop = Array.isArray(cropCache[key]) || cropCache[key] === null ? cropCache[key] : undefined
    if (crop === undefined || !fresh(out, poster)) {
      crop = r.k === 'motion' ? null : await findCrop(buf)
      cropCache[key] = crop
    }
    if (rebuild && r.k !== 'motion') buf = await sharpest(key, r.v, buf, (await sharp(buf).metadata()).width)
    const mock = mockupOf(crop)
    let redo = rebuild
    let pt = 0
    if (mock) {
      const known = frameCache[key]
      if (typeof known === 'number') {
        pt = known
        if (rebuild) buf = (await liveliest(key, r.v, mock, known))?.buf ?? buf
      } else if (known === undefined) {
        // the opening frame keeps its place only if no later moment shows more
        const own = await screenDetail(buf, mock)
        const best = await liveliest(key, r.v, mock)
        const live = best && (best.d > own * 1.05 || own < BLANK) ? best : null
        frameCache[key] = live ? live.t : null
        // saved as it goes, so a stopped build keeps what it has judged
        if (++judged % 100 === 0) fs.writeFileSync(framesPath, JSON.stringify(frameCache))
        if (live) {
          buf = live.buf
          pt = live.t
          redo = true
          relit++
        }
      }
    }
    const meta = await sharp(buf).metadata()
    const W = meta.width, H = meta.height
    const framed = !!mock
    let a, x, fc
    if (mock) {
      framedCount++
      if (redo) await framedThumb(buf, W, H, mock, out)
      const [from, rows] = keptRows(mock)
      a = Math.round((rows / T.W) * 1000)
      // the video is cropped to the same screen the thumbnail was cut from,
      // which for a close-up runs off the poster: that part is simply never seen
      x = mock.screen
      if (mock.cut) fc = [from, rows]
    } else {
      const c = centred(crop)
      const box = c
        ? { left: Math.round((c[0] / 1000) * W), top: Math.round((c[1] / 1000) * H), width: Math.round((c[2] / 1000) * W), height: Math.round((c[3] / 1000) * H) }
        : { left: 0, top: 0, width: W, height: H }
      if (rebuild) await sharp(buf).extract(box).resize({ width: THUMB_W }).webp({ quality: 72, effort: 5 }).toFile(out)
      // thumbnail aspect as height per 1000 of width: the grid lays out from
      // this before a single image has loaded
      a = Math.round((box.height / box.width) * 1000)
      x = c || 0
    }
    const { dominant } = await sharp(out).stats()
    paths[key] = r.v
    items.push({
      key,
      k: r.k,
      id: r.id,
      n: r.n,
      t: r.t,
      c: r.c || '',
      g: (r.tags || []).map(tagId),
      a,
      x,
      ...(framed ? { f: 1 } : {}),
      ...(fc ? { fc } : {}),
      ...(pt ? { pt } : {}),
      ...(isWatch(x) ? { w: 1 } : {}),
      s: Math.round((r.s || 0) * 10) / 10,
      // a framed card sits on the page's own tile colour, so it has none of its own
      bg: framed ? '' : `#${[dominant.r, dominant.g, dominant.b].map((n) => n.toString(16).padStart(2, '0')).join('')}`,
      d8: r.date || 0,
    })
    if (r.d) details[key] = r.d
    if (++done % 100 === 0) process.stdout.write(`\r${done}/${media.length}`)
  }
}
await Promise.all(Array.from({ length: 6 }, worker))
process.stdout.write(`\r${done}/${media.length} (${framedCount} in the bezel, ${sharper} cut from video, ${relit} first frames swapped for a busier moment)\n`)
fs.writeFileSync(framesPath, JSON.stringify(frameCache))
fs.writeFileSync(stampPath, String(THUMB_V))
fs.rmSync(TMP, { recursive: true, force: true })

/*
 * Icons, for every name that has recordings: the cards, the viewer and the
 * app pages all show one, and a letter in a grey square reads as missing.
 *
 * Open UI's icon list only covers App Store apps, so most brands and sites
 * fell through. In order of preference:
 *
 *   1. the App Store icon Open UI ships for apps;
 *   2. the brand icon (Motion's "Product Icon") or favicon (Sites) its own
 *      records point at, already in the checkout next to the videos;
 *   3. a 128px icon for the brand's domain from Google's favicon service,
 *      also used to replace a local icon too small to stay sharp;
 *   4. the App Store's own search, matched on the name.
 *
 * Downloads are cached in assets-src/rfrnc-icons so a rebuild runs offline,
 * and so are misses, so a name with no icon anywhere isn't asked about again.
 */
const ICON_CACHE = path.join(APP, 'assets-src/rfrnc-icons')
fs.mkdirSync(ICON_CACHE, { recursive: true })
const missPath = path.join(ICON_CACHE, 'misses.json')
const misses = fs.existsSync(missPath) ? JSON.parse(fs.readFileSync(missPath, 'utf8')) : {}

const unquote = (v) => (typeof v === 'string' ? v.replace(/^"+|"+$/g, '').trim() : '')
const hostOf = (v) => unquote(v).replace(/^https?:\/\//, '').split(/[/?#]/)[0].replace(/^www\./, '').toLowerCase()
const parseIcon = (v) => {
  try {
    const o = JSON.parse(v)
    return o?.src ? { src: o.src, w: o.pixelWidth || 0 } : null
  } catch {
    return null
  }
}

/*
 * Open UI's "Product Link" is sometimes wherever the case study was published
 * (an award page, an ad archive, a logo database) rather than the brand, and
 * its "Product Icon" is then that host's favicon: QSAM came out as the Red Dot
 * logo. Links to these hosts are ignored, and the few brands checked by hand
 * get their real site or, with no site anywhere, their mark cut from their own
 * poster (in 0..1000 of the poster).
 */
const HOSTS = new Set(['red-dot.org', 'adsoftheworld.com', 'brandfetch.com', 'behance.net', 'dribbble.com'])
const BRAND_DOMAIN = { QSAM: 'quangsan.museum' }
const BRAND_MARK = { 'The Rampant Club': { item: 'motion-183', box: [205, 195, 280, 280] } }

// what Open UI's own records know about each name: an icon on disk, and a domain
const known = new Map()
/** names whose Open UI icon is a host's favicon, wherever Open UI lists it */
const distrusted = new Set([...Object.keys(BRAND_DOMAIN), ...Object.keys(BRAND_MARK)])
for (const section of ['motion', 'appsites']) {
  for (const rec of JSON.parse(fs.readFileSync(path.join(SRC, 'library/index', `${section}.json`), 'utf8'))) {
    const f = rec.fields || {}
    const icon = parseIcon(f['Product Icon'] ?? f.Favicon)
    const file = icon && rec.media?.find((m) => m.url === icon.src)?.file
    let domain = hostOf(f['Product Link'] ?? f['Website link'])
    const k = known.get(rec.app) ?? { file: null, w: 0, domain: '' }
    if (HOSTS.has(domain) || BRAND_DOMAIN[rec.app] || BRAND_MARK[rec.app]) {
      // the link names a host, not the brand: neither it nor its favicon is theirs
      distrusted.add(rec.app)
      domain = BRAND_DOMAIN[rec.app] ?? ''
      k.domain = domain
      known.set(rec.app, k)
      continue
    }
    if (file && icon.w > k.w && fs.existsSync(path.join(SRC, 'library', file))) Object.assign(k, { file, w: icon.w })
    if (domain && !k.domain) k.domain = domain
    known.set(rec.app, k)
  }
}

async function download(url) {
  try {
    // a site that never answers would hold a worker forever
    const r = await fetch(url, { headers: { 'User-Agent': 'rfrnc-catalog-build' }, signal: AbortSignal.timeout(8000) })
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null
  } catch {
    return null
  }
}
/**
 * Pull the largest PNG out of an .ico, which sharp cannot read. Modern
 * favicons almost always store their big sizes as embedded PNG; old BMP-only
 * ones give nothing back and count as missing.
 */
function unIco(buf) {
  if (!buf || buf.length < 6 || buf.readUInt32LE(0) !== 0x00010000) return buf
  let best = null
  for (let i = 0, n = buf.readUInt16LE(4); i < n; i++) {
    const e = 6 + i * 16
    const w = buf[e] || 256
    const len = buf.readUInt32LE(e + 8)
    const off = buf.readUInt32LE(e + 12)
    const data = buf.subarray(off, off + len)
    if (data.subarray(0, 4).toString('latin1') === '\x89PNG' && (!best || w > best.w)) best = { w, data }
  }
  return best ? Buffer.from(best.data) : null
}

/** SVG favicons are drawn as pictures big enough to stay sharp; anything else passes through. */
async function raster(buf) {
  if (!buf) return null
  const head = buf.subarray(0, 512).toString('utf8')
  if (!/<svg[\s>]/i.test(head) && !/^\s*<\?xml/.test(head)) return buf
  try {
    return await sharp(buf, { density: 1200 }).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  } catch {
    return null
  }
}

/** The biggest icon a site's web app manifest lists (these are often 512px). */
async function fromManifest(domain, html) {
  const href = /<link\b[^>]*rel=["']manifest["'][^>]*>/i.exec(html)?.[0].match(/href=["']([^"']+)["']/i)?.[1]
  if (!href) return null
  const base = new URL(href, `https://${domain}/`)
  const raw = await download(base.href)
  let list = []
  try {
    list = JSON.parse(raw?.toString('utf8') ?? '{}').icons ?? []
  } catch {
    return null
  }
  const big = list
    .map((i) => ({ src: i.src, w: Math.max(...String(i.sizes ?? '0').split(/\s+/).map((x) => Number(x.split('x')[0]) || 0)), maskable: /maskable/.test(i.purpose ?? '') }))
    .filter((i) => i.src && !i.maskable)
    .sort((a, b) => b.w - a.w)[0]
  return big ? raster(unIco(await download(new URL(big.src, base).href))) : null
}

/** The icons a site's own homepage links to, biggest declared first. */
async function fromHomepage(domain, { og = true, manifest = false } = {}) {
  const html = await download(`https://${domain}/`)
  if (!html) return null
  if (manifest) {
    const m = await fromManifest(domain, html.toString('utf8'))
    if (m && (await size(m)) >= SHARP_MIN) return m
  }
  const links = [...html.toString('utf8').matchAll(/<link\b[^>]*>/gi)]
    .map((m) => m[0])
    .filter((t) => /rel=["'][^"']*icon[^"']*["']/i.test(t))
    .map((t) => ({ href: /href=["']([^"']+)["']/i.exec(t)?.[1], size: Number(/sizes=["'](\d+)/i.exec(t)?.[1] ?? 0) + (/apple-touch/i.test(t) ? 180 : 0) }))
    .filter((l) => l.href)
    .sort((x, y) => y.size - x.size)
  for (const l of links) {
    const buf = await raster(unIco(await download(new URL(l.href, `https://${domain}/`).href)))
    if (buf && (await size(buf)) >= 32) return buf
  }
  if (!og) return null
  // no icon at all (a portfolio with rel=icon "data:,", say): its share image
  // is the next most deliberate picture of the brand, cut to its centre
  const share = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html.toString('utf8'))?.[1]
  const img = share ? await download(new URL(share, `https://${domain}/`).href) : null
  if (!img) return null
  try {
    const m = await sharp(img).metadata()
    const side = Math.min(m.width, m.height)
    return await sharp(img)
      .extract({ left: Math.floor((m.width - side) / 2), top: Math.floor((m.height - side) / 2), width: side, height: side })
      .png()
      .toBuffer()
  } catch {
    return null
  }
}

async function size(buf) {
  try {
    const m = await sharp(buf).metadata()
    return Math.min(m.width || 0, m.height || 0)
  } catch {
    return 0
  }
}
async function fromDomain(domain, px = 128) {
  const buf = await download(
    `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent('https://' + domain)}&size=${px}`,
  )
  return buf && (await size(buf)) >= 48 ? buf : null
}
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
async function fromAppStore(name, { big = false } = {}) {
  const r = await download(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=software&limit=5`)
  if (!r) return null
  let results = []
  try {
    results = JSON.parse(r.toString('utf8')).results ?? []
  } catch {
    return null
  }
  const n = norm(name)
  const hit = results.find((x) => {
    const t = norm(x.trackName ?? '')
    return n.length > 2 && (t === n || t.startsWith(n) || norm(x.sellerName ?? '').startsWith(n))
  })
  if (!hit?.artworkUrl512) return null
  // the App Store serves the same artwork at any size its URL names
  return (big && (await download(hit.artworkUrl512.replace(/\/\d+x\d+bb\.\w+$/, '/1024x1024bb.png')))) || download(hit.artworkUrl512)
}

/**
 * How sharp an image really is, in pixels: the smallest size it can be shrunk
 * to and grown back from without losing anything. A 256px file that is a
 * 32px favicon blown up scores 32, so size alone can't pass a blurry one off
 * as an upgrade.
 */
async function sharpness(buf) {
  try {
    const n = Math.min(await size(buf), 512)
    if (!n) return 0
    const base = await sharp(buf).resize(n, n, { fit: 'fill' }).flatten({ background: '#808080' }).removeAlpha().raw().toBuffer()
    for (const s of [16, 24, 32, 48, 64, 96, 128, 180, 256, 384]) {
      if (s >= n) break
      const back = await sharp(base, { raw: { width: n, height: n, channels: 3 } }).resize(s, s, { kernel: 'lanczos3' }).resize(n, n, { kernel: 'lanczos3' }).raw().toBuffer()
      let d = 0
      for (let i = 0; i < base.length; i++) d += Math.abs(base[i] - back[i])
      if (d / base.length < 2.2) return s
    }
    return n
  } catch {
    return 0
  }
}

/** Whether two pictures show the same mark: compared small, on white, cropped to what's drawn. */
async function looksLike(a, b) {
  const tiny = async (buf) => {
    const flat = await sharp(buf).flatten({ background: '#ffffff' }).png().toBuffer()
    const t = await sharp(flat).trim({ threshold: 12 }).toBuffer().catch(() => flat)
    return sharp(t).resize(20, 20, { fit: 'fill' }).removeAlpha().raw().toBuffer()
  }
  try {
    const [x, y] = await Promise.all([tiny(a), tiny(b)])
    let d = 0
    for (let i = 0; i < x.length; i++) d += Math.abs(x[i] - y[i])
    return d / x.length / 255 < 0.2
  } catch {
    return false
  }
}

// the App Store search allows ~20 calls a minute: upgrades queue for it
let storeTurn = Promise.resolve()
const storeSlot = () => (storeTurn = storeTurn.then(() => new Promise((r) => setTimeout(r, 3200))))

/**
 * A sharper copy of a logo whose original is too small, from (in order) the
 * brand's own web app manifest and homepage icons, Google's favicon service
 * at 256px, and the App Store at 1024px. The site's own icons are trusted as
 * the brand's; an App Store match goes by name, so it's kept only if it looks
 * like the logo it replaces. Whatever is sharpest wins, if it's sharper than
 * what was there.
 */
async function sharpLogo(name, buf) {
  // flat logos shrink without loss, so sharpness only ranks candidates; size decides who needs one
  if (buf && (await size(buf)) >= SHARP_MIN) return buf
  const have = buf ? await sharpness(buf) : 0
  const cached = path.join(ICON_CACHE, `${slugOf(name)}@hi.png`)
  if (fs.existsSync(cached)) return fs.readFileSync(cached)
  if (misses[`hi:${name}`] || distrusted.has(name)) return buf
  const domain = known.get(name)?.domain
  const found = []
  if (domain) {
    found.push(await fromHomepage(domain, { og: false, manifest: true }), await fromDomain(domain, 256))
  }
  await storeSlot()
  const store = await fromAppStore(name, { big: true })
  if (store && buf && (await looksLike(store, buf))) found.push(store)
  // the biggest real image wins, as long as it is a real step up; sharpness breaks ties
  let best = null
  let bestPx = Math.max(buf ? await size(buf) : 0, SHARP_MIN - 1)
  let bestS = have
  for (const f of found) {
    if (!f) continue
    const px = await size(f)
    const s = await sharpness(f)
    if (px > bestPx || (px === bestPx && s > bestS)) [best, bestPx, bestS] = [f, px, s]
  }
  if (!best) {
    misses[`hi:${name}`] = true
    return buf
  }
  fs.writeFileSync(cached, await sharp(best).png().toBuffer())
  upgraded.push(`${name} ${buf ? await size(buf) : 0}px→${bestPx}px`)
  return best
}
const upgraded = []

/** An icon for `name` as a buffer, from wherever has one, sharp enough for its biggest use, or null. */
async function iconFor(name) {
  return sharpLogo(name, await iconFrom(name))
}
async function iconFrom(name) {
  if (icons[name] && !distrusted.has(name)) {
    const own = unIco(read(icons[name]))
    if (own && (await size(own))) return own
  }
  const cached = path.join(ICON_CACHE, `${slugOf(name)}.png`)
  if (fs.existsSync(cached)) return fs.readFileSync(cached)
  const mark = BRAND_MARK[name]
  if (mark) {
    const it = catalog.find((r) => `${r.k}-${r.id}` === mark.item)
    const buf = read(it.p)
    const m = await sharp(buf).metadata()
    const [x, y, w, h] = mark.box.map((v, i) => Math.round((v / 1000) * (i % 2 ? m.height : m.width)))
    return sharp(buf).extract({ left: x, top: y, width: w, height: h }).png().toBuffer()
  }
  const k = known.get(name)
  // some favicons are .ico, which sharp cannot read: those count as missing
  let local = k?.file ? unIco(read(k.file)) : null
  const localSize = local ? await size(local) : 0
  if (!localSize) local = null
  if (local && localSize >= 96) return local
  if (misses[name]) return local
  let got = BRAND_DOMAIN[name] ? await fromHomepage(BRAND_DOMAIN[name]) : null
  got ??= k?.domain ? await fromDomain(k.domain) : null
  if (!got || (local && (await size(got)) <= (await size(local)))) got = null
  got ??= local || !k?.domain ? null : await fromHomepage(k.domain)
  got ??= local ? null : await fromAppStore(name)
  if (got) {
    fs.writeFileSync(cached, await sharp(got).png().toBuffer())
    return got
  }
  misses[name] = true
  return local
}

const apps = {}
for (const r of catalog.filter((r) => r.k === 'apps')) apps[r.n] = { c: r.c || '', n: r.total || 0 }
const names = [...new Set(items.map((it) => it.n))]
for (const it of items) apps[it.n] ??= { c: it.c || '', n: 0 }
for (const n of Object.keys(apps)) if (!apps[n].n) apps[n].n = items.filter((it) => it.n === n).length
let fetched = 0
const iconQueue = [...names, ...Object.keys(apps).filter((n) => !names.includes(n))]
async function iconWorker() {
  for (let name; (name = iconQueue.shift()); ) {
    const file = `${slugOf(name)}.webp`
    const out = path.join(OUT, 't/i', file)
    // read from a buffer: sharp(path) keeps the file open on Windows, and the rewrite below then fails
    const small = fs.existsSync(out) && ((await sharp(fs.readFileSync(out)).metadata()).width ?? 0) < ICON_W
    // a small source not yet looked past gets another try, even when its webp is already full size
    const lowSource =
      !fs.existsSync(path.join(ICON_CACHE, `${slugOf(name)}@hi.png`)) &&
      !misses[`hi:${name}`] &&
      (await size((await iconFrom(name)) ?? Buffer.alloc(0))) < SHARP_MIN
    if (!fs.existsSync(out) || small || lowSource || stale || !icons[name] || distrusted.has(name)) {
      const before = fs.existsSync(path.join(ICON_CACHE, `${slugOf(name)}.png`))
      const buf = await iconFor(name)
      if (!buf) {
        if (process.env.RFRNC_DEBUG) console.log(`\nno icon: ${name}`, known.get(name))
        continue
      }
      if (!before && fs.existsSync(path.join(ICON_CACHE, `${slugOf(name)}.png`))) fetched++
      try {
        const webp = await sharp(buf)
          .resize(ICON_W, ICON_W, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
          .webp({ quality: 90, alphaQuality: 100, effort: 5 })
          .toBuffer()
        fs.writeFileSync(out, webp)
      } catch (err) {
        if (process.env.RFRNC_DEBUG) console.log(`\nunreadable icon: ${name}: ${err.message}`)
        // a failed rewrite still leaves the old logo, which beats none
        if (!fs.existsSync(out)) continue
      }
    }
    apps[name].i = file
  }
}
await Promise.all(Array.from({ length: 6 }, iconWorker))
fs.writeFileSync(missPath, JSON.stringify(misses, null, 1))
const noIcon = names.filter((n) => !apps[n]?.i)

// no watch recordings: out of the catalog, the descriptions and the path map
for (let i = items.length - 1; i >= 0; i--) {
  if (!items[i].w) continue
  delete details[items[i].key]
  delete paths[items[i].key]
  items.splice(i, 1)
}
items.sort((a, b) => b.d8 - a.d8)
const index = {
  tv: THUMB_V,
  iv: ICON_V,
  // where the screen and the phone sit inside a framed thumbnail, so the grid
  // and the viewer can lay a video and the bezel over it in the same place
  frame: { W: T.W, H: T.H, phone: T.phone, screen: T.screen, r: T.r, bezel: '/bezzles/iPhone%2017%20Pro%20Max.png' },
  tags: [...tagIndex.keys()],
  featured: featured.filter((n) => apps[n]),
  apps,
  items: items.map(({ d8: _d8, ...it }) => it),
}
fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify(index))
fs.writeFileSync(path.join(OUT, 'details.json'), JSON.stringify(details))
fs.writeFileSync(cropCachePath, JSON.stringify(cropCache))

const kb = (f) => Math.round(fs.statSync(path.join(OUT, f)).size / 1024)
// where each recording lives in the local library: for the dev server and the media scripts only, never published
fs.writeFileSync(path.join(APP, 'assets-src/rfrnc-paths.json'), JSON.stringify(paths))
console.log(`${items.length} items, ${Object.keys(apps).length} apps, ${tagIndex.size} tags @ ${sha.slice(0, 7)}`)
console.log(`icons: ${names.length - noIcon.length}/${names.length} names (${fetched} downloaded this run)`)
if (upgraded.length) console.log(`sharper logos: ${upgraded.join(', ')}`)
if (noIcon.length) console.log(`no icon anywhere: ${noIcon.join(', ')}`)
console.log(`catalog.json ${kb('catalog.json')} KB, details.json ${kb('details.json')} KB`)
