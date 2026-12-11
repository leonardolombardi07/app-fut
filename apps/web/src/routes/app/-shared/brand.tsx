import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { LogoMark } from '@/components/icons/logo-mark'
import { ImageZoom } from '@/components/ui/image-zoom'
import { cn } from '@/lib/cn'

/*
 * What the mark opens to: the app's own icon, as a phone's home screen shows
 * it. Volt is fine there: it fills the screen, over everything else.
 */
const enlarged = '/icon-512.png'

/** In the base register, no volt: the rail sits beside the caixa. */
export function Brand({
  zoomable = false,
  className,
}: {
  /** The mark opens enlarged, as an avatar does. Never inside a link or a button. */
  zoomable?: boolean
  className?: string
}) {
  const intl = useIntl()
  const name = intl.formatMessage({ id: 'app.name' })
  const mark = <LogoMark className="size-7 shrink-0" />
  return (
    <span className={cn('flex items-center gap-2.5 text-text', className)}>
      {zoomable ? (
        <ImageZoom
          src={enlarged}
          labels={{
            open: intl.formatMessage({ id: 'picture.zoom.open' }, { name }),
            title: intl.formatMessage({ id: 'picture.zoom.title' }, { name }),
            close: intl.formatMessage({ id: 'common.close' }),
          }}
          testId="brand-zoom"
        >
          {/* 44px to touch, the 28px mark inside. */}
          <button
            type="button"
            className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-action"
          >
            {mark}
          </button>
        </ImageZoom>
      ) : (
        mark
      )}
      <span className="truncate font-display text-xl leading-none tracking-wide uppercase">
        <FormattedMessage id="app.name" />
      </span>
    </span>
  )
}

/**
 * The foot of the person's own screen. The brand itself on phones only, where
 * there is no rail to carry it; the privacy policy and the terms at every width.
 */
export function BrandFooter() {
  return (
    <footer
      data-testid="brand-footer"
      className="flex flex-col items-center gap-2 border-t border-border pt-6 text-center md:items-start md:text-left"
    >
      <div className="flex flex-col items-center gap-2 md:hidden">
        <Brand zoomable />
        <p className="text-sm text-text-muted">
          <FormattedMessage id="meta.tagline" />
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-4 md:justify-start">
        <Link
          to="/privacidade"
          data-testid="you-privacy"
          className="flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-text md:min-h-0"
        >
          <FormattedMessage id="nav.privacy" />
        </Link>
        <Link
          to="/termos"
          data-testid="you-terms"
          className="flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-text md:min-h-0"
        >
          <FormattedMessage id="nav.terms" />
        </Link>
      </div>
    </footer>
  )
}
