import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { formatDuration, iconUrl, itemPath, thumbUrl, type Catalog, type Item } from './data'
import { PlayingMedia } from './Media'
import { CAPTION_H, layout, visible } from './masonry'

/**
 * The feed: a virtual masonry over the whole filtered catalog.
 *
 * The scroller is the window itself, not an inner div, so mobile browsers keep
 * their native behaviour (the URL bar collapses, momentum, scroll-to-top on a
 * status bar tap) and the page reads as a page. Only cards within a screen and
 * a half of the viewport are in the DOM; everything else is a number.
 *
 * Re-rendering on every scroll event would be the expensive part, so the
 * window that decides what is mounted moves in quarter-screen steps and React
 * hears about it only when a step is crossed.
 */

const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

export function Grid({
  cat,
  items,
  onOpen,
  activeKey,
}: {
  cat: Catalog
  items: Item[]
  onOpen: (it: Item, from: HTMLElement | null) => void
  activeKey: string | null
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [win, setWin] = useState<[number, number]>([0, 0])
  const topRef = useRef(0)

  useLayoutEffect(() => {
    const el = ref.current!
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(el)
    setWidth(Math.floor(el.getBoundingClientRect().width))
    return () => ro.disconnect()
  }, [])

  const L = useMemo(() => (width ? layout(items, width) : null), [items, width])

  // where the grid starts on the page, so window scroll can be turned into grid space
  useLayoutEffect(() => {
    topRef.current = ref.current!.getBoundingClientRect().top + window.scrollY
  })

  useEffect(() => {
    let raf = 0
    let last = ''
    const update = () => {
      raf = 0
      const vh = window.innerHeight
      const step = Math.max(200, Math.round(vh / 4))
      const y = window.scrollY - topRef.current
      const a = Math.floor((y - vh) / step) * step
      const b = Math.ceil((y + vh * 2.5) / step) * step
      const k = `${a}:${b}`
      if (k !== last) {
        last = k
        setWin([a, b])
      }
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [L])

  const shown = useMemo(() => (L ? visible(L, win[0], win[1]) : []), [L, win])

  return (
    <div ref={ref} className="rf-grid" style={{ height: L ? L.height : '100vh' }}>
      {L &&
        shown.map((i) => (
          <Card
            key={items[i].key}
            cat={cat}
            it={items[i]}
            x={L.x[i]}
            y={L.y[i]}
            w={L.colW}
            h={L.h[i]}
            onOpen={onOpen}
            hidden={items[i].key === activeKey}
          />
        ))}
    </div>
  )
}

const Card = memo(function Card({
  cat,
  it,
  x,
  y,
  w,
  h,
  onOpen,
  hidden,
}: {
  cat: Catalog
  it: Item
  x: number
  y: number
  w: number
  h: number
  onOpen: (it: Item, from: HTMLElement | null) => void
  hidden: boolean
}) {
  const media = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState(false)
  const timer = useRef(0)
  const icon = iconUrl(cat, it.n)

  // a card scrolled back into view has its image cached: show it, don't fade it in again
  const imgRef = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth) img.dataset.loaded = ''
  }, [])

  const enter = () => {
    if (!canHover) return
    timer.current = window.setTimeout(() => setHover(true), 140)
  }
  const leave = () => {
    clearTimeout(timer.current)
    setHover(false)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <a
      href={itemPath(it)}
      className="rf-card"
      style={{ transform: `translate3d(${x}px, ${y}px, 0)`, width: w, height: h }}
      data-hidden={hidden ? '' : undefined}
      onPointerEnter={enter}
      onPointerLeave={leave}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        leave()
        onOpen(it, media.current)
      }}
    >
      <div ref={media} className="rf-card-media" data-framed={it.f ? '' : undefined} style={{ height: h - CAPTION_H, background: it.bg || undefined }}>
        <img
          ref={imgRef}
          src={thumbUrl(it)}
          alt={it.t}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={(e) => (e.currentTarget.dataset.loaded = '')}
        />
        {hover && <HoverPreview cat={cat} it={it} />}
        {it.s > 0 && <span className="rf-card-dur">{formatDuration(it.s)}</span>}
        {/* the title sits on a dark scrim with a blur that ramps up under it, so
            it reads over a white screen as well as a black one */}
        <span className="rf-card-shade" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="rf-card-title">{it.t}</span>
      </div>
      <div className="rf-card-cap">
        {icon ? <img className="rf-app-icon" src={icon} alt="" loading="lazy" decoding="async" /> : <span className="rf-app-icon rf-app-initial">{it.n.charAt(0)}</span>}
        <span className="rf-card-app">{it.n}</span>
      </div>
    </a>
  )
})

/**
 * The recording, played in place under the pointer.
 *
 * Mounted only while hovered and dropped on leave, which is what releases the
 * decoder: a feed that kept every previewed video alive would run out of
 * hardware decoders a few dozen cards in.
 */
function HoverPreview({ cat, it }: { cat: Catalog; it: Item }) {
  const [on, setOn] = useState(false)
  return (
    <div className="rf-card-preview" data-on={on ? '' : undefined}>
      <PlayingMedia cat={cat} it={it} onPlaying={() => setOn(true)} />
    </div>
  )
}
