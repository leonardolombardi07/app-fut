import { seedIds, type Persona } from '@repo/mocks'

/*
 * Every screen of the skeleton, by slice of the product spec. Used by the dev
 * screen index and by the route-walk test, so a screen cannot exist without
 * being listed and checked.
 */

export type ScreenEntry = {
  /** Dev-facing name, English. */
  title: string
  path: string
  /** Who the screen is meant for; the route-walk test opens it as this persona. */
  persona: Persona
  /** Public screens need no persona and are reachable by link alone. */
  public?: boolean
}

export type ScreenGroup = { slice: string; screens: ScreenEntry[] }

const group = `/app/grupo/${seedIds.group}`
const nextSession = `/app/jogo/${seedIds.nextSession}`

export const screenGroups: ScreenGroup[] = [
  {
    slice: '1. Group, invite links, import, confirmations, entry policies',
    screens: [
      { title: 'Entry page', path: '/', persona: 'organizer', public: true },
      { title: 'Invite link (open)', path: `/i/${seedIds.invite}`, persona: 'guest', public: true },
      {
        title: 'Group invite (asks for a phone)',
        path: `/i/${seedIds.groupInvite}`,
        persona: 'guest',
        public: true,
      },
      {
        title: 'Invite link (expired)',
        path: `/i/${seedIds.expiredInvite}`,
        persona: 'guest',
        public: true,
      },
      { title: 'Home (organizer)', path: '/app', persona: 'organizer' },
      { title: 'Home (player)', path: '/app', persona: 'player' },
      { title: 'Home (guest)', path: '/app', persona: 'guest' },
      { title: 'Session detail', path: nextSession, persona: 'organizer' },
      { title: 'Roster', path: `${group}/elenco`, persona: 'organizer' },
      { title: 'Paste list (AI import)', path: `${group}/importar`, persona: 'organizer' },
      { title: 'Group settings and entry policy', path: `${group}/ajustes`, persona: 'organizer' },
      { title: 'Create group', path: '/app/grupo/novo', persona: 'organizer' },
      { title: 'More menu', path: '/app/mais', persona: 'organizer' },
      { title: 'Venue page', path: '/app/quadra/venue-aterro', persona: 'player' },
    ],
  },
  {
    slice: '2. Session-day board and ledger',
    screens: [
      { title: 'Session-day board', path: `${nextSession}/quadra`, persona: 'organizer' },
      { title: 'Scoreboard mode (TV)', path: `${nextSession}/placar`, persona: 'organizer' },
      { title: 'Ledger (organizer)', path: `${group}/caixa`, persona: 'organizer' },
    ],
  },
  {
    slice: '3. Ratings, stats, profiles, polls',
    screens: [
      { title: 'Ranking', path: `${group}/ranking`, persona: 'player' },
      {
        title: 'Player profile and rating breakdown',
        path: '/app/jogador/player-gabriel',
        persona: 'player',
      },
      {
        title: 'Recap and best-player poll',
        path: `/app/jogo/${seedIds.lastSession}/resenha`,
        persona: 'player',
      },
    ],
  },
  {
    slice: '4. Pix collection, reminders, payment policies',
    screens: [{ title: 'Ledger (player, pay by Pix)', path: `${group}/caixa`, persona: 'player' }],
  },
  {
    slice: '5. Championships',
    screens: [
      { title: 'Championships', path: '/app/campeonatos', persona: 'organizer' },
      {
        title: 'Championship (organizer)',
        path: `/app/campeonatos/${seedIds.competition}`,
        persona: 'organizer',
      },
      {
        title: 'Knockout bracket (organizer)',
        path: `/app/campeonatos/${seedIds.knockout}`,
        persona: 'organizer',
      },
      {
        title: 'Public knockout page',
        path: `/c/${seedIds.knockout}`,
        persona: 'guest',
        public: true,
      },
      {
        title: 'Public championship page',
        path: `/c/${seedIds.competition}`,
        persona: 'guest',
        public: true,
      },
    ],
  },
  {
    slice: '6. Trust layer and cross-group discovery',
    screens: [
      { title: 'Discover (organizer)', path: '/app/descobrir', persona: 'organizer' },
      { title: 'Discover (goalkeeper)', path: '/app/descobrir', persona: 'goalkeeper' },
      { title: 'My profile and verifications', path: '/app/perfil', persona: 'guest' },
      { title: 'Goalkeeper agenda', path: '/app/goleiro', persona: 'goalkeeper' },
    ],
  },
]
