import { type CardName } from '@repo/design-tokens'
import { cn } from '@/lib/cn'

/* Full class names, so Tailwind can see them. A white card needs its edge to be seen. */
const paints: Record<CardName, string> = {
  yellow: 'bg-card-yellow',
  red: 'bg-card-red',
  blue: 'bg-card-blue',
  green: 'bg-card-green',
  white: 'bg-card-white border border-text-muted',
}

const sizes = {
  sm: 'h-3.5 w-2.5',
  base: 'h-4 w-3',
  lg: 'h-6 w-4.5',
} as const

/**
 * A card drawn in its own colour, slightly tilted like one held up. Decorative:
 * the colour is always said in words next to it.
 */
export function CardMark({
  colour,
  size = 'base',
  className,
}: {
  colour: CardName
  size?: keyof typeof sizes
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block shrink-0 rotate-6 rounded-xs',
        paints[colour],
        sizes[size],
        className,
      )}
    />
  )
}
