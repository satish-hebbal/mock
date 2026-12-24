/**
 * The tools, cut into the top edge of the canvas.
 *
 * This has now been three things. A floating bar across the top plus a docked
 * 316px properties panel, which spent most of the window on chrome. Then a slim
 * rail down the right, which was better but still a slab of furniture laid over
 * the picture and left the settings popover with nowhere to open. Now it sits
 * in a notch cut out of the canvas, the way Studio's transform tools do.
 *
 * That is not a stylistic echo, it is the same argument: the tools act on the
 * thing you are looking at, so they belong over it, and cutting them *into* the
 * panel means they cost the drawing no pixels at all. The canvas is genuinely
 * that shape, so nothing is covered. The notch is sized around this exact row
 * by `notchFor`, so the pocket fits the buttons rather than the buttons being
 * nudged to fit a pocket.
 *
 * The digits stay printed in the corners. A drawing tool lives or dies on
 * whether you can change tools without looking.
 */

import { SegmentThumb } from '../components/controls'
import { useTouchUI } from '../lib/touch'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Download,
  EllipsisVertical,
  Frame,
  Hand,
  Link2,
  Lock,
  LockOpen,
  Magnet,
  Minus,
  Plus,
  Redo2,
  Ruler,
  Shapes,
  Unlink2,
  WandSparkles,
  Eraser as EraserIcon,
  Trash2,
  Undo2,
} from 'lucide-react'
import { FRAME_BUTTON, FRAME_INSET, NOTCH_BUTTON, NOTCH_GAP, NOTCH_PAD } from '../lib/notch'
import { pickMediaFile } from '../store'
import { DRAW_NOTCH, SHAPE_TOOLS } from './shapeTools'
import { useDraw } from './store'
import { BOARD_SWATCHES, PAPER_SWATCHES, SHEET_NAMES, type GridStyle } from './types'

function Btn({
  label,
  digit,
  active,
  onClick,
  children,
}: {
  label: string
  digit?: string
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      style={{ width: NOTCH_BUTTON, height: NOTCH_BUTTON }}
      className={`relative z-10 flex shrink-0 items-center justify-center rounded-md transition-colors ${
        active ? 'bg-(--sel) text-(--tx)' : 'text-(--tx2) hover:bg-(--panel3) hover:text-(--tx)'
      }`}
    >
      {children}
      {digit && (
        <span
          aria-hidden
          className={`absolute right-0.5 bottom-0 text-[9px] leading-none ${
            active ? 'text-(--tx)' : 'text-(--tx3)'
          }`}
        >
          {digit}
        </span>
      )}
    </button>
  )
}

const Rule = () => (
  <span
    aria-hidden
    className="shrink-0 self-center bg-(--line)"
    style={{ width: 1, height: NOTCH_BUTTON - 12 }}
  />
)

/**
 * A row of sheet swatches. Both families are picked exactly the same way.
 *
 * Wraps rather than scrolls, because the families have grown past what fits on
 * one line and a swatch you have to scroll to find is a swatch nobody uses.
 */
