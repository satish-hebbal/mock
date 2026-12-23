import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ChartIncreaseIcon,
  Clock01Icon,
  FlowIcon,
  Layers01Icon,
  Briefcase01Icon,
  PaintBoardIcon,
  Search01Icon,
  SmartPhone01Icon,
  SmileIcon,
  SparklesIcon,
  SquareIcon,
  Building03Icon,
  Cancel01Icon,
  Tag01Icon,
  TextFontIcon,
  ToggleOnIcon,
  TouchInteraction01Icon,
} from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { iconUrl, SECTIONS, sectionIcon, thumbUrl, type Catalog, type Item, type Pick as PickPatch, type Section } from './data'
import { Icon } from './Icon'
import { groupOfTag, groupsFor, optionsOf, scopeOf, topApps, type Group, type GroupId, type Scope } from './taxonomy'

type Id = Section | 'all'
export type Pane = 'trending' | GroupId

/**
 * Search as a command list with a live preview: the field across the top with
 * the four sections to look in, one list underneath that the arrow keys walk
 * while you keep typing, and on the right the recordings the highlighted row
 * would show. Before typing the list is recent searches, popular apps and the
 * kinds to browse, each of which opens into its choices in place. Typing turns
 * it into matches, with "search every recording" first, so Enter always does
 * something. Escape steps back out of a kind, then closes.
 */

interface Recent {
  k: 'q' | 'app' | 'tag' | 'cat'
  v: string
}
const RECENT = 'rf-recent'
function readRecent(): Recent[] {
  try {
    const r = JSON.parse(localStorage.getItem(RECENT) || '[]')
    return Array.isArray(r) ? r.slice(0, 7) : []
  } catch {
    return []
  }
}
function saveRecent(r: Recent) {
  const list = [r, ...readRecent().filter((x) => !(x.k === r.k && x.v === r.v))].slice(0, 7)
  try {
    localStorage.setItem(RECENT, JSON.stringify(list))
  } catch {
    // private mode: no memory of searches, nothing else lost
  }
}

const NAV_ICON: Record<Pane, IconSvgElement> = {
  trending: ChartIncreaseIcon,
  categories: Layers01Icon,
  screens: SmartPhone01Icon,
  elements: ToggleOnIcon,
  flows: FlowIcon,
  gestures: TouchInteraction01Icon,
  animations: SparklesIcon,
  styles: Briefcase01Icon,
  type: TextFontIcon,
  colours: PaintBoardIcon,
  mood: SmileIcon,
  industries: Building03Icon,
}

const SearchIcon = ({ size = 18 }: { size?: number }) => <Icon icon={Search01Icon} size={size} />

const KIND_ICON: Record<Recent['k'], IconSvgElement> = {
  q: Clock01Icon,
  app: SquareIcon,
  tag: Tag01Icon,
  cat: Layers01Icon,
}

/*
 * One list, one preview. Every row is something to pick (a search, an app, a
 * tag, a category) or a kind to open (Screens, Flows...). The field keeps
 * focus while the arrow keys move the highlight, so typing never stops, and
 * whatever is highlighted shows its recordings on the right before you commit.
 */
type Row =
  | { t: 'head'; label: string }
  | { t: 'pick'; r: Recent; label: string; sub?: string; recent?: boolean }
  | { t: 'kind'; g: Group; label: string; sub: string }
  | { t: 'back'; label: string }

const keyOf = (row: Row) => (row.t === 'pick' ? `${row.r.k}:${row.r.v}` : row.t === 'kind' ? `kind:${row.g.id}` : row.t === 'back' ? 'back' : `h:${row.label}`)

function matches(s: Scope, r: Recent, n: number): { items: Item[]; total: number } {
  const words = r.k === 'q' ? r.v.toLowerCase().split(/\s+/).filter(Boolean) : []
  const ok = (x: Item) => (r.k === 'app' ? x.n === r.v : r.k === 'tag' ? x.tags.includes(r.v) : r.k === 'cat' ? x.c === r.v : words.every((w) => x.hay.includes(w)))
  const items: Item[] = []
  let total = 0
  for (const x of s.items) if (ok(x) && ++total <= n) items.push(x)
  return { items, total }
}

/** Matches for what is typed: whole words first, then the rest by size. */
function rank(names: Iterable<[string, number]>, query: string, n: number): string[] {
  const ql = query.toLowerCase()
  return [...names]
    .filter(([v]) => v.toLowerCase().includes(ql))
    .sort((a, b) => Number(b[0].toLowerCase().startsWith(ql)) - Number(a[0].toLowerCase().startsWith(ql)) || b[1] - a[1])
    .slice(0, n)
    .map(([v]) => v)
}

