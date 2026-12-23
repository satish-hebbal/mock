/**
 * rfrnc's catalog, as scripts/build-rfrnc.mjs writes it.
 *
 * Two files: catalog.json holds everything the grid needs and is fetched at
 * once (it is preloaded from rfrnc.html), details.json holds the long
 * descriptions only the viewer reads and is fetched on first open or when the
 * page goes idle, whichever comes first.
 */

export type Section = 'shots' | 'appsites' | 'motion'

export interface RawItem {
  key: string
  k: Section
  id: string
  /** app */
  n: string
  /** title */
  t: string
  /** category */
  c: string
  /** tag ids into Catalog.tags */
  g: number[]
  /** thumbnail height per 1000 of width */
  a: number
  /** crop of the square source, [x, y, w, h] in 0..1000, or 0 for the whole frame */
  x: [number, number, number, number] | 0
  /** duration, seconds */
  s: number
  /** dominant colour of the thumbnail, painted while it loads; empty for framed ones */
  bg: string
  /** a standard phone, re-framed in Ribbit's iPhone 17 Pro Max: `x` is then its screen */
  f?: 1
  /** a close-up: the rows [from, count] of the full framed canvas the thumbnail keeps */
  fc?: [number, number]
  /** the recording opens on a blank screen: the time, in seconds, of the frame the card shows instead */
  pt?: number
  /** recorded on a watch: kept out of the collection unless the Watches filter is on */
  w?: 1
}

/** Where the phone and its screen sit in a framed thumbnail, in that thumbnail's px. */
export interface Frame {
  W: number
  H: number
  phone: [number, number, number, number]
  screen: [number, number, number, number]
  r: number
  bezel: string
}

export interface Item extends RawItem {
  tags: string[]
  /** lowercased title, app, category and tags, for search */
  hay: string
  /** position in the full catalog, newest first */
  i: number
}

export interface App {
  /** category */
  c: string
  /** how many recordings the app has */
  n: number
  /** icon file under /rfrnc/t/i/ */
  i?: string
}

export interface Catalog {
  frame: Frame
  tags: string[]
  featured: string[]
  apps: Record<string, App>
  items: Item[]
  byKey: Map<string, Item>
  /** tag -> number of items carrying it, most used first */
  tagCounts: [string, number][]
}

export const SECTIONS: { id: Section | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'shots', label: 'Screens' },
  { id: 'appsites', label: 'Sites' },
  { id: 'motion', label: 'Motion' },
]

/** Each section's glass icon (cut from a generated sheet, 96px for sharp 2-4x screens). */
export const sectionIcon = (id: Section | 'all') => `/rfrnc/icons/${id}.webp?v=1`

/*
 * Every visit deals the feed afresh: a random order for this page load (kept
 * while filtering and stepping through, so nothing jumps), with no app twice
 * in a row where another can go between.
 */
function shuffle(items: Item[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  for (let i = 1; i < items.length; i++) {
    if (items[i].n !== items[i - 1].n) continue
    for (let j = i + 1; j < Math.min(items.length, i + 40); j++) {
      if (items[j].n !== items[i - 1].n) {
        ;[items[i], items[j]] = [items[j], items[i]]
        break
      }
    }
  }
}

let catalogP: Promise<Catalog> | null = null

export function loadCatalog(): Promise<Catalog> {
  catalogP ??= fetch('/rfrnc/catalog.json')
    .then((r) => {
      if (!r.ok) throw new Error(`catalog.json: ${r.status}`)
      return r.json()
    })
    .then((raw: { tv?: number; iv?: number; frame: Frame; tags: string[]; featured: string[]; apps: Record<string, App>; items: RawItem[] }) => {
      version = raw.tv ? `?v=${raw.tv}` : ''
      iconVersion = raw.iv ? `?i=${raw.iv}` : version
      const counts = new Map<string, number>()
      const items: Item[] = raw.items.map((it, i) => {
        const tags = it.g.map((g) => raw.tags[g])
        for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1)
        return {
          ...it,
          tags,
          i,
          hay: `${it.t} ${it.n} ${it.c} ${tags.join(' ')}`.toLowerCase(),
        }
      })
      shuffle(items)
      return {
        frame: raw.frame,
        tags: raw.tags,
        featured: raw.featured,
        apps: raw.apps,
        items,
        byKey: new Map(items.map((it) => [it.key, it])),
        tagCounts: [...counts].sort((a, b) => b[1] - a[1]),
      }
    })
  return catalogP
}

