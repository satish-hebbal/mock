import { ArrowUpRight } from 'lucide-react'
import { Logo } from '../rfrnc/Logo'
import { FUNNEL_MARK as M } from '../rfrnc/funnelMark'

/**
 * The way into rfrnc from inside Ribbit.
 *
 * rfrnc is not a seventh tool. It is a library you look things up in, and it
 * is a separate page rather than a mode of the editor, so it does not join the
 * tool row (which is sized for six, see Home) and it is not a button that sets
 * a mode. It is a plain link, set apart under the tools: a banner wide enough
 * to show what is on the other side of it, a fan of real recordings from the
 * library, which says "reference" faster than a tagline can.
 *
 * Hovering it plays the wordmark's own trick (the vowels come back) and lifts
 * the phones, so the banner and the page it opens behave like one thing.
 */

// four brands from the library, as a face pile ahead of the count
const BRANDS: [string, string][] = [
  ['Duolingo', '15b10c3484'],
  ['Spotify', '2a0cb6b42a'],
  ['Airbnb', '6d785501e2'],
  ['Instagram', '5721bbef40'],
]

export function RfrncLink({ size = 'home' }: { size?: 'home' | 'sheet' | 'phone' }) {
  return (
    <a href="/rfrnc" className="rfrnc-link rf-logo-host" data-size={size}>
      <span className="rfrnc-link-copy">
        <Logo size={size === 'home' ? 28 : size === 'sheet' ? 20 : 22} />
        <span className="rfrnc-link-body">
          <span className="rfrnc-link-brands" aria-hidden="true">
            {BRANDS.map(([name, id], i) => (
              <img key={name} src={`/rfrnc/t/i/${id}.webp`} alt="" title={name} loading="lazy" decoding="async" draggable={false} style={{ ['--i' as string]: i }} />
            ))}
          </span>
          <span className="rfrnc-link-text">
            <span className="rfrnc-link-title">
              2,400+ real UI interactions
              <ArrowUpRight className="rfrnc-link-arrow" size={size === 'home' ? 15 : 13} strokeWidth={2} />
            </span>
            {size !== 'sheet' && <span className="rfrnc-link-sub">Screens, sites and motion from real apps, for reference.</span>}
          </span>
        </span>
      </span>
      {/* the wordmark again, huge and all but faded out, its top half showing at the far end */}
      <svg className="rfrnc-link-ghost" viewBox={`0 0 ${M.w} ${M.h}`} aria-hidden="true">
        {M.glyphs.map((d, i) => (
          <path key={i} d={d} />
        ))}
        <circle cx={M.dot.cx} cy={M.dot.cy} r={M.dot.r} />
      </svg>
    </a>
  )
}
