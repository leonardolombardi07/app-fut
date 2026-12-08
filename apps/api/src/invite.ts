/*
 * Who may come in while the product is not open to everyone
 * (docs/operations.md, "Invite only"). Two environment variables, read per
 * request so a deployment changes them without a build:
 *
 * - `SIGN_UP=invite`: an account becomes a player only through a claim link
 *   (an organizer's, or the operator's). Saying a name to get a new player
 *   is refused. Anything else, or unset, is open sign-up.
 * - `FOUNDERS`: the player ids, separated by commas, that may create a group
 *   while sign-up is by invitation. Unset, nobody may.
 *
 * It matters beyond tidiness: until lists are scoped to the reader
 * (`READ_SCOPE`), any player reads every list, so who gets a player is who
 * sees the data.
 */

export type SignUpWay = 'open' | 'invite'

export function signUpWay(): SignUpWay {
  return process.env.SIGN_UP === 'invite' ? 'invite' : 'open'
}

/** Whether this player may create a group here. */
export function mayFoundGroup(actor: string): boolean {
  if (signUpWay() === 'open') return true
  return (process.env.FOUNDERS ?? '')
    .split(',')
    .map((id) => id.trim())
    .includes(actor)
}