export function SearchPanel({
  cat,
  section,
  q,
  start = 'trending',
  onPick,
  onClose,
}: {
  cat: Catalog
  section: Id
  q: string
  start?: Pane
  /** a new search: the field it sets, and the section to look in */
  onPick: (patch: PickPatch) => void
  onClose: () => void
}) {
  const [text, setText] = useState(q)
  const [scope, setScope] = useState<Id>(section)
  const [kind, setKind] = useState<GroupId | null>(start === 'trending' ? null : start)
  const [closing, setClosing] = useState(false)
  const [active, setActive] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const recent = useMemo(readRecent, [])

  const s = useMemo(() => scopeOf(cat, scope), [cat, scope])
  const groups = useMemo(() => groupsFor(scope).filter((g) => optionsOf(s, g).length), [scope, s])
  const query = text.trim()
  const open = query ? null : (groups.find((g) => g.id === kind) ?? null)

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = []
    if (query) {
      const hits = matches(s, { k: 'q', v: query }, 0).total
      out.push({ t: 'pick', r: { k: 'q', v: query }, label: `Search for “${query}”`, sub: hits ? `${hits.toLocaleString()}` : 'none' })
      const apps = rank(s.apps, query, 6)
      if (apps.length) out.push({ t: 'head', label: 'Apps' }, ...apps.map((a): Row => ({ t: 'pick', r: { k: 'app', v: a }, label: a, sub: cat.apps[a]?.c })))
      const tags = rank(s.tags, query, 10)
      if (tags.length) out.push({ t: 'head', label: 'Tags' }, ...tags.map((t): Row => ({ t: 'pick', r: { k: 'tag', v: t }, label: t, sub: groupOfTag(scope, t)?.label })))
      const cats = rank(s.cats, query, 5)
      if (cats.length) out.push({ t: 'head', label: 'Categories' }, ...cats.map((c): Row => ({ t: 'pick', r: { k: 'cat', v: c }, label: c, sub: 'Category' })))
      return out
    }
    if (open) {
      out.push({ t: 'back', label: open.label })
      const k: Recent['k'] = open.id === 'categories' ? 'cat' : 'tag'
      for (const o of optionsOf(s, open)) out.push({ t: 'pick', r: { k, v: o.value }, label: o.value, sub: o.count.toLocaleString() })
      return out
    }
    if (recent.length) out.push({ t: 'head', label: 'Recent' }, ...recent.slice(0, 4).map((r): Row => ({ t: 'pick', r, label: r.k === 'q' ? `“${r.v}”` : r.v, recent: true })))
    const apps = topApps(cat, s, 6)
    if (apps.length) out.push({ t: 'head', label: 'Popular apps' }, ...apps.map((a): Row => ({ t: 'pick', r: { k: 'app', v: a }, label: a, sub: cat.apps[a]?.c })))
    if (groups.length) out.push({ t: 'head', label: 'Browse' }, ...groups.map((g): Row => ({ t: 'kind', g, label: g.label, sub: `${optionsOf(s, g).length}` })))
    return out
  }, [query, open, s, scope, cat, groups, recent])

  // the rows you can land on, in order; headings are only for reading
  const stops = useMemo(() => rows.flatMap((r, i) => (r.t === 'head' ? [] : [i])), [rows])
  const at = stops[Math.min(active, stops.length - 1)] ?? -1
  const current = at >= 0 ? rows[at] : null

  useEffect(() => setActive(0), [query, kind, scope])
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[data-active]')?.scrollIntoView({ block: 'nearest' })
  }, [at])
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  const close = () => {
    if (closing) return
    setClosing(true)
    window.setTimeout(onClose, 150)
  }
  const pick = (r: Recent) => {
    saveRecent(r)
    onPick({ [r.k]: r.v, section: scope } as PickPatch)
    close()
  }
  const run = (row: Row | null) => {
    if (!row) return
    if (row.t === 'pick') pick(row.r)
    else if (row.t === 'kind') setKind(row.g.id)
    else if (row.t === 'back') setKind(null)
    input.current?.focus()
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (open) setKind(null)
      else close()
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = stops.length
      if (n) setActive((a) => (Math.min(a, n - 1) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      run(current)
      return
    }
    // into a kind with →, back out with ← or with Backspace on an empty field
    if (e.key === 'ArrowRight' && current?.t === 'kind' && !query) {
      e.preventDefault()
      setKind(current.g.id)
    } else if (open && !text && (e.key === 'ArrowLeft' || e.key === 'Backspace')) {
      e.preventDefault()
      setKind(null)
    }
  }

  const label = SECTIONS.find((x) => x.id === scope)!.label

  return (
    <div
      className="rf-sp-scrim"
      data-closing={closing ? '' : undefined}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="rf-sp" role="dialog" aria-modal="true" aria-label="Search rfrnc" onKeyDown={onKey}>
        <div className="rf-sp-top">
          <SearchIcon />
          <input
            ref={input}
            type="search"
            value={text}
            placeholder={open ? `${open.label} in ${label.toLowerCase()}…` : scope === 'all' ? 'Search apps, screens, UI elements…' : `Search ${label.toLowerCase()}…`}
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="rf-sl"
            aria-activedescendant={at >= 0 ? `rf-sl-${at}` : undefined}
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="rf-sp-scopes" role="radiogroup" aria-label="Look in">
            {SECTIONS.map((x) => (
              <button key={x.id} role="radio" aria-checked={scope === x.id} title={x.label} aria-label={x.label} onClick={() => setScope(x.id)}>
                <img src={sectionIcon(x.id)} width="20" height="20" alt="" draggable={false} />
              </button>
            ))}
          </div>
          <button className="rf-sp-close" onClick={close} aria-label="Close search" title="Close (Esc)">
            <Icon icon={Cancel01Icon} size={22} stroke={2} />
          </button>
        </div>

        <div className="rf-sl-body">
          <div ref={list} id="rf-sl" className="rf-sl" role="listbox" aria-label="Results" data-lenis-prevent="" key={query ? 'q' : (kind ?? 'home') + scope}>
            {rows.map((row, i) =>
              row.t === 'head' ? (
                <div key={keyOf(row)} className="rf-sl-head" role="presentation">
                  {row.label}
                </div>
              ) : (
                <div
                  key={keyOf(row)}
                  id={`rf-sl-${i}`}
                  role="option"
                  aria-selected={i === at}
                  data-active={i === at ? '' : undefined}
                  data-t={row.t}
                  className="rf-sl-row"
                  style={{ ['--i' as string]: Math.min(i, 14) }}
                  onMouseMove={() => i !== at && setActive(stops.indexOf(i))}
                  onClick={() => run(row)}
                >
                  <RowMark cat={cat} row={row} />
                  <span className="rf-sl-label">{row.label}</span>
                  {row.t !== 'back' && row.sub && <small>{row.sub}</small>}
                  {row.t === 'kind' && <Icon icon={ArrowRight01Icon} size={15} className="rf-sl-go" />}
                </div>
              ),
            )}
            {!rows.some((r) => r.t !== 'head') && <p className="rf-sl-empty">Nothing here yet.</p>}
          </div>
          <Preview cat={cat} s={s} row={current} />
        </div>

        <footer className="rf-sl-keys" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>↵</kbd> {current?.t === 'kind' ? 'open' : 'show'}
          </span>
          {open ? (
            <span>
              <kbd>←</kbd> back
            </span>
          ) : (
            <span>
              <kbd>→</kbd> open a kind
            </span>
          )}
          <span>
            <kbd>esc</kbd> {open ? 'back' : 'close'}
          </span>
        </footer>
      </div>
    </div>
  )
}

