import { useLayoutEffect, useRef, useState } from 'react'
import { SECTIONS, sectionIcon, type Section } from './data'

type Id = Section | 'all'

/**
 * The sections as links beside the logo, the way Mobbin lists Apps and Sites:
 * plain words, the open one bright. One soft pill sits behind the open link
 * and glides to the next, moved by transform alone, so nothing is laid out
 * again while it travels.
 */
export function Sections({ value, onChange }: { value: Id; onChange: (id: Id) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)
  const at = Math.max(0, SECTIONS.findIndex((s) => s.id === value))

  // measure the open link; again when the window, the font or the labels change its size
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const b = el.querySelectorAll<HTMLElement>('.rf-sec')[at]
      if (b) setPill({ x: b.offsetLeft, w: b.offsetWidth })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    document.fonts?.addEventListener('loadingdone', measure)
    return () => {
      ro.disconnect()
      document.fonts?.removeEventListener('loadingdone', measure)
    }
  }, [at])

  // the pill appears in place the first time; only later moves glide
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    if (!pill || ready) return
    const id = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(id)
  }, [pill, ready])

  const onKey = (e: React.KeyboardEvent) => {
    const n = SECTIONS.length
    const to = e.key === 'ArrowRight' ? (at + 1) % n : e.key === 'ArrowLeft' ? (at + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onChange(SECTIONS[to].id)
    ref.current!.querySelectorAll<HTMLElement>('.rf-sec')[to].focus()
  }

  return (
    <div ref={ref} className="rf-secs" role="tablist" aria-label="Sections" data-ready={ready ? '' : undefined} onKeyDown={onKey}>
      {pill && <span className="rf-sec-pill" aria-hidden="true" style={{ width: pill.w, transform: `translate3d(${pill.x}px,0,0)` }} />}
      {SECTIONS.map((s) => (
        <button
          key={s.id}
          role="tab"
          aria-selected={value === s.id}
          tabIndex={value === s.id ? 0 : -1}
          className="rf-sec"
          onClick={(e) => {
            onChange(s.id)
            // a mouse click shouldn't leave a focus ring waiting for the next key press
            if (e.detail) e.currentTarget.blur()
          }}
        >
          <img className="rf-sec-icon" data-icon={s.id} src={sectionIcon(s.id)} width="20" height="20" alt="" draggable={false} decoding="async" />
          <span className="rf-sec-label" data-text={s.label}>
            {s.label}
          </span>
        </button>
      ))}
    </div>
  )
}
