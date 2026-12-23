import { useStudio } from '../store'
import { TOOLS, toolGlow, toolTint } from '../lib/tools'
import { ToolAurora } from './ToolAurora'
import { RfrncLink } from './RfrncLink'
import { HOME_SEAM } from '../lib/interlock'

/*
 * The home page: the Ribbit mark and its one line, centred over the tools.
 * (It used to sit on a live WebGL pond, which cost more than it gave: the page
 * was slow to start and slow to scroll, so the pond is gone.)
 *
 * The first two cards interlock, and the rest stand clear.
 *
 * A row of cards evenly spaced is a row of separate offers, and it was being
 * read that way: pick one of five. The first two are the same job at two
 * different fidelities, though, one screen dressed for a video and one dressed
 * for a post, so cutting the seam between them into a step makes them a pair
 * you choose within, while the others stay rectangles because they are
 * genuinely somewhere else. The shapes are in interlock.ts.
 */
export function Home() {
  const setMode = useStudio((s) => s.setMode)

  return (
    <div className="home-pond relative h-full overflow-hidden rounded-xl">
      <div className="relative h-full overflow-y-auto">
        {/* the bottom padding matches the sides, so the hint is inset from the edge
            by the same amount the content is rather than floating above a band of
            nothing */}
        {/* the column widens with the row: six cards across 6xl are 172pt each,
            which is narrow enough that every tagline runs to five lines */}
        <div className="mx-auto flex min-h-full max-w-6xl flex-col px-8 pt-16 pb-8 xl:max-w-7xl">
          {/* tools */}
          {/*
            One row once there is width for it. Below that the cards pair off two
            by two rather than stacking into a column, which keeps the interlocked
            first two side by side at every size they are drawn as a pair.

            Six tools no longer fit across the editor's own minimum width: at
            1024 a sixth column leaves each card 160pt, and a card whose tagline
            runs to five lines is a paragraph with a glyph on it. So the row
            halves into two rows of three between 1024 and 1280 and goes back to
            one above it. Three keeps the pair intact, which two rows of *two*
            would not: the interlocked cards are the first two, and they have to
            stay neighbours at every size.
          */}
          <div className="my-auto">
            {/* the brand, centred over the row */}
            <div className="mb-10 flex flex-col items-center text-center">
              <img src="/frog-logo.svg" alt="" width="64" height="58" className="mb-4" />
              <h1 className="t-headline text-(--tx)">Ribbit</h1>
              <p className="mt-1 t-body text-(--tx2)">Free mockups, visual tools and 2,400+ real UI references. No sign-up.</p>
            </div>
            <div
              className="tool-row grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
              style={HOME_SEAM.row}
            >
              {TOOLS.map((t, i) => {
                const seam = HOME_SEAM.parts[i]
                return (
                  <button
                    key={t.name}
                    disabled={t.soon}
                    onClick={() => !t.soon && setMode(t.id)}
                    style={{ ...seam?.style, ...toolTint(t), ...toolGlow(t.soon ? 0.25 : 0.62) }}
                    className={`tool-card group flex flex-col items-start gap-2.5 p-4 text-left ${
                      seam?.className ?? ''
                    } ${t.soon ? 'cursor-default opacity-60' : ''}`}
                  >
                    {/* the card's surface: the ground, the tool's four curtains of
                        light, and a scrim over the top of them. The 1px of card
                        background it leaves uncovered reads as a hairline */}
                    <span className="tool-card-fill">
                      <ToolAurora tool={t} />
                    </span>
                    <t.icon className="tool-card-icon" size={22} strokeWidth={1.75} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="t-body font-semibold text-(--tx)">{t.name}</span>
                        {t.soon && (
                          <span className="rounded-xs bg-(--panel3) px-1.5 py-0.5 t-caption text-(--tx3) uppercase">
                            Soon
                          </span>
                        )}
                        {t.beta && <span className="tool-card-chip">Beta</span>}
                      </div>
                      {/* snug rather than relaxed: at three lines the extra leading
                          was most of what made the card tall. The ink is the card's
                          own rather than secondary ink, because the last line of it
                          sits over the glow */}
                      <p className="mt-1 truncate t-body-sm leading-snug text-(--tool-copy)">{t.tagline}</p>
                    </div>
                  </button>
                )
              })}
            </div>
            {/* the reference library, under the tools rather than among them */}
            <div className="mt-3">
              <RfrncLink />
          </div>
          </div>

          {/* the version, quietly at the foot */}
          <div className="mt-10 flex justify-center">
            <span className="t-caption tabular-nums text-(--tx3)">v{__APP_VERSION__}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
