import { type ComponentProps } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
/** `court` meets the 64pt on-court touch target; `base` meets 44pt. */
export type ButtonSize = 'sm' | 'base' | 'court'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-action text-on-action',
  secondary: 'border border-text text-text',
  ghost: 'text-text underline-offset-4 hover:underline',
  danger: 'border border-danger text-danger',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-4 text-sm',
  base: 'min-h-11 px-6 text-base',
  court: 'min-h-16 px-8 text-xl',
}

type ButtonStyle = { variant?: ButtonVariant; size?: ButtonSize; fullWidth?: boolean }

/** The button look, for elements that are not `<button>` (e.g. router links). */
export function buttonClass({
  variant = 'primary',
  size = 'base',
  fullWidth = false,
}: ButtonStyle = {}): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap',
    'transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100',
    variants[variant],
    sizes[size],
    fullWidth && 'w-full',
  )
}

type ButtonProps = ComponentProps<'button'> &
  ButtonStyle & {
    /** The action is in flight: the button is disabled and announced as busy. */
    pending?: boolean
  }

export function Button({
  variant,
  size,
  fullWidth,
  pending = false,
  disabled,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={Boolean(disabled) || pending}
      aria-busy={pending || undefined}
      className={cn(
        buttonClass({
          ...(variant === undefined ? {} : { variant }),
          ...(size === undefined ? {} : { size }),
          ...(fullWidth === undefined ? {} : { fullWidth }),
        }),
        pending && 'animate-pulse',
        className,
      )}
      {...props}
    />
  )
}
