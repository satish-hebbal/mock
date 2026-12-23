import { useEffect, useMemo, useState } from 'react'
import { FUNNEL_MARK } from './funnelMark'
import './logolab.css'

/**
 * /rfrnc/logo: a scratch page for choosing the wordmark's typeface. Every
 * candidate sets the same word at the same weight, size and tracking, so the
 * only thing that changes from card to card is the font. Starred ones are
 * kept in this browser, to narrow down to a shortlist and then a verdict.
 */

type Kind = 'Custom' | 'Current' | 'Geometric' | 'Grotesque' | 'Humanist' | 'Display'

interface Font {
  name: string
  kind: Kind
  /** the Google Fonts family spec, or nothing for a font the system has */
  spec?: string
  /** drawn from outlines rather than set as text: weight and tracking are fixed */
  drawn?: boolean
  stack?: string
  note: string
}

const FONTS: Font[] = [
  { name: 'Funnel Display, joined', kind: 'Custom', drawn: true, note: 'Bold, r arms trimmed to the f bar: one stroke' },
  { name: 'Helvetica', kind: 'Current', stack: '"Helvetica Neue", Helvetica, Arial, sans-serif', note: 'Today\u2019s mark (Arial on Windows)' },

  { name: 'Poppins', kind: 'Geometric', spec: 'Poppins:wght@300;400;500;600;700;800;900', note: 'Round, friendly, very even' },
  { name: 'Montserrat', kind: 'Geometric', spec: 'Montserrat:wght@300..900', note: 'Wide, poster-like' },
  { name: 'Outfit', kind: 'Geometric', spec: 'Outfit:wght@300..900', note: 'Clean, modern, tight' },
  { name: 'Urbanist', kind: 'Geometric', spec: 'Urbanist:wght@300..900', note: 'Sharp, slightly condensed' },
  { name: 'Jost', kind: 'Geometric', spec: 'Jost:wght@300..900', note: 'Futura in spirit' },
  { name: 'League Spartan', kind: 'Geometric', spec: 'League+Spartan:wght@300..900', note: 'Bold, Futura-heavy' },
  { name: 'Sora', kind: 'Geometric', spec: 'Sora:wght@300..800', note: 'Techy, open' },
  { name: 'Lexend', kind: 'Geometric', spec: 'Lexend:wght@300..900', note: 'Roomy, very legible' },
  { name: 'Red Hat Display', kind: 'Geometric', spec: 'Red+Hat+Display:wght@300..900', note: 'Crisp, slightly quirky' },
  { name: 'Albert Sans', kind: 'Geometric', spec: 'Albert+Sans:wght@300..900', note: 'Scandinavian, calm' },

  { name: 'Geist', kind: 'Grotesque', spec: 'Geist:wght@300..900', note: 'rfrnc\u2019s UI font' },
  { name: 'Inter', kind: 'Grotesque', spec: 'Inter:wght@300..900', note: 'Neutral workhorse' },
  { name: 'Inter Tight', kind: 'Grotesque', spec: 'Inter+Tight:wght@300..900', note: 'Inter, set for display' },
  { name: 'Manrope', kind: 'Grotesque', spec: 'Manrope:wght@300..800', note: 'Semi-rounded, soft' },
  { name: 'Plus Jakarta Sans', kind: 'Grotesque', spec: 'Plus+Jakarta+Sans:wght@300..800', note: 'Product-y, sharp joints' },
  { name: 'Space Grotesk', kind: 'Grotesque', spec: 'Space+Grotesk:wght@300..700', note: 'Quirky, tech' },
  { name: 'Schibsted Grotesk', kind: 'Grotesque', spec: 'Schibsted+Grotesk:wght@400..900', note: 'Editorial, dense' },
  { name: 'Instrument Sans', kind: 'Grotesque', spec: 'Instrument+Sans:wght@400..700', note: 'Narrow, refined' },
  { name: 'Hanken Grotesk', kind: 'Grotesque', spec: 'Hanken+Grotesk:wght@300..900', note: 'Swiss, plain' },
  { name: 'Archivo', kind: 'Grotesque', spec: 'Archivo:wght@300..900', note: 'Grotesque, sturdy' },
  { name: 'Onest', kind: 'Grotesque', spec: 'Onest:wght@300..900', note: 'Modern, slightly round' },

  { name: 'DM Sans', kind: 'Humanist', spec: 'DM+Sans:wght@300..900', note: 'Low contrast, gentle' },
  { name: 'Figtree', kind: 'Humanist', spec: 'Figtree:wght@300..900', note: 'Warm, friendly' },

  { name: 'Bricolage Grotesque', kind: 'Display', spec: 'Bricolage+Grotesque:wght@300..800', note: 'Character, ink traps' },
  { name: 'Funnel Display', kind: 'Display', spec: 'Funnel+Display:wght@300..800', note: 'Odd, memorable' },
  { name: 'Syne', kind: 'Display', spec: 'Syne:wght@400..800', note: 'Art-school, wide at heavy weights' },
  { name: 'Unbounded', kind: 'Display', spec: 'Unbounded:wght@300..900', note: 'Very wide, loud' },
]

const KINDS: ('All' | 'Starred' | Kind)[] = ['All', 'Starred', 'Custom', 'Current', 'Geometric', 'Grotesque', 'Humanist', 'Display']
const STAR_KEY = 'rf-logo-stars'

