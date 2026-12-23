import './logo.css'

/**
 * The rfrnc wordmark.
 *
 * "reference" with the vowels taken out, and the joke is allowed to land: the
 * vowels are still there, collapsed to nothing between the consonants, and
 * hovering the mark lets them back in so the word spells itself out. Crop marks
 * sit on the corners because that is what the page is, a frame put around
 * other people's work.
 *
 * Each vowel animates its grid track from 0fr to 1fr, which is a real width
 * transition without measuring text.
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

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="rf-logo" style={{ fontSize: size }} aria-label="rfrnc">
      <span className="rf-logo-mark" aria-hidden="true">
        {LETTERS.map(([ch, vowel], i) =>
          vowel ? (
            <span key={i} className="rf-logo-v" style={{ transitionDelay: `${i * 18}ms` }}>
              <span>{ch}</span>
            </span>
          ) : (
            <span key={i} className="rf-logo-c">
              {ch}
            </span>
          ),
        )}
        <span className="rf-logo-dot" />
      </span>
      <i className="rf-crop tl" />
      <i className="rf-crop tr" />
      <i className="rf-crop bl" />
      <i className="rf-crop br" />
    </span>
  )
}
