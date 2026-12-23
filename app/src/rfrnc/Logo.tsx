import { useEffect, useId, useRef, useState } from 'react'
import './logo.css'

/**
 * The rfrnc wordmark.
 *
 * "reference" with the vowels taken out, and the joke is allowed to land:
 * hovering the mark brings the four missing e's back the way a proofreader
 * would, each one written above or below the word with a grease-pencil arrow
 * drawn into the exact gap it belongs in. Which ones go below (one or two) is
 * dealt afresh on every hover. The word itself never changes width, so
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
const VOWELS = LETTERS.filter(([, v]) => v).length

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const f = (n: number) => n.toFixed(3)

/**
 * One arrow as a hand would draw it, pointing down into the gap at (0, 0.31).
 * Each comes with its own character: a lazy arc, an S that swerves on the
 * way, a hook that curls in at the end, or a quick flick; and a head of two
 * unequal strokes. No two come out the same.
 */
function arrow(): string {
  const tip = { x: rnd(-0.008, 0.008), y: 0.31 }
  const side = Math.random() < 0.5 ? -1 : 1
  const x0 = rnd(0.02, 0.07) * side
  const y0 = rnd(0, 0.04)
  const kind = Math.floor(Math.random() * 4)
  const shaft =
    kind === 0
      ? // lazy arc, bellied out to one side
        `M${f(x0)} ${f(y0)} Q${f(x0 + rnd(0.07, 0.11) * side)} ${f(rnd(0.14, 0.2))} ${f(tip.x)} ${f(tip.y)}`
      : kind === 1
        ? // an S: out one way, back the other
          `M${f(x0)} ${f(y0)} C${f(x0 + rnd(0.07, 0.1) * side)} ${f(rnd(0.08, 0.12))} ${f(-rnd(0.06, 0.1) * side)} ${f(rnd(0.18, 0.22))} ${f(tip.x)} ${f(tip.y)}`
        : kind === 2
          ? // straight down, curling in at the last moment
            `M${f(x0 * 1.4)} ${f(y0)} C${f(x0 * 1.3)} ${f(rnd(0.12, 0.17))} ${f(x0 * 1.2)} ${f(rnd(0.24, 0.27))} ${f(tip.x)} ${f(tip.y)}`
          : // a quick flick, nearly straight but not quite
            `M${f(x0)} ${f(y0 + 0.03)} C${f(x0 * 0.6 + rnd(-0.02, 0.02))} ${f(rnd(0.12, 0.16))} ${f(rnd(-0.02, 0.02))} ${f(rnd(0.2, 0.25))} ${f(tip.x)} ${f(tip.y)}`
  const left = rnd(0.045, 0.08)
  const right = rnd(0.04, 0.075)
  const head = `M${f(tip.x - left)} ${f(tip.y - rnd(0.055, 0.095))} Q${f(tip.x - left * rnd(0.3, 0.5))} ${f(tip.y - rnd(0.01, 0.03))} ${f(tip.x)} ${f(tip.y + 0.006)} Q${f(tip.x + right * 0.5)} ${f(tip.y - 0.03)} ${f(tip.x + right)} ${f(tip.y - rnd(0.05, 0.095))}`
  return `${shaft} ${head}`
}

/**
 * A handwritten e, in one stroke as a pen makes it: in from the left along
 * the bar, up and back round the bowl, and out at the bottom right. Its
 * proportions wander a little every time it is written.
 */
function letter(): string {
  // small wobbles only: the shape stays an e, the hand changes
  const j = (n: number, by = 0.018) => f(n + rnd(-by, by))
  const bar = rnd(0.47, 0.53)
  return [
    `M${j(0.16)} ${j(bar)}`,
    // the bar, nearly straight, left to right
    `C${j(0.4)} ${j(bar + 0.02, 0.01)} ${j(0.66)} ${j(bar + 0.01, 0.01)} ${j(0.86)} ${j(bar - 0.03, 0.01)}`,
    // up and over the top
    `C${j(0.88)} ${j(0.28)} ${j(0.72)} ${j(0.14)} ${j(0.5)} ${j(0.14)}`,
    // down the left side
    `C${j(0.27)} ${j(0.14)} ${j(0.13)} ${j(0.32)} ${j(0.13)} ${j(0.53)}`,
    // round the bottom and out, rising a little
    `C${j(0.13)} ${j(0.75)} ${j(0.3)} ${j(0.88)} ${j(0.52)} ${j(0.88)}`,
    `C${j(0.67)} ${j(0.88)} ${j(0.79)} ${j(0.82)} ${j(0.88)} ${j(0.72)}`,
  ].join(' ')
}

interface Mark {
  below: boolean
  path: string
  e: string
  tilt: number
  lean: number
}

/** one or two of the vowels below the word, the rest above, each with its own arrow */
function deal(): Mark[] {
  const below = 1 + Math.floor(Math.random() * 2)
  const order = [...Array(VOWELS).keys()].sort(() => Math.random() - 0.5).slice(0, below)
  return [...Array(VOWELS).keys()].map((i) => ({ below: order.includes(i), path: arrow(), e: letter(), tilt: rnd(-12, 12), lean: rnd(-10, 6) }))
}

export function Logo({ size = 26 }: { size?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [marks, setMarks] = useState(deal)
  // grease pencil: the stroke's edge roughened a little, as on paper
  const rough = `rf-rough-${useId().replace(/:/g, '')}`

  // a new hand on every hover, dealt as the pointer arrives (the marks are still hidden then)
  useEffect(() => {
    const host = ref.current?.closest('.rf-logo-host') ?? ref.current
    if (!host) return
    const again = () => setMarks(deal())
    host.addEventListener('pointerenter', again)
    return () => host.removeEventListener('pointerenter', again)
  }, [])

  let v = -1
  return (
    <span ref={ref} className="rf-logo" style={{ fontSize: size }} aria-label="rfrnc">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id={rough} x="-50%" y="-50%" width="200%" height="200%">
          <feTurbulence type="fractalNoise" baseFrequency="40" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="0.014" />
        </filter>
      </svg>
      <span className="rf-logo-mark" aria-hidden="true">
        {LETTERS.map(([ch, vowel], i) => {
          if (!vowel)
            return (
              // the second r is written back to front
              <span key={i} className="rf-logo-c" data-flip={i === 4 ? '' : undefined}>
                {ch}
              </span>
            )
          v++
          return (
            <span
              key={i}
              className="rf-logo-v"
              data-below={marks[v].below ? '' : undefined}
              style={{ ['--d' as string]: `${v * 70}ms`, ['--tilt' as string]: `${marks[v].tilt}deg`, ['--lean' as string]: `${marks[v].lean}deg` }}
            >
              <svg className="rf-logo-e" viewBox="0 0 1 1" data-ch={ch}>
                <g filter={`url(#${rough})`}>
                  <path d={marks[v].e} pathLength={1} />
                </g>
              </svg>
              <svg className="rf-logo-arrow" viewBox="-0.2 0 0.4 0.34">
                <g filter={`url(#${rough})`}>
                  <path d={marks[v].path} pathLength={1} />
                </g>
              </svg>
            </span>
          )
        })}
        <span className="rf-logo-dot" />
      </span>
    </span>
  )
}
