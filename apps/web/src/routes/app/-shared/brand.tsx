import { FormattedMessage } from 'react-intl'
import { LogoMark } from '@/components/icons/logo-mark'
import { cn } from '@/lib/cn'

/**
 * The mark and the name set together, in the base register: ink on the
 * surface, the display face, no volt (the rail sits beside the caixa). The
 * name can be hidden visually and stays the lockup's accessible text.
 */
export function Brand({
  nameHidden = false,
  className,
}: {
  /** Only the mark shows, as on the closed rail; the name stays for screen readers. */
  nameHidden?: boolean
  className?: string
}) {
  return (
    <span className={cn('flex items-center gap-2.5 text-text', className)}>
      <LogoMark className="size-7 shrink-0" />
      <span
        className={cn(
          'truncate font-display text-xl leading-none tracking-wide uppercase',
          nameHidden && 'sr-only',
        )}
      >
        <FormattedMessage id="app.name" />
      </span>
    </span>
  )
}

/**
 * The sign-off at the foot of the person's screen on phones, where there is
 * no rail to carry the brand: the lockup and the line that says what it is.
 */
export function BrandFooter() {
  return (
    <footer
      data-testid="brand-footer"
      className="flex flex-col items-center gap-2 border-t border-border pt-6 text-center md:hidden"
    >
      <Brand />
      <p className="text-sm text-text-muted">
        <FormattedMessage id="meta.tagline" />
      </p>
    </footer>
  )
}
