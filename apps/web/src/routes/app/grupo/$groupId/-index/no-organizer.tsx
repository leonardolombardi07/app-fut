import { FormattedMessage, useIntl } from 'react-intl'

/**
 * A group left with nobody in charge (an organizer erased by the operator,
 * decision C): every member reads why nothing can be organized and the one
 * way out, so the home is no silent dead end. Base register: it is about trust.
 */
export function NoOrganizer() {
  const intl = useIntl()
  const email = intl.formatMessage({ id: 'legal.contact.email' })
  return (
    <section
      data-testid="home-no-organizer"
      aria-labelledby="home-no-organizer-title"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 @lg:flex-row @lg:items-center"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id="home-no-organizer-title" className="text-lg font-semibold text-text">
          <FormattedMessage id="home.noOrganizer.title" />
        </h2>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="home.noOrganizer.description" />
        </p>
      </div>
      <a
        href={`mailto:${email}`}
        data-testid="home-no-organizer-contact"
        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-border px-5 font-semibold text-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
      >
        <FormattedMessage id="home.noOrganizer.action" />
      </a>
    </section>
  )
}
