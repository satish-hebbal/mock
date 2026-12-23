import { useLayoutEffect, useRef, useState } from 'react'
import { CAPTION_H, columnsFor } from './masonry'

/**
 * What the feed looks like before the catalog arrives: the same columns, gaps
 * and caption as the real grid, mostly tall phone screens with the odd square
 * motion piece, so nothing jumps when the cards land in their place. A soft
 * sheen sweeps across every block, staggered by column and row so it rolls
 * over the page as one diagonal wave rather than blinking block by block.
 */

// height per 1000 of width: a phone's bare screen, now and then a square or a cut-down screen
const ASPECTS = [2170, 2170, 1000, 2170, 1650, 2170, 2170, 1000, 2170, 1650]

export function Skeleton() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  const { cols, gap } = columnsFor(width || 1200)
  const colW = width ? Math.floor((width - gap * (cols - 1)) / cols) : 0
  // enough to fill a tall screen, and no more
  const fill = (typeof window === 'undefined' ? 900 : window.innerHeight) * 1.3
  const columns = Array.from({ length: cols }, (_, c) => {
    const cards: number[] = []
    let y = 0
    for (let k = 0; y < fill; k++) {
      const h = Math.round((colW * ASPECTS[(c * 3 + k * 7) % ASPECTS.length]) / 1000)
      cards.push(h)
      y += h + CAPTION_H + gap
    }
    return cards
  })

  return (
    <div ref={ref} className="rf-skeleton" aria-hidden="true" style={{ gap, ['--r' as string]: `${Math.round(colW * 0.16)}px` }}>
      {width > 0 &&
        columns.map((cards, c) => (
          <div key={c} className="rf-skel-col" style={{ gap }}>
            {cards.map((h, k) => (
              <div key={k} className="rf-skel-card" style={{ ['--d' as string]: `${c * 90 + k * 160}ms` }}>
                <div className="rf-skel rf-skel-screen" style={{ height: h, borderRadius: h / colW < 1.2 ? 'calc(var(--r) * 0.6)' : 'var(--r)' }} />
                <div className="rf-skel-cap">
                  <span className="rf-skel rf-skel-dot" />
                  <span className="rf-skel rf-skel-line" style={{ width: `${38 + ((c * 5 + k * 11) % 5) * 8}%` }} />
                </div>
              </div>
            ))}
          </div>
        ))}
    </div>
  )
}