function Sheets({ swatches, current }: { swatches: string[]; current: string }) {
  const touch = useTouchUI()
  return (
    <div className={`flex flex-wrap items-center ${touch ? 'gap-2.5' : 'gap-1.5'}`}>
      {swatches.map((c) => (
        <button
          key={c}
          onClick={() => useDraw.getState().setBackground(c)}
          title={SHEET_NAMES[c] ?? c}
          aria-label={SHEET_NAMES[c] ?? c}
          className={`${touch ? 'h-9 w-9 rounded-md' : 'h-6 w-6 rounded-sm'} shrink-0 border transition-transform hover:scale-110 ${
            current.toLowerCase() === c.toLowerCase() ? 'is-picked' : 'border-(--line)'
          }`}
          style={{ background: c }}
        />
      ))}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  const touch = useTouchUI()
  return (
    <div className={touch ? 'mb-4' : 'mb-2.5'}>
      <p className={`t-caption text-(--tx3) ${touch ? 'mb-2' : 'mb-1.5'}`}>{label}</p>
      {children}
    </div>
  )
}

/*
 * Little pictures of what each choice does, drawn in currentColor so they take
 * the row's own selected / hover tones. A 20px sheet with the effect on it says
 * "dots" or "checker" faster than the word does.
 */
const Sheet = ({ children, dashed }: { children?: ReactNode; dashed?: boolean }) => (
  <svg width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden>
    <rect
      x="0.75"
      y="0.75"
      width="18.5"
      height="14.5"
      rx="2.5"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeDasharray={dashed ? '2 2' : undefined}
      opacity={dashed ? 0.9 : 0.75}
    />
    {children}
  </svg>
)
const PV = {
  solid: (
    <Sheet>
      <rect x="2.5" y="2.5" width="15" height="11" rx="1.25" fill="currentColor" opacity="0.55" />
    </Sheet>
  ),
  none: <Sheet dashed />,
  checker: (
    <Sheet>
      {[0, 1, 2, 3, 4].flatMap((c) =>
        [0, 1, 2].map((r) =>
          (c + r) % 2 === 0 ? (
            <rect key={`${c}${r}`} x={2.5 + c * 3} y={2.5 + r * 3.67} width="3" height="3.67" fill="currentColor" opacity="0.55" />
          ) : null,
        ),
      )}
    </Sheet>
  ),
  gridOff: <Sheet />,
  lines: (
    <Sheet>
      <path d="M7 1.5v13M13 1.5v13M1.5 5.5h17M1.5 10.5h17" stroke="currentColor" strokeWidth="1" opacity="0.6" />
    </Sheet>
  ),
  dots: (
    <Sheet>
      {[5, 10, 15].flatMap((x) =>
        [5, 11].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.1" fill="currentColor" />),
      )}
    </Sheet>
  ),
  bottom: (
    <Sheet>
      <rect x="5" y="10.5" width="10" height="2.5" rx="1.25" fill="currentColor" />
    </Sheet>
  ),
  left: (
    <Sheet>
      <rect x="3" y="3.5" width="2.5" height="9" rx="1.25" fill="currentColor" />
    </Sheet>
  ),
}
/* the tray's depth, shown as a pill casting more and more shadow */
const DepthPV = ({ level }: { level: number }) => (
  <svg width="22" height="16" viewBox="0 0 22 16" fill="none" aria-hidden>
    {level > 0 && (
      <rect
        x={4 - level * 0.4}
        y={6 + level * 1.1}
        width={14 + level * 0.8}
        height="6"
        rx="3"
        fill="currentColor"
        opacity={0.14 + level * 0.14}
        style={{ filter: `blur(${0.6 + level * 0.5}px)` }}
      />
    )}
    <rect x="3.5" y="4.5" width="15" height="6" rx="3" stroke="currentColor" strokeWidth="1.25" fill="var(--raised)" />
  </svg>
)

function Seg<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  /** an `icon` shows instead of the label, which becomes its tooltip */
  options: { id: T; label: string; icon?: ReactNode }[]
  onChange: (v: T) => void
}) {
  const touch = useTouchUI()
  const iconic = options.some((o) => o.icon)
  const [hover, setHover] = useState<number | null>(null)
  const n = options.length
  const picked = options.findIndex((o) => o.id === value)
  const ghost = hover !== null && hover !== picked
  /*
   * The app's own sliding pill for the choice, plus a fainter one that glides
   * after the pointer: same size, same step maths, same easing, so the hover
   * reads as part of the control rather than a second effect laid over it.
   */
  return (
    <div
      className="relative grid gap-0.5 rounded-sm bg-(--field) p-0.5"
      style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
      onPointerLeave={() => setHover(null)}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-xs bg-(--panel3) transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none"
        style={{
          width: `calc((100% - ${4 + 2 * (n - 1)}px) / ${n})`,
          transform: `translateX(calc(${hover ?? Math.max(picked, 0)} * (100% + 2px)))`,
          opacity: ghost ? 1 : 0,
        }}
      />
      <SegmentThumb count={n} index={picked} />
      {options.map((o, i) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          onPointerEnter={() => setHover(i)}
          aria-pressed={value === o.id}
          aria-label={o.label}
          title={o.label}
          className={`relative z-10 flex items-center justify-center ${
            touch ? 'h-10 t-body-sm' : iconic ? 'h-8' : 'h-6 t-caption'
          } truncate rounded-xs px-1 transition-colors ${
            value === o.id ? 'text-(--tx)' : 'text-(--tx3) hover:text-(--tx)'
          }`}
        >
          {o.icon ?? o.label}
        </button>
      ))}
    </div>
  )
}

/*
 * A whole setup in one click. "Night desk" is the dark board the canvas was
 * tuned on: near-black sheet, no grid, area eraser, tray on the bottom edge.
 */
