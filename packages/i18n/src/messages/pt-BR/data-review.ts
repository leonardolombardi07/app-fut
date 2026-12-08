/* The logging review: what to complete or check about a pelada's or championship's data. */
export const dataReview = {
  'dataReview.title': 'Assistente de dados',
  'dataReview.open':
    'Assistente de dados: {score, select, none {nada para avaliar} other {nota {score} de 100}}, {count, plural, =0 {nada para ver} one {# item para ver} other {# itens para ver}}',
  'dataReview.score': '{score} de 100',
  'dataReview.score.none': 'Sem nota ainda',
  'dataReview.band':
    '{band, select, low {Pouco registrado} fair {Dá para completar} good {Bem registrado} other {}}',
  'dataReview.lead.session':
    'O que completar ou conferir nos dados da pelada. Cada item leva ao lugar onde se corrige.',
  'dataReview.lead.championship':
    'O que completar ou conferir nos dados do campeonato. Cada item leva ao jogo onde se corrige.',
  'dataReview.empty': 'Nada para avaliar ainda: a nota aparece quando houver jogo encerrado.',
  'dataReview.allGood':
    'Tudo certo. Nada para completar no nível em que os dados foram registrados.',
  'dataReview.toCheck': '{count, plural, one {# para ver} other {# para ver}}',
  'dataReview.more': 'Para ir além',
  'dataReview.more.hint':
    'Opcional: cada nível de registro vale. Mais detalhe rende mais estatísticas.',
  'dataReview.how': 'Como a nota é calculada',
  'dataReview.how.body':
    'A nota mede o que foi registrado no nível escolhido: um dia só com o total de gols também chega a 100. Um detalhe que ninguém começou (autores, minutos, escalações) vale metade, e sobe à medida que é completado. Cada contradição tira {cost} pontos.',
  'dataReview.part':
    '{part, select, result {Resultado} presence {Presença} scorers {Autores dos gols} minutes {Minutos dos gols} lineups {Escalações} other {}}',
  'dataReview.contradictions':
    '{count, plural, one {# contradição: menos {points} pontos} other {# contradições: menos {points} pontos}}',

  'dataReview.item.nothingLogged': 'Nada registrado do dia',
  'dataReview.item.nothingLogged.hint': 'Lance os gols do dia ou registre as partidas.',
  'dataReview.item.presenceUnchecked': 'Ninguém marcado como ausente',
  'dataReview.item.presenceUnchecked.hint':
    '{count, plural, one {O confirmado conta como presente} other {Os # confirmados contam como presentes}}. Marque quem faltou.',
  'dataReview.item.confirmedNotPlayed': 'Confirmados fora de todas as partidas',
  'dataReview.item.confirmedNotPlayed.hint':
    '{count, plural, one {# confirmado não aparece} other {# confirmados não aparecem}} em nenhuma escalação. Faltaram?',
  'dataReview.item.absentButPlayed': 'Marcados como ausentes, mas jogaram',
  'dataReview.item.absentButPlayed.hint':
    'Aparecem em escalações ou em gols. Marque que vieram ou corrija a partida.',
  'dataReview.item.goalsWithoutScorer': 'Gols sem autor',
  'dataReview.item.goalsWithoutScorer.hint':
    '{count, plural, one {# gol} other {# gols}} sem quem marcou.',
  'dataReview.item.scorerNotOnSide': 'Autor no time errado',
  'dataReview.item.scorerNotOnSide.hint':
    '{count, plural, one {# gol tem} other {# gols têm}} como autor alguém do outro time.',
  'dataReview.item.pendingClaims': 'Gols reivindicados esperando resposta',
  'dataReview.item.pendingClaims.hint':
    '{count, plural, one {# pedido} other {# pedidos}} de quem disse que marcou. Confirme ou recuse na partida.',
  'dataReview.item.goalsWithoutMinute': 'Gols sem minuto',
  'dataReview.item.goalsWithoutMinute.hint':
    '{count, plural, one {# gol} other {# gols}} sem o minuto.',
  'dataReview.item.matchesWithoutLineups': 'Partidas sem escalação',
  'dataReview.item.matchesWithoutLineups.hint':
    '{count, plural, one {# partida} other {# partidas}} sem quem jogou. Sem escalação, ninguém soma jogos nem vitórias.',
  'dataReview.item.pastGoalLimit': 'Partidas que passaram do limite de gols',
  'dataReview.item.pastGoalLimit.hint':
    '{count, plural, one {# partida ia} other {# partidas iam}} até um número de gols, e um time tem mais que isso. Algum gol é de outra partida?',
  'dataReview.item.tallyAboveMatches': 'Total do dia maior que as partidas',
  'dataReview.item.tallyAboveMatches.hint':
    'O total do dia tem {count, plural, one {# gol} other {# gols}} a mais que as partidas. Falta alguma partida ou algum gol?',
  'dataReview.item.tallyUnnamed': 'Gols do dia sem autor',
  'dataReview.item.tallyUnnamed.hint':
    '{count, plural, one {# gol} other {# gols}} do total sem quem marcou.',
  'dataReview.item.logMatches': 'Registre as partidas',
  'dataReview.item.logMatches.hint':
    'Com as partidas, saem a tabela do dia, as vitórias e quem jogou com quem.',

  'dataReview.fix': 'Corrigir',
  'dataReview.pool.teams': 'Nos dois times',
  'dataReview.markPresent': 'Veio',
  'dataReview.markAbsent': 'Faltou',
  'dataReview.markPresent.named': 'Marcar que {name} veio',
  'dataReview.markAbsent.named': 'Marcar que {name} faltou',
  'dataReview.openPresence': 'Marcar quem faltou',
  'dataReview.openTally': 'Gols do dia',
  'dataReview.openMatches': 'Ver partidas',

  'dataReview.day.title': 'Revisar o dia',
  'dataReview.day.matches': 'Lances de cada partida',
  'dataReview.day.lines': '{count, plural, =0 {Nenhum lance} one {# lance} other {# lances}}',
  'dataReview.lines.title': 'Lances da partida',
  'dataReview.lines.add': 'Adicionar lance',
  'dataReview.lines.empty': 'Nenhum lance ainda. Toque em + para adicionar qualquer um.',
} as const
