import { type GameFormat } from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { createGroup, useVenues, useViewer } from '@/lib/data'
import { Screen } from '../../-shared/screen'

export const Route = createFileRoute('/app/grupo/novo/')({
  component: NewGroupScreen,
})

const formats: readonly GameFormat[] = ['society', 'futsal', 'campo']
const playersPerTeam: Record<GameFormat, number> = { society: 7, futsal: 5, campo: 11 }
const weekdays = [0, 1, 2, 3, 4, 5, 6] as const

const selectClass =
  'min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-text'

/* Target: from nothing to a group with a roster in under ten minutes. */
function NewGroupScreen() {
  const intl = useIntl()
  const navigate = useNavigate()
  const viewer = useViewer()
  const venues = useVenues()
  const weekdayId = useId()
  const venueId = useId()

  const [name, setName] = useState('')
  const [format, setFormat] = useState<GameFormat>('society')
  const [weekday, setWeekday] = useState<(typeof weekdays)[number]>(4)
  const [time, setTime] = useState('21:00')
  const [dropIn, setDropIn] = useState('30')
  const [venue, setVenue] = useState<string>()
  const [showError, setShowError] = useState(false)

  const selectedVenue = venue ?? venues[0]?.id
  const valid = name.trim().length >= 2 && selectedVenue !== undefined

  return (
    <Screen title={intl.formatMessage({ id: 'newGroup.title' })} back={{ to: '/app/mais' }}>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="newGroup.hint" />
      </p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          const groupId = createGroup({
            name,
            format,
            playersPerTeam: playersPerTeam[format],
            weekday,
            startTime: time,
            dropInFee: Math.round(Number(dropIn.replace(',', '.')) * 100) || 0,
            monthlyFee: 0,
            venueId: selectedVenue,
            adminId: viewer.playerId,
          })
          void navigate({ to: '/app/grupo/$groupId/importar', params: { groupId } })
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'newGroup.name' })}
          placeholder={intl.formatMessage({ id: 'newGroup.namePlaceholder' })}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
          }}
          data-testid="group-name"
          {...(showError && name.trim().length < 2
            ? { error: intl.formatMessage({ id: 'newGroup.error' }) }
            : {})}
        />
        <Segmented
          label={intl.formatMessage({ id: 'newGroup.format' })}
          value={format}
          onValueChange={setFormat}
          options={formats.map((value) => ({
            value,
            label: intl.formatMessage({ id: `format.${value}` }),
          }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={weekdayId} className="text-sm font-semibold">
              <FormattedMessage id="newGroup.weekday" />
            </label>
            <select
              id={weekdayId}
              className={selectClass}
              value={weekday}
              onChange={(event) => {
                const next = weekdays.find((day) => day === Number(event.target.value))
                if (next !== undefined) setWeekday(next)
              }}
            >
              {weekdays.map((day) => (
                <option key={day} value={day}>
                  {intl.formatMessage({ id: `weekday.${day}` })}
                </option>
              ))}
            </select>
          </div>
          <TextField
            label={intl.formatMessage({ id: 'newGroup.time' })}
            type="time"
            value={time}
            onChange={(event) => {
              setTime(event.target.value)
            }}
          />
        </div>
        <TextField
          label={intl.formatMessage({ id: 'newGroup.dropIn' })}
          inputMode="decimal"
          value={dropIn}
          onChange={(event) => {
            setDropIn(event.target.value)
          }}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={venueId} className="text-sm font-semibold">
            <FormattedMessage id="newGroup.venue" />
          </label>
          <select
            id={venueId}
            className={selectClass}
            value={selectedVenue ?? ''}
            onChange={(event) => {
              setVenue(event.target.value)
            }}
          >
            {venues.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" fullWidth size="court" data-testid="group-submit">
          <FormattedMessage id="newGroup.submit" />
        </Button>
      </form>
    </Screen>
  )
}
