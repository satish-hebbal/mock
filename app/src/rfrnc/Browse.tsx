import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { iconUrl, type Catalog, type Filter } from './data'
import { Icon } from './Icon'
import { groupsFor, optionsOf, type Group, type GroupId, type Scope } from './taxonomy'

/**
 * The filters as browser tabs: one tab per kind (Categories, Screens, UI
 * Elements, Flows...), and the open tab grows into a panel underneath it, the
 * way a browser's tab runs into its page, holding that kind's choices as
 * chips. The panel starts shut and opens only when a tab is clicked, so the
 * feed keeps the room; clicking the open tab, pressing Escape or scrolling
 * into the feed shuts it again. Brands is one more tab, every app, site and
 * company by name, with a field to narrow them down.
 */

type TabId = GroupId | 'brands'
const BRANDS = { id: 'brands', label: 'Brands' } as const

/** what is picked in one tab: categories are their own list, every other tab owns a share of the tags */
const selOf = (g: Group, f: Filter): string[] => (g.id === 'categories' ? f.cats : f.tags.filter((t) => g.tags?.includes(t)))
/** a chip adds itself to the picks, or takes itself out; the other picks stay */
function toggle(g: Group, f: Filter, value: string): Partial<Filter> {
  const flip = (xs: string[]) => (xs.includes(value) ? xs.filter((x) => x !== value) : [...xs, value])
  return g.id === 'categories' ? { cats: flip(f.cats) } : { tags: flip(f.tags) }
}

const X = () => <Icon icon={Cancel01Icon} size={13} stroke={2.4} />

function Pill({ label, onClear, title }: { label: string; onClear: () => void; title: string }) {
  return (
    <span className="rf-fpill">
      {label}
      <button onClick={onClear} aria-label={`Clear ${title}`}>
        <X />
      </button>
    </span>
  )
}

