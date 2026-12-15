import { ChevronDown, ChevronUp, ListOrdered } from 'lucide-react'
import { Fragment, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { chapterTitle, type ChapterId } from './chapter'
import { GoTo } from './go-to'
import { useChapters } from './use-chapters'

export type ChapterEntry = { id: ChapterId; body: ReactNode }

/** The scroll itself, and every other way to move through it. */
export function Chapters({
  chapters,
  place,
}: {
  chapters: readonly ChapterEntry[]
  /** Where in the bar the place in the story goes. */
  place: HTMLElement | null
}) {
  const intl = useIntl()
  const scroller = useRef<HTMLDivElement>(null)
  const { active, goTo, step } = useChapters(scroller, chapters.length)
  const at = active + 1
  const total = chapters.length
  const current = chapters[active]
  const currentTitle =
    current === undefined ? '' : intl.formatMessage({ id: chapterTitle(current.id) })

  return (
    <GoTo value={goTo}>
      {place === null
        ? null
        : createPortal(
            <Menu
              trigger={
                <button
                  type="button"
                  data-testid="retro-chapters"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-teletext text-xl leading-none text-on-stage tabular-nums hover:bg-stage-raised focus-visible:outline-2 focus-visible:outline-volt"
                >
                  <ListOrdered aria-hidden="true" className="size-5 max-sm:hidden" />
                  {intl.formatMessage({ id: 'retrospective.chapters.count' }, { at, total })}
                  <span className="sr-only">
                    {intl.formatMessage({ id: 'retrospective.chapters' })}
                  </span>
                </button>
              }
            >
              <MenuRadioGroup
                heading={intl.formatMessage({ id: 'retrospective.chapters' })}
                value={current?.id}
                onValueChange={(next) => {
                  goTo(chapters.findIndex((chapter) => chapter.id === next))
                }}
              >
                {chapters.map((chapter) => (
                  <MenuRadioItem key={chapter.id} value={chapter.id}>
                    {intl.formatMessage({ id: chapterTitle(chapter.id) })}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </Menu>,
            place,
          )}
      <div aria-hidden="true" className="flex shrink-0 gap-1 bg-stage px-3 pb-2">
        {chapters.map((chapter, index) => (
          <span
            key={chapter.id}
            className={cn(
              'h-1 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none',
              index <= active ? 'bg-volt' : 'bg-stage-line',
            )}
          />
        ))}
      </div>
      <p role="status" className="sr-only">
        {intl.formatMessage(
          { id: 'retrospective.chapters.status' },
          { at, total, title: currentTitle },
        )}
      </p>
      <div className="relative min-h-0 flex-1">
        {/* Focusable, so the keyboard reaches what scrolls; the keys themselves are `useChapters`'. */}
        <div
          ref={scroller}
          role="region"
          tabIndex={0}
          aria-label={intl.formatMessage({ id: 'retrospective.region' })}
          data-testid="retro-story"
          className="retro-story absolute inset-0 overflow-x-clip overflow-y-auto outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-volt"
        >
          {chapters.map((chapter) => (
            <Fragment key={chapter.id}>{chapter.body}</Fragment>
          ))}
        </div>
        {/* A phone swipes; from tablet width up there is a mouse, whose wheel is coarse. */}
        <div className="absolute right-4 bottom-4 flex flex-col gap-2 max-md:hidden">
          <IconButton
            label={intl.formatMessage({ id: 'retrospective.previous' })}
            tone="onStage"
            disabled={active === 0}
            data-testid="retro-previous"
            onClick={() => {
              step(-1)
            }}
            className="border border-on-stage-muted bg-stage"
          >
            <ChevronUp aria-hidden="true" />
          </IconButton>
          <IconButton
            label={intl.formatMessage({ id: 'retrospective.next' })}
            tone="onStage"
            disabled={at === total}
            data-testid="retro-next"
            onClick={() => {
              step(1)
            }}
            className="border border-on-stage-muted bg-stage"
          >
            <ChevronDown aria-hidden="true" />
          </IconButton>
        </div>
      </div>
    </GoTo>
  )
}