let detailsP: Promise<Record<string, string>> | null = null

export function loadDetails(): Promise<Record<string, string>> {
  detailsP ??= fetch('/rfrnc/details.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
  return detailsP
}

export interface Filter {
  section: Section | 'all'
  q: string
  /** picked tags, from any of the filter tabs */
  tags: string[]
  app: string
  /** picked app categories (Finance, Health & Fitness...) */
  cats: string[]
  /** watch recordings only; off, there are none */
  watch: boolean
}

/**
 * Every word must appear somewhere in the item: "spotify carousel" narrows,
 * it does not widen. Cheap enough to run on every keystroke over the whole
 * catalog, since `hay` is built once.
 *
 * Picks combine the way filters usually do: within one kind they widen
 * (Finance or Health), across kinds they narrow (Finance and Onboarding).
 * `kindOf` says which kind a tag belongs to.
 */
export function applyFilter(items: Item[], f: Filter, kindOf: (tag: string) => string = (t) => t): Item[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean)
  const kinds = new Map<string, string[]>()
  for (const t of f.tags) {
    const k = kindOf(t)
    kinds.set(k, [...(kinds.get(k) ?? []), t])
  }
  const anyOf = [...kinds.values()]
  return items.filter(
    (it) =>
      !!it.w === f.watch &&
      (f.section === 'all' || it.k === f.section) &&
      (!f.app || it.n === f.app) &&
      (!f.cats.length || f.cats.includes(it.c)) &&
      anyOf.every((ts) => ts.some((t) => it.tags.includes(t))) &&
      words.every((w) => it.hay.includes(w)),
  )
}

/** a pick from outside the tabs (the search panel, the viewer): one tag or category, as a fresh filter */
export type Pick = Partial<Filter> & { tag?: string; cat?: string }
export function fromPick({ tag, cat, ...rest }: Pick): Partial<Filter> {
  return { ...rest, ...(tag ? { tags: [tag] } : {}), ...(cat ? { cats: [cat] } : {}) }
}

/*
 * Thumbnails are served with a week of cache, so a rebuild that changes them
 * changes their URL too: the catalog carries a version and every image asks
 * for it.
 */
let version = ''
let iconVersion = ''
export const thumbUrl = (it: RawItem) => `/rfrnc/t/${it.key}.webp${version}`
export const iconUrl = (cat: Catalog, app: string) => (cat.apps[app]?.i ? `/rfrnc/t/i/${cat.apps[app].i}${iconVersion}` : null)

const pct = (v: number, of: number) => `${(v / of) * 100}%`

/** A rect of a framed thumbnail as CSS, in percent of the thumbnail. */
function rectStyle(f: Frame, [x, y, w, h]: [number, number, number, number]): React.CSSProperties {
  return { left: pct(x, f.W), top: pct(y, f.H), width: pct(w, f.W), height: pct(h, f.H) }
}

/** The frame of one item: a close-up keeps only some rows, so everything moves up and the box is shorter. */
export function frameOf(f: Frame, it: Item): Frame {
  if (!it.fc) return f
  const [from, rows] = it.fc
  const up = ([x, y, w, h]: [number, number, number, number]): [number, number, number, number] => [x, y - from, w, h]
  return { ...f, H: rows, phone: up(f.phone), screen: up(f.screen) }
}

/** The screen of a framed thumbnail, rounded like the bezel's cutout. */
export const screenStyle = (f: Frame): React.CSSProperties => ({
  ...rectStyle(f, f.screen),
  borderRadius: `${pct(f.r, f.screen[2])} / ${pct(f.r, f.screen[3])}`,
})

/*
 * The feed shows a framed phone without its bezel: just the screen, cut from
 * the same thumbnail, with the screen's own rounded corners. The bezel is kept
 * for the viewer.
 */
