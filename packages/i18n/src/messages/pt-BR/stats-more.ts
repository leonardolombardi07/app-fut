/* Wave 3 additions to the statistics screens. ICU message syntax. */
export const statsMore = {
  'stats.games.help': 'Quem conta?',

  'ranking.tab.attributes': 'Atributos',
  'ranking.tab.position': 'Posição',
  'ranking.tab.assists': 'Assistências',
  'ranking.tab.presence': 'Presença',
  'ranking.attribute': 'Atributo',
  'ranking.line': 'Posição',
  'ranking.row.assists': '{count, plural, one {# assistência} other {# assistências}}',
  'ranking.row.presence': '{count, plural, one {# pelada} other {# peladas}}',
  'ranking.empty.rating': 'Ninguém do grupo tem nota ainda.',
  'ranking.empty.position': 'Ninguém com nota nesta posição ainda.',

  'stats.points.of': '{points} de {max, plural, one {# ponto} other {# pontos}}',
  'stats.points.help': 'Como contam os pontos?',
  'stats.points.rule':
    'Vitória vale {won} pontos, empate vale {drawn} e derrota não vale nada. O aproveitamento é a parte dos pontos possíveis que foi feita.',
  'stats.points.yours':
    'Em {games, plural, one {# jogo} other {# jogos}} dava para fazer {max} pontos. Com {won, plural, one {# vitória} other {# vitórias}} e {drawn, plural, one {# empate} other {# empates}} vieram {points}: {rate} de aproveitamento.',
  'stats.me.trio': 'Seu trio de sempre',
  'stats.me.trio.of': 'Trio de sempre de {name}',
  'stats.me.trio.detail': 'Os três no mesmo time · {points} · {rate}',
} as const
