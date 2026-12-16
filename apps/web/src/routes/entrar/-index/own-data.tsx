import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { downloadOwnData } from '../-shared/account-api'
import { Notice } from '../-shared/frame'

type State = 'idle' | 'busy' | 'limited' | 'failed'

/** One button: everything the app keeps about the person, saved as one file (C29.5). */
export function OwnData() {
  const intl = useIntl()
  const [state, setState] = useState<State>('idle')

  async function download() {
    setState('busy')
    const answer = await downloadOwnData()
    setState(answer.ok ? 'idle' : answer.why)
  }

  const title = intl.formatMessage({ id: 'signIn.ownData.title' })
  return (
    <section className="flex flex-col gap-3" data-testid="sign-in-own-data">
      <div className="flex items-center gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'signIn.ownData.help' })} />
      </div>
      {/* Over the limit is a wait, not a failure: said calmly. */}
      {state === 'limited' ? (
        <Notice>
          <FormattedMessage id="signIn.ownData.limited" />
        </Notice>
      ) : null}
      {state === 'failed' ? (
        <Notice tone="danger">
          <FormattedMessage id="signIn.failed" />
        </Notice>
      ) : null}
      <div className="flex">
        <Button
          variant="secondary"
          pending={state === 'busy'}
          data-testid="sign-in-own-data-download"
          className="w-full sm:w-auto"
          onClick={() => {
            void download()
          }}
        >
          <FormattedMessage id="signIn.ownData.download" />
        </Button>
      </div>
    </section>
  )
}
