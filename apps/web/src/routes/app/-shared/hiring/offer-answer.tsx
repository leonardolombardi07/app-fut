import {
  agreedPrice,
  parseCentavos,
  type Centavos,
  type OpenCall,
  type PlayerApplication,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { answerInvitation, applyToCall, withdrawApplication } from '@/lib/data'
import { useFormat } from '@/lib/format'

type SessionCall = Extract<OpenCall, { kind: 'session' }>

/*
 * A goalkeeper's answer to an offer: yes at the offered price, or once, a
 * price of their own. A counter-offer is never a booking: the organizer
 * approves that number or declines. Money is the base register: plain words,
 * exact amounts.
 */
export function OfferAnswer({
  call,
  invited,
  disabled = false,
}: {
  call: SessionCall
  /** The group asked first: the answer is to their invitation. */
  invited: boolean
  disabled?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const [pending, setPending] = useState<'yes' | 'no' | 'counter' | null>(null)
  const [countering, setCountering] = useState(false)
  const [typed, setTyped] = useState('')
  const [invalid, setInvalid] = useState(false)

  function accept(asks?: Centavos) {
    setPending(asks === undefined ? 'yes' : 'counter')
    const sent = invited
      ? answerInvitation({ callId: call.id, accept: true, ...(asks === undefined ? {} : { asks }) })
      : applyToCall({ callId: call.id, ...(asks === undefined ? {} : { asks }) })
    void sent.finally(() => {
      setPending(null)
    })
  }

  return (
    <div className="relative z-10 flex flex-col gap-3" data-testid={`offer-answer-${call.id}`}>
      {invited ? (
        <p className="text-sm font-semibold">
          <FormattedMessage id="discover.invited.you" />
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        {invited ? (
          <Button
            variant="secondary"
            className="sm:flex-1"
            pending={pending === 'no'}
            disabled={pending !== null}
            data-testid={`invitation-decline-${call.id}`}
            onClick={() => {
              setPending('no')
              void answerInvitation({ callId: call.id, accept: false }).finally(() => {
                setPending(null)
              })
            }}
          >
            <FormattedMessage id="discover.invited.decline" />
          </Button>
        ) : null}
        <Button
          className="sm:flex-1"
          pending={pending === 'yes'}
          disabled={disabled || pending !== null}
          data-testid={`offer-accept-${call.id}`}
          onClick={() => {
            accept()
          }}
        >
          {call.pays === undefined ? (
            <FormattedMessage id="hire.answer.acceptFree" />
          ) : (
            <FormattedMessage id="hire.answer.accept" values={{ price: format.money(call.pays) }} />
          )}
        </Button>
      </div>
      {countering ? (
        <form
          noValidate
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault()
            const asks = parseCentavos(typed)
            if (asks === undefined || asks <= 0) {
              setInvalid(true)
              return
            }
            setInvalid(false)
            accept(asks)
          }}
        >
          <div className="min-w-0 flex-1">
            <TextField
              label={intl.formatMessage({ id: 'hire.answer.price' })}
              required
              help={intl.formatMessage({ id: 'hire.answer.priceHint' })}
              inputMode="decimal"
              value={typed}
              data-testid={`offer-price-${call.id}`}
              {...(invalid
                ? { error: intl.formatMessage({ id: 'hire.answer.priceInvalid' }) }
                : {})}
              onChange={(event) => {
                setTyped(event.target.value)
              }}
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            pending={pending === 'counter'}
            disabled={disabled || pending !== null}
            data-testid={`offer-counter-${call.id}`}
          >
            <FormattedMessage id="hire.answer.send" />
          </Button>
        </form>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          disabled={disabled}
          data-testid={`offer-counter-open-${call.id}`}
          onClick={() => {
            setCountering(true)
          }}
        >
          <FormattedMessage id="hire.answer.counter" />
        </Button>
      )}
    </div>
  )
}

/**
 * Where the viewer's own answer stands, with the one way back: taking a
 * request back, or giving up a booked place. Either asks first: the group
 * counts on a booked place, and giving it up cannot be taken back.
 */
export function MyApplication({
  call,
  application,
}: {
  call: OpenCall
  application: PlayerApplication
}) {
  const format = useFormat()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const price = call.kind === 'session' ? agreedPrice(call, application) : undefined
  const booked = application.status === 'accepted' && call.kind === 'session'
  const takeBack = application.status === 'pending' || booked

  return (
    <div className="relative z-10 flex flex-col gap-2" data-testid={`my-application-${call.id}`}>
      <p role="status" className="font-semibold" data-testid={`call-status-${call.id}`}>
        <FormattedMessage id={`hire.mine.${application.status}`} />
      </p>
      {price === undefined || application.status === 'declined' ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage
            id={application.asks === undefined ? 'hire.price.offer' : 'hire.price.asks'}
            values={{ price: format.money(price) }}
          />
        </p>
      )}
      {takeBack ? (
        confirming ? (
          <div className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm">
              <FormattedMessage id={booked ? 'hire.mine.cancelSure' : 'hire.mine.withdrawSure'} />
            </p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setConfirming(false)
                }}
              >
                <FormattedMessage id="hire.mine.keep" />
              </Button>
              <Button
                variant="danger"
                size="sm"
                pending={pending}
                data-testid={`withdraw-confirm-${call.id}`}
                onClick={() => {
                  setPending(true)
                  void withdrawApplication({
                    callId: call.id,
                    playerId: application.playerId,
                  }).finally(() => {
                    setPending(false)
                    setConfirming(false)
                  })
                }}
              >
                <FormattedMessage id={booked ? 'hire.mine.cancel' : 'hire.mine.withdraw'} />
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            data-testid={`withdraw-${call.id}`}
            onClick={() => {
              setConfirming(true)
            }}
          >
            <FormattedMessage id={booked ? 'hire.mine.cancel' : 'hire.mine.withdraw'} />
          </Button>
        )
      ) : null}
    </div>
  )
}
