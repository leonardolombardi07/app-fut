import { type ComponentProps } from 'react'
import { WithBonds } from '../compare/mano-a-mano'
import { useContenders } from '../compare/use-contenders'
import { Duel } from '../stats/duel'
import { type PlayersMember } from './scope'

type DuelProps = Omit<ComponentProps<typeof Duel>, 'bonds' | 'skills'>

/**
 * The duel tab: Mano a mano with its radar and its ties. In a file of its own
 * so the screen loads it only once the tab is opened, or fetched when idle.
 * The attributes and the ties are the group's: someone from outside (a
 * pelada's guest, an open championship's player) compares numbers only.
 */
export function DuelTab({ member, ...duel }: { member: PlayersMember | undefined } & DuelProps) {
  return member === undefined ? (
    <Duel {...duel} skills={undefined} />
  ) : (
    <MemberDuel member={member} {...duel} />
  )
}

function MemberDuel({ member, ...duel }: { member: PlayersMember } & DuelProps) {
  /* Attributes are the group's: the duel shows them to its people only, as /comparar does. */
  const contenders = useContenders(member.groupId, member.insights)
  return (
    <WithBonds groupId={member.groupId} insights={member.insights}>
      {(bonds) => (
        <Duel {...duel} skills={contenders} {...(bonds === undefined ? {} : { bonds })} />
      )}
    </WithBonds>
  )
}
