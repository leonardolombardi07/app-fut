import {
  PersonTrait,
  displayName,
  type GroupInvitation,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { FieldHelp } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import {
  useOwnSubjects,
  meSubject,
  answerGroupInvitation,
  useGroups,
  useLinkOffer,
  useMyInvitations,
  usePlayer,
  usePlayers,
} from '@/lib/data'
import { GroupMark } from '../../-shared/group-mark'
import { Section } from '../../-shared/screen'

type Answering = { id: string; accept: boolean }

/**
 * Someone with an account is never put in a group without saying yes.
 * Confirmed by the API first: joining a group is not optimistic. An
 * invitation that offers a record the group keeps of them says what comes
 * with it before they answer (owner's decision 4, 2026-12-12).
 */
export function Invitations({
  accountId,
}: {
  /** The Person's id: invitations are addressed to it, and an offer completes their own profile. */
  accountId: PlayerId
}) {
  const intl = useIntl()
  const invitations = useMyInvitations(accountId)
  const groups = useGroups()
  /* Who invited them is named by their own subject, in whatever group that is. */
  const players = usePlayers([meSubject(accountId)])
  const own = usePlayer(accountId, useOwnSubjects())
  const [answering, setAnswering] = useState<Answering>()
  const rows = invitations.flatMap((invitation) => {
    const group = groups.find((each) => each.id === invitation.groupId)
    return group ? [{ invitation, group }] : []
  })
  if (rows.length === 0) return null

  async function answer(id: string, accept: boolean, take?: PersonTrait[]): Promise<void> {
    setAnswering({ id, accept })
    await answerGroupInvitation({ invitationId: id, accept, ...(take ? { take } : {}) })
    setAnswering(undefined)
  }

  return (
    <Section
      title={intl.formatMessage({ id: 'you.invitations.title' })}
      help={intl.formatMessage({ id: 'you.invitations.help' })}
    >
      <ul className="flex flex-col gap-2" data-testid="you-invitations">
        {rows.map(({ invitation, group }) => {
          const by = players.get(invitation.invitedBy)
          const head = (
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <GroupMark group={group} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{group.name}</p>
                {by === undefined ? null : (
                  <p className="text-sm text-text-muted">
                    <FormattedMessage
                      id="you.invitations.by"
                      values={{
                        name: displayName(by),
                        role: intl.formatMessage({ id: `member.role.${invitation.role}` }),
                      }}
                    />
                  </p>
                )}
              </div>
            </div>
          )
          return (
            <li key={invitation.id}>
              {invitation.linkPlayerId === undefined ? (
                <Card
                  className="flex flex-col gap-3 @md/screen:flex-row @md/screen:items-center"
                  data-testid={`you-invitation-${invitation.id}`}
                >
                  {head}
                  <Answers
                    invitation={invitation}
                    groupName={group.name}
                    answering={answering}
                    onAnswer={(accept) => {
                      void answer(invitation.id, accept)
                    }}
                  />
                </Card>
              ) : (
                <Offer
                  invitation={invitation}
                  groupName={group.name}
                  head={head}
                  own={own}
                  answering={answering}
                  onAnswer={(accept, take) => {
                    void answer(invitation.id, accept, take)
                  }}
                />
              )}
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function Answers({
  invitation,
  groupName,
  answering,
  onAnswer,
  decline = 'you.invitations.decline',
  disabled = false,
}: {
  invitation: GroupInvitation
  groupName: string
  answering: Answering | undefined
  onAnswer: (accept: boolean) => void
  decline?: 'you.invitations.decline' | 'link.offer.notMe'
  disabled?: boolean
}) {
  return (
    <div className="flex gap-2">
      <Button
        variant="secondary"
        className="flex-1 @md/screen:flex-none"
        pending={answering?.id === invitation.id && !answering.accept}
        disabled={answering !== undefined}
        data-testid={`you-invitation-decline-${invitation.id}`}
        onClick={() => {
          onAnswer(false)
        }}
      >
        <FormattedMessage id={decline} />
        <span className="sr-only">{groupName}</span>
      </Button>
      <Button
        className="flex-1 @md/screen:flex-none"
        pending={answering?.id === invitation.id && answering.accept}
        disabled={answering !== undefined || disabled}
        data-testid={`you-invitation-accept-${invitation.id}`}
        onClick={() => {
          onAnswer(true)
        }}
      >
        <FormattedMessage id="you.invitations.accept" />
        <span className="sr-only">{groupName}</span>
      </Button>
    </div>
  )
}

/** What a profile lacks: what the group's record may complete, if the group noted it. */
function missingTraits(own: Player | undefined): PersonTrait[] {
  if (own === undefined) return []
  return PersonTrait.options.filter((trait) => {
    if (trait === 'firstName') return false
    const value = own[trait]
    return value === undefined || (Array.isArray(value) && value.length === 0)
  })
}

/**
 * The four facts the API serves about the record offered (the group, its
 * name for them, the days and the balance), then what their profile may take
 * from it: only the names of what it lacks, never the group's values, which
 * open to them once linked. Nothing is ticked until they tick it.
 */
function Offer({
  invitation,
  groupName,
  head,
  own,
  answering,
  onAnswer,
}: {
  invitation: GroupInvitation
  groupName: string
  head: ReactNode
  own: Player | undefined
  answering: Answering | undefined
  onAnswer: (accept: boolean, take: PersonTrait[]) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const offer = useLinkOffer(invitation.id, answering?.id === invitation.id)
  const missing = missingTraits(own)
  const [take, setTake] = useState<PersonTrait[]>([])
  return (
    <Card className="flex flex-col gap-3" data-testid={`you-invitation-${invitation.id}`}>
      {head}
      {offer === undefined ? (
        <div className="h-20 animate-pulse rounded-xl bg-surface-muted" aria-hidden="true" />
      ) : (
        <div
          className="flex flex-col gap-1 rounded-xl border border-border px-3 py-2"
          data-testid={`you-invitation-offer-${invitation.id}`}
        >
          <p className="font-semibold">
            <FormattedMessage
              id="link.offer.summary.knows"
              values={{ group: offer.groupName, name: offer.name }}
            />
          </p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="link.offer.summary.days" values={{ days: offer.days }} />
          </p>
          <p className="text-sm" data-testid={`you-invitation-balance-${invitation.id}`}>
            {offer.balance > 0 ? (
              <FormattedMessage
                id="link.offer.summary.owes"
                values={{ amount: format.money(offer.balance) }}
              />
            ) : offer.balance < 0 ? (
              <FormattedMessage
                id="link.offer.summary.credit"
                values={{ amount: format.money(Math.abs(offer.balance)) }}
              />
            ) : (
              <FormattedMessage id="link.offer.summary.settled" />
            )}
          </p>
        </div>
      )}
      {missing.length === 0 ? null : (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="flex items-center gap-1 text-sm font-semibold">
            <FormattedMessage id="link.offer.take" />
            <FieldHelp
              label={intl.formatMessage({ id: 'link.offer.take' })}
              help={intl.formatMessage({ id: 'link.offer.take.help' })}
            />
          </legend>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap">
            {missing.map((trait) => {
              const on = take.includes(trait)
              return (
                <Chip
                  key={trait}
                  active={on}
                  data-testid={`you-invitation-take-${trait}`}
                  onClick={() => {
                    setTake(on ? take.filter((each) => each !== trait) : [...take, trait])
                  }}
                >
                  <FormattedMessage id={`link.trait.${trait}`} />
                </Chip>
              )
            })}
          </div>
        </fieldset>
      )}
      <Answers
        invitation={invitation}
        groupName={groupName}
        answering={answering}
        decline="link.offer.notMe"
        disabled={offer === undefined}
        onAnswer={(accept) => {
          onAnswer(accept, accept ? take : [])
        }}
      />
    </Card>
  )
}
