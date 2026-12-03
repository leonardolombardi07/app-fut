/*
 * A player's history match by match, and the person's own statistics across
 * every group ("Você"). Kept apart from the group's statistics: these read one
 * person, never a ranking.
 */
export const history = {
  'matchHistory.view': 'O que ver dos seus números',
  'matchHistory.view.summary': 'Resumo',
  'matchHistory.view.games': 'Jogos',

  'matchHistory.filter': 'Filtrar os jogos',
  'matchHistory.filter.all': 'Todos',
  'matchHistory.filter.won': 'Vitórias',
  'matchHistory.filter.drawn': 'Empates',
  'matchHistory.filter.lost': 'Derrotas',
  'matchHistory.filter.scored': 'Com gol',
  'matchHistory.filter.assisted': 'Com assistência',
  'matchHistory.filter.empty': 'Nenhum jogo com este filtro',
  'matchHistory.filter.clear': 'Ver todos os jogos',
  'matchHistory.summary':
    '{days, plural, one {# dia de jogo} other {# dias de jogo}} · {games, plural, =0 {nenhum jogo com escalação} one {# jogo} other {# jogos}}',
  'matchHistory.empty': 'Nenhum jogo neste período',
  'matchHistory.empty.hint':
    'Os dias aparecem aqui quando a pelada ou o campeonato termina, com cada jogo que foi registrado.',

  'matchHistory.day.session': 'Pelada',
  'matchHistory.day.undated': 'Sem data',
  'matchHistory.day.games': '{count, plural, one {# jogo} other {# jogos}} de {total}',
  'matchHistory.day.bothSides':
    '{count, plural, one {# deles pelos dois lados} other {# deles pelos dois lados}}',
  'matchHistory.day.goals': '{count, plural, one {# gol} other {# gols}}',
  'matchHistory.day.assists': '{count, plural, one {# assistência} other {# assistências}}',
  /* A day known by the presence list or by the day's total: nothing says which matches. */
  'matchHistory.day.noMatches': 'Presença registrada, sem os jogos de quem jogou.',
  'matchHistory.day.totalOnly': 'Gols do total do dia: a pelada não registrou em quais jogos.',
  'matchHistory.day.open.session': 'Abrir a pelada',
  'matchHistory.day.open.competition': 'Ver o campeonato',

  'matchHistory.match.open': 'Abrir o jogo: {home} {homeGoals} x {awayGoals} {away}',
  'matchHistory.match.noLineup': 'Sem escalação',
  'matchHistory.match.noLineup.hint':
    'O jogo cita o jogador, mas sem escalação não conta como jogo.',
  'matchHistory.match.goals': '{count, plural, one {# gol} other {# gols}}',
  'matchHistory.match.assists': '{count, plural, one {# assistência} other {# assistências}}',
  'matchHistory.match.ownGoals': '{count, plural, one {# gol contra} other {# gols contra}}',
  'matchHistory.match.cards': '{count, plural, one {# cartão} other {# cartões}}',
  'matchHistory.match.keeper': 'No gol',
  'matchHistory.result.won': 'Vitória',
  'matchHistory.result.drawn': 'Empate',
  'matchHistory.result.lost': 'Derrota',

  'matchHistory.more': 'Mostrar mais dias',
  'matchHistory.more.left': '{count, plural, one {Falta # dia} other {Faltam # dias}}',

  'matchHistory.recent.title': 'Últimos jogos',
  'matchHistory.recent.all': 'Ver todos',
  'matchHistory.recent.none': 'Nenhum jogo com escalação neste período.',

  'career.title': 'Suas estatísticas',
  'career.tabs': 'Visões das suas estatísticas',
  'career.group': 'Grupo',
  'career.group.all': 'Todos os grupos',
  'career.kicker.all': 'Em todos os grupos',
  'career.byGroup.title': 'Por grupo',
  'career.byGroup.hint': 'Onde você jogou no período. Cada grupo abre os seus números lá dentro.',
  'career.byGroup.other': 'Campeonatos sem grupo',
  'career.byGroup.days': '{count, plural, one {# dia de jogo} other {# dias de jogo}}',
  'career.byGroup.open': 'Abrir no grupo',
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

  'you.numbers.title': 'Seus números',
  'you.numbers.hint': 'Somando todos os grupos, desde o primeiro jogo',
  'you.numbers.open': 'Estatísticas',
  'you.numbers.games': 'Jogos',
  'you.numbers.none': 'Seus números aparecem aqui depois da primeira pelada terminada.',
} as const
