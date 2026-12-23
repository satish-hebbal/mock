import { ArrowUpRight } from 'lucide-react'
import { Logo } from '../rfrnc/Logo'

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

// five recordings that read at thumbnail size, chosen by hand from the catalog
const FAN = ['shots-0838', 'shots-0888', 'shots-0793', 'shots-2202', 'shots-1495']
// the thumbnails' version (tv in public/rfrnc/catalog.json): Ribbit's pages don't
// load the catalog, and the thumbnails are cached for a week
const TV = 4

export function RfrncLink({ size = 'home' }: { size?: 'home' | 'sheet' | 'phone' }) {
  const fan = size === 'phone' ? FAN.slice(1, 4) : FAN
  return (
    <a href="/rfrnc" className="rfrnc-link rf-logo-host" data-size={size}>
      <span className="rfrnc-link-copy">
        <Logo size={size === 'home' ? 28 : size === 'sheet' ? 20 : 22} />
        <span className="rfrnc-link-text">
          <span className="rfrnc-link-title">
            2,400+ real UI interactions
            <ArrowUpRight className="rfrnc-link-arrow" size={size === 'home' ? 15 : 13} strokeWidth={2} />
          </span>
          {size !== 'sheet' && <span className="rfrnc-link-sub">Screens, sites and motion from real apps, for reference.</span>}
        </span>
      </span>
      <span className="rfrnc-link-fan" aria-hidden="true">
        {fan.map((k, i) => (
          <img key={k} src={`/rfrnc/t/${k}.webp?v=${TV}`} alt="" loading="lazy" decoding="async" draggable={false} style={{ ['--i' as string]: i - (fan.length - 1) / 2 }} />
        ))}
      </span>
    </a>
  )
}
