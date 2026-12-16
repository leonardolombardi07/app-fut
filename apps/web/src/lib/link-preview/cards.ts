import { type MessageKey } from '@repo/i18n'

/*
 * The share cards: one per kind of page, each a picture and the words a chat
 * app shows beside it when nothing of the page itself may be said (a screen
 * behind sign-in) or is known (the API did not answer). A card names no
 * group, person, score or amount.
 *
 * A card wears the register of the screen it opens: the celebration register
 * for the scoreboard, recaps, rankings, media and championship tables, the
 * calm one for everything else, and always where money, people (a player may
 * be a minor), discipline or sign-in are near.
 *
 * Plain data, small enough for the first script: the head of every page reads
 * it. The pictures are files (`public/og`, listed in `cards.gen.ts`), drawn by
 * `scripts/share-cards.ts` with the templates of `share-image.tsx`: run it
 * again after changing a card or its texts.
 */

export type Register = 'celebration' | 'calm'

type Card = {
  register: Register
  /** The page's name: the picture's kicker and the preview's title. */
  title: MessageKey
  /** Drawn large on the picture. */
  headline: MessageKey
  /** The preview's text, and the picture's last line. */
  description: MessageKey
}

export const cards = {
  /* The site's own card: the landing page, and any page with no card of its own. */
  brand: {
    register: 'celebration',
    title: 'landing.kicker',
    headline: 'app.name',
    description: 'meta.tagline',
  },
  /* The same in the calm register: sign-in, the policy and the terms. */
  plain: {
    register: 'calm',
    title: 'landing.kicker',
    headline: 'app.name',
    description: 'meta.tagline',
  },
  session: {
    register: 'calm',
    title: 'meta.session.overview.title',
    headline: 'meta.card.session.headline',
    description: 'meta.card.session.description',
  },
  invite: {
    register: 'calm',
    title: 'meta.card.invite.title',
    headline: 'meta.card.invite.headline',
    description: 'meta.invite.description',
  },
  scoreboard: {
    register: 'celebration',
    title: 'meta.session.scoreboard.title',
    headline: 'meta.card.scoreboard.headline',
    description: 'meta.card.scoreboard.description',
  },
  recap: {
    register: 'celebration',
    title: 'meta.session.recap.title',
    headline: 'meta.card.recap.headline',
    description: 'meta.card.recap.description',
  },
  stats: {
    register: 'celebration',
    title: 'meta.card.stats.title',
    headline: 'meta.card.stats.headline',
    description: 'meta.card.stats.description',
  },
  media: {
    register: 'celebration',
    title: 'meta.card.media.title',
    headline: 'meta.card.media.headline',
    description: 'meta.card.media.description',
  },
  competition: {
    register: 'celebration',
    title: 'meta.competition.overview.title',
    headline: 'meta.card.competition.headline',
    /* The public page's words: no discipline on the celebration card. */
    description: 'meta.public.competition.description',
  },
  /* A championship's calm side: its teams, players, rules and discipline. */
  teams: {
    register: 'calm',
    title: 'meta.competition.overview.title',
    headline: 'meta.card.teams.headline',
    description: 'meta.card.teams.description',
  },
  group: {
    register: 'calm',
    title: 'meta.card.group.title',
    headline: 'meta.card.group.headline',
    description: 'meta.group.description',
  },
  ledger: {
    register: 'calm',
    title: 'meta.card.ledger.title',
    headline: 'meta.card.ledger.headline',
    description: 'meta.card.ledger.description',
  },
  player: {
    register: 'calm',
    title: 'meta.player.title',
    headline: 'meta.card.player.headline',
    description: 'meta.card.player.description',
  },
  venue: {
    register: 'calm',
    title: 'meta.venue.title',
    headline: 'meta.card.venue.headline',
    description: 'meta.venue.description',
  },
  keeper: {
    register: 'calm',
    title: 'meta.card.keeper.title',
    headline: 'meta.card.keeper.headline',
    description: 'meta.card.keeper.description',
  },
  discover: {
    register: 'calm',
    title: 'meta.discover.title',
    headline: 'meta.card.discover.headline',
    description: 'meta.discover.description',
  },
} as const satisfies Record<string, Card>

export type CardName = keyof typeof cards

export const cardNames = Object.keys(cards) as readonly CardName[]

/** The site's two cards say the product's name, not a page's. */
export function isSiteCard(name: CardName): boolean {
  return name === 'brand' || name === 'plain'
}

/*
 * The signed-in area's addresses, by what each screen is. Its screens render
 * in the browser only, so the server answers a chat app with the area's own
 * head: this is how that head tells a scoreboard from a caixa. First match
 * wins; an address none names gets the calm `plain` card, never volt.
 */
const appCards: readonly (readonly [RegExp, CardName])[] = [
  [/^\/app\/(pelada|grupo|campeonatos)\/[^/]+\/caixa(\/|$)/, 'ledger'],
  [/^\/app\/pelada\/[^/]+\/(placar|partidas\/[^/]+)(\/|$)/, 'scoreboard'],
  [/^\/app\/pelada\/[^/]+\/resenha(\/|$)/, 'recap'],
  [/^\/app\/(pelada|campeonatos|local|campo)\/[^/]+\/midia(\/|$)/, 'media'],
  [/^\/app\/pelada\/[^/]+\/goleiro(\/|$)/, 'keeper'],
  [/^\/app\/pelada\/[^/]+\/estatisticas(\/|$)/, 'stats'],
  [/^\/app\/pelada\//, 'session'],
  /* The group's fixed link to its pelada of the moment. */
  [/^\/app\/grupo\/[^/]+\/pelada(\/|$)/, 'session'],
  [
    /^\/app\/grupo\/[^/]+\/(estatisticas|ranking|retrospectiva|comparar|habilidades|jogadores\/evolucao)(\/|$)/,
    'stats',
  ],
  [/^\/app\/grupo\//, 'group'],
  [/^\/app\/campeonatos\/[^/]+\/(disciplina|regras|formato|times|jogadores)(\/|$)/, 'teams'],
  /* Not the form that makes one: nothing of a championship is there yet. */
  [/^\/app\/(campeonatos|ligas)\/(?!novo(\/|$))[^/]+/, 'competition'],
  [/^\/app\/(local|campo)\//, 'venue'],
  [/^\/app\/goleiro(\/|$)/, 'keeper'],
  [/^\/app\/descobrir(\/|$)/, 'discover'],
  [/^\/app\/jogador\//, 'player'],
  [/^\/app\/voce\/estatisticas(\/|$)/, 'stats'],
  [/^\/app\/(voce|perfil)(\/|$)/, 'plain'],
]

/** The card of a signed-in screen, by its address. */
export function appCard(pathname: string): CardName {
  return appCards.find(([pattern]) => pattern.test(pathname))?.[1] ?? 'plain'
}
