import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'

/**
 * Every line icon in rfrnc comes from Hugeicons' free Stroke Rounded set
 * (MIT). One weight for all of them, a touch heavier than Hugeicons' 1.5 so
 * they sit with the text at the small sizes used here. The section icons are
 * not these: they're the glass pictures in public/rfrnc/icons.
 */
export function Icon({ icon, size = 18, stroke = 1.9, fill, className }: { icon: IconSvgElement; size?: number; stroke?: number; fill?: boolean; className?: string }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} className={className} fill={fill ? 'currentColor' : 'none'} aria-hidden="true" focusable="false" />
}
