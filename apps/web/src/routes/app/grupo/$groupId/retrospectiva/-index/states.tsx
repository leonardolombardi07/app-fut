import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'

/** The cover's shape while the year is on its way. */
export function StorySkeleton() {
  return (
    <div
      aria-hidden="true"
      className="scanlines flex min-h-0 flex-1 animate-pulse flex-col justify-center gap-6 px-6 motion-reduce:animate-none md:px-16"
    >
      <span className="h-6 w-40 rounded-lg bg-stage-raised" />
      <span className="h-32 w-4/5 max-w-2xl rounded-2xl bg-stage-raised md:h-64" />
      <span className="h-12 w-3/5 max-w-lg rounded-xl bg-stage-raised" />
    </div>
  )
}

/** The pickers stay above it: they are the way on. */
function Blank({ testId, title, hint }: { testId: string; title: ReactNode; hint: ReactNode }) {
  return (
    <div
      data-testid={testId}
      className="scanlines flex min-h-0 flex-1 flex-col justify-center gap-4 px-6 md:px-16"
    >
      <h1 className="font-stencil text-5xl leading-none uppercase md:text-8xl">{title}</h1>
      <p className="max-w-prose text-lg leading-snug text-on-stage-muted md:text-2xl">{hint}</p>
    </div>
  )
}

export function NothingYet({ name, year }: { name: string; year: number }) {
  return (
    <Blank
      testId="retro-empty"
      title={<FormattedMessage id="retrospective.empty.title" values={{ year: String(year) }} />}
      hint={<FormattedMessage id="retrospective.empty.hint" values={{ name }} />}
    />
  )
}

/** A link to someone the group does not have. */
export function NoOne() {
  return (
    <Blank
      testId="retro-no-one"
      title={<FormattedMessage id="retrospective.noOne.title" />}
      hint={<FormattedMessage id="retrospective.noOne.hint" />}
    />
  )
}
