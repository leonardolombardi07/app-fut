import {
  ContactAudience,
  formatPhone,
  parseInstagram,
  parsePhone,
  type ContactChannel,
  type Player,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { setContact, type ContactChange } from '@/lib/data'
import { Section } from '../screen'

const channels = ['whatsapp', 'phone', 'instagram'] as const satisfies readonly ContactChannel[]

/** The stored value as the player would type it. */
function shown(player: Player, channel: ContactChannel): string {
  const entry = player.contact?.[channel]
  if (entry === undefined) return ''
  return channel === 'instagram' ? `@${entry.value}` : formatPhone(entry.value)
}

/** A typed value as the command for its channel, or `invalid`. Empty removes the channel. */
function changeFor(
  channel: ContactChannel,
  typed: string,
  audience: ContactAudience,
): ContactChange | 'invalid' {
  if (typed.trim() === '') return { channel, entry: null }
  if (channel === 'instagram') {
    const value = parseInstagram(typed)
    return value === undefined ? 'invalid' : { channel, entry: { value, audience } }
  }
  const value = parsePhone(typed)
  return value === undefined ? 'invalid' : { channel, entry: { value, audience } }
}

/*
 * The player's own contact: each channel, and who sees it. Saved as it is
 * edited (on leaving a field, at once for who sees it), with undo. Only the
 * player edits it, never an organizer, and a minor is not asked.
 */
export function ContactEditor({ player }: { player: Player }) {
  const intl = useIntl()
  return (
    <Section
      title={intl.formatMessage({ id: 'contact.edit.title' })}
      action={
        player.ageBand === 'teen' ? null : (
          <FieldHelp
            label={intl.formatMessage({ id: 'contact.edit.title' })}
            help={intl.formatMessage({ id: 'contact.edit.hint' })}
          />
        )
      }
    >
      <Card className="flex flex-col gap-5" data-testid="contact-editor">
        {player.ageBand === 'teen' ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="contact.edit.minor" />
          </p>
        ) : (
          <>
            {/* Keyed by what is stored, so an undo or another tab's edit resets the field. */}
            {channels.map((channel) => (
              <ChannelRow
                key={`${channel}:${player.contact?.[channel]?.value ?? ''}`}
                player={player}
                channel={channel}
              />
            ))}
          </>
        )}
      </Card>
    </Section>
  )
}

function ChannelRow({ player, channel }: { player: Player; channel: ContactChannel }) {
  const intl = useIntl()
  const stored = player.contact?.[channel]
  const [typed, setTyped] = useState(() => shown(player, channel))
  const [invalid, setInvalid] = useState(false)
  /* A channel not filled in yet keeps its choice here until there is a value to save. */
  const [chosen, setChosen] = useState<ContactAudience>('groups')
  const audience = stored?.audience ?? chosen

  function save(nextAudience: ContactAudience) {
    const change = changeFor(channel, typed, nextAudience)
    if (change === 'invalid') {
      setInvalid(true)
      return
    }
    setInvalid(false)
    const same =
      change.entry === null
        ? stored === undefined
        : stored?.value === change.entry.value && stored.audience === change.entry.audience
    if (same) return
    /* Once saved, the row is keyed anew and shows the stored value in its tidy form. */
    void setContact(change)
  }

  return (
    <div className="grid grid-cols-1 gap-2 @xl:grid-cols-2 @xl:items-start">
      <TextField
        label={intl.formatMessage({ id: `contact.channel.${channel}` })}
        placeholder={intl.formatMessage({ id: `contact.placeholder.${channel}` })}
        value={typed}
        inputMode={channel === 'instagram' ? 'text' : 'tel'}
        autoComplete={channel === 'instagram' ? 'off' : 'tel'}
        data-testid={`contact-input-${channel}`}
        {...(invalid ? { error: intl.formatMessage({ id: `contact.invalid.${channel}` }) } : {})}
        onChange={(event) => {
          setTyped(event.target.value)
        }}
        onBlur={() => {
          save(audience)
        }}
      />
      <Segmented
        label={intl.formatMessage({ id: 'contact.audience' })}
        value={audience}
        options={ContactAudience.options.map((value) => ({
          value,
          label: intl.formatMessage({ id: `contact.audience.${value}` }),
        }))}
        onValueChange={(next) => {
          setChosen(next)
          if (stored === undefined && typed.trim() === '') return
          save(next)
        }}
      />
    </div>
  )
}
