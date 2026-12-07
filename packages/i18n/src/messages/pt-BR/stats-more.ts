/* More of the statistics screens: who counts on one day, records, points. ICU message syntax. */
export const statsMore = {
  'stats.games.help': 'Quem conta?',
  'stats.games.oneDay.title': 'Quem entra nas listas',
  'stats.games.oneDay':
    'Numa pelada só, todo mundo que jogou conta: {count, plural, =0 {ninguém ainda} one {# jogador} other {# jogadores}}. Com as escalações das partidas anotadas, dá para filtrar por quantas partidas cada um jogou no dia.',
  'stats.dayGames': 'Partidas de cada jogador',
  'stats.dayGames.short': 'Partidas',
  'stats.dayGames.all': 'Todos',
  'stats.dayGames.atLeast': 'Pelo menos quantas partidas',
  'stats.dayGames.atMost': 'No máximo quantas partidas',
  'stats.dayGames.noLimit': 'Sem limite',
  'stats.dayGames.count': '{count, plural, one {# partida} other {# partidas}}',
  'stats.dayGames.label.atLeast': 'Pelo menos {count, plural, one {# partida} other {# partidas}}',
  'stats.dayGames.label.atMost': 'Até {count, plural, one {# partida} other {# partidas}}',
  'stats.dayGames.label.between': 'De {min} a {max} partidas',
  'stats.dayGames.help':
    'Numa pelada, quem entra nas listas é contado pelas partidas que jogou no dia, nas que têm escalação anotada. Quem só aparece nos gols do dia entra apenas sem filtro.',
  'stats.dayGames.capNote':
    'Só jogadores com até {count, plural, one {# partida} other {# partidas}} no dia',
  'stats.dayGames.empty': 'Ninguém jogou esse número de partidas',
  'stats.dayGames.empty.hint': 'Mude as partidas de cada jogador para ver as listas do dia.',
  'stats.dayGames.summary':
    '{inside} de {total, plural, one {# jogador} other {# jogadores}} na faixa; o dia teve {matches, plural, one {# partida} other {# partidas}}.',

  'stats.dayRecords.hint':
    'Recordes só desta pelada, contados com as partidas do dia. Os do grupo ficam nas estatísticas do grupo.',
  'stats.record.bestMatch': 'Mais gols num jogo',
  'stats.record.unbeaten': 'Invicto por mais tempo',
  'stats.record.unbeaten.value': '{count, plural, one {# jogo} other {# jogos}} sem perder',
  'stats.record.unbeaten.detail':
    '{team}: {won, plural, one {# vitória} other {# vitórias}} e {drawn, plural, one {# empate} other {# empates}}',
  'stats.record.fastestGoal': 'Gol mais rápido',
  'stats.record.minute': 'Aos {minute} min',
  'stats.record.fastestGoal.by': '{name}, pelo {team}',

  'stats.points.of': '{points} de {max, plural, one {# ponto} other {# pontos}}',
  'stats.points.help': 'Como contam os pontos?',
  'stats.points.help.short': 'Como contam?',
  'stats.points.rule':
    'Vitória vale {won} pontos, empate vale {drawn} e derrota não vale nada. O aproveitamento é a parte dos pontos possíveis que foi feita.',
  'stats.points.yours':
    'Em {games, plural, one {# jogo} other {# jogos}} dava para fazer {max} pontos. Com {won, plural, one {# vitória} other {# vitórias}} e {drawn, plural, one {# empate} other {# empates}} vieram {points}: {rate} de aproveitamento.',
  'day.short.goals': 'Gols',
  'day.short.matches': 'Partidas',
  'day.short.assists': 'Assist.',
  'day.short.players': 'Jogadores',
  'day.short.scorers': 'Artilheiros',
  'day.short.goalsPerMatch': 'Gols/part.',
  'day.short.biggestWin': 'Maior vitória',
  'day.short.minutes': 'Jogados',
  'day.short.draws': 'Empates',
  'day.short.cards': 'Cartões',
  'day.short.yellow': 'Amarelos',
  'day.short.red': 'Vermelhos',
  'day.short.penalties': 'Pênaltis',
  'day.short.ownGoals': 'Contra',
  'day.short.saves': 'Defesas',
  'day.short.woodwork': 'Traves',
  'day.short.penaltiesMissed': 'Pên. perdidos',
  'day.short.kicksScored': 'Pên. convertidos',
  'day.short.kicksMissed': 'Pên. perdidos',
  'day.short.kickSaves': 'Def. pênaltis',
  'day.short.shootouts': 'Nos pênaltis',
  'stats.team.player': 'Jogador',
  'stats.team.sum': 'Somados',
  'stats.points.lift.title': 'O que é pp',
  'stats.points.lift':
    'pp são pontos percentuais, a diferença entre dois aproveitamentos: não são pontos de jogo somados.',
  'stats.me.trio': 'Seu trio de sempre',
  'stats.me.trio.of': 'Trio de sempre de {name}',
  'stats.me.trio.detail': 'Os três no mesmo time · {points} · {rate}',
} as const
