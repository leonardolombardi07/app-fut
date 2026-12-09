import { AttributeGroup, attributesIn } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { colon } from '@/lib/punctuation'
import { guideSections, type GuideSection, type GuideTarget } from './sections'

/* Highest first, as a reader looks for where someone fits. */
const anchors = ['rare', 'best', 'good', 'typical', 'below', 'low'] as const
const gaps = ['gap5', 'gap10'] as const

function Paragraphs({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 text-text-muted">{children}</div>
}

function Subheading({ children }: { children: ReactNode }) {
  return <h4 className="font-semibold text-text">{children}</h4>
}

/** A value beside what it means: the scale's anchors and its differences. */
function Ladder({ children }: { children: ReactNode }) {
  return (
    <dl className="flex flex-col divide-y divide-border rounded-xl border border-border">
      {children}
    </dl>
  )
}

function Rung({ value, children }: { value: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 px-3 py-2 @md:flex-row @md:gap-4">
      <dt className="shrink-0 font-semibold text-text tabular-nums @md:w-36">{value}</dt>
      <dd className="text-text-muted">{children}</dd>
    </div>
  )
}

function GroupEntry({
  group,
  open,
  register,
}: {
  group: AttributeGroup
  open: boolean
  register: (element: HTMLElement | null) => void
}) {
  return (
    <details
      ref={register}
      open={open}
      className="group scroll-mt-16 rounded-xl border border-border"
      data-testid={`attribute-guide-group-${group}`}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-start gap-2 px-3 py-2">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">
            <FormattedMessage id={`attribute.group.${group}`} />
          </span>
          <span className="text-sm text-text-muted">
            <FormattedMessage id={`attribute.summary.${group}`} />
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="mt-1 size-4 shrink-0 text-text-muted transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-3 border-t border-border px-3 py-3 text-sm">
        <p>
          <span className="font-semibold">
            <FormattedMessage id="ratingGuide.attributes.example" />
          </span>
          <span className="text-text-muted">
            {colon}
            <FormattedMessage id={`ratingGuide.example.${group}`} />
          </span>
        </p>
        <h5 className="font-semibold">
          <FormattedMessage id="ratingGuide.attributes.details" />
        </h5>
        <dl className="flex flex-col gap-3">
          {attributesIn(group).map(({ name }) => (
            <div key={name} className="flex flex-col gap-0.5">
              <dt className="font-semibold">
                <FormattedMessage id={`attribute.${name}`} />
              </dt>
              <dd className="text-text-muted">
                <FormattedMessage id={`attribute.summary.${name}`} />
              </dd>
              <dd className="text-text-muted">
                <span className="font-semibold text-text">
                  <FormattedMessage id="ratingGuide.attributes.example" />
                </span>
                {colon}
                <FormattedMessage id={`ratingGuide.example.${name}`} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  )
}

/**
 * One guide for every place that rates or shows attributes. Long, so it
 * opens where its host is about (`target`) and its sections are a tap
 * away in a strip that stays at the top.
 */
export function GuideSheet({
  open,
  onOpenChange,
  target,
  full = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: GuideTarget | undefined
  /** The whole window at every width, over a surface that fills it too. */
  full?: boolean
}) {
  const intl = useIntl()
  const places = useRef(new Map<GuideTarget, HTMLElement>())

  function register(key: GuideTarget) {
    return (element: HTMLElement | null) => {
      if (element === null) places.current.delete(key)
      else places.current.set(key, element)
    }
  }

  function jump(key: GuideTarget, behavior: ScrollBehavior) {
    places.current.get(key)?.scrollIntoView({ block: 'start', behavior })
  }

  useEffect(() => {
    if (!open || target === undefined || target === 'purpose') return undefined
    /* After the sheet has laid itself out: before that there is nowhere to scroll. */
    const frame = requestAnimationFrame(() => {
      jump(target, 'instant')
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [open, target])

  function section(key: GuideSection, body: ReactNode) {
    return (
      <section
        key={key}
        ref={register(key)}
        className="flex scroll-mt-16 flex-col gap-3"
        data-testid={`attribute-guide-${key}`}
      >
        <h3 className="text-lg font-semibold">
          <FormattedMessage id={`ratingGuide.section.${key}`} />
        </h3>
        {body}
      </section>
    )
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'ratingGuide.title' })}
      kicker={intl.formatMessage({ id: 'ratingGuide.kicker' })}
      size={full ? 'full' : 'wide'}
      phone="full"
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="attribute-guide"
    >
      {/* Full screen, the text keeps a line length that reads. */}
      <div
        className={cn('@container flex flex-col gap-8 pb-4', full && 'mx-auto w-full max-w-3xl')}
      >
        <nav
          aria-label={intl.formatMessage({ id: 'ratingGuide.jump' })}
          className="sticky top-0 z-10 -mx-5 -mt-4 border-b border-border bg-surface px-5 py-2 md:-mx-6 md:px-6"
        >
          <ul className="scroll-strip flex gap-1 overflow-x-auto">
            {guideSections.map((key) => (
              <li key={key} className="shrink-0">
                <button
                  type="button"
                  data-testid={`attribute-guide-jump-${key}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-border px-3 text-xs font-semibold whitespace-nowrap hover:bg-surface-muted md:min-h-8"
                  onClick={() => {
                    jump(key, 'smooth')
                  }}
                >
                  <FormattedMessage id={`ratingGuide.section.${key}`} />
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {section(
          'purpose',
          <Paragraphs>
            <p>
              <FormattedMessage id="ratingGuide.purpose.teams" />
            </p>
            <p>
              <FormattedMessage id="ratingGuide.purpose.notRanking" />
            </p>
            <p>
              <FormattedMessage id="ratingGuide.purpose.relative" />
            </p>
          </Paragraphs>,
        )}

        {section(
          'who',
          <Paragraphs>
            <p>
              <FormattedMessage id="ratingGuide.who.organizers" />
            </p>
            <p>
              <FormattedMessage id="ratingGuide.who.peers" />
            </p>
            <p>
              <FormattedMessage id="ratingGuide.who.results" />
            </p>
          </Paragraphs>,
        )}

        {section(
          'scale',
          <div className="flex flex-col gap-5">
            <p className="text-text-muted">
              <FormattedMessage id="ratingGuide.scale.intro" />
            </p>
            <div className="flex flex-col gap-2">
              <Subheading>
                <FormattedMessage id="ratingGuide.scale.anchors" />
              </Subheading>
              <Ladder>
                {anchors.map((anchor) => (
                  <Rung
                    key={anchor}
                    value={<FormattedMessage id={`ratingGuide.scale.${anchor}.value`} />}
                  >
                    <FormattedMessage id={`ratingGuide.scale.${anchor}`} />
                  </Rung>
                ))}
              </Ladder>
            </div>
            <div className="flex flex-col gap-2">
              <Subheading>
                <FormattedMessage id="ratingGuide.scale.gaps" />
              </Subheading>
              <Ladder>
                {gaps.map((gap) => (
                  <Rung
                    key={gap}
                    value={<FormattedMessage id={`ratingGuide.scale.${gap}.value`} />}
                  >
                    <FormattedMessage id={`ratingGuide.scale.${gap}`} />
                  </Rung>
                ))}
              </Ladder>
            </div>
            <div className="flex flex-col gap-1">
              <Subheading>
                <FormattedMessage id="ratingGuide.scale.rank.title" />
              </Subheading>
              <p className="text-text-muted">
                <FormattedMessage id="ratingGuide.scale.rank" />
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <Subheading>
                <FormattedMessage id="ratingGuide.scale.swap.title" />
              </Subheading>
              <p className="text-text-muted">
                <FormattedMessage id="ratingGuide.scale.swap" />
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <Subheading>
                <FormattedMessage id="ratingGuide.scale.place.title" />
              </Subheading>
              <p className="text-text-muted">
                <FormattedMessage id="ratingGuide.scale.place" />
              </p>
            </div>
          </div>,
        )}

        {section(
          'attributes',
          <div className="flex flex-col gap-3">
            <p className="text-text-muted">
              <FormattedMessage id="ratingGuide.attributes.intro" />
            </p>
            {AttributeGroup.options.map((group) => (
              <GroupEntry
                key={group}
                group={group}
                open={target === group}
                register={register(group)}
              />
            ))}
          </div>,
        )}

        {section(
          'playstyles',
          <p className="text-text-muted">
            <FormattedMessage id="ratingGuide.playstyles" />
          </p>,
        )}

        {section(
          'professionals',
          <Paragraphs>
            <p>
              <FormattedMessage id="ratingGuide.professionals.shape" />
            </p>
            <p>
              <FormattedMessage id="ratingGuide.professionals.level" />
            </p>
          </Paragraphs>,
        )}
      </div>
    </Sheet>
  )
}
