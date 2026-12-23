import type { Item } from './data'

/**
 * Masonry, computed rather than measured.
 *
 * Every card's height is known before anything loads: the thumbnail's aspect is
 * in the catalog and the caption is a fixed height. So the whole layout is
 * arithmetic, done once per filter or width change, and the grid can render
 * only the cards near the viewport without ever reading the DOM. That is what
 * keeps 2,500 cards at the cost of ~20.
 *
 * Each card goes into the currently shortest column, which is what makes it
 * masonry rather than rows. Within a column, tops only increase, so finding
 * what is on screen is a binary search per column, not a scan.
 */

export interface Layout {
  cols: number
  colW: number
  gap: number
  height: number
  /** per item, parallel to the items array */
  x: Float32Array
  y: Float32Array
  h: Float32Array
  /** item indices per column, top to bottom */
  columns: Int32Array[]
}

export const CAPTION_H = 34

/**
 * Pinterest's way: columns of a roughly fixed width, as many as fit, so the
 * count follows the screen instead of jumping at a few breakpoints. Ours are
 * wider than Pinterest's, with more air between them, since a phone
 * recording is tall and dense and a packed wall of them overwhelms: 2 on a
 * phone, 3 on a tablet, 4 on a laptop (1280 to 1560 wide), 6 at 1920, 8 at
 * 2560, never more than 10.
 */
const COL_MIN = 280
export function columnsFor(width: number) {
  const gap = width < 600 ? 10 : width < 1100 ? 24 : 32
  const cols = Math.max(2, Math.min(10, Math.floor((width + gap) / (COL_MIN + gap))))
  return { cols, gap }
}

export function layout(items: Item[], width: number, aspectOf: (it: Item) => number = (it) => it.a): Layout {
  const { cols, gap } = columnsFor(width)
  const colW = Math.floor((width - gap * (cols - 1)) / cols)
  const x = new Float32Array(items.length)
  const y = new Float32Array(items.length)
  const h = new Float32Array(items.length)
  const heights = new Array<number>(cols).fill(0)
  const cols_: number[][] = Array.from({ length: cols }, () => [])
  for (let i = 0; i < items.length; i++) {
    let c = 0
    for (let j = 1; j < cols; j++) if (heights[j] < heights[c] - 1) c = j
    const imgH = Math.round((colW * aspectOf(items[i])) / 1000)
    x[i] = c * (colW + gap)
    y[i] = heights[c]
    h[i] = imgH + CAPTION_H
    heights[c] += h[i] + gap
    cols_[c].push(i)
  }
  return {
    cols,
    colW,
    gap,
    height: Math.max(0, ...heights) - gap,
    x,
    y,
    h,
    columns: cols_.map((c) => Int32Array.from(c)),
  }
}

/** Indices of the items overlapping [top, bottom], in no particular order. */
export function visible(l: Layout, top: number, bottom: number): number[] {
  const out: number[] = []
  for (const col of l.columns) {
    // first card whose bottom is below `top`
    let lo = 0
    let hi = col.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      const i = col[mid]
      if (l.y[i] + l.h[i] < top) lo = mid + 1
      else hi = mid
    }
    for (let k = lo; k < col.length && l.y[col[k]] <= bottom; k++) out.push(col[k])
  }
  return out
}
