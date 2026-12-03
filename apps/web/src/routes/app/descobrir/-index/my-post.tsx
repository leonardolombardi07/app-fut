import { DayPeriod, type PlayerAvailability } from '@repo/domain'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { RequiredMark, TextArea, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { postAvailability, withdrawAvailability } from '@/lib/data'
import { PostWhen } from './player-details'
import { weekdayName } from './words'

type Role = PlayerAvailability['role']

/** Monday first, as a week is read in Brazil. */
const weekOrder = [1, 2, 3, 4, 5, 6, 0]

/**
 * The viewer's own "free to play" post, at the top of the feed where a status
 * box sits in a social feed. It is how organizers find them: nobody outside
 * their groups can invite them without it.
 */
export function MyPost({ post }: { post: PlayerAvailability | undefined }) {
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState(false)

  return (
    <Card className="flex flex-col gap-3" data-testid="my-post">
      {post === undefined ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="font-semibold">
              <FormattedMessage id="discover.mine.title" />
            </p>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="discover.mine.description" />
            </p>
          </div>
          <Button
            data-testid="post-open"
            onClick={() => {
              setEditing(true)
            }}
          >
            <FormattedMessage id="discover.mine.post" />
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id="discover.mine.live" />
            </p>
            <p className="font-semibold">
              <FormattedMessage id={`discover.post.role.${post.role}`} />
            </p>
            <p className="text-sm">
              <PostWhen post={post} />
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              pending={pending}
              data-testid="post-withdraw"
              onClick={() => {
                setPending(true)
                void withdrawAvailability({ availabilityId: post.id }).finally(() => {
                  setPending(false)
                })
              }}
            >
              <FormattedMessage id="discover.mine.withdraw" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              data-testid="post-edit"
              onClick={() => {
                setEditing(true)
              }}
            >
              <FormattedMessage id="discover.mine.edit" />
            </Button>
          </div>
        </div>
      )}
      {editing ? (
        <PostSheet
          post={post}
          onClose={() => {
            setEditing(false)
          }}
        />
      ) : null}
    </Card>
  )
}

function PostSheet({
  post,
  onClose,
}: {
  post: PlayerAvailability | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const [role, setRole] = useState<Role>(post?.role ?? 'outfield')
  const [weekdays, setWeekdays] = useState<readonly number[]>(post?.weekdays ?? [])
  const [periods, setPeriods] = useState<readonly DayPeriod[]>(post?.periods ?? ['evening'])
  const [area, setArea] = useState(post?.area ?? '')
  const [note, setNote] = useState(post?.note ?? '')
  const [pending, setPending] = useState(false)
  const [tried, setTried] = useState(false)

  const missing =
    weekdays.length === 0
      ? 'days'
      : periods.length === 0
        ? 'periods'
        : area.trim() === ''
          ? 'area'
          : null

  function toggle<Value>(list: readonly Value[], value: Value): Value[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({ id: 'discover.mine.sheet' })}
      description={intl.formatMessage({ id: 'discover.mine.sheet.description' })}
      footer={
        <div className="flex flex-col gap-2">
          <Button type="submit" form={formId} pending={pending} data-testid="post-submit">
            <FormattedMessage
              id={post === undefined ? 'discover.mine.publish' : 'discover.mine.save'}
            />
          </Button>
          <p className="text-center text-xs text-text-muted">
            <FormattedMessage id="discover.minors" />
          </p>
        </div>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-5 pb-4"
        onSubmit={(event) => {
          event.preventDefault()
          setTried(true)
          if (missing !== null) return
          setPending(true)
          const trimmed = note.trim()
          void postAvailability({
            role,
            weekdays: [...weekdays],
            periods: [...periods],
            area: area.trim(),
            ...(trimmed === '' ? {} : { note: trimmed }),
          }).then((done) => {
            setPending(false)
            if (done) onClose()
          })
        }}
      >
        <Segmented
          label={intl.formatMessage({ id: 'discover.mine.role' })}
          showLabel
          required
          value={role}
          onValueChange={setRole}
          options={[
            { value: 'outfield', label: intl.formatMessage({ id: 'discover.post.role.outfield' }) },
            {
              value: 'goalkeeper',
              label: intl.formatMessage({ id: 'discover.post.role.goalkeeper' }),
            },
            { value: 'either', label: intl.formatMessage({ id: 'discover.post.role.either' }) },
          ]}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">
            <FormattedMessage id="discover.mine.days" />
            <RequiredMark />
          </legend>
          <div className="flex flex-wrap gap-2">
            {weekOrder.map((weekday) => (
              <Chip
                key={weekday}
                active={weekdays.includes(weekday)}
                data-testid={`post-day-${String(weekday)}`}
                onClick={() => {
                  setWeekdays(toggle(weekdays, weekday))
                }}
              >
                {weekdayName(intl, weekday)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">
            <FormattedMessage id="discover.mine.periods" />
            <RequiredMark />
          </legend>
          <div className="flex flex-wrap gap-2">
            {DayPeriod.options.map((period) => (
              <Chip
                key={period}
                active={periods.includes(period)}
                onClick={() => {
                  setPeriods(toggle(periods, period))
                }}
              >
                <FormattedMessage id={`discover.period.${period}`} />
              </Chip>
            ))}
          </div>
        </fieldset>
        <TextField
          label={intl.formatMessage({ id: 'discover.mine.area' })}
          required
          placeholder={intl.formatMessage({ id: 'discover.mine.area.placeholder' })}
          value={area}
          maxLength={60}
          data-testid="post-area"
          onChange={(event) => {
            setArea(event.target.value)
          }}
        />
        <TextArea
          label={intl.formatMessage({ id: 'discover.mine.note' })}
          help={intl.formatMessage({ id: 'discover.mine.note.hint' })}
          value={note}
          maxLength={280}
          onChange={(event) => {
            setNote(event.target.value)
          }}
        />
        {tried && missing !== null ? (
          <p role="alert" className="text-sm text-danger">
            <FormattedMessage id={`discover.mine.missing.${missing}`} />
          </p>
        ) : null}
      </form>
    </Sheet>
  )
}
