import { ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, Copy01Icon, PauseIcon, PlayIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  cutSide,
  formatDuration,
  iconUrl,
  itemPath,
  loadDetails,
  thumbUrl,
  type Catalog,
  type Item,
} from './data'
import { Icon } from './Icon'
import { PlayingMedia } from './Media'

/**
 * One recording, opened.
 *
 * The open is a shared-element move: the thumbnail that was clicked is the
 * first frame of the viewer, flown from the card's rectangle to its place
 * here, and the video fades in over it once it is actually playing. Nothing
 * ever shows a blank box, because the image under the video is the one the
 * browser already has. Close runs the same flight backwards into whichever
 * card is on screen now, or fades if it has scrolled away.
 *
 * Everything that moves is transform and opacity, so it stays on the
 * compositor; the scrim is a flat colour rather than a backdrop blur, which on
 * a full-screen layer is the single most expensive thing a modal can do.
 */

const EASE = 'cubic-bezier(0.2, 0.9, 0.1, 1)'
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function flight(from: DOMRect, to: DOMRect) {
  const sx = from.width / to.width
  const sy = from.height / to.height
  return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx}, ${sy})`
}

const cardMedia = (it: Item) =>
  document.querySelector<HTMLElement>(`.rf-card[href="${CSS.escape(itemPath(it))}"] .rf-card-media`)

export function Viewer({
  cat,
  it,
  list,
  from,
  onClose,
  onGo,
  onApp,
  onTag,
  closeSignal,
}: {
  cat: Catalog
  it: Item
  list: Item[]
  from: HTMLElement | null
  onClose: () => void
  onGo: (it: Item) => void
  onApp: (app: string) => void
  onTag: (tag: string) => void
  /** bumped by the page to close from outside (Back, or picking a filter here) */
  closeSignal: number
}) {
  const root = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const opened = useRef(false)

  const at = list.findIndex((x) => x.key === it.key)
  const prev = at > 0 ? list[at - 1] : null
  const next = at >= 0 && at < list.length - 1 ? list[at + 1] : null

  // fly in, once, from the card that was clicked
  useLayoutEffect(() => {
    if (opened.current) return
    opened.current = true
    const f = frame.current!
    const r = root.current!
    r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' })
    if (from && !reduced()) {
      const a = from.getBoundingClientRect()
      const b = f.getBoundingClientRect()
      if (a.width && b.width) {
        f.animate([{ transform: flight(a, b), borderRadius: getComputedStyle(from).borderRadius }, { transform: 'none' }], { duration: 420, easing: EASE })
        return
      }
    }
    f.animate([{ transform: 'scale(0.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: EASE })
  }, [from])

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    const f = frame.current
    const r = root.current
    const card = cardMedia(it)
    const done = () => onClose()
    if (!f || !r || reduced()) return done()
    const a = card?.getBoundingClientRect()
    const b = f.getBoundingClientRect()
    const onScreen = a && a.width && a.bottom > 0 && a.top < window.innerHeight
    r.querySelectorAll<HTMLElement>('.rf-v-fade').forEach((el) =>
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }),
    )
    r.querySelector<HTMLElement>('.rf-v-scrim')!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' })
    const anim = onScreen
      ? f.animate([{ transform: 'none' }, { transform: flight(a!, b), borderRadius: getComputedStyle(card!).borderRadius }], { duration: 340, easing: EASE, fill: 'forwards' })
      : f.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' })
    anim.onfinish = done
  }, [it, onClose])

  const signal = useRef(closeSignal)
  useEffect(() => {
    if (closeSignal !== signal.current) close()
  }, [closeSignal, close])

  // keyboard: Esc closes, arrows step through the list as filtered, Space plays
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      } else if (e.key === 'ArrowRight' && next) onGo(next)
      else if (e.key === 'ArrowLeft' && prev) onGo(prev)
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        const v = frame.current?.querySelector('video')
        if (v) void (v.paused ? v.play() : v.pause())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, next, prev, onGo])

  // focus moves into the dialog, and back to where it was on the way out
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    root.current?.focus({ preventScroll: true })
    return () => before?.focus?.({ preventScroll: true })
  }, [])

  // a new item starts at the top of the info, and its neighbours' thumbnails are warmed
  useEffect(() => {
    sheet.current?.scrollTo({ top: 0 })
    for (const n of [prev, next]) if (n) new Image().src = thumbUrl(n)
  }, [it, prev, next])

  const swipe = useSwipe(sheet, frame, { onClose: close, onNext: next ? () => onGo(next) : null, onPrev: prev ? () => onGo(prev) : null })

  return (
    <div ref={root} className="rf-viewer" role="dialog" aria-modal="true" aria-label={it.t} tabIndex={-1} data-lenis-prevent="">
      <div className="rf-v-scrim" onClick={close} />
      <div ref={sheet} className="rf-v-sheet" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="rf-v-stage" onClick={(e) => e.target === e.currentTarget && close()} {...swipe}>
          <Player key={it.key} cat={cat} it={it} frameRef={frame} />
        </div>
        <Info cat={cat} it={it} onGo={onGo} onApp={onApp} onTag={onTag} />
      </div>

      <button className="rf-v-close rf-v-fade" onClick={close} aria-label="Close">
        <Icon icon={Cancel01Icon} size={20} stroke={2.2} />
      </button>
      {prev && (
        <button className="rf-v-nav prev rf-v-fade" onClick={() => onGo(prev)} aria-label="Previous">
          <Icon icon={ArrowLeft01Icon} size={22} stroke={2.2} />
        </button>
      )}
      {next && (
        <button className="rf-v-nav next rf-v-fade" onClick={() => onGo(next)} aria-label="Next">
          <Icon icon={ArrowRight01Icon} size={22} stroke={2.2} />
        </button>
      )}
    </div>
  )
}

const SPEEDS = [0.25, 0.5, 1]

function Player({ cat, it, frameRef }: { cat: Catalog; it: Item; frameRef: React.RefObject<HTMLDivElement | null> }) {
  const video = useRef<HTMLVideoElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  const [shown, setShown] = useState(false)
  const [speed, setSpeed] = useState(1)
  const a = it.a / 1000

  // the progress bar is driven straight from the video clock, never through React state
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const v = video.current
      if (v && v.duration) bar.current?.style.setProperty('--p', String(v.currentTime / v.duration))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    if (video.current) video.current.playbackRate = speed
  }, [speed])

  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const v = video.current
    if (!v || !v.duration) return
    const r = e.currentTarget.getBoundingClientRect()
    // the bar runs down beside the phone on a wide screen, across under it on a narrow one
    const p = r.height > r.width ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width
    v.currentTime = Math.min(1, Math.max(0, p)) * v.duration
  }

  return (
    // --fw is the frame's width when height is what limits it; the controls size off it too
    <div className="rf-player" style={{ ['--fw' as string]: `calc(var(--stage-h) / ${a})` }}>
      <div
        ref={frameRef}
        className="rf-v-frame"
        data-framed={it.f ? '' : undefined}
        style={{ aspectRatio: `1000 / ${it.a}`, background: it.bg || undefined }}
        onClick={() => {
          const v = video.current
          if (v) void (v.paused ? v.play() : v.pause())
        }}
      >
        <img src={thumbUrl(it)} alt="" draggable={false} />
        <div className="rf-v-video" data-on={shown ? '' : undefined}>
          <PlayingMedia
            cat={cat}
            it={it}
            videoRef={video}
            onPlaying={() => {
              setShown(true)
              setPlaying(true)
            }}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => (e.currentTarget.playbackRate = speed)}
          />
        </div>
        {/* until the video plays, light sweeps over the still, as it does over every loading block */}
        <span className="rf-v-loading rf-sheen" data-off={shown ? '' : undefined} aria-hidden="true" />
      </div>
      <div className="rf-controls rf-v-fade" onClick={(e) => e.stopPropagation()}>
        <button
          className="rf-ctl"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => {
            const v = video.current
            if (v) void (v.paused ? v.play() : v.pause())
          }}
        >
          <Icon icon={playing ? PauseIcon : PlayIcon} size={16} stroke={1.6} fill />
        </button>
        <div
          ref={bar}
          className="rf-track"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            scrub(e)
          }}
          onPointerMove={(e) => e.buttons && scrub(e)}
        >
          <i />
        </div>
        <span className="rf-time">{formatDuration(it.s)}</span>
        <div className="rf-speeds" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} className="rf-speed" data-on={s === speed ? '' : undefined} onClick={() => setSpeed(s)}>
              {s === 1 ? '1×' : `${s}×`}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Info({
  cat,
  it,
  onGo,
  onApp,
  onTag,
}: {
  cat: Catalog
  it: Item
  onGo: (it: Item) => void
  onApp: (app: string) => void
  onTag: (tag: string) => void
}) {
  const [details, setDetails] = useState<Record<string, string> | null>(null)
  const [copied, setCopied] = useState(false)
  const [copiedDesc, setCopiedDesc] = useState(false)
  useEffect(() => {
    let live = true
    void loadDetails().then((d) => live && setDetails(d))
    return () => {
      live = false
    }
  }, [])

  const icon = iconUrl(cat, it.n)
  const app = cat.apps[it.n]
  const fromApp = useMemo(() => cat.items.filter((x) => x.n === it.n && x.key !== it.key).slice(0, 9), [cat, it])
  const similar = useMemo(() => {
    const mine = new Set(it.tags)
    if (!mine.size) return []
    const seen = new Set(fromApp.map((x) => x.key))
    return cat.items
      .filter((x) => x.key !== it.key && x.n !== it.n && !seen.has(x.key) && x.k === it.k)
      .map((x) => [x, x.tags.reduce((s, t) => s + (mine.has(t) ? 1 : 0), 0)] as const)
      .filter(([, s]) => s >= 2)
      .sort((p, q) => q[1] - p[1] || p[0].i - q[0].i)
      .slice(0, 9)
      .map(([x]) => x)
  }, [cat, it, fromApp])

  const desc = details?.[it.key]

  return (
    <aside className="rf-info rf-v-fade">
      <button className="rf-info-app" onClick={() => onApp(it.n)} title={`Everything from ${it.n}`}>
        {icon ? <img src={icon} alt="" /> : <span className="rf-app-initial">{it.n.charAt(0)}</span>}
        <span>
          <b>{it.n}</b>
          <small>{[app?.c || it.c, app?.n ? `${app.n} recording${app.n === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}</small>
        </span>
      </button>

      <h2 className="rf-info-title">{it.t}</h2>

      {it.tags.length > 0 && (
        <div className="rf-info-tags">
          {it.tags.map((t) => (
            <button key={t} className="rf-chip sm" onClick={() => onTag(t)}>
              {t}
            </button>
          ))}
        </div>
      )}

      <div className="rf-info-desc">
        {desc ? (
          <p>
            {desc}
            <button
              className="rf-copy"
              data-done={copiedDesc ? '' : undefined}
              aria-label={copiedDesc ? 'Copied' : 'Copy description'}
              title={copiedDesc ? 'Copied' : 'Copy description'}
              onClick={() => {
                void navigator.clipboard?.writeText(desc).then(() => {
                  setCopiedDesc(true)
                  setTimeout(() => setCopiedDesc(false), 1400)
                })
              }}
            >
              <Icon icon={copiedDesc ? Tick02Icon : Copy01Icon} size={15} />
            </button>
          </p>
        ) : details ? null : (
          <>
            <i />
            <i />
            <i />
          </>
        )}
      </div>

      <div className="rf-info-actions">
        <button
          className="rf-btn"
          onClick={() => {
            void navigator.clipboard?.writeText(location.origin + itemPath(it)).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1400)
            })
          }}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>

      {fromApp.length > 0 && <Strip title={`More from ${it.n}`} items={fromApp} onGo={onGo} more={app && app.n > 10 ? () => onApp(it.n) : null} />}
      {similar.length > 0 && <Strip title="Similar" items={similar} onGo={onGo} />}
    </aside>
  )
}

