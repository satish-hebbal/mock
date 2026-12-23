import Lenis from 'lenis'

/**
 * Scrolling, in two parts.
 *
 * Lenis turns a mouse wheel's jumps into one short glide. The window is still
 * the scroller, so everything that reads window.scrollY keeps working. Touch is
 * left to the browser, and Lenis turns its own smoothing off for people who
 * ask for reduced motion.
 *
 * And while the page moves, cards don't react to the pointer passing over
 * them. Without that, one flick of the wheel starts and drops a video on every
 * card it crosses, which costs more than the scrolling does.
 */

const QUIET = 150 // ms without a scroll event before the page counts as still

let lenis: Lenis | null = null
let moving = false
let timer = 0
const subs = new Set<(moving: boolean) => void>()

function set(next: boolean) {
  if (moving === next) return
  moving = next
  document.documentElement.toggleAttribute('data-rf-moving', next)
  subs.forEach((f) => f(next))
}

function onScroll() {
  set(true)
  clearTimeout(timer)
  timer = window.setTimeout(() => set(false), QUIET)
}

export function startScroll() {
  window.addEventListener('scroll', onScroll, { passive: true })
  if (window.matchMedia('(pointer: fine)').matches) lenis = new Lenis({ autoRaf: true, lerp: 0.14 })
  return () => {
    window.removeEventListener('scroll', onScroll)
    clearTimeout(timer)
    set(false)
    lenis?.destroy()
    lenis = null
  }
}

export const isMoving = () => moving

/** Called with true when the page starts to move and false once it has settled. */
export function onMoving(f: (moving: boolean) => void) {
  subs.add(f)
  return () => void subs.delete(f)
}

/** Hold the page still while something is open over it. */
export function holdScroll(hold: boolean) {
  if (hold) lenis?.stop()
  else lenis?.start()
}

export function toTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true })
  else window.scrollTo({ top: 0 })
}
