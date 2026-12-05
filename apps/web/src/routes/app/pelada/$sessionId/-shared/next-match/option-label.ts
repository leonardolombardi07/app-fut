import { sideStart } from '@repo/domain'
import { type IntlShape } from 'react-intl'
import { sideName } from '@/lib/team-label'
import { type MatchUp } from '../match-up/use-match-up'

/** What a way of putting the next match together is called: "Azul fica", "Saem os dois". */
export function optionLabel(
  intl: IntlShape,
  matchUp: Pick<MatchUp, 'last'>,
  option: MatchUp['options'][number],
): string {
  const { choice } = option
  if (choice.kind === 'sides') return intl.formatMessage({ id: 'nextMatch.byHand' })
  if (choice.kind === 'winner') return intl.formatMessage({ id: 'nextMatch.winnerStays' })
  if (choice.kind !== 'plan') return intl.formatMessage({ id: `next.${choice.kind}` })
  const { plan } = choice
  if (plan.kind === 'repeat') {
    return intl.formatMessage({ id: 'next.repeat' }, { number: option.number ?? 1 })
  }
  if (plan.kind !== 'stays') return intl.formatMessage({ id: `next.${plan.kind}` })
  const { last } = matchUp
  const home = last && sideStart(last.match, last.events, 'home')
  const away = last && sideStart(last.match, last.events, 'away')
  const team = home?.id === plan.teamId ? home : away
  return intl.formatMessage({ id: 'next.stays' }, { team: sideName(intl, team) })
}