function bare(f: Frame) {
  // a few pixels inside the cutout: its edge carries the bezel's dark rim, which would show as an outline
  const IN = 5
  const [x0, sy, w0, sh] = f.screen
  const x = x0 + IN
  const w = w0 - IN * 2
  const top = Math.max(0, sy + IN)
  const bottom = Math.min(f.H, sy + sh - IN)
  return { x, top, w, h: bottom - top, sy, sh, x0, w0 }
}
/** height per 1000 of width, as `a` is, for the screen alone */
export const bareAspect = (frame: Frame, it: Item) => {
  const v = bare(frameOf(frame, it))
  return Math.round((v.h / v.w) * 1000)
}
/** the screen's corner at a card width, measured where the crop sits inside the cutout */
export const bareRadiusPx = (frame: Frame, width: number) => {
  const v = bare(frame)
  return Math.round(((frame.r - (v.x - v.x0)) / v.w) * width)
}
/** the thumbnail, sized and shifted so only its screen shows in the box */
export const bareImgStyle = (f: Frame): React.CSSProperties => {
  const v = bare(f)
  return { width: pct(f.W, v.w), height: pct(f.H, v.h), left: pct(-v.x, v.w), top: pct(-v.top, v.h), maxWidth: 'none' }
}
/** a playing video's screen inside that box (taller than it when the still was cut short) */
export const bareScreenStyle = (f: Frame): React.CSSProperties => {
  const v = bare(f)
  return { left: pct(v.x0 - v.x, v.w), width: pct(v.w0, v.w), top: pct(v.sy - v.top, v.h), height: pct(v.sh, v.h) }
}

/** The bezel, laid over a playing screen so the island and frame sit on top of it. */
export const phoneStyle = (f: Frame): React.CSSProperties => rectStyle(f, f.phone)

/** rfrnc's own media repo, served by jsDelivr and pinned to a tag so every file caches for good */
const MEDIA_CDN = 'https://cdn.jsdelivr.net/gh/satish-hebbal/rfrnc-media@v1'
const MEDIA_BASE = (import.meta.env.VITE_RFRNC_MEDIA as string | undefined)?.replace(/\/+$/, '')

/**
 * Where a recording plays from.
 *
 * Dev streams the local copies through the dev server (see vite.config.ts).
 * Production plays from rfrnc's own media repo through jsDelivr (or
 * VITE_RFRNC_MEDIA, if set), where each recording is kept under its catalog
 * key, e.g. <base>/shots-0654.mp4.
 */
export function videoUrl(_cat: Catalog, it: RawItem): string {
  if (import.meta.env.DEV && !MEDIA_BASE) return `/rfrnc-media/${it.key}.mp4`
  return `${MEDIA_BASE ?? MEDIA_CDN}/${it.key}.mp4`
}

/** For a close-up phone, the side its picture is cut on. */
export const cutSide = (it: RawItem) => (it.fc ? (it.fc[0] === 0 ? 'bottom' : 'top') : undefined)

export const itemPath = (it: RawItem) => `/rfrnc/${it.k}/${it.id}`

export function keyFromPath(pathname: string): string | null {
  const m = /^\/rfrnc\/(shots|appsites|motion)\/([^/]+)\/?$/i.exec(pathname)
  return m ? `${m[1].toLowerCase()}-${decodeURIComponent(m[2])}` : null
}

export function formatDuration(s: number) {
  if (!s) return ''
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return `${m}:${String(r).padStart(2, '0')}`
}

/**
 * The CSS that crops a square recording to the same box its thumbnail was cut
 * from. The frame takes the thumbnail's aspect, and the video is scaled up and
 * shifted inside it so that box fills it exactly.
 */
export function cropStyle(it: RawItem): React.CSSProperties {
  if (!it.x) return { left: 0, top: 0, width: '100%', height: '100%' }
  const [x, y, w, h] = it.x
  return {
    width: `${(1000 / w) * 100}%`,
    height: `${(1000 / h) * 100}%`,
    left: `${(-x / w) * 100}%`,
    top: `${(-y / h) * 100}%`,
  }
}
