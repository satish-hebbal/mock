import { useEffect, useId, useRef, useState } from 'react'
import './logo.css'

/**
 * The rfrnc wordmark.
 *
 * "reference" with the vowels taken out, and the joke is allowed to land:
 * hovering the mark brings the four missing e's back the way a proofreader
 * would, each one written above or below the word with a grease-pencil arrow
 * drawn into the exact gap it belongs in, stopping short of the letters.
 * Where each e sits, how big and how tilted, which go below (one or two),
 * and the shape of every arrow are dealt afresh on every hover. The word itself never changes width, so
 * nothing beside it moves. Set in Helvetica, with one wine-red dot.
 */
const LETTERS: [string, boolean][] = [
  ['r', false],
  ['e', true],
  ['f', false],
  ['e', true],
  ['r', false],
  ['e', true],
  ['n', false],
  ['c', false],
  ['e', true],
]
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const f = (n: number) => n.toFixed(3)

/** where the arrows land, in em from the baseline: just clear of the tallest letter (f), or just under the word */
const TIP_ABOVE = -0.82
const TIP_BELOW = 0.12
/** handwritten e's of one row never sit closer than this, centre to centre */
const SPACING = 0.44

/**
 * A handwritten e, in one stroke as a pen makes it, in a 0..1 box: in from
 * the left along the bar, up and back round the bowl, and out at the bottom
 * right. Its proportions wander a little every time it is written.
 */
function letter(): string {
  const j = (n: number, by = 0.018) => f(n + rnd(-by, by))
  const bar = rnd(0.47, 0.53)
  return [
    `M${j(0.16)} ${j(bar)}`,
    `C${j(0.4)} ${j(bar + 0.02, 0.01)} ${j(0.66)} ${j(bar + 0.01, 0.01)} ${j(0.86)} ${j(bar - 0.03, 0.01)}`,
    `C${j(0.88)} ${j(0.28)} ${j(0.72)} ${j(0.14)} ${j(0.5)} ${j(0.14)}`,
    `C${j(0.27)} ${j(0.14)} ${j(0.13)} ${j(0.32)} ${j(0.13)} ${j(0.53)}`,
    `C${j(0.13)} ${j(0.75)} ${j(0.3)} ${j(0.88)} ${j(0.52)} ${j(0.88)}`,
    `C${j(0.67)} ${j(0.88)} ${j(0.79)} ${j(0.82)} ${j(0.88)} ${j(0.72)}`,
  ].join(' ')
}

type P = [number, number]

/**
 * An arrow from the letter at `a` into the gap at `b`, as a hand draws it:
 * a lazy arc, an S that swerves on the way, a hook that runs straight and
 * curls in at the end, or a quick flick. Its head is two unequal strokes
 * along the way the shaft arrives.
 */
function arrow(a: P, b: P): string {
  const [ax, ay] = a
  const [bx, by] = b
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  // the perpendicular, for bellies and swerves
  const nx = -dy / len
  const ny = dx / len
  const side = Math.random() < 0.5 ? -1 : 1
  const at = (t: number, off: number): P => [ax + dx * t + nx * off * len, ay + dy * t + ny * off * len]
  const kind = Math.floor(Math.random() * 4)
  let shaft: string
  let last: P
  if (kind === 0) {
    const c = at(0.5, side * rnd(0.2, 0.38))
    shaft = `M${f(ax)} ${f(ay)} Q${f(c[0])} ${f(c[1])} ${f(bx)} ${f(by)}`
    last = c
  } else if (kind === 1) {
    const c1 = at(0.3, side * rnd(0.22, 0.36))
    const c2 = at(0.7, -side * rnd(0.18, 0.3))
    shaft = `M${f(ax)} ${f(ay)} C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(bx)} ${f(by)}`
    last = c2
  } else if (kind === 2) {
    const c1 = at(0.55, side * rnd(0.02, 0.06))
    const c2 = at(0.98, side * rnd(0.22, 0.34))
    shaft = `M${f(ax)} ${f(ay)} C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(bx)} ${f(by)}`
    last = c2
  } else {
    const c1 = at(0.35, side * rnd(0.04, 0.1))
    const c2 = at(0.75, side * rnd(-0.06, 0.06))
    shaft = `M${f(ax)} ${f(ay)} C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(bx)} ${f(by)}`
    last = c2
  }
  // the head: back along the arriving direction, opened to each side by a different amount
  const back = Math.atan2(last[1] - by, last[0] - bx)
  const barb = (spread: number, l: number): P => [bx + Math.cos(back + spread) * l, by + Math.sin(back + spread) * l]
  const h1 = barb(rnd(0.42, 0.62), rnd(0.09, 0.13))
  const h2 = barb(-rnd(0.38, 0.6), rnd(0.07, 0.11))
  const head = `M${f(h1[0])} ${f(h1[1])} Q${f((h1[0] + bx) / 2 + rnd(-0.01, 0.01))} ${f((h1[1] + by) / 2 + rnd(-0.01, 0.01))} ${f(bx)} ${f(by)} L${f(h2[0])} ${f(h2[1])}`
  return `${shaft} ${head}`
}