/** true once the page has moved well into the feed; flips only at the line, so it rarely renders */
function useIntoFeed(at = 160) {
  const [into, setInto] = useState(() => window.scrollY > at)
  useEffect(() => {
    let raf = 0
    const run = () => {
      raf = 0
      setInto(window.scrollY > at)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(run)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [at])
  return into
}

export function FilterBar({ cat, s, filter, count, onChange }: { cat: Catalog | null; s: Scope | null; filter: Filter; count: number | null; onChange: (patch: Partial<Filter>) => void }) {
  const groups = useMemo(() => (s ? groupsFor(filter.section).filter((g) => optionsOf(s, g).length) : []), [s, filter.section])
  const [tab, setTab] = useState<TabId | null>(null)
  const [all, setAll] = useState(false)
  const [find, setFind] = useState('')
  // the brands picked when the tab opened lead its list; the order then holds
  // still while more are picked, so no chip jumps out from under the pointer
  const [lead, setLead] = useState<string[]>([])
  const into = useIntoFeed()
  const [folded, setFolded] = useState(false)
  const loose = filter.tags.filter((t) => !groups.some((g) => g.tags?.includes(t)))
  const picked = filter.cats.length + filter.tags.length + filter.apps.length

  // a new section is a new set of tabs, all shut
  useEffect(() => {
    setTab(null)
    setAll(false)
    setFind('')
  }, [filter.section])
  // scrolling into the feed shuts the panel; it stays shut on the way back up
  useEffect(() => {
    if (into) setTab(null)
  }, [into])
  useEffect(() => {
    if (!tab) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTab(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tab])

  const open = folded ? null : tab
  // the panel keeps drawing the last tab while it folds shut
  const [shown, setShown] = useState<TabId | null>(tab)
  useEffect(() => {
    if (tab) setShown(tab)
  }, [tab])
  const brands = shown === 'brands'
  const g = brands ? null : (groups.find((x) => x.id === shown) ?? null)

  // the open tab's surface is one piece that springs from tab to tab
  const row = useRef<HTMLDivElement>(null)
  const [plate, setPlate] = useState<{ x: number; w: number } | null>(null)
  const [moved, setMoved] = useState(false)
  useLayoutEffect(() => {
    const el = row.current
    const place = () => {
      const on = el?.querySelector<HTMLElement>('.rf-ftab[aria-selected="true"]')
      setPlate(on ? { x: on.offsetLeft, w: on.offsetWidth } : null)
    }
    place()
    const ro = el ? new ResizeObserver(place) : null
    if (el) ro!.observe(el)
    document.fonts?.addEventListener('loadingdone', place)
    return () => {
      ro?.disconnect()
      document.fonts?.removeEventListener('loadingdone', place)
    }
  }, [open, groups])
  // the chips come in from the side the new tab is on
  const prevIdx = useRef(-1)
  const idx = brands ? groups.length : groups.findIndex((x) => x.id === shown)
  const dir = idx >= prevIdx.current ? 'r' : 'l'
  useEffect(() => {
    prevIdx.current = idx
  }, [idx])
  const options = useMemo(() => {
    if (!s) return []
    if (!brands) return g ? optionsOf(s, g) : []
    const q = find.trim().toLowerCase()
    const on = new Set(lead)
    return [...s.apps]
      .filter(([n]) => !q || n.toLowerCase().includes(q))
      .sort((a, b) => +on.has(b[0]) - +on.has(a[0]) || b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([value, count]) => ({ value, count }))
  }, [s, g, brands, find, lead])
  const sel = brands ? filter.apps : g ? selOf(g, filter) : []

  // does a third row exist? then the panel offers the rest
  const chips = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const el = chips.current
    if (!el) return
    // by where the last chip sits, not scrollHeight: the chips slide in, and a moving one counts as overflow
    const measure = () => {
      const last = el.lastElementChild as HTMLElement | null
      setMore(all || (!!last && last.offsetTop + last.offsetHeight > el.clientHeight + 1))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [options, all])

  const choose = (id: TabId) => {
    setMoved(true)
    if (open === id) {
      setTab(null)
      return
    }
    setTab(id)
    if (id === 'brands') setLead(filter.apps)
    setFolded(false)
    setAll(false)
    setFind('')
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')]
    const i = tabs.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    e.preventDefault()
    tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].focus()
  }

  return (
    <div className="rf-fbar" data-open={open ? '' : undefined}>
      <div className="rf-ftabs-row">
        <div ref={row} className="rf-ftabs" role="tablist" aria-label="Filters" key={filter.section} onKeyDown={onKey}>
          <span
            className="rf-ftab-plate"
            aria-hidden="true"
            data-on={plate ? '' : undefined}
            data-moved={moved ? '' : undefined}
            style={plate ? { width: plate.w, transform: `translate3d(${plate.x}px, 0, 0)` } : undefined}
          />
          {groups.map((x, i) => {
            const on = selOf(x, filter).join(', ')
            return (
              <button
                key={x.id}
                role="tab"
                className="rf-ftab"
                aria-selected={open === x.id}
                aria-controls="rf-fpanel"
                data-on={on ? '' : undefined}
                title={on ? `${x.label}: ${on}` : undefined}
                style={{ ['--i' as string]: i }}
                onClick={() => choose(x.id)}
              >
                <span className="rf-ftab-label">{x.label}</span>
                {on && (
                  <i className="rf-ftab-dot" aria-label={`, ${on} picked`}>
                    {selOf(x, filter).length > 1 ? selOf(x, filter).length : null}
                  </i>
                )}
              </button>
            )
          })}
          {s && s.apps.size > 0 && (
            <button
              role="tab"
              className="rf-ftab"
              aria-selected={open === 'brands'}
              aria-controls="rf-fpanel"
              data-on={filter.apps.length ? '' : undefined}
              title={filter.apps.length ? `Brands: ${filter.apps.join(', ')}` : undefined}
              style={{ ['--i' as string]: groups.length }}
              onClick={() => choose('brands')}
            >
              <span className="rf-ftab-label">{BRANDS.label}</span>
              {filter.apps.length > 0 && <i className="rf-ftab-dot" aria-label={`, ${filter.apps.join(', ')} picked`} />}
            </button>
          )}
        </div>
        <div className="rf-fbar-end">
          {filter.q && <Pill title="search" label={`“${filter.q}”`} onClear={() => onChange({ q: '' })} />}
          {filter.apps.length > 0 && (
            <Pill
              title={filter.apps.length === 1 ? filter.apps[0] : 'brands'}
              label={filter.apps.length === 1 ? filter.apps[0] : `${filter.apps.length} brands`}
              onClear={() => onChange({ apps: [] })}
            />
          )}
          {loose.map((t) => (
            <Pill key={t} title={t} label={t} onClear={() => onChange({ tags: filter.tags.filter((x) => x !== t) })} />
          ))}
          {picked > 1 && (
            <button className="rf-fclear" onClick={() => onChange({ tags: [], cats: [], apps: [] })}>
              Clear all
            </button>
          )}
          {count !== null && (
            <span className="rf-fbar-count" aria-live="polite">
              {count.toLocaleString()} recording{count === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </div>

      <div className="rf-fpanel-wrap" aria-hidden={!open}>
        <div className="rf-fpanel" id="rf-fpanel" role="tabpanel" aria-label={brands ? BRANDS.label : g?.label} data-brands={brands ? '' : undefined}>
          {brands && (
            <input
              className="rf-ffind"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder="Find an app, site or company"
              aria-label="Find a brand"
              tabIndex={open ? 0 : -1}
              spellCheck={false}
            />
          )}
          {(g || brands) && (
            <>
              <div ref={chips} className="rf-fchips" data-all={all || find ? '' : undefined} data-dir={dir} key={shown ?? ''}>
                {options.map((o, i) => {
                  const icon = brands && cat ? iconUrl(cat, o.value) : null
                  return (
                    <button
                      key={o.value}
                      className="rf-fchip"
                      aria-pressed={sel.includes(o.value)}
                      tabIndex={open ? 0 : -1}
                      style={{ ['--i' as string]: Math.min(i, 18) }}
                      onClick={() => onChange(brands ? { apps: filter.apps.includes(o.value) ? filter.apps.filter((a) => a !== o.value) : [...filter.apps, o.value] } : toggle(g!, filter, o.value))}
                    >
                      {icon && <img src={icon} alt="" width="18" height="18" loading="lazy" />}
                      {o.value}
                      <small>{o.count.toLocaleString()}</small>
                    </button>
                  )
                })}
                {brands && options.length === 0 && <span className="rf-fnone">No brand matches “{find}”.</span>}
              </div>
              {more && !find && (
                <button className="rf-fmore" tabIndex={open ? 0 : -1} onClick={() => setAll((a) => !a)} aria-expanded={all}>
                  {all ? 'Fewer' : `All ${options.length}`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
