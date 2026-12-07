import { type ComponentProps } from 'react'
import { WithBonds } from '../compare/mano-a-mano'
import { useContenders } from '../compare/use-contenders'
import { Duel } from '../stats/duel'
import { type PlayersMember } from './scope'

type DuelProps = Omit<ComponentProps<typeof Duel>, 'bonds' | 'skills'>

/**
 * The duel tab, in a file of its own so it loads with the tab (or when idle).
 * Someone from outside the group compares numbers only.
 */
export function DuelTab({ member, ...duel }: { member: PlayersMember | undefined } & DuelProps) {
  return member === undefined ? (
    <Duel {...duel} skills={undefined} />
  ) : (
    <MemberDuel member={member} {...duel} />
  )
}

function MemberDuel({ member, ...duel }: { member: PlayersMember } & DuelProps) {
  const contenders = useContenders(member.groupId, member.insights)
  return (
    <WithBonds groupId={member.groupId} insights={member.insights}>
      {(bonds) => (
        <Duel {...duel} skills={contenders} {...(bonds === undefined ? {} : { bonds })} />
      )}
    </WithBonds>
  )
}
