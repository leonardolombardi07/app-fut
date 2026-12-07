import { FormattedMessage } from 'react-intl'
import { LogoMark } from '@/components/icons/logo-mark'
import { cn } from '@/lib/cn'

/** In the base register, no volt: the rail sits beside the caixa. */
export function Brand({
  nameHidden = false,
  className,
}: {
  /** The name stays for screen readers. */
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

/** On phones only, where there is no rail to carry the brand. */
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
