import type { Catalog, Item, Section } from './data'

/**
 * Open UI tags every recording with a flat list of words (Fade, Button,
 * Onboarding, Swipe...). For browsing they are sorted here into the kinds of
 * thing a designer looks for, the way Mobbin splits its library: what app it
 * is (category), what screen or journey it shows, which element moves, how it
 * is touched and how it animates. Motion (brand identities) gets its own set.
 *
 * A tag in no group is still searchable; it just has no menu of its own.
 */

export type GroupId = 'categories' | 'screens' | 'elements' | 'flows' | 'gestures' | 'animations' | 'styles' | 'type' | 'colours' | 'mood' | 'industries'

export interface Group {
  id: GroupId
  label: string
  /** shown as picture tiles (screens, journeys) rather than words */
  tiles?: boolean
  /** the tags it gathers; categories come from the apps instead */
  tags?: string[]
}

const SCREEN_GROUPS: Group[] = [
  { id: 'categories', label: 'Categories' },
  {
    id: 'screens',
    label: 'Screens',
    tiles: true,
    tags: ['Splash', 'Loading', 'Success State', 'Empty State', 'Error State', 'Search', 'Chat', 'Calendar', 'Map', 'Stats', 'Gallery', 'Player', 'Story', 'Showcase', 'Weather', 'Workout', 'Notification', 'Streak', 'Goal', 'Reward', 'Timer', 'Assistant'],
  },
  {
    id: 'elements',
    label: 'UI Elements',
    tags: ['Button', 'Card', 'Text', 'Icon', 'Bottom Sheet', 'Progress', 'Badge', 'Picker', 'Carousel', 'Input', 'Slider', 'Ticker', 'Counter', 'Tabs', 'Tooltip', 'Modal', 'Menu', 'Toast', 'Segmented Control', 'Navigation Bar', 'Avatar', 'Widget', 'Card Stack', 'Checkmark', 'Graph', 'Quick Actions', 'Mascot', 'Confetti'],
  },
  { id: 'flows', label: 'Flows', tiles: true, tags: ['Onboarding', 'Get Started', 'Intro', 'Setup', 'Permissions', 'Pricing', 'Invite', 'Recap', 'Delete', 'Theme', 'Show/Hide'] },
  { id: 'gestures', label: 'Gestures', tags: ['Tap', 'Drag', 'Swipe', 'Scroll', 'Scrub', 'Long Press', 'Hold', 'Pull', 'Pinch', 'Pan', 'Flick', 'Gyroscope'] },
  {
    id: 'animations',
    label: 'Animations',
    tags: ['Fade', 'Slide', 'Spring Physics', 'Grow', 'Reveal', 'Sequence', 'Morph', 'Shrink', 'Stagger', 'Bounce', 'Pulse', 'Spin', 'Particles', 'Glow', 'Zoom', 'Blur', 'Wiggle', 'Shimmer', 'Parallax', 'Flip', 'Orbit', 'Shared Element', 'Liquid', 'Liquid Glass', 'Draw', 'Typing', 'Idle Animation', '3D', 'Skeuomorphic', 'Easter Egg', 'Sound', 'Gamification'],
  },
]

const MOTION_GROUPS: Group[] = [
  {
    id: 'styles',
    label: 'Work',
    tiles: true,
    tags: ['Identity', 'Logo', 'Wordmark', 'Brand Identity', 'Icons', 'Packaging', 'Website', 'App', 'Poster', 'Billboard', 'Advertising', 'Print', 'Pattern', 'Shapes', 'Linework', 'Illustration', '3D', 'Motion', 'Sign', 'Apparel'],
  },
  { id: 'type', label: 'Type', tags: ['Sans Serif', 'Serif', 'Custom Typeface', 'Monospace', 'Script', 'Condensed', 'Extended', 'Italic', 'Handdrawn', 'Rounded'] },
  { id: 'colours', label: 'Colours', tags: ['Black', 'White', 'Green', 'Blue', 'Orange', 'Purple', 'Yellow', 'Pink', 'Red', 'Cream', 'Brown', 'Grey', 'Off White', 'Gold', 'Silver', 'Colourful', 'Gradient'] },
  { id: 'mood', label: 'Mood', tags: ['Bold', 'Geometric', 'Minimalist', 'Playful', 'Editorial', 'Elegant', 'Digital', 'Vintage', 'Maximalist', 'Edgy', 'Modular', 'Technology'] },
  {
    id: 'industries',
    label: 'Industries',
    tags: ['Food', 'Finance', 'Fashion', 'Health', 'Travel', 'Retail', 'Sport', 'Productivity', 'Consumer Brands', 'Art & Design', 'Social Media', 'Transport', 'Hotel', 'Weather', 'Education', 'Music'],
  },
]

/** The menus a section browses by. Sites carry no tags, so they have none. */
export function groupsFor(section: Section | 'all'): Group[] {
  if (section === 'motion') return MOTION_GROUPS
  if (section === 'appsites') return []
  return SCREEN_GROUPS
}

export interface Option {
  value: string
  count: number
}

/** Counts for one section's recordings: every tag, category and app in it. */
export interface Scope {
  items: Item[]
  tags: Map<string, number>
  cats: Map<string, number>
  apps: Map<string, number>
}

export function scopeOf(cat: Catalog, section: Section | 'all', watch = false): Scope {
  const items = cat.items.filter((x) => !!x.w === watch && (section === 'all' || x.k === section))
  const tags = new Map<string, number>()
  const cats = new Map<string, number>()
  const apps = new Map<string, number>()
  for (const x of items) {
    for (const t of x.tags) tags.set(t, (tags.get(t) ?? 0) + 1)
    if (x.c) cats.set(x.c, (cats.get(x.c) ?? 0) + 1)
    apps.set(x.n, (apps.get(x.n) ?? 0) + 1)
  }
  return { items, tags, cats, apps }
}

const byCount = (m: Map<string, number>, only?: string[]): Option[] =>
  (only ? only.map((v) => ({ value: v, count: m.get(v) ?? 0 })) : [...m].map(([value, count]) => ({ value, count }))).filter((o) => o.count > 0).sort((a, b) => b.count - a.count)

/** A group's choices in this scope, most used first, empty ones dropped. */
export const optionsOf = (s: Scope, g: Group): Option[] => (g.id === 'categories' ? byCount(s.cats) : byCount(s.tags, g.tags))

/** The group a tag is sorted into, if any. */
export function groupOfTag(section: Section | 'all', tag: string): Group | undefined {
  return groupsFor(section).find((g) => g.tags?.includes(tag)) ?? [...SCREEN_GROUPS, ...MOTION_GROUPS].find((g) => g.tags?.includes(tag))
}

/**
 * A couple of recordings to picture a tag with: whole phones first (a close-up
 * reads poorly at tile size), then anything.
 */
export function samplesOf(s: Scope, tag: string, n = 2): Item[] {
  const out: Item[] = []
  for (const x of s.items) if (x.tags.includes(tag) && (x.k !== 'shots' || (x.f && !x.fc))) if (out.push(x) >= n) return out
  for (const x of s.items) if (x.tags.includes(tag) && !out.includes(x)) if (out.push(x) >= n) return out
  return out
}

/** Apps by size in this scope, the catalog's featured ones first. */
export function topApps(cat: Catalog, s: Scope, n: number): string[] {
  const featured = cat.featured.filter((a) => s.apps.has(a) && cat.apps[a]?.i)
  const rest = byCount(s.apps)
    .map((o) => o.value)
    .filter((a) => !featured.includes(a) && cat.apps[a]?.i)
  return [...featured, ...rest].slice(0, n)
}
