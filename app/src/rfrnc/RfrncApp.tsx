import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Cancel01Icon, Moon02Icon, Search01Icon, Sun03Icon } from '@hugeicons/core-free-icons'
import { FilterBar } from './Browse'
import { applyFilter, fromPick, iconUrl, type Pick as PickPatch, itemPath, keyFromPath, loadCatalog, loadDetails, SECTIONS, type Catalog, type Filter, type Item } from './data'
import { Grid } from './Grid'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { holdScroll, startScroll, toTop } from './scroll'
import { SearchPanel, type Pane } from './SearchPanel'
import { Sections } from './Sections'
import { groupOfTag, scopeOf } from './taxonomy'
import { Viewer } from './Viewer'

/**
 * rfrnc: a feed of real UI interactions, for looking things up.
 *
 * The address is the state. Filters live in the query string (replaced, never
 * pushed, so Back doesn't walk through every keystroke), and an open recording
 * is a path of its own, so any one can be linked. Opening from the feed pushes
 * one entry and stepping through recordings replaces it, which makes Back mean
 * "close" no matter how far you have stepped.
 */

const EMPTY: Filter = { section: 'all', q: '', tags: [], app: '', cats: [], watch: false }

function filterFromUrl(): Filter {
  const p = new URLSearchParams(location.search)
  const s = p.get('s')
  return {
    section: s === 'shots' || s === 'appsites' || s === 'motion' ? s : 'all',
    q: p.get('q') ?? '',
    tags: p.getAll('tag'),
    app: p.get('app') ?? '',
    cats: p.getAll('cat'),
    watch: p.has('watch'),
  }
}

function searchFor(f: Filter) {
  const p = new URLSearchParams()
  if (f.section !== 'all') p.set('s', f.section)
  if (f.q) p.set('q', f.q)
  for (const t of f.tags) p.append('tag', t)
  if (f.app) p.set('app', f.app)
  for (const c of f.cats) p.append('cat', c)
  if (f.watch) p.set('watch', '1')
  const s = p.toString()
  return s ? `?${s}` : ''
}

type Theme = 'dark' | 'light'

