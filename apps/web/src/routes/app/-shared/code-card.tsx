import { formatPlayerCode, isMinorOn, type Player } from '@repo/domain'
import { Check, Copy, RefreshCw, Share2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { prototypeEnabled, setPlayerCode, useToday } from '@/lib/data'
import { Section } from './screen'

/**
 * Replacing the code ends the old one. Only for an adult with an account: a
 * profile nobody claimed has nobody to hand it out, and a minor is never found.
 * The code shown is the one the server kept (it mints it, C27.16), read back
 * from their own subject after the write. On Perfil, and on Você while they
 * are in no group: that is when they hand it to an organizer.
 */
export function CodeCard({
  player,
  claimed,
}: {
  player: Pick<Player, 'code' | 'ageBand' | 'adultFrom'>
  /** Whether a Person stands behind them (`useAccountFacts`). */
  claimed: boolean
}) {
  const intl = useIntl()
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const today = useToday()
  if (isMinorOn(player, today)) return null
  const code = player.code
  const shown = code === undefined ? undefined : formatPlayerCode(code)

  async function renew(): Promise<void> {
    setSaving(true)
    setCopied(false)
    await setPlayerCode({ code: 'new' })
    setSaving(false)
  }

  /* A phone's share sheet sends it where the organizer is (a chat); elsewhere, copy does. */
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function share(text: string): Promise<void> {
    try {
      await navigator.share({
        text: intl.formatMessage(
          { id: 'me.code.share.text' },
          { app: intl.formatMessage({ id: 'app.name' }), code: text },
        ),
      })
    } catch {
      /* Closed without sending: nothing to say. */
    }
  }

  async function copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      /* The code is on screen to be read out or selected. */
      setCopied(false)
    }
  }

  return (
    <Section
      title={intl.formatMessage({ id: 'me.code.title' })}
      help={intl.formatMessage({ id: 'me.code.help' })}
    >
      <Card className="flex flex-wrap items-center gap-3" data-testid="me-code">
        {!claimed ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage
              id={prototypeEnabled ? 'me.code.needsAccount' : 'me.code.needsAccount.signIn'}
            />
          </p>
        ) : shown === undefined ? (
          <>
            <p className="min-w-0 flex-1 text-sm text-text-muted">
              <FormattedMessage id="me.code.none" />
            </p>
            <Button
              size="sm"
              pending={saving}
              data-testid="me-code-create"
              onClick={() => {
                void renew()
              }}
            >
              <FormattedMessage id="me.code.create" />
            </Button>
          </>
        ) : (
          <>
            <p
              className="flex-1 font-mono text-xl font-semibold tracking-widest whitespace-nowrap select-all"
              data-testid="me-code-value"
            >
              {shown}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                data-testid="me-code-copy"
                onClick={() => {
                  void copy(shown)
                }}
              >
                {copied ? (
                  <Check aria-hidden="true" className="size-4" />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
                <FormattedMessage id={copied ? 'me.code.copied' : 'me.code.copy'} />
              </Button>
              {canShare ? (
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="me-code-share"
                  onClick={() => {
                    void share(shown)
                  }}
                >
                  <Share2 aria-hidden="true" className="size-4" />
                  <FormattedMessage id="me.code.share" />
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                pending={saving}
                data-testid="me-code-renew"
                onClick={() => {
                  void renew()
                }}
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                <FormattedMessage id="me.code.renew" />
              </Button>
            </div>
          </>
        )}
      </Card>
    </Section>
  )
}