interface Mark {
  /** the handwritten e: its centre, size and tilt, in em from the baseline */
  x: number
  y: number
  size: number
  tilt: number
  e: string
  arrow: string
  below: boolean
}

/**
 * One or two of the vowels below the word, the rest above. Each e sits near
 * its gap but not on it: nudged sideways, higher or lower, bigger or smaller,
 * tilted its own way, and kept clear of its neighbours, so the arrows come
 * out long and short, steep and slanted, and no two alike.
 */
function deal(gaps: number[]): Mark[] {
  const n = gaps.length
  const nBelow = 1 + Math.floor(Math.random() * 2)
  const below = new Set([...Array(n).keys()].sort(() => Math.random() - 0.5).slice(0, nBelow))
  const xs = gaps.map((g) => g + rnd(-0.16, 0.16))
  // spread each row so its letters never touch
  for (const row of [false, true]) {
    const idx = [...Array(n).keys()].filter((i) => below.has(i) === row).sort((a, b) => xs[a] - xs[b])
    for (let k = 1; k < idx.length; k++) {
      const need = xs[idx[k - 1]] + SPACING - xs[idx[k]]
      if (need > 0) {
        xs[idx[k - 1]] -= need / 2
        xs[idx[k]] += need / 2
      }
    }
  }
  return gaps.map((g, i) => {
    const down = below.has(i)
    const size = rnd(0.3, 0.42)
    const x = xs[i]
    const y = down ? rnd(0.55, 0.82) : -rnd(1.22, 1.62)
    const tip: P = [g + rnd(-0.012, 0.012), down ? TIP_BELOW : TIP_ABOVE]
    // leave the letter from its edge nearest the gap, a little apart from the ink
    const ang = Math.atan2(tip[1] - y, tip[0] - x)
    const r = size * rnd(0.55, 0.7)
    const from: P = [x + Math.cos(ang) * r, y + Math.sin(ang) * r]
    return { x, y, size, tilt: rnd(-24, 24), e: letter(), arrow: arrow(from, tip), below: down }
  })
}

/** each gap's distance from the word's start, in em, as the browser actually set the type */
function measure(mark: HTMLElement | null): { gaps: number[]; base: number } | null {
  if (!mark) return null
  const em = parseFloat(getComputedStyle(mark).fontSize) || 1
  const vs = [...mark.querySelectorAll<HTMLElement>('.rf-logo-v')]
  if (!vs.length) return null
  return { gaps: vs.map((v) => v.offsetLeft / em), base: vs[0].offsetTop / em }
}

/** fallback gaps (Helvetica Bold at this tracking) until the real ones are measured */
const GUESS = [0.334, 0.612, 0.946, 2.003]

export function Logo({ size = 26 }: { size?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const markRef = useRef<HTMLSpanElement>(null)
  const geo = useRef<{ gaps: number[]; base: number }>({ gaps: GUESS, base: 0.85 })
  const [marks, setMarks] = useState(() => deal(GUESS))
  const [base, setBase] = useState(0.85)
  // grease pencil: the stroke's edge roughened a little, as on paper
  const rough = `rf-rough-${useId().replace(/:/g, '')}`

  // a new hand on every hover, dealt as the pointer arrives (the marks are still hidden then)
  useEffect(() => {
    const host = ref.current?.closest('.rf-logo-host') ?? ref.current
    if (!host) return
    const again = () => {
      const m = measure(markRef.current)
      if (m) {
        geo.current = m
        setBase(m.base)
      }
      setMarks(deal(geo.current.gaps))
    }
    host.addEventListener('pointerenter', again)
    return () => host.removeEventListener('pointerenter', again)
  }, [])


  return (
    <span ref={ref} className="rf-logo" style={{ fontSize: size }} aria-label="rfrnc">
      <span ref={markRef} className="rf-logo-mark" aria-hidden="true">
        {LETTERS.map(([ch, vowel], i) => {
          if (!vowel)
            return (
              // the second r is written back to front
              <span key={i} className="rf-logo-c" data-flip={i === 4 ? '' : undefined}>
                {ch}
              </span>
            )

          return <span key={i} className="rf-logo-v" />
        })}
        <span className="rf-logo-dot" />
        {/* the proofreader's marks: one layer over the whole word, in em, from the baseline */}
        <svg className="rf-logo-ink" viewBox="0 0 1 1" style={{ top: `${base}em` }} aria-hidden="true">
          <filter id={rough} x="-50%" y="-50%" width="200%" height="200%">
            <feTurbulence type="fractalNoise" baseFrequency="40" numOctaves="2" seed="3" />
            <feDisplacementMap in="SourceGraphic" scale="0.014" />
          </filter>
          {marks.map((m, i) => (
            <g key={i} filter={`url(#${rough})`} style={{ ['--d' as string]: `${i * 80}ms` }}>
              <g transform={`translate(${f(m.x)} ${f(m.y)}) rotate(${m.tilt.toFixed(1)}) scale(${f(m.size)}) translate(-0.5 -0.5)`}>
                <path className="rf-logo-e" d={m.e} pathLength={1} />
              </g>
              <path className="rf-logo-arrow" d={m.arrow} pathLength={1} />
            </g>
          ))}
        </svg>
      </span>
    </span>
  )
}
