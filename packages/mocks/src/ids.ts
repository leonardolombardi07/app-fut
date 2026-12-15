/*
 * The seed's well-known ids and the personas, with no code behind them: the app
 * reads these to pick who it acts as and where it opens, without loading the
 * mock server or the seed (which stay behind a dynamic import).
 */

export const macacosIds = {
  group: 'group-macacos',
  venue: 'venue-macacos',
  court: 'court-macacos-1',
  secondCourt: 'court-macacos-2',
  /** The business that runs the venue: its page is claimed, and the admin manages it. */
  club: 'club-macacos',
  /**
   * The group's one admin in the export: who the "act as" switcher becomes.
   * The seed's organizer is an admin of the group too (`seed.ts`).
   */
  admin: 'pLkl1reQXfAEZhAaqb3f',
} as const

/** The people the "act as" switcher can impersonate. */
export const personas = {
  organizer: 'player-leo',
  player: 'player-pedro',
  guest: 'player-vini',
  goalkeeper: 'player-tiago',
  /** Just signed up: in no group, on no list. */
  newcomer: 'player-nina',
  /** The admin of the group brought over from another app's shape (`macacos/seed.ts`). */
  macacos: macacosIds.admin,
} as const
export type Persona = keyof typeof personas

export const seedIds = {
  group: 'group-quinta',
  otherGroup: 'group-domingo',
  /**
   * Just created by the organizer, who is its only member: no peladas, money,
   * championships or history. A blank slate to walk every workflow by hand.
   */
  emptyGroup: 'group-vazia',
  nextSession: 'session-next',
  /** The next pelada's own address, `/p/{it}`: a stranger sees its name and picture there. */
  nextSessionAddress: 'quinta-no-aterro',
  lastSession: 'session-past-1',
  /** A rotation match with minutes, a substitution, an own goal, cards and moments. */
  detailedMatch: 'match-1-2',
  /** One match with a bench and substitutions. */
  singleMatchSession: 'session-past-2',
  /** Logged as a day's total only. */
  tallySession: 'session-past-5',
  /** Played two days ago and nothing written down. */
  unrecordedSession: 'session-unrecorded',
  invite: 'quinta-aterro',
  expiredInvite: 'convite-antigo',
  groupInvite: 'grupo-quinta',
  competition: 'copa-do-aterro',
  /** The Copa's own address, `/c/{it}`: having one is what publishes it. */
  competitionAddress: 'copa-aterro',
  knockout: 'mata-mata-do-aterro',
  /**
   * Its ids have production's shape (UUIDs, as the app mints them), so its
   * game ids run past 100 characters like a real championship's (C27.20).
   */
  worldCup: '5b0e7c3a-8d41-4f6e-9a27-3c1d9e8f6b42',
  swiss: 'suico-do-aterro',
  doubleElimination: 'repescagem-do-aterro',
  /** A league of two divisions whose first season is over. */
  series: 'liga-do-aterro',
  seriesFirst: 'liga-aterro-serie-a-2026',
  seriesSecond: 'liga-aterro-serie-b-2026',
  /** A league that has not started: its call asks for teams. */
  summerCup: 'copa-de-verao',
} as const
