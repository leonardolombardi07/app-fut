import { type GameFormat, type GroupColour, type GroupIcon } from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { createGroup, useVenues } from '@/lib/data'
import { Screen } from '../../-shared/screen'
import { HeaderColourPicker, IconPicker } from '../-shared/look-pickers'
import { weekdays, type Weekday } from '@/lib/weekday'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/grupo/novo/')({
  head: () => pageHead({ title: 'meta.group.create.title' }),
  component: NewGroupScreen,
})

const formats: readonly GameFormat[] = ['society', 'futsal', 'campo']
const playersPerTeam: Record<GameFormat, number> = { society: 7, futsal: 5, campo: 11 }
/* Target: from nothing to a group with a roster in under ten minutes. */
function NewGroupScreen() {
  const intl = useIntl()
  const navigate = useNavigate()
  const venues = useVenues()

  const [name, setName] = useState('')
  const [icon, setIcon] = useState<GroupIcon | null>(null)
  const [colour, setColour] = useState<GroupColour | null>(null)
  const [format, setFormat] = useState<GameFormat>('society')
  const [weekday, setWeekday] = useState<Weekday>(4)
  const [time, setTime] = useState('21:00')
  const [dropIn, setDropIn] = useState('30')
  const [venue, setVenue] = useState<string>()
  const [showError, setShowError] = useState(false)

  const selectedVenue = venue ?? venues[0]?.id
  const valid = name.trim().length >= 2 && selectedVenue !== undefined

  return (
    <Screen
      title={intl.formatMessage({ id: 'newGroup.title' })}
      /* The header shows the group as it will look, as it is being made. */
      group={{
        name: name.trim() || intl.formatMessage({ id: 'newGroup.namePlaceholder' }),
        ...(icon === null ? {} : { icon }),
        ...(colour === null ? {} : { colour }),
      }}
      back={{ to: '/app/voce' }}
      width="form"
    >
      <p className="text-sm text-text-muted">
        <FormattedMessage id="newGroup.hint" />
      </p>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          void createGroup({
            name,
            ...(icon === null ? {} : { icon }),
            ...(colour === null ? {} : { colour }),
            format,
            playersPerTeam: playersPerTeam[format],
            dropInFee: Math.round(Number(dropIn.replace(',', '.')) * 100) || 0,
            monthlyFee: 0,
            slot: { weekday, startTime: time, venueId: selectedVenue },
          }).then((groupId) => {
            if (groupId === undefined) return
            void navigate({ to: '/app/grupo/$groupId/jogadores', params: { groupId } })
          })
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'newGroup.name' })}
          required
          placeholder={intl.formatMessage({ id: 'newGroup.namePlaceholder' })}
          value={name}
          maxLength={40}
          onChange={(event) => {
            setName(event.target.value)
          }}
          data-testid="group-name"
          {...(showError && name.trim().length < 2
            ? { error: intl.formatMessage({ id: 'newGroup.error' }) }
            : {})}
        />
        <IconPicker
          name={name.trim() || intl.formatMessage({ id: 'newGroup.namePlaceholder' })}
          value={icon}
          onChange={setIcon}
        />
        <HeaderColourPicker value={colour} onChange={setColour} />
        <Segmented
          label={intl.formatMessage({ id: 'newGroup.format' })}
          showLabel
          required
          value={format}
          onValueChange={setFormat}
          options={formats.map((value) => ({
            value,
            label: intl.formatMessage({ id: `format.${value}` }),
          }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <Combobox
            label={intl.formatMessage({ id: 'newGroup.weekday' })}
            required
            value={String(weekday)}
            options={weekdays.map((day) => ({
              value: String(day),
              label: intl.formatMessage({ id: `weekday.${day}` }),
            }))}
            onValueChange={(value) => {
              const next = weekdays.find((day) => String(day) === value)
              if (next !== undefined) setWeekday(next)
            }}
          />
          <TextField
            label={intl.formatMessage({ id: 'newGroup.time' })}
            required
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
        <Combobox
          label={intl.formatMessage({ id: 'newGroup.venue' })}
          required
          value={selectedVenue}
          options={venues.map((row) => ({ value: row.id, label: row.name }))}
          onValueChange={setVenue}
        />
        <Button type="submit" fullWidth size="court" data-testid="group-submit">
          <FormattedMessage id="newGroup.submit" />
        </Button>
      </form>
    </Screen>
  )
}
