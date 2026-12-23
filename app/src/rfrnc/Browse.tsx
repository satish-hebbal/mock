import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'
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

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const GLIDE = 'cubic-bezier(0.32, 0.72, 0, 1)'
const springOf = (el: Element) => getComputedStyle(el).getPropertyValue('--rf-spring').trim() || GLIDE

/** a picked chip gives under the finger and springs back, a touch past full size */
function pop(el: HTMLElement) {
  if (still()) return
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.93)', offset: 0.28 }, { transform: 'scale(1.035)', offset: 0.7 }, { transform: 'scale(1)' }], {
    duration: 440,
    easing: 'cubic-bezier(0.33, 1, 0.68, 1)',
  })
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

/** A to Z, with everything that doesn't start with a letter under # at the end */
const AZ_LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#']
function letterOf(name: string): string {
  const c = name.normalize('NFD').charAt(0).toUpperCase()
  return c >= 'A' && c <= 'Z' ? c : '#'
}
/** a sorted list cut into runs, one per starting letter */
function runs<T extends { value: string }>(list: T[], picked: Set<string>): [string, T[]][] {
  const out: [string, T[]][] = []
  for (const o of list) {
    const L = picked.has(o.value) ? 'Selected' : letterOf(o.value)
    if (out.length && out[out.length - 1][0] === L) out[out.length - 1][1].push(o)
    else out.push([L, [o]])
  }
  return out
}
const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })
/** letters first in A to Z, then the rest (numbers, symbols) */
function byName(a: string, b: string): number {
  const ha = letterOf(a) === '#'
  const hb = letterOf(b) === '#'
  return ha !== hb ? (ha ? 1 : -1) : collator.compare(a, b)
}

/**
 * The A to Z strip beside the Brands list, as a phone's contacts have it:
 * tap a letter to glide there, or press and drag along the strip to scrub
 * through the alphabet, with the letter under the finger shown large beside it.
 */
