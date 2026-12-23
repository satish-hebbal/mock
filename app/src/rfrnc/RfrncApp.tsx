import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { applyFilter, iconUrl, itemPath, keyFromPath, loadCatalog, loadDetails, SECTIONS, type Catalog, type Filter, type Item, type Section } from './data'
import { Grid } from './Grid'
import { Logo } from './Logo'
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

const EMPTY: Filter = { section: 'all', q: '', tag: '', app: '' }

function filterFromUrl(): Filter {
  const p = new URLSearchParams(location.search)
  const s = p.get('s')
  return {
    section: s === 'shots' || s === 'appsites' || s === 'motion' ? s : 'all',
    q: p.get('q') ?? '',
    tag: p.get('tag') ?? '',
    app: p.get('app') ?? '',
  }
}

function searchFor(f: Filter) {
  const p = new URLSearchParams()
  if (f.section !== 'all') p.set('s', f.section)
  if (f.q) p.set('q', f.q)
  if (f.tag) p.set('tag', f.tag)
  if (f.app) p.set('app', f.app)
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
  const search = useRef<HTMLInputElement>(null)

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
  const items = useMemo(() => (cat ? applyFilter(cat.items, deferred) : []), [cat, deferred])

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

  // "/" focuses search, the way most feeds do it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !open && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const header = useRef<HTMLElement>(null)
  useHideOnScroll(header)

  const update = (patch: Partial<Filter>) => {
    setFilter((f) => ({ ...f, ...patch }))
    // a new filter is a new feed: start it at the top
    if (window.scrollY > 0) window.scrollTo({ top: 0 })
  }

  const fromViewer = (patch: Partial<Filter>) => {
    setCloseSignal((n) => n + 1)
    update({ ...EMPTY, ...patch })
  }

  // the chips follow the section: Motion's tags are not Screens' tags
  const tagChips = useMemo(() => {
    if (!cat) return []
    const counts = new Map<string, number>()
    for (const x of cat.items) if (filter.section === 'all' || x.k === filter.section) for (const t of x.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 36).map(([t]) => t)
    return filter.tag && !top.includes(filter.tag) ? [filter.tag, ...top] : top
  }, [cat, filter.section, filter.tag])

  const sectionCounts = useMemo(() => {
    const c: Record<string, number> = { all: 0, shots: 0, appsites: 0, motion: 0 }
    if (cat)
      for (const x of cat.items) {
        c.all++
        c[x.k]++
      }
    return c
  }, [cat])

  const stale = deferred !== filter

  return (
    <div className="rf">
      <header ref={header} className="rf-head">
        <div className="rf-head-row">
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

          <label className="rf-search">
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.75" />
              <path d="M13 13l4.5 4.5" strokeLinecap="round" />
            </svg>
            <input
              ref={search}
              type="search"
              value={filter.q}
              placeholder="Search apps, patterns, gestures"
              aria-label="Search"
              enterKeyHint="search"
              onChange={(e) => update({ q: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (filter.q) update({ q: '' })
                  else e.currentTarget.blur()
                }
              }}
            />
            {!filter.q && <kbd>/</kbd>}
          </label>

          <div className="rf-head-actions">
            <button className="rf-icon-btn" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label={theme === 'dark' ? 'Light theme' : 'Dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
              {theme === 'dark' ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" /></svg>
              )}
            </button>
            <a className="rf-ribbit" href="/" title="Ribbit: free mockup tools">
              <img src="/frog-logo.svg" alt="" width="18" height="16" />
              <span>Ribbit</span>
            </a>
          </div>
        </div>

        <div className="rf-head-row rf-filters">
          <div className="rf-tabs" role="tablist">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={filter.section === s.id}
                className="rf-tab"
                onClick={() => update({ section: s.id as Section | 'all', tag: '' })}
              >
                {s.label}
                {cat && <small>{sectionCounts[s.id].toLocaleString()}</small>}
              </button>
            ))}
          </div>
          <div className="rf-chips">
            {tagChips.map((t) => (
              <button key={t} className="rf-chip" data-on={filter.tag === t ? '' : undefined} onClick={() => update({ tag: filter.tag === t ? '' : t })}>
                {t}
                {filter.tag === t && <span aria-hidden="true">×</span>}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="rf-main" data-stale={stale ? '' : undefined}>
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

      {cat && it && (
        <Viewer
          key="viewer"
          cat={cat}
          it={it}
          list={items}
          from={open!.from}
          onClose={closed}
          onGo={go}
          onApp={(app) => fromViewer({ app })}
          onTag={(tag) => fromViewer({ tag, section: it.k })}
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
