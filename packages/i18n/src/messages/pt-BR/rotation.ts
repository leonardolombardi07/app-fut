/*
 * The rules a group, or one pelada, prepares its next match by
 * (architecture.md section 18, "Rotation rules"): the "Rodízio" block of the group's Sobre page
 * and the "Rodízio" part of a pelada's settings. Explanations are read behind
 * each control's "?".
 */
export const rotation = {
  'rotation.title': 'Rodízio',
  'rotation.about': 'Sobre o rodízio',
  'rotation.about.text':
    'O rodízio do grupo vale para toda pelada nova; cada pelada pode mudar o seu. Estas regras só preparam a próxima partida: quem aparece escolhido quando você abre a tela. Nada começa sozinho, e na hora dá para mudar tudo com um toque.',
  'rotation.followGroup': 'Seguir as regras do grupo',
  'rotation.followGroup.help':
    'Desligue para a pelada de hoje ter regras próprias. As do grupo não mudam.',
  'rotation.rule': 'Quando a partida acaba',
  'rotation.rule.winnerStays': 'Quem ganha fica',
  'rotation.rule.bothOut': 'Saem os dois',
  'rotation.rule.rematch': 'Mesmos times',
  'rotation.rule.help':
    'O que costuma acontecer ao fim de cada partida. Quem ganha fica: o vencedor joga de novo e o próximo time entra. Saem os dois: entram os dois próximos. Mesmos times: os dois times jogam de novo, e quem está de fora reveza.',
  'rotation.draw': 'Se empatar',
  'rotation.draw.longerLeaves': 'Sai quem estava há mais tempo',
  'rotation.draw.newerLeaves': 'Sai quem entrou por último',
  'rotation.draw.bothOut': 'Saem os dois',
  'rotation.draw.ask': 'Perguntar na hora',
  'rotation.draw.penalties': 'Decide nos pênaltis',
  'rotation.draw.goldenGoal': 'Gol de ouro',
  'rotation.draw.help':
    'Quem continua em campo depois de um empate. Perguntar na hora serve também para pênaltis ou par ou ímpar: decidam lá e toquem em quem ficou. Se os dois times entraram juntos, o app pergunta. No fim de um jogo empatado a tela sempre pergunta e dá para decidir na prorrogação, no gol de ouro ou nos pênaltis; Decide nos pênaltis e Gol de ouro só colocam essa forma em primeiro. Quem vencer fica.',
  'rotation.winLimit': 'Limite de vitórias seguidas',
  'rotation.winLimit.count': 'Vitórias seguidas',
  'rotation.winLimit.less': 'Uma vitória a menos',
  'rotation.winLimit.more': 'Uma vitória a mais',
  'rotation.winLimit.help':
    'Depois de tantas vitórias seguidas, o time sai mesmo ganhando, para todo mundo jogar: quem perdeu fica e enfrenta o próximo da fila. Só vale quando há um time esperando.',
  'rotation.goalLimit': 'Partida acaba por gols',
  'rotation.goalLimit.help':
    'A partida acaba quando um time chega a esse número de gols. Se a pelada tem tempo de partida, vale o que vier primeiro: o tempo ou os gols. Nada acaba sozinho: a tela avisa e oferece encerrar, como quando o tempo acaba. Dá para mudar o número de uma partida só durante o jogo.',
  'rotation.goalLimit.goals': 'Gols para acabar',
  'rotation.goalLimit.less': 'Um gol a menos',
  'rotation.goalLimit.more': 'Um gol a mais',
  'rotation.goalLimit.firstOwn': 'Primeira partida com outro número',
  'rotation.goalLimit.firstOwn.help':
    'A primeira partida do dia vai até outro número de gols, por exemplo 3 enquanto as outras vão até 2.',
  'rotation.goalLimit.first': 'Gols na primeira partida',
  'rotation.goalLimit.summary':
    '{first, select, same {Até {goals, plural, one {# gol} other {# gols}}} other {Até {goals, plural, one {# gol} other {# gols}}, a primeira até {first}}}',
  'rotation.onlyWinnerStays':
    'Só vale quando, em "Quando a partida acaba", a escolha é "Quem ganha fica".',
  'rotation.leaves': 'Quem sai do time',
  'rotation.leaves.byHand': 'Escolho na hora',
  'rotation.leaves.mostPlayed': 'Quem jogou mais partidas',
  'rotation.leaves.random': 'Sorteio',
  'rotation.leaves.longestOn': 'Quem está há mais tempo em campo',
  'rotation.leaves.help':
    'Vale quando só uma parte do time sai, por exemplo quando entram dois de fora. Escolho na hora: você toca em quem sai. Quem jogou mais partidas: sai quem mais jogou hoje. Quem está há mais tempo em campo: sai quem joga há mais partidas seguidas. Sorteio: o app sorteia. No empate entre dois, o app sorteia e avisa. Goleiro só sai por último. Na tela da próxima partida dá pra mudar só pra aquela vez.',
  'rotation.enters': 'Quem entra da fila',
  'rotation.enters.line': 'Ordem da fila',
  'rotation.enters.byHand': 'Escolho na hora',
  'rotation.enters.leastPlayed': 'Quem jogou menos partidas',
  'rotation.enters.random': 'Sorteio',
  'rotation.enters.help':
    'Ordem da fila: entra primeiro quem está há mais tempo de fora e, no empate, quem jogou menos. Quem jogou menos partidas: entra quem menos jogou hoje e, no empate, o app sorteia e avisa. Sorteio: o app sorteia entre quem está de fora. Escolho na hora: você toca em quem entra. Na tela da próxima partida dá pra mudar só pra aquela vez, e também quantos entram.',
} as const