function AZ({ letters, active, onJump }: { letters: Set<string>; active: string; onJump: (l: string, smooth: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const spans = useRef<(HTMLSpanElement | null)[]>([])
  const [scrub, setScrub] = useState<{ l: string; y: number } | null>(null)
  const last = useRef('')

  /*
   * Magnification, as Apple's Dock does it: every letter swells by how near
   * the pointer is, on a bell curve, so the one under it is largest and its
   * neighbours ease down on either side; the swell leans out to the left. Each
   * letter chases its target a little every frame, which makes the whole
   * wave glide rather than snap, in and out.
   */
  const pointer = useRef<number | null>(null)
  const scale = useRef<number[]>(AZ_LETTERS.map(() => 1))
  const raf = useRef(0)
  const tick = () => {
    raf.current = 0
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const step = r.height / AZ_LETTERS.length
    let moving = false
    AZ_LETTERS.forEach((_, k) => {
      const y = (k + 0.5) * step
      const d = pointer.current === null ? Infinity : (pointer.current - y) / (step * 2.1)
      const want = 1 + 0.95 * Math.exp(-d * d)
      const now = scale.current[k] + (want - scale.current[k]) * 0.22
      const done = Math.abs(want - now) < 0.002
      scale.current[k] = done ? want : now
      if (!done) moving = true
    })
    // and, as the Dock does, the swollen letters part to make room: each one
    // moves away from the swell by half of everything that grew on its far side
    const grow = scale.current.map((s) => (s - 1) * 12)
    const total = grow.reduce((a, b) => a + b, 0)
    let before = 0
    AZ_LETTERS.forEach((_, k) => {
      const node = spans.current[k]
      const s = scale.current[k]
      const shift = before + grow[k] / 2 - total / 2
      before += grow[k]
      if (!node) return
      node.style.transform = `translate3d(${(-(s - 1) * 12).toFixed(2)}px, ${shift.toFixed(2)}px, 0) scale(${s.toFixed(3)})`
      node.style.opacity = s > 1.02 ? String(Math.min(1, 0.55 + (s - 1) * 0.7)) : ''
    })
    if (moving) raf.current = requestAnimationFrame(tick)
  }
  const aim = (clientY: number | null) => {
    if (still()) return
    const el = ref.current
    pointer.current = clientY === null || !el ? null : clientY - el.getBoundingClientRect().top
    if (!raf.current) raf.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const at = (clientY: number) => {
    const el = ref.current!
    const r = el.getBoundingClientRect()
    const k = Math.max(0, Math.min(AZ_LETTERS.length - 1, Math.floor(((clientY - r.top) / r.height) * AZ_LETTERS.length)))
    // the drop rides the pointer itself, held within the strip
    return { l: AZ_LETTERS[k], y: Math.max(0, Math.min(r.height, clientY - r.top)) }
  }
  const move = (clientY: number, smooth: boolean) => {
    const hit = at(clientY)
    setScrub(hit)
    if (hit.l === last.current) return
    last.current = hit.l
    onJump(hit.l, smooth)
    navigator.vibrate?.(4)
  }
  const end = () => {
    setScrub(null)
  }
  return (
    <div
      ref={ref}
      className="rf-az"
      aria-hidden="true"
      data-scrub={scrub ? '' : undefined}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        last.current = ''
        aim(e.clientY)
        move(e.clientY, true)
      }}
      onPointerMove={(e) => {
        aim(e.clientY)
        if (scrub) move(e.clientY, false)
      }}
      onPointerUp={(e) => {
        end()
        // a mouse still over the strip keeps its swell; a lifted finger lets it go
        if (e.pointerType !== 'mouse') aim(null)
      }}
      onPointerCancel={() => {
        end()
        aim(null)
      }}
      onPointerLeave={() => {
        if (!scrub) aim(null)
      }}
    >
      {AZ_LETTERS.map((l, k) => (
        <span key={l} ref={(n) => void (spans.current[k] = n)} data-has={letters.has(l) ? '' : undefined} data-on={(scrub?.l ?? active) === l ? '' : undefined}>
          {l}
        </span>
      ))}
      {scrub && (
        <b className="rf-az-bubble" style={{ top: scrub.y }}>
          <span key={scrub.l}>{scrub.l}</span>
        </b>
      )}
    </div>
  )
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
  // a press anywhere outside the tabs and their panel shuts it
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!tab) return
    const onDown = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setTab(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [tab])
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
      // on a phone the row scrolls: bring the open tab fully into view
      if (on && el && el.scrollWidth > el.clientWidth) {
        const pad = 16
        const l = on.offsetLeft - pad
        const r = on.offsetLeft + on.offsetWidth + pad - el.clientWidth
        if (el.scrollLeft > l) el.scrollTo({ left: l, behavior: 'smooth' })
        else if (el.scrollLeft < r) el.scrollTo({ left: r, behavior: 'smooth' })
      }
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
    const on = new Set(lead)
    // picks first, in the order they were when the tab opened, so nothing
    // jumps out from under the pointer while picking or unpicking
    if (!brands) return g ? [...optionsOf(s, g)].sort((a, b) => +on.has(b.value) - +on.has(a.value)).map((o, i) => ({ ...o, i })) : []
    const q = find.trim().toLowerCase()
    const list = [...s.apps].filter(([n]) => !q || n.toLowerCase().includes(q))
    // folded, the two rows are the most recorded (picks first); opened or
    // searched, every brand in A to Z, under its letter
    if (all || q) list.sort((a, b) => +on.has(b[0]) - +on.has(a[0]) || byName(a[0], b[0]))
    else list.sort((a, b) => +on.has(b[0]) - +on.has(a[0]) || b[1] - a[1] || byName(a[0], b[0]))
    return list.map(([value, count], i) => ({ value, count, i }))
  }, [s, g, brands, find, lead, all])
  const lettered = brands && (all || !!find.trim())
  const sel = brands ? filter.apps : g ? selOf(g, filter) : []

  // does a third row exist? then the panel offers the rest
  const chips = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  // A to Z: which letters have brands, which one the list is showing, and a jump to one
  // the letters that head a run (picks sit under Selected, not their letter)
  const letters = useMemo(() => new Set(options.filter((o) => !lead.includes(o.value)).map((o) => letterOf(o.value))), [options, lead])
  const [active, setActive] = useState('A')
  // the slim track past the letters: thumb sized and placed straight from the scroll
  const thumb = useRef<HTMLElement>(null)
  const placeThumb = () => {
    const el = chips.current
    const t = thumb.current
    if (!el || !t) return
    const track = t.parentElement!.clientHeight
    const h = Math.max(24, (el.clientHeight / el.scrollHeight) * track)
    const room = el.scrollHeight - el.clientHeight
    t.style.height = `${h}px`
    t.style.transform = `translate3d(0, ${room > 0 ? (el.scrollTop / room) * (track - h) : 0}px, 0)`
  }
  useLayoutEffect(placeThumb)
  const onLetters = () => {
    placeThumb()
    const el = chips.current
    if (!el) return
    let at = ''
    // the headings pin, so their own offsets lie: read the first chip of each run
    for (const h of el.querySelectorAll<HTMLElement>('.rf-fletter')) {
      const first = h.nextElementSibling as HTMLElement | null
      if (first && first.offsetTop - 40 <= el.scrollTop) at = h.dataset.l!
      else break
    }
    setActive(at || el.querySelector<HTMLElement>('.rf-fletter')?.dataset.l || 'A')
  }
  const jump = (L: string, smooth: boolean) => {
    const el = chips.current
    // a letter with no brands goes to the next one that has some
    const want = AZ_LETTERS.slice(AZ_LETTERS.indexOf(L)).find((x) => letters.has(x)) ?? [...letters].pop()
    const h = el?.querySelector<HTMLElement>(`.rf-fletter[data-l="${want}"]`)
    if (!el || !h) return
    const first = h.nextElementSibling as HTMLElement | null
    el.scrollTo({ top: (first?.offsetTop ?? h.offsetTop) - 34, behavior: smooth && !still() ? 'smooth' : 'auto' })
    setActive(want!)
  }

  /*
   * All / Fewer: the panel's height springs from where it was to where it now
   * is (measured both sides of the change, FLIP-style). Opening, the chips past
   * the fold rise in one after another; closing, they fade as the edge passes.
   */
  const fromH = useRef<number | null>(null)
  // an opened list owns the wheel: anywhere over the panel it scrolls the
  // list, never the page under it (which would also fold the panel away)
  const panel = useRef<HTMLDivElement>(null)
  const owns = !!open && (all || !!find)
  useEffect(() => {
    const el = panel.current
    if (!el || !owns) return
    const onWheel = (e: WheelEvent) => {
      const list = chips.current
      // over the list itself the browser scrolls it, and stops at its ends
      if (!list || list.contains(e.target as Node)) return
      e.preventDefault()
      list.scrollTop += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [owns])
  // two folded rows always show the first two: a scroll left over from the
  // open list (or a tab shut mid-scroll) never carries into the folded view
  useLayoutEffect(() => {
    if (!all && chips.current) chips.current.scrollTop = 0
  }, [all, tab])
  const toggleAll = () => {
    const el = chips.current
    if (el) {
      el.scrollTop = 0
      fromH.current = el.offsetHeight
    }
    setAll((a) => !a)
  }
  useLayoutEffect(() => {
    const el = chips.current
    const from = fromH.current
    fromH.current = null
    if (!el || from === null || still()) return
    const to = el.offsetHeight
    if (from === to) return
    const spring = springOf(el)
    el.dataset.moving = ''
    const grow = el.animate([{ height: `${from}px`, maxHeight: `${from}px` }, { height: `${to}px`, maxHeight: `${to}px` }], {
      // a longer reach takes a little longer, so the spring reads the same
      duration: Math.min(820, (all ? 520 : 360) + Math.abs(to - from) * 0.6),
      easing: all ? spring : GLIDE,
    })
    grow.onfinish = grow.oncancel = () => delete el.dataset.moving
    // only the chips crossing the fold move: past the new edge nobody sees them, and a long list would choke on its own stagger
    const lo = Math.min(from, to) - 2
    const hi = Math.max(from, to)
    const past = ([...el.children] as HTMLElement[]).filter((c) => c.offsetTop >= lo && c.offsetTop < hi)
    past.forEach((c, k) =>
      all
        ? c.animate([{ opacity: 0, transform: 'translate3d(0, 10px, 0) scale(0.94)', filter: 'blur(3px)' }, { opacity: 1, transform: 'none', filter: 'none' }], {
            duration: 520,
            delay: 60 + Math.min(k, 30) * 14,
            easing: spring,
            fill: 'backwards',
          })
        : c.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate3d(0, -4px, 0)' }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished.then(
            (a) => a.cancel(),
            () => {},
          ),
    )
  }, [all])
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
    // what's picked leads the list it opens with, ready to unpick
    const grp = groups.find((x) => x.id === id)
    setLead(id === 'brands' ? filter.apps : grp ? selOf(grp, filter) : [])
    setFolded(false)
    setAll(false)
    setFind('')
  }

  const chip = (o: { value: string; count: number; i: number }) => {
    const icon = brands && cat ? iconUrl(cat, o.value) : null
    return (
      <button
        key={o.value}
        className="rf-fchip"
        aria-pressed={sel.includes(o.value)}
        tabIndex={open ? 0 : -1}
        style={{ ['--i' as string]: Math.min(o.i, 18) }}
        onClick={(e) => {
          pop(e.currentTarget)
          onChange(brands ? { apps: filter.apps.includes(o.value) ? filter.apps.filter((a) => a !== o.value) : [...filter.apps, o.value] } : toggle(g!, filter, o.value))
        }}
      >
        {icon && <img src={icon} alt="" width="18" height="18" loading="lazy" />}
        {o.value}
        <small>{o.count.toLocaleString()}</small>
      </button>
    )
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
    <div ref={bar} className="rf-fbar" data-open={open ? '' : undefined}>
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
              {filter.apps.length > 0 && (
                <i className="rf-ftab-dot" aria-label={`, ${filter.apps.join(', ')} picked`}>
                  {filter.apps.length > 1 ? filter.apps.length : null}
                </i>
              )}
            </button>
          )}
        </div>
        <div className="rf-fbar-end">
          {/* a tag picked from search that no tab here lists still needs a way out */}
          {loose.map((t) => (
            <Pill key={t} title={t} label={t} onClear={() => onChange({ tags: filter.tags.filter((x) => x !== t) })} />
          ))}
          {count !== null && (
            <span className="rf-fbar-count" aria-live="polite">
              {count.toLocaleString()} recording{count === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </div>

      <div className="rf-fpanel-wrap" aria-hidden={!open}>
        <div ref={panel} className="rf-fpanel" id="rf-fpanel" data-lenis-prevent={owns ? '' : undefined} role="tabpanel" aria-label={brands ? BRANDS.label : g?.label} data-brands={brands ? '' : undefined}>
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
              <div className="rf-fchips-box" data-az={lettered && !find ? '' : undefined}>
              <div ref={chips} className="rf-fchips" data-all={all || find ? '' : undefined} data-dir={dir} key={shown ?? ''} onScroll={lettered ? onLetters : undefined}>
                {lettered
                  ? runs(options, new Set(lead)).map(([L, run]) => (
                      // one group a letter, so its heading pins only while its own run passes
                      <section key={L} className="rf-fgroup">
                        <h4 className="rf-fletter" data-l={L}>
                          {L}
                        </h4>
                        {run.map(chip)}
                      </section>
                    ))
                  : options.map(chip)}
                {brands && options.length === 0 && <span className="rf-fnone">No brand matches “{find}”.</span>}
              </div>
              {lettered && !find && <AZ letters={letters} active={active} onJump={jump} />}
              {lettered && !find && (
                <span className="rf-fbar-track" aria-hidden="true">
                  <i ref={thumb} />
                </span>
              )}
              </div>
              {more && !find && (
                <button className="rf-fmore" tabIndex={open ? 0 : -1} onClick={toggleAll} aria-expanded={all}>
                  {/* the label rolls over to its new word; the chevron turns with it */}
                  <span key={all ? 'fewer' : 'all'} className="rf-fmore-label" data-dir={all ? 'up' : 'down'}>
                    {all ? 'Fewer' : `All ${options.length}`}
                  </span>
                  <Icon icon={ArrowDown01Icon} size={14} stroke={2.2} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
