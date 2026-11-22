import type { ComponentProps } from 'react'

type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary'
  /** `court` meets the 64pt on-court touch target; `base` meets 44pt. */
  size?: 'base' | 'court'
  /** The action is in flight: the button is disabled and announced as busy. */
  pending?: boolean
}

const variants = {
  primary: 'bg-action text-on-action',
  secondary: 'border border-text text-text',
} as const

const sizes = {
  base: 'h-11 px-6 text-base',
  court: 'h-16 px-8 text-xl',
} as const

export function Button({
  variant = 'primary',
  size = 'base',
  pending = false,
  disabled,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={[
        'inline-flex items-center justify-center rounded-full font-semibold',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
        'disabled:opacity-50',
        pending ? 'animate-pulse' : '',
        variants[variant],
        sizes[size],
        className ?? '',
      ].join(' ')}
      {...props}
    />
  )
}