function Strip({ title, items, onGo, more }: { title: string; items: Item[]; onGo: (it: Item) => void; more?: (() => void) | null }) {
  return (
    <section className="rf-strip">
      <header>
        <h3>{title}</h3>
        {more && (
          <button className="rf-link" onClick={more}>
            See all
          </button>
        )}
      </header>
      <div className="rf-strip-grid">
        {items.map((x) => (
          <a
            key={x.key}
            href={itemPath(x)}
            className="rf-strip-item"
            data-framed={x.f ? '' : undefined}
            data-cut={cutSide(x)}
            style={{ aspectRatio: `1000 / ${x.a}`, background: x.bg || undefined }}
            title={x.t}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              onGo(x)
            }}
          >
            <img src={thumbUrl(x)} alt={x.t} loading="lazy" decoding="async" />
          </a>
        ))}
      </div>
    </section>
  )
}

/**
 * Touch gestures on the stage, for phones: drag down to dismiss (the sheet
 * follows the finger and the scrim thins with it), swipe sideways to step.
 * Pointer events with capture, so it is one code path for touch and pen, and a
 * mouse never triggers it.
 */
function useSwipe(
  sheet: React.RefObject<HTMLDivElement | null>,
  frame: React.RefObject<HTMLDivElement | null>,
  h: { onClose: () => void; onNext: (() => void) | null; onPrev: (() => void) | null },
) {
  const s = useRef<{ id: number; x: number; y: number; axis: 'x' | 'y' | 'scroll' | null; t: number; top: number } | null>(null)
  const set = (dy: number, dx: number) => {
    const el = sheet.current
    if (el) el.style.transform = dy || dx ? `translate3d(${dx * 0.35}px, ${Math.max(0, dy)}px, 0)` : ''
    const scrim = sheet.current?.parentElement?.querySelector<HTMLElement>('.rf-v-scrim')
    if (scrim) scrim.style.opacity = dy > 0 ? String(Math.max(0.2, 1 - dy / 500)) : ''
  }
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return
      s.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, t: performance.now(), top: sheet.current?.scrollTop ?? 0 }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const g = s.current
      if (!g || g.id !== e.pointerId) return
      const dx = e.clientX - g.x
      const dy = e.clientY - g.y
      if (!g.axis) {
        if (Math.hypot(dx, dy) < 8) return
        // the stage takes all touch (touch-action: none), so a drag that is not
        // a dismiss or a step has to scroll the sheet by hand
        g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 && g.top <= 4 ? 'y' : 'scroll'
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        if (sheet.current && g.axis !== 'scroll') sheet.current.style.transition = 'none'
      }
      if (g.axis === 'scroll') {
        if (sheet.current) sheet.current.scrollTop = g.top - dy
        return
      }
      set(g.axis === 'y' ? dy : 0, g.axis === 'x' ? dx : 0)
    },
    onPointerUp: (e: React.PointerEvent) => {
      const g = s.current
      s.current = null
      if (!g || !g.axis || g.axis === 'scroll') return
      const dx = e.clientX - g.x
      const dy = e.clientY - g.y
      const v = (g.axis === 'y' ? dy : dx) / Math.max(1, performance.now() - g.t)
      const el = sheet.current
      if (el) el.style.transition = ''
      if (g.axis === 'y' && (dy > 140 || v > 0.6)) {
        // hand the current offset to the close flight rather than snapping back first
        if (frame.current && el) el.style.transform = ''
        set(0, 0)
        h.onClose()
        return
      }
      set(0, 0)
      if (g.axis === 'x' && (Math.abs(dx) > 70 || Math.abs(v) > 0.5)) {
        if (dx < 0) h.onNext?.()
        else h.onPrev?.()
      }
    },
    onPointerCancel: () => {
      s.current = null
      if (sheet.current) sheet.current.style.transition = ''
      set(0, 0)
    },
  }
}