export function RfrncApp() {
  const [cat, setCat] = useState<Catalog | null>(null)
  const [error, setError] = useState(false)
  const [filter, setFilter] = useState<Filter>(filterFromUrl)
  const [open, setOpen] = useState<{ key: string; from: HTMLElement | null } | null>(null)
  const [closeSignal, setCloseSignal] = useState(0)
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('ms-theme') === 'light' ? 'light' : 'dark'))
  const pushed = useRef(false)
  const ignorePop = useRef(false)
  const filterRef = useRef(filter)
  filterRef.current = filter
  const find = useRef<HTMLButtonElement>(null)
  const [panel, setPanel] = useState<{ start: Pane } | null>(null)

  useEffect(() => {
    loadCatalog().then(
      (c) => {
        setCat(c)
        const key = keyFromPath(location.pathname)
        if (key && c.byKey.has(key)) setOpen({ key, from: null })
      },
      () => setError(true),
    )
    // the descriptions are only for the viewer; fetch them once the feed is up
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500))
    idle(() => void loadDetails())
  }, [])

  useEffect(() => {
    document.documentElement.dataset.rfTheme = theme
    localStorage.setItem('ms-theme', theme)
  }, [theme])

  // typing stays instant; the 2,500-item filter and relayout run at lower priority
  const deferred = useDeferredValue(filter)
  const items = useMemo(() => (cat ? applyFilter(cat.items, deferred, (t) => groupOfTag(deferred.section, t)?.id ?? t) : []), [cat, deferred])

  // filters write to the URL in place. Until the catalog is in, the path is
  // left as it came: it may be a recording's link, which opens once it loads.
  useEffect(() => {
    const path = !cat ? location.pathname : open && cat.byKey.get(open.key) ? itemPath(cat.byKey.get(open.key)!) : '/rfrnc'
    history.replaceState(history.state, '', path + searchFor(filter))
  }, [filter]) // eslint-disable-line react-hooks/exhaustive-deps

  const it = open && cat ? cat.byKey.get(open.key) ?? null : null

  useEffect(() => {
    document.documentElement.classList.toggle('rf-lock', !!it)
    document.title = it ? `${it.t} | rfrnc` : 'rfrnc: real UI interactions, for reference'
  }, [it])

  const openItem = useCallback(
    (x: Item, from: HTMLElement | null) => {
      setOpen({ key: x.key, from })
      history.pushState({ rf: 'open' }, '', itemPath(x) + searchFor(filter))
      pushed.current = true
    },
    [filter],
  )

  const go = useCallback(
    (x: Item) => {
      setOpen((o) => ({ key: x.key, from: o?.from ?? null }))
      history.replaceState(history.state, '', itemPath(x) + searchFor(filter))
    },
    [filter],
  )

  const closed = useCallback(() => {
    setOpen(null)
    if (pushed.current) {
      pushed.current = false
      ignorePop.current = true
      history.back()
    } else {
      history.replaceState(null, '', '/rfrnc' + searchFor(filter))
    }
  }, [filter])

  useEffect(() => {
    const onPop = () => {
      if (ignorePop.current) {
        // our own Back from closing: the entry it landed on may carry an older
        // filter than the one picked from inside the viewer
        ignorePop.current = false
        history.replaceState(null, '', '/rfrnc' + searchFor(filterRef.current))
        return
      }
      const key = keyFromPath(location.pathname)
      setFilter(filterFromUrl())
      if (key && cat?.byKey.has(key)) {
        setOpen({ key, from: null })
      } else {
        // Back while open: run the close animation; there is no entry left to pop
        pushed.current = false
        setCloseSignal((n) => n + 1)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [cat])

  // "/" or Cmd/Ctrl+K opens search, the way most libraries do it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '')
      if (((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) && !open && !panel) {
        e.preventDefault()
        setPanel({ start: 'trending' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, panel])

  useEffect(startScroll, [])
  useEffect(() => holdScroll(!!open || !!panel), [open, panel])

  // each section has its own colour: the open tab, the glow and the picked tag all read it
  useLayoutEffect(() => {
    document.documentElement.dataset.rfSection = filter.section
  }, [filter.section])

  const header = useRef<HTMLElement>(null)
  useHideOnScroll(header)

  const update = (patch: Partial<Filter>) => {
    setFilter((f) => ({ ...f, ...patch }))
    // a new filter is a new feed: start it at the top
    if (window.scrollY > 0) toTop()
  }

  const fromViewer = (patch: PickPatch) => {
    setCloseSignal((n) => n + 1)
    update({ ...EMPTY, ...fromPick(patch) })
  }

  // every count the menus and the browse band show, for the open section
  const scope = useMemo(() => (cat ? scopeOf(cat, filter.section, filter.watch) : null), [cat, filter.section, filter.watch])

  // a pick in the search panel is a new search: it replaces what was there
  const pick = (patch: PickPatch) => update({ ...EMPTY, ...fromPick(patch) })
  const closePanel = useCallback(() => {
    setPanel(null)
    find.current?.focus({ preventScroll: true })
  }, [])

  const stale = deferred !== filter

  // the feed follows the tab: it slides in a little from the side the tab moved to
  const main = useRef<HTMLElement>(null)
  const shown = useRef(deferred.section)
  useLayoutEffect(() => {
    if (shown.current === deferred.section) return
    const at = (id: string) => SECTIONS.findIndex((s) => s.id === id)
    const dx = at(deferred.section) > at(shown.current) ? 28 : -28
    shown.current = deferred.section
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    main.current?.animate([{ opacity: 0, transform: `translate3d(${dx}px,0,0)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' })
  }, [deferred.section])

  return (
    <div className="rf">
      <header ref={header} className="rf-head">
        <div className="rf-head-bg" aria-hidden="true" />
        <div className="rf-bar">
          <div className="rf-bar-start">
            <a
              href="/rfrnc"
              className="rf-home rf-logo-host"
              onClick={(e) => {
                e.preventDefault()
                update(EMPTY)
              }}
            >
              <Logo />
            </a>
            <Sections value={filter.section} onChange={(section) => update({ section, tags: [], cats: [], watch: false })} />
          </div>

          {/* a field to look at, a panel to search in (SearchPanel) */}
          <div className="rf-find">
            <button ref={find} className="rf-find-btn" onClick={() => setPanel({ start: 'trending' })} aria-haspopup="dialog" aria-label={filter.q ? `Search: ${filter.q}` : 'Search'}>
              <Icon icon={Search01Icon} size={19} />
              <span className={filter.q ? 'rf-find-q' : 'rf-find-ph'}>{filter.q || 'Search apps, screens, UI elements…'}</span>
              {!filter.q && <kbd>/</kbd>}
            </button>
            {filter.q && (
              <button className="rf-find-x" onClick={() => update({ q: '' })} aria-label="Clear search">
                <Icon icon={Cancel01Icon} size={14} stroke={2.3} />
              </button>
            )}
          </div>

          <div className="rf-head-actions">
            <button className="rf-icon-btn" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label={theme === 'dark' ? 'Light theme' : 'Dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
              <Icon icon={theme === 'dark' ? Sun03Icon : Moon02Icon} size={20} />
            </button>
            <a className="rf-ribbit" href="/" title="Ribbit: free mockup tools">
              <img src="/frog-logo.svg" alt="" width="18" height="16" />
              <span>Ribbit</span>
            </a>
          </div>
        </div>

        <FilterBar cat={cat} s={scope} filter={filter} count={cat ? items.length : null} onChange={update} />
      </header>

      <main ref={main} className="rf-main" data-stale={stale ? '' : undefined}>
        {cat && filter.app && (
          <div className="rf-app-banner">
            {iconUrl(cat, filter.app) ? <img src={iconUrl(cat, filter.app)!} alt="" /> : <span className="rf-app-initial">{filter.app.charAt(0)}</span>}
            <div>
              <h1>{filter.app}</h1>
              <p>{[cat.apps[filter.app]?.c, `${items.length} recording${items.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</p>
            </div>
            <button className="rf-btn" onClick={() => update({ app: '' })}>
              Clear
            </button>
          </div>
        )}

        {error ? (
          <div className="rf-empty">
            <b>The library didn't load.</b>
            <span>Check your connection and refresh.</span>
          </div>
        ) : !cat ? (
          <Skeleton />
        ) : items.length === 0 ? (
          <div className="rf-empty">
            <b>Nothing matches{filter.q ? ` "${filter.q}"` : ''}.</b>
            <button className="rf-btn" onClick={() => update(EMPTY)}>
              Clear filters
            </button>
          </div>
        ) : (
          <Grid cat={cat} items={items} onOpen={openItem} activeKey={it?.key ?? null} />
        )}
      </main>

      {cat && panel && <SearchPanel cat={cat} section={filter.section} q={filter.q} start={panel.start} onPick={pick} onClose={closePanel} />}

      {cat && it && (
        <Viewer
          key="viewer"
          cat={cat}
          it={it}
          list={items}
          from={open!.from}
          onClose={closed}
          onGo={go}
          onApp={(app) => fromViewer({ app, watch: !!it.w })}
          onTag={(tag) => fromViewer({ tag, section: it.k, watch: !!it.w })}
          closeSignal={closeSignal}
        />
      )}
    </div>
  )
}

function Skeleton() {
  const heights = [420, 300, 460, 380, 300, 440, 360, 420, 300, 460, 340, 400, 440, 300]
  return (
    <div className="rf-skeleton" aria-hidden="true">
      {heights.map((h, i) => (
        <div key={i} style={{ height: h, animationDelay: `${(i % 7) * 60}ms` }} />
      ))}
    </div>
  )
}

/**
 * The header gets out of the way of the content on the way down and comes
 * back the moment you scroll up, the way a feed should. Written to a data
 * attribute straight from the scroll handler, so it never re-renders anything.
 */
function useHideOnScroll(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    let last = window.scrollY
    let raf = 0
    const run = () => {
      raf = 0
      const y = window.scrollY
      const el = ref.current
      if (!el) return
      if (y < 80) el.removeAttribute('data-away')
      else if (y > last + 6) el.setAttribute('data-away', '')
      else if (y < last - 6) el.removeAttribute('data-away')
      if (Math.abs(y - last) > 6) last = y
      el.toggleAttribute('data-scrolled', y > 4)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(run)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [ref])
}
