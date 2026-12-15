/*
 * Who may come in while the product is not open to everyone
 * (docs/operations.md, "Invite only"). Two environment variables, read per
 * request so a deployment changes them without a build:
 *
 * - `SIGN_UP=invite`: an account becomes a player only through a claim link
 *   (an organizer's, or the operator's). Saying a name to get a new player
 *   is refused. Any other value, empty included, is open sign-up, as
 *   before. Unset is `invite`: a deployment that forgets the variable stays
 *   closed. Local runs, the rehearsal and previews set `open`.
 * - `FOUNDERS`: the player ids, separated by commas, that may create a group
 *   while sign-up is by invitation. Unset, nobody may.
 *
 * Reads follow the four read rules on every request (`scope.ts`); sign-up
 * stays by invitation until stage D2 (docs/roadmap.md).
 */

export type SignUpWay = 'open' | 'invite'

export function signUpWay(): SignUpWay {
  const way = process.env.SIGN_UP
  return way === undefined || way === 'invite' ? 'invite' : 'open'
}

/** Whether this player may create a group here. */
export function mayFoundGroup(actor: string): boolean {
  if (signUpWay() === 'open') return true
  return (process.env.FOUNDERS ?? '')
    .split(',')
    .map((id) => id.trim())
    .includes(actor)
}