type Preset = {
  id: string
  label: string
  background: string
  grid: GridStyle
  eraserMode: 'area' | 'object'
  placement: 'bottom' | 'left'
  depth: 'flat' | 'soft' | 'regular' | 'strong'
  inkMode: 'auto' | 'shared' | 'per-tool'
  gauge: boolean
}
const PRESETS: Preset[] = [
  {
    id: 'night',
    label: 'Night desk',
    background: '#141414',
    grid: 'off',
    eraserMode: 'area',
    placement: 'bottom',
    depth: 'regular',
    inkMode: 'auto',
    gauge: false,
  },
  {
    id: 'paper',
    label: 'Day paper',
    background: '#ffffff',
    grid: 'off',
    eraserMode: 'area',
    placement: 'bottom',
    depth: 'regular',
    inkMode: 'auto',
    gauge: false,
  },
]

function Presets() {
  const touch = useTouchUI()
  const background = useDraw((s) => s.doc.background)
  const grid = useDraw((s) => s.doc.grid)
  const eraserMode = useDraw((s) => s.eraserMode)
  const tray = useDraw((s) => s.tray)
  const inkMode = useDraw((s) => s.inkMode)
  const gauge = useDraw((s) => s.trayGauge)
  const apply = (p: Preset) => {
    const st = useDraw.getState()
    st.setBackground(p.background)
    st.setGrid(p.grid)
    st.setEraserMode(p.eraserMode)
    st.setTray({ placement: touch ? tray.placement : p.placement, depth: p.depth, offset: null })
    st.setInkMode(p.inkMode)
    st.setTrayGauge(p.gauge)
  }
  const isOn = (p: Preset) =>
    background.toLowerCase() === p.background &&
    grid === p.grid &&
    eraserMode === p.eraserMode &&
    (touch || tray.placement === p.placement) &&
    tray.depth === p.depth &&
    inkMode === p.inkMode &&
    gauge === p.gauge
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {PRESETS.map((p) => {
        const on = isOn(p)
        return (
          <button
            key={p.id}
            onClick={() => apply(p)}
            aria-pressed={on}
            className={`sg-option t-caption ${on ? 'is-picked text-(--tx)' : 'text-(--tx2) hover:text-(--tx)'}`}
          >
            <span className="sg-option-art">
              <span
                aria-hidden
                className="h-5 w-8 rounded-xs border border-(--line)"
                style={{ background: p.background }}
              />
            </span>
            <span className="truncate">{p.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * The paper, the grid, the eraser and how the tray carries itself.
 *
 * The desktop shows it in the menu cut into the canvas; the phone shows the
 * same controls in a sheet from More. One component, so the two can never
 * offer different settings.
 */
export function CanvasSettings({ onClear }: { onClear?: () => void }) {
  const grid = useDraw((s) => s.doc.grid)
  const background = useDraw((s) => s.doc.background)
  const tray = useDraw((s) => s.tray)
  const gauge = useDraw((s) => s.trayGauge)
  const inkMode = useDraw((s) => s.inkMode)
  const eraserMode = useDraw((s) => s.eraserMode)
  const touch = useTouchUI()
  const st = useDraw.getState

  const solid = background !== 'transparent' && background !== 'checker'
  const surface = solid ? 'solid' : background === 'transparent' ? 'transparent' : 'checker'

  return (
    <>
      <Row label="Preset">
        <Presets />
      </Row>

      <Row label="Paper">
        <Sheets swatches={PAPER_SWATCHES} current={background} />
      </Row>

      {/*
       * The dark end, as its own row rather than five more chips on the end
       * of the light one. They behave differently enough to be worth
       * naming: the ink turns to chalk, the grid inverts, and a drawing
       * made on one looks like a different kind of drawing.
       */}
      <Row label="Board">
        <div className="flex items-center gap-1.5">
          <Sheets swatches={BOARD_SWATCHES} current={background} />
          <label
            className={`relative shrink-0 cursor-pointer overflow-hidden border border-(--line) ${touch ? 'h-9 w-9 rounded-md' : 'h-6 w-6 rounded-sm'}`}
            title="Custom sheet colour"
            style={{ background: solid ? background : 'var(--field)' }}
          >
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(background) ? background : '#ffffff'}
              onChange={(e) => st().setBackground(e.target.value)}
              aria-label="Custom sheet colour"
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </Row>

      <Row label="Surface">
        <Seg
          value={surface}
          /* back to the sheet you were on, not to white */
          onChange={(v) => st().setBackground(v === 'solid' ? st().lastSheet : v)}
          options={[
            { id: 'solid', label: 'Solid sheet', icon: PV.solid },
            { id: 'transparent', label: 'No sheet (transparent)', icon: PV.none },
            { id: 'checker', label: 'Checkerboard', icon: PV.checker },
          ]}
        />
      </Row>

      {/* ruled, dotted, or nothing: the three anyone actually wants */}
      <Row label="Grid">
        <Seg
          value={grid}
          onChange={(v: GridStyle) => st().setGrid(v)}
          options={[
            { id: 'off' as const, label: 'No grid', icon: PV.gridOff },
            { id: 'lines' as const, label: 'Ruled lines', icon: PV.lines },
            { id: 'dots' as const, label: 'Dot grid', icon: PV.dots },
          ]}
        />
      </Row>

      <div className="mb-2.5 h-px bg-(--line)" />

      <Row label="Eraser">
        <Seg
          value={eraserMode}
          onChange={(v) => st().setEraserMode(v)}
          options={[
            { id: 'area' as const, label: 'Erase an area (rubs out pixels)', icon: <EraserIcon size={16} strokeWidth={1.75} /> },
            { id: 'object' as const, label: 'Erase whole objects', icon: <Shapes size={16} strokeWidth={1.75} /> },
          ]}
        />
      </Row>

      {/* a phone's tray always stands on the left edge, so there is no choice to offer */}
      {!touch && (
        <Row label="Tray">
          <Seg
            value={tray.placement}
            onChange={(v) => st().setTray({ placement: v, offset: null })}
            options={[
              { id: 'bottom' as const, label: 'Tray on the bottom edge', icon: PV.bottom },
              { id: 'left' as const, label: 'Tray on the left edge', icon: PV.left },
            ]}
          />
        </Row>
      )}

      <Row label="Depth">
        <Seg
          value={tray.depth}
          onChange={(v) => st().setTray({ depth: v })}
          options={[
            { id: 'flat' as const, label: 'Flat', icon: <DepthPV level={0} /> },
            { id: 'soft' as const, label: 'Soft shadow', icon: <DepthPV level={1} /> },
            { id: 'regular' as const, label: 'Regular shadow', icon: <DepthPV level={2} /> },
            { id: 'strong' as const, label: 'Strong shadow', icon: <DepthPV level={4} /> },
          ]}
        />
      </Row>

      {/*
       * "auto keeps the highlighter on its own and shares the rest", which
       * is the only one of the three anybody wants by default.
       */}
      <Row label="Ink follows">
        <Seg
          value={inkMode}
          onChange={(v) => st().setInkMode(v)}
          options={[
            { id: 'auto' as const, label: 'Auto: pens share a colour, the highlighter keeps its own', icon: <WandSparkles size={16} strokeWidth={1.75} /> },
            { id: 'shared' as const, label: 'All tools share one colour', icon: <Link2 size={16} strokeWidth={1.75} /> },
            { id: 'per-tool' as const, label: 'Each tool keeps its own colour', icon: <Unlink2 size={16} strokeWidth={1.75} /> },
          ]}
        />
      </Row>

      <div className="mb-2.5 flex gap-1">
        <button
          onClick={() => st().setTrayGauge(!gauge)}
          aria-pressed={gauge}
          title="Print the current size on each barrel"
          className={`flex ${touch ? 'h-10' : 'h-7'} flex-1 items-center justify-center gap-1.5 rounded-sm t-caption transition-colors ${
            gauge ? 'bg-(--sel) text-(--tx)' : 'bg-(--field) text-(--tx2) hover:bg-(--field-h) hover:text-(--tx)'
          }`}
        >
          <Ruler size={14} strokeWidth={1.75} />
          Gauge
        </button>
        <button
          onClick={() => st().setTray({ offset: null })}
          title="Put the tray back on its edge"
          className={`flex ${touch ? 'h-10' : 'h-7'} flex-1 items-center justify-center gap-1.5 rounded-sm bg-(--field) t-caption text-(--tx2) transition-colors hover:bg-(--field-h) hover:text-(--tx)`}
        >
          <Magnet size={14} strokeWidth={1.75} />
          Re-seat
        </button>
      </div>

      <div className="mb-2.5 h-px bg-(--line)" />

      <button
        onClick={() => {
          onClear?.()
          st().clear()
        }}
        className={`flex ${touch ? 'h-11' : 'h-7'} w-full items-center gap-2 rounded-sm px-2 t-caption text-(--tx2) transition-colors hover:bg-(--panel3) hover:text-(--danger)`}
      >
        <Trash2 size={13} />
        Reset the canvas
      </button>
    </>
  )
}

/**
 * Everything you touch once a session: the paper, the grid, and how the tray
 * carries itself.
 *
 * It opens *downward into the canvas*, which is the other reason the tools came
 * off the right edge: anchored to a rail button two thirds of the way down the
 * side, this panel ran off the bottom of the window and got clipped.
 */
function MoreMenu({ depth }: { depth: number }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const t = setTimeout(() => window.addEventListener('pointerdown', away), 0)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', away)
    }
  }, [open])

  return (
    <div ref={ref} className="relative shrink-0">
      <Btn label="Canvas & tray settings" active={open} onClick={() => setOpen((v) => !v)}>
        <EllipsisVertical size={16} strokeWidth={1.75} />
      </Btn>

      {open && (
        <div
          className="absolute z-50 w-60 rounded-lg border border-(--line) bg-(--raised) p-3 shadow-xl"
          style={{ top: depth - NOTCH_PAD + 8, right: -NOTCH_PAD }}
        >
          <CanvasSettings onClear={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

/** The row itself, laid out identically whether it is in the hole or floating. */
function ToolRow({ depth }: { depth: number }) {
  const tool = useDraw((s) => s.tool)
  const locked = useDraw((s) => s.toolLocked)
  const st = useDraw.getState

  return (
    <>
      <Btn
        label={locked ? 'Keep the tool in hand — on' : 'Keep the tool in hand — off'}
        active={locked}
        onClick={() => st().setToolLocked(!locked)}
      >
        {locked ? <Lock size={15} strokeWidth={1.75} /> : <LockOpen size={15} strokeWidth={1.75} />}
      </Btn>
      <Btn label="Pan — H, or hold Space" active={tool === 'hand'} onClick={() => st().setTool('hand')}>
        <Hand size={16} strokeWidth={1.75} />
      </Btn>

      <Rule />

      {SHAPE_TOOLS.map((def) => (
        <Btn
          key={def.id}
          label={
            def.digit && def.letter
              ? `${def.label} — ${def.digit} or ${def.letter.toUpperCase()}`
              : def.digit
                ? `${def.label} — ${def.digit}`
                : def.letter
                  ? `${def.label} — ${def.letter.toUpperCase()}`
                  : def.label
          }
          digit={def.digit}
          active={tool === def.id}
          onClick={() => {
            // the image tool has nothing to drag out; it opens the picker
            if (def.id === 'image') pickMediaFile((f) => void st().importImage(f))
            else st().setTool(def.id)
          }}
        >
          <def.icon size={16} strokeWidth={1.75} />
        </Btn>
      ))}

      <Rule />

      <Btn label="Export — Ctrl+Shift+E" onClick={() => st().setDialog('export')}>
        <Download size={15} strokeWidth={1.9} />
      </Btn>
      <MoreMenu depth={depth} />
    </>
  )
}

/** Mounted into the notch by NotchedCanvas, or floated if the panel is narrow. */
export function DrawNotchBar({
  notched,
  centerX,
  depth,
}: {
  notched: boolean
  centerX: number
  depth: number
}) {
  if (!notched) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
        <div
          style={{ padding: NOTCH_PAD - 1 }}
          className="pointer-events-auto rounded-lg border border-(--line) bg-(--raised)/85 backdrop-blur-md"
        >
          <div className="relative flex" style={{ gap: NOTCH_GAP }}>
            <ToolRow depth={depth} />
          </div>
        </div>
      </div>
    )
  }

  /*
   * Placed from the same whole-pixel centre the path is cut at, rather than
   * centring with a half-width translate: on an odd-width panel those land on
   * different halves of a pixel and the icons drift out of their own hole.
   */
  return (
    <div
      className="absolute z-20 flex"
      style={{
        left: centerX - DRAW_NOTCH.width / 2 + NOTCH_PAD,
        top: NOTCH_PAD,
        gap: NOTCH_GAP,
      }}
    >
      <ToolRow depth={depth} />
    </div>
  )
}

/*
 * ----- the two floating clusters -----
 *
 * Undo/redo and the zoom controls are the same kind of thing: a small group of
 * buttons riding over the drawing, in opposite corners. They were built
 * separately and drifted — one at a 4px inset with a 36px plate and 36px
 * buttons, the other at 16px with a 42px plate and 32px buttons — which is
 * exactly the sort of near-miss the eye reads as sloppiness without being able
 * to name. They share a plate now, so they cannot drift again.
 *
 * The size comes from `lib/notch`'s own derivation: FRAME_BUTTON tall at
 * FRAME_INSET from the edge is the one size that both sits on the notch band's
 * centre line and keeps its corner concentric with the panel's.
 */
function Plate({ children, style }: { children: ReactNode; style: React.CSSProperties }) {
  return (
    <div
      className="dw-plate pointer-events-auto absolute z-20 flex items-stretch overflow-hidden rounded-md border border-(--line) bg-(--raised) shadow-lg"
      style={{ height: FRAME_BUTTON, ...style }}
    >
      {children}
    </div>
  )
}

function PlateBtn({
  label,
  onClick,
  disabled,
  wide,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  /** for the zoom readout, which is text rather than a glyph */
  wide?: boolean
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      style={{ width: wide ? 52 : FRAME_BUTTON }}
      /*
       * Disabled goes dimmer by *colour*, not by opacity.
       *
       * These plates are near-black, and `--tx2` at 30% opacity over them lands
       * around #2e3033: not "unavailable" but genuinely invisible, which is how
       * a fresh canvas ended up looking like it had two broken buttons in the
       * corner. Dropping to the tertiary ink at full strength still reads as
       * off, and still reads.
       */
      className={`flex h-full items-center justify-center transition-colors ${
        disabled
          ? 'cursor-default text-(--tx3)'
          : 'text-(--tx2) hover:bg-(--panel3) hover:text-(--tx)'
      }`}
    >
      {children}
    </button>
  )
}

const PlateRule = () => <span aria-hidden className="w-px self-stretch bg-(--line)" />

/** Undo and redo, in the top-right corner of the canvas. */
export function DrawCorner() {
  const canUndo = useDraw((s) => s.past.length > 0)
  const canRedo = useDraw((s) => s.future.length > 0)
  const st = useDraw.getState

  return (
    <Plate style={{ top: FRAME_INSET, right: FRAME_INSET }}>
      <PlateBtn label="Undo — Ctrl+Z" onClick={() => st().undo()} disabled={!canUndo}>
        <Undo2 size={16} strokeWidth={1.9} />
      </PlateBtn>
      <PlateRule />
      <PlateBtn label="Redo — Ctrl+Shift+Z" onClick={() => st().redo()} disabled={!canRedo}>
        <Redo2 size={16} strokeWidth={1.9} />
      </PlateBtn>
    </Plate>
  )
}

/** Zoom, bottom-left, with the way back to the drawing sitting next to it. */
export function ZoomBar() {
  const zoom = useDraw((s) => s.viewport.zoom)
  const empty = useDraw((s) => s.doc.elements.length === 0)
  const st = useDraw.getState

  return (
    <Plate style={{ bottom: FRAME_INSET, left: FRAME_INSET }}>
      <PlateBtn label="Zoom out — Ctrl+−" onClick={() => st().zoomBy(1 / 1.2)}>
        <Minus size={15} strokeWidth={2} />
      </PlateBtn>
      <PlateRule />
      <PlateBtn label="Reset to 100% — Ctrl+0" onClick={() => st().resetZoom()} wide>
        <span className="t-caption tabular-nums">{Math.round(zoom * 100)}%</span>
      </PlateBtn>
      <PlateRule />
      <PlateBtn label="Zoom in — Ctrl+=" onClick={() => st().zoomBy(1.2)}>
        <Plus size={15} strokeWidth={2} />
      </PlateBtn>
      <PlateRule />
      {/*
       * The way back. On an infinite canvas it is genuinely easy to pan into
       * empty space and lose the drawing, and hunting for it by dragging is
       * miserable; this puts everything back in frame in one press.
       */}
      <PlateBtn
        label="Fit the drawing to the window — Shift+1"
        onClick={() => st().zoomToFit()}
        disabled={empty}
      >
        <Frame size={15} strokeWidth={1.9} />
      </PlateBtn>
    </Plate>
  )
}