function AppIcon({ cat, app }: { cat: Catalog; app: string }) {
  const src = iconUrl(cat, app)
  return src ? <img className="rf-sp-appicon" src={src} alt="" loading="lazy" decoding="async" /> : <span className="rf-sp-appicon rf-app-initial">{app.charAt(0)}</span>
}

function RowMark({ cat, row }: { cat: Catalog; row: Exclude<Row, { t: 'head' }> }) {
  if (row.t === 'back') return <Icon icon={ArrowLeft01Icon} size={17} className="rf-sl-mark" />
  if (row.t === 'kind') return <Icon icon={NAV_ICON[row.g.id]} size={17} className="rf-sl-mark" />
  if (row.r.k === 'app') return <AppIcon cat={cat} app={row.r.v} />
  return <Icon icon={row.recent ? Clock01Icon : row.r.k === 'q' ? Search01Icon : KIND_ICON[row.r.k]} size={17} className="rf-sl-mark" />
}

/** What the highlighted row would show: its count, and the first of its recordings. */
function Preview({ cat, s, row }: { cat: Catalog; s: Scope; row: Row | null }) {
  const data = useMemo(() => {
    if (!row || row.t === 'head') return null
    if (row.t === 'pick') {
      const { items, total } = matches(s, row.r, 6)
      return { title: row.r.k === 'q' ? `“${row.r.v}”` : row.r.v, kind: row.r.k, items, total, options: null }
    }
    const g = row.t === 'kind' ? row.g : null
    if (!g) return null
    return { title: g.label, kind: 'kind' as const, items: [] as Item[], total: 0, options: optionsOf(s, g).slice(0, 14) }
  }, [row, s])
  if (!data) return <aside className="rf-sv" />
  const what = { q: 'Search', app: cat.apps[data.title]?.c || 'App', tag: 'Tag', cat: 'Category', kind: 'Browse' }[data.kind]
  return (
    <aside className="rf-sv" aria-live="polite" key={data.kind + data.title}>
      <header>
        {data.kind === 'app' && <AppIcon cat={cat} app={data.title} />}
        <div>
          <small>{what}</small>
          <h3>{data.title}</h3>
        </div>
        {data.kind !== 'kind' && <b>{data.total.toLocaleString()}</b>}
      </header>
      {data.options ? (
        <div className="rf-sv-opts">
          {data.options.map((o) => (
            <span key={o.value}>
              {o.value}
              <small>{o.count.toLocaleString()}</small>
            </span>
          ))}
        </div>
      ) : data.items.length ? (
        <div className="rf-sv-grid">
          {data.items.map((x, i) => (
            <img key={x.key} src={thumbUrl(x)} alt="" loading="lazy" decoding="async" data-framed={x.f ? '' : undefined} style={{ ['--i' as string]: i, aspectRatio: `1000 / ${x.a}` }} />
          ))}
        </div>
      ) : (
        <p className="rf-sl-empty">No recordings match.</p>
      )}
    </aside>
  )
}
