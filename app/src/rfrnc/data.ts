/**
 * rfrnc's catalog, as scripts/build-rfrnc.mjs writes it.
 *
 * Two files: index.json holds everything the grid needs and is fetched at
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
  /** video path inside Open UI's library/ */
  v: string
  /** over jsDelivr's 20 MB limit */
  big: 0 | 1
  /** dominant colour of the thumbnail, painted while it loads */
  bg: string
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
  /** item count in Open UI */
  n: number
  /** icon file under /rfrnc/t/i/ */
  i?: string
}

export interface Catalog {
  sha: string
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

let catalogP: Promise<Catalog> | null = null

export function loadCatalog(): Promise<Catalog> {
  catalogP ??= fetch('/rfrnc/index.json')
    .then((r) => {
      if (!r.ok) throw new Error(`index.json: ${r.status}`)
      return r.json()
    })
    .then((raw: { sha: string; tags: string[]; featured: string[]; apps: Record<string, App>; items: RawItem[] }) => {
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
      return {
        sha: raw.sha,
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
  tag: string
  app: string
}

/**
 * Every word must appear somewhere in the item: "spotify carousel" narrows,
 * it does not widen. Cheap enough to run on every keystroke over the whole
 * catalog, since `hay` is built once.
 */
export function applyFilter(items: Item[], f: Filter): Item[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean)
  return items.filter(
    (it) =>
      (f.section === 'all' || it.k === f.section) &&
      (!f.app || it.n === f.app) &&
      (!f.tag || it.tags.includes(f.tag)) &&
      words.every((w) => it.hay.includes(w)),
  )
}

export const thumbUrl = (it: RawItem) => `/rfrnc/t/${it.key}.webp`
export const iconUrl = (cat: Catalog, app: string) => (cat.apps[app]?.i ? `/rfrnc/t/i/${cat.apps[app].i}` : null)

const encPath = (p: string) => p.split('/').map(encodeURIComponent).join('/')
const MEDIA_OVERRIDE = import.meta.env.VITE_RFRNC_MEDIA as string | undefined

/**
 * Where a recording plays from.
 *
 * Dev streams the local checkout through the dev server (see vite.config.ts).
 * Production pins jsDelivr to the exact Open UI commit the catalog was built
 * from, so URLs are immutable and cache forever; the handful of files jsDelivr
 * will not serve (over 20 MB) go to raw GitHub at the same commit.
 */
export function videoUrl(cat: Catalog, it: RawItem): string {
  const p = encPath(it.v)
  if (MEDIA_OVERRIDE) return MEDIA_OVERRIDE + p
  if (import.meta.env.DEV) return `/rfrnc-media/${p}`
  return it.big
    ? `https://raw.githubusercontent.com/21ar/open-ui/${cat.sha}/library/${p}`
    : `https://cdn.jsdelivr.net/gh/21ar/open-ui@${cat.sha}/library/${p}`
}

/** Open UI's own write-up for an item, on GitHub. */
export const guideUrl = (it: RawItem) => `https://github.com/21ar/open-ui/blob/main/guides/${it.k}/${it.id}/DESIGN.md`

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
