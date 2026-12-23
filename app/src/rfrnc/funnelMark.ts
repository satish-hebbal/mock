/*
 * The rfrnc wordmark in Funnel Display Bold, drawn from the font's own
 * outlines (generated, do not edit by hand). One change from the font: each
 * r's arm is trimmed to exactly the height of the f's crossbar (470 to 600 of
 * 1200, where the font has 463 to 607), so r, f and the mirrored r share one
 * unbroken bar.
 */
export const FUNNEL_MARK = {
  /** in font units: 1200 to the em */
  w: 3018,
  h: 852,
  /** distance from the top of the box to the baseline */
  base: 840,
  /** r, f, mirrored r, n, c: one path each, so their overlaps never cancel out */
  glyphs: [
    "M118 840V404H36V240H204V358H246Q270 295 322.0 267.5Q374 240 439 240H490V370H432Q354 370 317.5 417.5Q281 465 281 537V840Z",
    "M579 840V370H472V240H581V133Q581 65 617.0 32.5Q653 0 718 0H890V130H743V240H878V370H745V840Z",
    "M1232 840V404H1314V240H1146V358H1104Q1080 295 1028.0 267.5Q976 240 911 240H860V370H918Q996 370 1032.5 417.5Q1069 465 1069 537V840Z",
    "M1399 840V404H1317V240H1485V338H1527Q1562 286 1615.0 257.5Q1668 229 1747 229Q1872 229 1940.5 297.5Q2009 366 2009 481V840H1843V512Q1843 446 1807.5 411.5Q1772 377 1704 377Q1636 377 1600.5 411.5Q1565 446 1565 512V840Z",
    "M2357 852Q2263 852 2192.5 813.5Q2122 775 2082.5 705.0Q2043 635 2043 540Q2043 445 2082.0 375.0Q2121 305 2192.0 266.5Q2263 228 2357 228Q2476 228 2553.0 288.0Q2630 348 2650 453H2483Q2470 414 2438.0 393.0Q2406 372 2357 372Q2290 372 2249.5 416.0Q2209 460 2209 540Q2209 620 2250.0 664.0Q2291 708 2357 708Q2463 708 2486 618H2653Q2635 728 2558.0 790.0Q2481 852 2357 852Z"
],
  dot: { cx: 2888, cy: 660, r: 120 },
  /** the four missing e's: each gap's distance from the word's start, in em */
  gaps: [0.4033, 0.7217, 1.1, 2.2617],
}