const familyOf = (f: Font) => f.stack ?? `"${f.name}", sans-serif`

export function LogoLab() {
  const [text, setText] = useState('rfrnc')
  const [weight, setWeight] = useState(700)
  const [track, setTrack] = useState(-0.05)
  const [size, setSize] = useState(96)
  const [flip, setFlip] = useState(true)
  const [dot, setDot] = useState(true)
  const [light, setLight] = useState(false)
  const [kind, setKind] = useState<(typeof KINDS)[number]>('All')
  const [stars, setStars] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STAR_KEY) ?? '[]')
    } catch {
      return []
    }
  })

  useEffect(() => {
    document.title = 'rfrnc logo lab'
    // one stylesheet per family: a bad spec then costs that card, not the page
    const links = FONTS.filter((f) => f.spec).map((f) => {
      const l = document.createElement('link')
      l.rel = 'stylesheet'
      l.href = `https://fonts.googleapis.com/css2?family=${f.spec}&display=swap`
      document.head.appendChild(l)
      return l
    })
    return () => links.forEach((l) => l.remove())
  }, [])

  useEffect(() => localStorage.setItem(STAR_KEY, JSON.stringify(stars)), [stars])

  const shown = useMemo(
    () => FONTS.filter((f) => (kind === 'All' ? true : kind === 'Starred' ? stars.includes(f.name) : f.kind === kind)),
    [kind, stars],
  )

  const star = (name: string) => setStars((s) => (s.includes(name) ? s.filter((x) => x !== name) : [...s, name]))

  return (
    <div className="ll" data-light={light ? '' : undefined}>
      <header className="ll-head">
        <a href="/rfrnc" className="ll-back">
          ← rfrnc
        </a>
        <h1>Logo lab</h1>
        <p>The same word in every font. Star the ones you like, then switch to Starred to compare just those.</p>
      </header>

      <div className="ll-controls">
        <label className="ll-field">
          <span>Text</span>
          <input value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        </label>
        <label className="ll-field">
          <span>Weight {weight}</span>
          <input type="range" min={300} max={900} step={100} value={weight} onChange={(e) => setWeight(+e.target.value)} />
        </label>
        <label className="ll-field">
          <span>Tracking {track.toFixed(3)}em</span>
          <input type="range" min={-0.1} max={0.05} step={0.005} value={track} onChange={(e) => setTrack(+e.target.value)} />
        </label>
        <label className="ll-field">
          <span>Size {size}px</span>
          <input type="range" min={32} max={160} step={4} value={size} onChange={(e) => setSize(+e.target.value)} />
        </label>
        <div className="ll-toggles">
          <button aria-pressed={flip} onClick={() => setFlip((v) => !v)}>
            Mirrored r
          </button>
          <button aria-pressed={dot} onClick={() => setDot((v) => !v)}>
            Wine dot
          </button>
          <button aria-pressed={light} onClick={() => setLight((v) => !v)}>
            {light ? 'Light' : 'Dark'}
          </button>
        </div>
      </div>

      <nav className="ll-kinds">
        {KINDS.map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k}
            <small>{k === 'All' ? FONTS.length : k === 'Starred' ? stars.length : FONTS.filter((f) => f.kind === k).length}</small>
          </button>
        ))}
      </nav>

      <main className="ll-grid">
        {shown.map((f) => (
          <article key={f.name} className="ll-card" data-star={stars.includes(f.name) ? '' : undefined}>
            <div className="ll-stage">
              {f.drawn ? (
                <Joined size={size} dot={dot} />
              ) : (
              <span className="ll-word" style={{ fontFamily: familyOf(f), fontWeight: weight, letterSpacing: `${track}em`, fontSize: size }}>
                {[...text].map((ch, i) =>
                  // the second r is mirrored, as in today's mark
                  <span key={i} data-flip={flip && ch.toLowerCase() === 'r' && [...text].slice(0, i).filter((c) => c.toLowerCase() === 'r').length === 1 ? '' : undefined}>
                    {ch}
                  </span>,
                )}
                {dot && <i className="ll-dot" />}
              </span>
              )}
            </div>
            <footer>
              <div>
                <b>{f.name}</b>
                <span>
                  {f.kind} · {f.note}
                </span>
              </div>
              <button className="ll-star" aria-pressed={stars.includes(f.name)} onClick={() => star(f.name)} aria-label={`Star ${f.name}`}>
                {stars.includes(f.name) ? '★' : '☆'}
              </button>
            </footer>
          </article>
        ))}
        {shown.length === 0 && <p className="ll-empty">Nothing starred yet. Star a few from All.</p>}
      </main>
    </div>
  )
}

/** the drawn mark: the size slider sets its em, like the text cards */
function Joined({ size, dot }: { size: number; dot: boolean }) {
  const m = FUNNEL_MARK
  const w = dot ? m.w : m.dot.cx - m.dot.r - 60
  return (
    <svg className="ll-joined" viewBox={`0 0 ${w} ${m.h}`} style={{ height: (size * m.h) / 1200 }} role="img" aria-label="rfrnc">
      {m.glyphs.map((d, i) => (
        <path key={i} d={d} />
      ))}
      {dot && <circle cx={m.dot.cx} cy={m.dot.cy} r={m.dot.r} className="ll-joined-dot" />}
    </svg>
  )
}
