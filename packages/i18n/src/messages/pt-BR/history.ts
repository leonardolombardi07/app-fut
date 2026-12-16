/*
 * A player's history match by match, and the person's own statistics across
 * every group ("Você"). Kept apart from the group's statistics: these read one
 * person, never a ranking.
 */
export const history = {
  'matchHistory.view': 'Resumo ou partidas',
  'matchHistory.view.summary': 'Resumo',
  'matchHistory.view.games': 'Partidas',

  'matchHistory.filter': 'Filtrar as partidas',
  'matchHistory.filter.all': 'Todos',
  'matchHistory.filter.won': 'Vitórias',
  'matchHistory.filter.drawn': 'Empates',
  'matchHistory.filter.lost': 'Derrotas',
  'matchHistory.filter.scored': 'Com gol',
  'matchHistory.filter.assisted': 'Com assistência',
  'matchHistory.filter.empty': 'Nenhuma partida com este filtro',
  'matchHistory.filter.clear': 'Ver todas as partidas',
  'matchHistory.summary':
    '{days, plural, one {# dia de pelada} other {# dias de pelada}} · {games, plural, =0 {nenhuma partida com escalação} one {# partida} other {# partidas}}',
  'matchHistory.empty': 'Nenhuma partida finalizada ainda',
  'matchHistory.empty.hint':
    'As partidas aparecem aqui quando terminam, com o dia em que foram jogadas.',

  'matchHistory.day.session': 'Pelada',
  'matchHistory.day.undated': 'Sem data',
  'matchHistory.day.games':
    '{kind, select, session {{count, plural, one {# partida} other {# partidas}}} other {{count, plural, one {# jogo} other {# jogos}}}} de {total}',
  'matchHistory.day.bothSides':
    '{count, plural, one {# deles pelos dois lados} other {# deles pelos dois lados}}',
  'matchHistory.day.goals': '{count, plural, one {# gol} other {# gols}}',
  'matchHistory.day.assists': '{count, plural, one {# assistência} other {# assistências}}',
  /* A day known by the presence list or by the day's total: nothing says which matches. */
  'matchHistory.day.noMatches': 'Presença registrada, sem as partidas de quem jogou.',
  'matchHistory.day.totalOnly': 'Gols do total do dia: a pelada não registrou em quais partidas.',
  'matchHistory.day.open.session': 'Abrir a pelada',
  'matchHistory.day.open.competition': 'Ver o campeonato',

  'matchHistory.match.open': 'Abrir a partida: {home} {homeGoals} x {awayGoals} {away}',
  'matchHistory.match.noLineup': 'Sem escalação',
  'matchHistory.match.noLineup.hint':
    '{kind, select, session {A partida cita o jogador, mas sem escalação não conta como partida.} other {O jogo cita o jogador, mas sem escalação não conta como jogo.}}',
  'matchHistory.match.goals': '{count, plural, one {# gol} other {# gols}}',
  'matchHistory.match.assists': '{count, plural, one {# assistência} other {# assistências}}',
  'matchHistory.match.ownGoals': '{count, plural, one {# gol contra} other {# gols contra}}',
  'matchHistory.match.cards': '{count, plural, one {# cartão} other {# cartões}}',
  'matchHistory.match.keeper': 'No gol',
  'matchHistory.result.won': 'Vitória',
  'matchHistory.result.drawn': 'Empate',
  'matchHistory.result.lost': 'Derrota',

  'matchHistory.recent.title': 'Últimas partidas',
  'matchHistory.recent.all': 'Ver todos',
  'matchHistory.recent.none': 'Nenhuma partida com escalação neste período.',

  'career.title': 'Suas estatísticas',
  'career.tabs': 'Visões das suas estatísticas',
  'career.group': 'Grupo',
  'career.group.all': 'Todos os grupos',
  'career.kicker.all': 'Em todos os grupos',
  'career.byGroup.title': 'Por grupo',
  'career.byGroup.hint': 'Onde você jogou no período. Cada grupo abre os seus números lá dentro.',
  'career.byGroup.other': 'Campeonatos sem grupo',
  'career.byGroup.days': '{count, plural, one {# dia de pelada} other {# dias de pelada}}',
  'career.byGroup.open': 'Abrir no grupo',
  'career.byGroup.left': 'Você saiu em {date}',
  'career.byGroup.leftUndated': 'Você saiu deste grupo',
  'career.byGroup.guest': 'Você jogou como convidado',
  'career.tile.noGames': 'Sem jogos com escalação',
  'career.tile.days':
    '{sessions, plural, one {# pelada} other {# peladas}}{competitions, plural, =0 {} one { e # campeonato} other { e # campeonatos}}',
  'career.tile.run': 'vitórias seguidas',
  'career.tile.untimed': 'Nenhum jogo cronometrado',
  'career.tile.timed':
    'em {count, plural, one {# jogo cronometrado} other {# jogos cronometrados}}',
  'career.tile.perGame': '{value} por jogo',
  'career.empty.title': 'Você ainda não tem jogos registrados',
  'career.empty.hint':
    'Quando uma pelada ou um campeonato seu terminar, seus números aparecem aqui, somando todos os grupos.',
  'career.period.empty': 'Nada seu neste período',

  'you.numbers.title': 'Em todos os grupos',
  'you.numbers.hint': 'Desde o primeiro jogo',
  'you.numbers.open': 'Estatísticas',
  'you.numbers.games': 'Jogos',
  'you.numbers.none': 'Seus números aparecem aqui depois da primeira partida finalizada.',
} as const
