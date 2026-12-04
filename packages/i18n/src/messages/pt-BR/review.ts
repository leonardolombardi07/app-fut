/* The logging review: what to complete or check about a pelada's or championship's data. */
export const review = {
  'review.title': 'Assistente de dados',
  'review.open':
    'Assistente de dados: {score, select, none {nada para avaliar} other {nota {score} de 100}}, {count, plural, =0 {nada para ver} one {# item para ver} other {# itens para ver}}',
  'review.score': '{score} de 100',
  'review.score.none': 'Sem nota ainda',
  'review.band':
    '{band, select, low {Pouco registrado} fair {Dá para completar} good {Bem registrado} other {}}',
  'review.lead.session':
    'O que completar ou conferir nos dados da pelada. Cada item leva ao lugar onde se corrige.',
  'review.lead.championship':
    'O que completar ou conferir nos dados do campeonato. Cada item leva ao jogo onde se corrige.',
  'review.empty': 'Nada para avaliar ainda: a nota aparece quando houver jogo encerrado.',
  'review.allGood': 'Tudo certo. Nada para completar no nível em que os dados foram registrados.',
  'review.toCheck': '{count, plural, one {# para ver} other {# para ver}}',
  'review.more': 'Para ir além',
  'review.more.hint': 'Opcional: cada nível de registro vale. Mais detalhe rende mais estatísticas.',
  'review.how': 'Como a nota é calculada',
  'review.how.body':
    'A nota mede o que foi registrado no nível escolhido: um dia só com o total de gols também chega a 100. Um detalhe que ninguém começou (autores, minutos, escalações) vale metade, e sobe à medida que é completado. Cada contradição tira {cost} pontos.',
  'review.part':
    '{part, select, result {Resultado} presence {Presença} scorers {Autores dos gols} minutes {Minutos dos gols} lineups {Escalações} other {}}',
  'review.contradictions':
    '{count, plural, one {# contradição: menos {points} pontos} other {# contradições: menos {points} pontos}}',

  'review.item.nothingLogged': 'Nada registrado do dia',
  'review.item.nothingLogged.hint': 'Lance os gols do dia ou registre as partidas.',
  'review.item.presenceUnchecked': 'Ninguém marcado como ausente',
  'review.item.presenceUnchecked.hint':
    '{count, plural, one {O confirmado conta} other {Os # confirmados contam}} como presente. Marque quem faltou.',
  'review.item.confirmedNotPlayed': 'Confirmados fora de todas as partidas',
  'review.item.confirmedNotPlayed.hint':
    '{count, plural, one {# confirmado não aparece} other {# confirmados não aparecem}} em nenhuma escalação. Faltaram?',
  'review.item.absentButPlayed': 'Marcados como ausentes, mas jogaram',
  'review.item.absentButPlayed.hint':
    'Aparecem em escalações ou em gols. Marque que vieram ou corrija a partida.',
  'review.item.goalsWithoutScorer': 'Gols sem autor',
  'review.item.goalsWithoutScorer.hint':
    '{count, plural, one {# gol} other {# gols}} sem quem marcou.',
  'review.item.scorerNotOnSide': 'Autor no time errado',
  'review.item.scorerNotOnSide.hint':
    '{count, plural, one {# gol tem} other {# gols têm}} como autor alguém do outro time.',
  'review.item.pendingClaims': 'Gols reivindicados esperando resposta',
  'review.item.pendingClaims.hint':
    '{count, plural, one {# pedido} other {# pedidos}} de quem disse que marcou. Confirme ou recuse na partida.',
  'review.item.goalsWithoutMinute': 'Gols sem minuto',
  'review.item.goalsWithoutMinute.hint':
    '{count, plural, one {# gol} other {# gols}} sem o minuto.',
  'review.item.matchesWithoutLineups': 'Partidas sem escalação',
  'review.item.matchesWithoutLineups.hint':
    '{count, plural, one {# partida} other {# partidas}} sem quem jogou. Sem escalação, ninguém soma jogos nem vitórias.',
  'review.item.tallyAboveMatches': 'Total do dia maior que as partidas',
  'review.item.tallyAboveMatches.hint':
    'O total do dia tem {count, plural, one {# gol} other {# gols}} a mais que as partidas. Falta alguma partida ou algum gol?',
  'review.item.tallyUnnamed': 'Gols do dia sem autor',
  'review.item.tallyUnnamed.hint':
    '{count, plural, one {# gol} other {# gols}} do total sem quem marcou.',
  'review.item.logMatches': 'Registre as partidas',
  'review.item.logMatches.hint':
    'Com as partidas, saem a tabela do dia, as vitórias e quem jogou com quem.',

  'review.fix': 'Corrigir',
  'review.fix.line': 'Corrigir: {line}',
  'review.openMatch': 'Abrir',
  'review.openMatch.named': 'Abrir {match}',
  'review.markPresent': 'Veio',
  'review.markAbsent': 'Faltou',
  'review.markPresent.named': 'Marcar que {name} veio',
  'review.markAbsent.named': 'Marcar que {name} faltou',
  'review.openPresence': 'Marcar quem faltou',
  'review.openTally': 'Gols do dia',
  'review.openMatches': 'Ver partidas',
  'review.openTeams': 'Ver times',
  'review.andMore': 'e mais {count}',

  'review.day.title': 'Revisar o dia',
  'review.day.matches': 'Lances de cada partida',
  'review.day.lines': '{count, plural, =0 {Nenhum lance} one {# lance} other {# lances}}',
  'review.lines.title': 'Lances da partida',
  'review.lines.add': 'Adicionar lance',
  'review.lines.edit': 'Editar: {line}',
  'review.lines.empty': 'Nenhum lance ainda. Toque em + para adicionar qualquer um.',
} as const
