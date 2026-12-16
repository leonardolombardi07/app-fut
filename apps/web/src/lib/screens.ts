import { macacosIds, seedIds, type Persona } from '@repo/mocks/ids'
import { bookingsShown } from './unfinished'

/*
 * Every screen of the app, by area of the product, for the dev screen
 * index. A new screen is listed here.
 */

type ScreenEntry = {
  /** Dev-facing name, English. */
  title: string
  path: string
  /** Who the screen is meant for. */
  persona: Persona
  /** Public screens need no persona and are reachable by link alone. */
  public?: boolean
  /** The address opens a side panel, which on a phone is a sheet covering the screen. */
  wideOnly?: boolean
}

export type ScreenGroup = { slice: string; screens: ScreenEntry[] }

const group = `/app/grupo/${seedIds.group}`
const nextSession = `/app/pelada/${seedIds.nextSession}`
const lastSession = `/app/pelada/${seedIds.lastSession}`
const unrecorded = `/app/pelada/${seedIds.unrecordedSession}`
const emptyGroup = `/app/grupo/${seedIds.emptyGroup}`
const realGroup = `/app/grupo/${macacosIds.group}`

export const screenGroups: ScreenGroup[] = [
  {
    slice: '1. Group, invite links, import, confirmations, entry policies',
    screens: [
      { title: 'Entry page', path: '/', persona: 'organizer', public: true },
      { title: 'Privacy policy', path: '/privacidade', persona: 'guest', public: true },
      { title: 'Terms of use', path: '/termos', persona: 'guest', public: true },
      /* Real API only: the prototype sends these to /app. */
      {
        title: 'Sign in: email link and providers (real API only)',
        path: '/entrar',
        persona: 'guest',
        public: true,
      },
      {
        title: 'Sign in: confirm the emailed link (real API only)',
        path: '/entrar/confirmar',
        persona: 'guest',
        public: true,
      },
      {
        title: 'Sign in: say your name, a new account (real API only)',
        path: '/entrar/perfil',
        persona: 'guest',
        public: true,
      },
      {
        title: 'Sign in: claim a profile an organizer added (real API only)',
        path: '/entrar/vincular',
        persona: 'guest',
        public: true,
      },
      {
        title: 'Sign in: ask to have your data erased (real API only)',
        path: '/entrar/apagar',
        persona: 'guest',
        public: true,
      },
      {
        title: 'Connect an assistant: consent for an MCP client (real API only)',
        path: '/conectar',
        persona: 'guest',
        public: true,
      },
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
      { title: 'Group home (organizer)', path: group, persona: 'organizer' },
      { title: 'Group home (player)', path: group, persona: 'player' },
      { title: 'Group home (guest)', path: group, persona: 'guest' },
      {
        title: 'Empty group: home (start every workflow here)',
        path: emptyGroup,
        persona: 'organizer',
      },
      {
        title: 'Real group (imported from the old app): home',
        path: realGroup,
        persona: 'macacos',
      },
      ...[
        'peladas',
        'jogadores?vista=lista',
        'jogadores?vista=tabela',
        'jogadores?aba=geral',
        'jogadores?aba=rankings',
      ].map((area) => ({
        title: `Real group: ${area}`,
        path: `${realGroup}/${area}`,
        persona: 'macacos' as const,
      })),
      ...['peladas', 'jogadores', 'caixa', 'campeonatos', 'jogadores?aba=geral'].map((area) => ({
        title: `Empty group: ${area}`,
        path: `${emptyGroup}/${area}`,
        persona: 'organizer' as const,
      })),
      {
        title: 'Você: week, groups, the rest (organizer)',
        path: '/app/voce',
        persona: 'organizer',
      },
      { title: 'Você (goalkeeper)', path: '/app/voce', persona: 'goalkeeper' },
      { title: 'Você (in no group)', path: '/app/voce', persona: 'newcomer' },
      {
        title: 'Você: statistics across groups',
        path: '/app/voce/estatisticas',
        persona: 'macacos',
      },
      {
        title: 'Você: every game played, across groups',
        path: '/app/voce/estatisticas?aba=jogos',
        persona: 'organizer',
      },
      {
        title: 'Real group: statistics, Você, game by game',
        path: `${realGroup}/jogadores?aba=voce&ver=jogos`,
        persona: 'macacos',
      },
      { title: 'Entry: opens the last group, or Você', path: '/app', persona: 'organizer' },
      { title: 'Sessions of the group', path: `${group}/peladas`, persona: 'organizer' },
      {
        title: "The group's fixed pelada link: opens its pelada of the moment",
        path: `${group}/pelada`,
        persona: 'player',
      },
      {
        title: "The group's fixed pelada link, no day yet: opens its peladas",
        path: `${emptyGroup}/pelada`,
        persona: 'organizer',
      },
      {
        title: "The group's fixed pelada link, someone outside the group",
        path: `${group}/pelada`,
        persona: 'newcomer',
      },
      { title: 'Session detail', path: nextSession, persona: 'organizer' },
      { title: 'Session detail (player)', path: nextSession, persona: 'player' },
      {
        title: 'Jogadores: Atributos, by width (list on a phone, table on a wide window)',
        path: `${group}/jogadores`,
        persona: 'organizer',
      },
      {
        title: 'Jogadores: Atributos as the list (was Ranking geral)',
        path: `${group}/jogadores?vista=lista`,
        persona: 'organizer',
      },
      {
        title: 'Jogadores: Atributos as the list (member)',
        path: `${group}/jogadores?vista=lista`,
        persona: 'player',
      },
      {
        title: 'Jogadores: Atributos as the attribute table',
        path: `${group}/jogadores?vista=tabela`,
        persona: 'organizer',
      },
      { title: 'Group page (overview)', path: `${group}/sobre`, persona: 'player' },
      { title: 'Group page: days', path: `${group}/sobre?aba=dias`, persona: 'organizer' },
      { title: 'Group page: rotation', path: `${group}/sobre?aba=rodizio`, persona: 'organizer' },
      {
        title: 'Group page: organizers',
        path: `${group}/sobre?aba=organizadores`,
        persona: 'organizer',
      },
      { title: 'Group page: fees', path: `${group}/sobre?aba=valores`, persona: 'organizer' },
      { title: 'Group page: look', path: `${group}/sobre?aba=visual`, persona: 'organizer' },
      {
        title: 'Group page: access',
        path: `${group}/sobre?aba=autorizacoes`,
        persona: 'organizer',
      },
      {
        title: 'Group page: caixa summary',
        path: `${group}/sobre?aba=caixa`,
        persona: 'organizer',
      },
      {
        title: 'Group page: access, as a player',
        path: `${group}/sobre?aba=autorizacoes`,
        persona: 'player',
      },
      { title: 'Create group', path: '/app/grupo/novo', persona: 'organizer' },
      {
        title: 'Jogadores: Coletivo (the overview of everyone)',
        path: `${group}/jogadores?aba=geral`,
        persona: 'organizer',
      },
      {
        title: 'Jogadores: Rankings, by width (list on a phone, table on a wide window)',
        path: `${group}/jogadores?aba=rankings`,
        persona: 'organizer',
      },
      {
        title: "Jogadores: Rankings as the leaders' boards",
        path: `${group}/jogadores?aba=rankings&vista=lideres`,
        persona: 'organizer',
      },
      {
        title: 'Jogadores: Rankings as the list of one statistic',
        path: `${group}/jogadores?aba=rankings&vista=lista&ordem=assists`,
        persona: 'player',
      },
      {
        title: 'Quem subiu e quem caiu: everyone ranked by rise and fall (from the group home)',
        path: `${group}/jogadores/evolucao`,
        persona: 'organizer',
      },
      {
        title: 'Quem subiu e quem caiu: one detail over all time',
        path: `${group}/jogadores/evolucao?periodo=tudo&atributo=finishing&lado=cairam`,
        persona: 'player',
      },
      {
        title: 'Old table address (opens Rankings on its table)',
        path: `${group}/jogadores?aba=tabela`,
        persona: 'organizer',
      },
      {
        title: 'Old Ranking geral address (redirects to the Atributos list)',
        path: `${group}/ranking`,
        persona: 'organizer',
      },
      {
        title: 'Old Elenco address (redirects to Jogadores)',
        path: `${group}/elenco`,
        persona: 'organizer',
      },
      {
        title: 'Old statistics address (redirects to Jogadores)',
        path: `${group}/estatisticas?aba=rankings`,
        persona: 'organizer',
      },
      { title: 'Venue page', path: '/app/local/venue-aterro', persona: 'player' },
      { title: 'Venue page (editable)', path: '/app/local/venue-aterro', persona: 'organizer' },
      {
        title: 'Venue (claimed): overview as its manager',
        path: `/app/local/${macacosIds.venue}`,
        persona: 'macacos',
      },
      /* The bookings area's, listed only where it is shown (`@/lib/unfinished`). */
      ...(bookingsShown
        ? ([
            {
              title: 'Venue agenda: week, as its manager (requests to answer)',
              path: `/app/local/${macacosIds.venue}/agenda`,
              persona: 'macacos',
            },
            {
              title: 'Venue agenda: as an organizer asking for a court',
              path: `/app/local/${macacosIds.venue}/agenda`,
              persona: 'organizer',
            },
            {
              title: 'Venue agenda: unclaimed venue, booking for a pelada',
              path: '/app/local/venue-lagoa/agenda?sessao=session-domingo',
              persona: 'organizer',
            },
            {
              title: 'Venue agenda: read only',
              path: '/app/local/venue-aterro/agenda',
              persona: 'player',
            },
          ] satisfies ScreenEntry[])
        : []),
      {
        title: 'Venue courts and prices',
        path: `/app/local/${macacosIds.venue}/campos`,
        persona: 'macacos',
      },
      {
        title: 'Venue team: staff and managers',
        path: `/app/local/${macacosIds.venue}/equipe`,
        persona: 'macacos',
      },
      {
        title: 'Venue photos',
        path: `/app/local/${macacosIds.venue}/midia`,
        persona: 'macacos',
      },
    ],
  },
  {
    slice: '2. Session-day board and ledger',
    screens: [
      { title: 'Session-day board', path: `${nextSession}/ao-vivo`, persona: 'organizer' },
      { title: 'Teams (suggestion)', path: `${nextSession}/times`, persona: 'organizer' },
      { title: 'Teams (read-only)', path: `${lastSession}/times`, persona: 'player' },
      { title: 'Teams (rotation)', path: `${unrecorded}/times`, persona: 'organizer' },
      {
        title: 'Teams (by match)',
        path: `${lastSession}/times?ver=partidas`,
        persona: 'organizer',
      },
      { title: 'Team page', path: `${lastSession}/times/team-1-blue`, persona: 'organizer' },
      { title: 'Team page (player)', path: `${lastSession}/times/team-1-blue`, persona: 'player' },
      {
        title: 'Mano a mano (page, from a session)',
        path: `${group}/comparar?a=player-rafa&b=player-gabriel&sessao=${seedIds.nextSession}`,
        persona: 'organizer',
      },
      { title: 'Mano a mano (nobody chosen)', path: `${group}/comparar`, persona: 'player' },
      { title: 'Retrospective: your year', path: `${group}/retrospectiva`, persona: 'player' },
      {
        title: 'Retrospective: another player, a chosen year',
        path: `${group}/retrospectiva?jogador=player-gabriel&ano=2026`,
        persona: 'organizer',
      },
      {
        title: 'Retrospective: real group',
        path: `${realGroup}/retrospectiva`,
        persona: 'macacos',
      },
      {
        title: 'Retrospective: nothing played yet',
        path: `${emptyGroup}/retrospectiva`,
        persona: 'organizer',
      },
      {
        title: 'Session players and attributes',
        path: `${nextSession}/jogadores`,
        persona: 'organizer',
      },
      { title: 'Session players (player)', path: `${nextSession}/jogadores`, persona: 'player' },
      { title: 'Matches (detailed)', path: `${lastSession}/partidas`, persona: 'organizer' },
      { title: 'Matches (nothing recorded)', path: `${unrecorded}/partidas`, persona: 'organizer' },
      {
        title: 'Matches (day total only)',
        path: `/app/pelada/${seedIds.tallySession}/partidas`,
        persona: 'organizer',
      },
      {
        title: 'Match (events and substitution)',
        path: `${lastSession}/partidas/${seedIds.detailedMatch}`,
        persona: 'organizer',
      },
      {
        title: 'Match (player)',
        path: `${lastSession}/partidas/${seedIds.detailedMatch}`,
        persona: 'player',
      },
      { title: 'Scoreboard mode (TV)', path: `${nextSession}/placar`, persona: 'organizer' },
      { title: 'Ledger (organizer)', path: `${group}/caixa`, persona: 'organizer' },
    ],
  },
  {
    slice: '3. Ratings, stats, profiles, polls',
    screens: [
      {
        title: 'Abilities deck (flip cards, guessing game)',
        path: `${group}/habilidades`,
        persona: 'player',
      },
      {
        title: 'Real group: abilities deck (40 cards)',
        path: `${realGroup}/habilidades`,
        persona: 'macacos',
      },
      {
        title: 'Empty group: abilities deck',
        path: `${emptyGroup}/habilidades`,
        persona: 'organizer',
      },
      {
        title: 'Group affinity (organizer: list, matrix from desktop)',
        path: `${group}/jogadores?aba=afinidade`,
        persona: 'organizer',
      },
      {
        title: 'Real group: affinity matrix',
        path: `${realGroup}/jogadores?aba=afinidade`,
        persona: 'macacos',
      },
      {
        title: 'Empty group: affinity',
        path: `${emptyGroup}/jogadores?aba=afinidade`,
        persona: 'organizer',
      },
      {
        title: 'Player profile with attribute editor',
        path: '/app/jogador/player-gabriel',
        persona: 'organizer',
      },
      {
        title: 'Recap of a day logged as a total',
        path: `/app/pelada/${seedIds.tallySession}/resenha`,
        persona: 'player',
      },
      {
        title: 'Player profile and rating breakdown',
        path: '/app/jogador/player-gabriel',
        persona: 'player',
      },
      {
        title: 'Player profile: playstyles',
        path: '/app/jogador/player-rafa?aba=habilidades',
        persona: 'player',
      },
      {
        title: 'Player profile: playstyles (organizer)',
        path: '/app/jogador/player-rafa?aba=habilidades',
        persona: 'organizer',
      },
      {
        title: 'Player profile: attributes',
        path: '/app/jogador/player-gabriel?aba=atributos',
        persona: 'player',
      },
      {
        title: 'Player profile: stats and days played',
        path: '/app/jogador/player-gabriel?aba=estatisticas',
        persona: 'player',
      },
      {
        title: 'Player profile: similar players',
        path: '/app/jogador/player-gabriel?aba=parecidos',
        persona: 'player',
      },
      {
        title: 'Player profile: reviews (player)',
        path: '/app/jogador/player-rafa?aba=avaliacoes',
        persona: 'player',
      },
      {
        title: 'Player profile: reviews and who reviewed (organizer)',
        path: '/app/jogador/player-rafa?aba=avaliacoes',
        persona: 'organizer',
      },
      {
        title: 'Player profile: too few reviews to show',
        path: '/app/jogador/player-diego?aba=avaliacoes',
        persona: 'player',
      },
      {
        title: 'Recap and best-player poll',
        path: `/app/pelada/${seedIds.lastSession}/resenha`,
        persona: 'player',
      },
      {
        title: 'Statistics of one pelada (Jogadores, player)',
        path: `/app/pelada/${seedIds.lastSession}/jogadores?aba=geral`,
        persona: 'player',
      },
      {
        title: 'Jogadores of one pelada: Atributos (organizer)',
        path: `/app/pelada/${seedIds.lastSession}/jogadores`,
        persona: 'organizer',
      },
      ...(
        [
          ['Rankings as the table', 'aba=rankings&vista=tabela'],
          ["Rankings as the leaders' boards", 'aba=rankings&vista=lideres'],
          ['Voce', 'aba=voce'],
          ['Mano a mano', 'aba=duelo'],
          ['Destaques', 'aba=destaques'],
          ['Rankings', 'aba=rankings'],
          ['Afinidade of who comes', 'aba=afinidade'],
        ] as const
      ).map(([title, query]) => ({
        title: `Jogadores of one pelada: ${title}`,
        path: `/app/pelada/${seedIds.lastSession}/jogadores?${query}`,
        persona: 'organizer' as const,
      })),
      {
        title: 'Jogadores of a day logged as a tally only: Coletivo',
        path: `/app/pelada/${seedIds.tallySession}/jogadores?aba=geral`,
        persona: 'organizer',
      },
      {
        title: 'Statistics of one pelada (old address, redirects to Jogadores Coletivo)',
        path: `/app/pelada/${seedIds.lastSession}/estatisticas`,
        persona: 'player',
      },
      {
        title: 'Media of one pelada (photos, videos and notes)',
        path: `/app/pelada/${seedIds.lastSession}/midia`,
        persona: 'organizer',
      },
      {
        title: 'Media viewer over a pelada (a photo with notes)',
        path: `/app/pelada/${seedIds.lastSession}/midia?m=media-1`,
        persona: 'player',
      },
      {
        title: 'Caixa of one pelada',
        path: `/app/pelada/${seedIds.lastSession}/caixa`,
        persona: 'organizer',
      },
      {
        title: 'Player caixa tab',
        path: '/app/jogador/player-gabriel?aba=caixa',
        persona: 'organizer',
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
      { title: 'Championships', path: `${group}/campeonatos`, persona: 'organizer' },
      {
        title: 'Championship (organizer)',
        path: `/app/campeonatos/${seedIds.competition}`,
        persona: 'organizer',
      },
      {
        title: 'New championship: "De qual grupo?" (the groups organized, and none)',
        path: '/app/campeonatos/novo',
        persona: 'organizer',
      },
      {
        title: 'New championship of a group (stepped)',
        path: `/app/campeonatos/novo?grupo=${seedIds.group}`,
        persona: 'organizer',
      },
      {
        title: 'New championship of no group (a group is made for it, with its address)',
        path: '/app/campeonatos/novo?grupo=nenhum',
        persona: 'newcomer',
      },
      ...(
        [
          ['Table', 'tabela'],
          ['Games', 'jogos'],
          ['Schedule (Gantt)', 'agenda'],
          ['Teams board', 'times'],
          ['Jogadores: Atributos (the attribute table of who plays it)', 'jogadores'],
          ['Jogadores: Coletivo', 'jogadores?aba=geral'],
          ['Jogadores: Rankings as the table', 'jogadores?aba=rankings&vista=tabela'],
          ['Jogadores: Voce', 'jogadores?aba=voce'],
          ['Jogadores: Mano a mano', 'jogadores?aba=duelo'],
          ['Jogadores: Destaques', 'jogadores?aba=destaques'],
          ['Jogadores: Rankings, with scorers and discipline', 'jogadores?aba=rankings'],
          ['Jogadores: Afinidade of who plays it', 'jogadores?aba=afinidade'],
          ['Scorers (old address, redirects to Jogadores Rankings)', 'artilharia'],
          ['Discipline (old address, redirects to Jogadores Rankings)', 'disciplina'],
          ['Statistics (old address, redirects to Jogadores Coletivo)', 'estatisticas'],
          ['Caixa of the championship', 'caixa'],
          ['Media of the championship', 'midia'],
          ['History', 'historico'],
          ['Rules, read-only (editing is in the settings sheet)', 'regras'],
          ['Format builder and rulings', 'formato'],
        ] as const
      ).map(([title, area]) => ({
        title: `League: ${title}`,
        path: `/app/campeonatos/${seedIds.competition}/${area}`,
        persona: 'organizer' as const,
      })),
      {
        title: 'League: team page (formations, lineup, strengths, games)',
        path: `/app/campeonatos/${seedIds.competition}/times/cup-catete`,
        persona: 'organizer',
      },
      {
        title: 'League: a game played (lines, lineups, reforcos, dates)',
        path: `/app/campeonatos/${seedIds.competition}/jogos/${seedIds.competition}.liga.cup-botafogo~cup-lapa`,
        persona: 'organizer',
      },
      {
        title: 'League: a game ahead (rosters, reforcos asked for it)',
        path: `/app/campeonatos/${seedIds.competition}/jogos/${seedIds.competition}.liga.cup-aterro~cup-lapa`,
        persona: 'organizer',
      },
      {
        title: 'Knockout bracket (organizer)',
        path: `/app/campeonatos/${seedIds.knockout}/chave`,
        persona: 'organizer',
      },
      {
        title: 'World Cup style: groups',
        path: `/app/campeonatos/${seedIds.worldCup}/tabela`,
        persona: 'organizer',
      },
      {
        title: 'World Cup style: overview (player)',
        path: `/app/campeonatos/${seedIds.worldCup}`,
        persona: 'player',
      },
      {
        title: 'League overview with notices (player)',
        path: `/app/campeonatos/${seedIds.competition}`,
        persona: 'player',
      },
      {
        title: 'Swiss system: table and pairing',
        path: `/app/campeonatos/${seedIds.swiss}/tabela`,
        persona: 'organizer',
      },
      {
        title: 'Double elimination: upper and lower brackets',
        path: `/app/campeonatos/${seedIds.doubleElimination}/chave`,
        persona: 'organizer',
      },
      {
        title: 'League of divisions: seasons and the next one',
        path: `/app/ligas/${seedIds.series}`,
        persona: 'organizer',
      },
      {
        title: 'Division table with promotion and relegation',
        path: `/app/campeonatos/${seedIds.seriesSecond}/tabela`,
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
      {
        title: 'Public championship page, by its own address',
        path: `/c/${seedIds.competitionAddress}`,
        persona: 'guest',
        public: true,
      },
      {
        title: "A pelada's shared address (opens the pelada for a member)",
        path: `/p/${seedIds.nextSession}`,
        persona: 'organizer',
      },
      {
        title: "A pelada's own address, as a stranger sees it (its name alone)",
        path: `/p/${seedIds.nextSessionAddress}`,
        persona: 'guest',
        public: true,
      },
    ],
  },
  {
    slice: '6. Trust layer and cross-group discovery',
    screens: [
      { title: 'Discover feed (organizer)', path: '/app/descobrir', persona: 'organizer' },
      { title: 'Discover feed (player)', path: '/app/descobrir', persona: 'player' },
      { title: 'Discover feed (goalkeeper)', path: '/app/descobrir', persona: 'goalkeeper' },
      {
        title: 'Discover, a call in the panel',
        wideOnly: true,
        path: '/app/descobrir?ver=call-domingo-goleiro',
        persona: 'goalkeeper',
      },
      {
        title: 'Discover, a championship call in the panel',
        wideOnly: true,
        path: '/app/descobrir?ver=call-verao-times',
        persona: 'player',
      },
      {
        title: 'Reforcos: applicants and players free to play',
        path: '/app/descobrir?aba=reforcos',
        persona: 'organizer',
      },
      {
        title: 'Reforcos, comparing applicants',
        wideOnly: true,
        path: `/app/descobrir?aba=reforcos&jogador=${encodeURIComponent(
          JSON.stringify(['player-renan', 'player-davi', 'player-yuri']),
        )}`,
        persona: 'organizer',
      },
      { title: 'My profile and verifications', path: '/app/perfil', persona: 'guest' },
      { title: 'Goalkeeper agenda', path: '/app/goleiro', persona: 'goalkeeper' },
      {
        title: 'Hire a goalkeeper for a pelada (organizer)',
        path: `${nextSession}/goleiro`,
        persona: 'organizer',
      },
      {
        title: 'A pelada goalkeeper offer (goalkeeper)',
        path: '/app/pelada/session-domingo/goleiro',
        persona: 'goalkeeper',
      },
    ],
  },
]
