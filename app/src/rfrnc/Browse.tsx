import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Cancel01Icon, SmartWatch01Icon } from '@hugeicons/core-free-icons'
import type { Filter } from './data'
import { Icon } from './Icon'
import { groupsFor, optionsOf, type Group, type GroupId, type Scope } from './taxonomy'

/**
 * The filters as browser tabs: one tab per kind (Categories, Screens, UI
 * Elements, Flows...), and the open tab grows into a panel underneath it, the
 * way a browser's tab runs into its page, holding that kind's choices as
 * small chips. Two rows of them show; the rest are a click away. Scrolling
 * into the feed folds the panel away to just the tabs, and coming back to the
 * top unfolds it again.
 */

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

export function FilterBar({ s, filter, count, onChange }: { s: Scope | null; filter: Filter; count: number | null; onChange: (patch: Partial<Filter>) => void }) {
  const groups = useMemo(() => (s ? groupsFor(filter.section).filter((g) => optionsOf(s, g).length) : []), [s, filter.section])
  const first = groups[0]?.id ?? null
  const [tab, setTab] = useState<GroupId | null>(first)
  const [all, setAll] = useState(false)
  const into = useIntoFeed()
  const [folded, setFolded] = useState(into)
  const loose = filter.tags.filter((t) => !groups.some((g) => g.tags?.includes(t)))
  const picked = filter.cats.length + filter.tags.length

  // a new section is a new set of tabs: open its first
  useEffect(() => {
    setTab(first)
    setAll(false)
  }, [filter.section, first])
  // into the feed folds the panel away; back at the top brings it back
  useEffect(() => setFolded(into), [into])

  const open = folded ? null : tab
  // the panel keeps drawing the last tab while it folds shut
  const [shown, setShown] = useState<GroupId | null>(tab)
  useEffect(() => {
    if (tab) setShown(tab)
  }, [tab])
  const g = groups.find((x) => x.id === shown) ?? null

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
  const idx = groups.findIndex((x) => x.id === shown)
  const dir = idx >= prevIdx.current ? 'r' : 'l'
  useEffect(() => {
    prevIdx.current = idx
  }, [idx])
  const options = useMemo(() => (s && g ? optionsOf(s, g) : []), [s, g])
  const sel = g ? selOf(g, filter) : []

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

  const choose = (id: GroupId) => {
    setMoved(true)
    if (open === id) {
      setTab(null)
      return
    }
    setTab(id)
    setFolded(false)
    setAll(false)
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')]
    const i = tabs.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    e.preventDefault()
    tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].focus()
  }

  const showWatch = filter.section === 'all' || filter.section === 'shots'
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
          {showWatch && (
            <button className="rf-ftab rf-ftab-watch" aria-pressed={filter.watch} data-on={filter.watch ? '' : undefined} onClick={() => onChange({ watch: !filter.watch, tags: [], app: '', cats: [] })}>
              <Icon icon={SmartWatch01Icon} size={15} />
              <span className="rf-ftab-label">Watches</span>
            </button>
          )}
        </div>
        <div className="rf-fbar-end">
          {filter.q && <Pill title="search" label={`“${filter.q}”`} onClear={() => onChange({ q: '' })} />}
          {filter.app && <Pill title="app" label={filter.app} onClear={() => onChange({ app: '' })} />}
          {loose.map((t) => (
            <Pill key={t} title={t} label={t} onClear={() => onChange({ tags: filter.tags.filter((x) => x !== t) })} />
          ))}
          {picked > 1 && (
            <button className="rf-fclear" onClick={() => onChange({ tags: [], cats: [] })}>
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
        <div className="rf-fpanel" id="rf-fpanel" role="tabpanel" aria-label={g?.label}>
          {g && (
            <>
              <div ref={chips} className="rf-fchips" data-all={all ? '' : undefined} data-dir={dir} key={g.id}>
                {options.map((o, i) => (
                  <button
                    key={o.value}
                    className="rf-fchip"
                    aria-pressed={sel.includes(o.value)}
                    tabIndex={open ? 0 : -1}
                    style={{ ['--i' as string]: Math.min(i, 18) }}
                    onClick={() => onChange(toggle(g, filter, o.value))}
                  >
                    {o.value}
                    <small>{o.count.toLocaleString()}</small>
                  </button>
                ))}
              </div>
              {more && (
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
