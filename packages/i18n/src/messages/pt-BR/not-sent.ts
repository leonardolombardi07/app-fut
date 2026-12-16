/*
 * Actions a device kept for more than thirty days without sending them: the
 * outbox stops and lists them, for the person to send again or discard.
 */
export const notSent = {
  'notSent.title': 'Ações não enviadas',
  /** Read before acting: discarding loses the action for good. */
  'notSent.about':
    '{count, plural, one {Esta ação esperou} other {Estas ações esperaram}} mais de 30 dias por conexão e não {count, plural, one {foi enviada} other {foram enviadas}}. Envie de novo se ainda vale, ou descarte.',
  'notSent.madeAt': 'Feita em {at, date, medium}, {at, time, short}',
  'notSent.sendAgain': 'Enviar de novo',
  'notSent.sendAgainNamed': 'Enviar de novo: {action}',
  'notSent.discard': 'Descartar',
  'notSent.discardNamed': 'Descartar: {action}',
  /** An action stored by another version of the app, whose kind this one does not know. */
  'notSent.command.other': 'Uma ação',
  'notSent.command.recordGoal': 'Gol',
  'notSent.command.recordOwnGoal': 'Gol contra',
  'notSent.command.recordCard': 'Cartão',
  'notSent.command.recordSubstitution': 'Substituição',
  'notSent.command.recordMoment': 'Lance marcado',
  'notSent.command.recordClock': 'Relógio da partida',
  'notSent.command.recordPeriod': 'Tempo da partida',
  'notSent.command.recordShootout': 'Disputa de pênaltis',
  'notSent.command.recordKick': 'Cobrança de pênalti',
  'notSent.command.amendKick': 'Correção de uma cobrança',
  'notSent.command.voidEvent': 'Anulação de um lance',
  'notSent.command.amendEvent': 'Correção de um lance',
  'notSent.command.markPresence': 'Presença',
  'notSent.command.answerSession': 'Resposta na lista',
  'notSent.command.changeTeams': 'Mudança nos times',
  'notSent.command.planNextMatch': 'Próxima partida',
  'notSent.command.createTeamDraft': 'Novo rascunho de times',
  'notSent.command.createCompetitionTeamDraft': 'Novo rascunho de times do campeonato',
  'notSent.command.changeTeamDraft': 'Mudança num rascunho de times',
  'notSent.command.renameTeamDraft': 'Nome de um rascunho de times',
  'notSent.command.removeTeamDraft': 'Remoção de um rascunho de times',
  'notSent.command.restoreTeamDraft': 'Volta de um rascunho de times',
  'notSent.command.setAttributes': 'Atributos de um jogador',
  'notSent.command.setPlaystyles': 'Estilos de jogo de um jogador',
  'notSent.command.startSessionMatch': 'Começo de uma partida',
  'notSent.command.finishMatch': 'Fim de um jogo',
  'notSent.command.reopenMatch': 'Volta a um jogo encerrado',
  'notSent.command.changeCompetitionPlayers': 'Inscritos no campeonato',
  /*
   * Actions made with no connection that the server refused when it came
   * back (a game that could not start, what was logged in it, its end):
   * kept to be read, never sent again.
   */
  'notSent.refused.title': 'Ações não aceitas',
  /** Read before acting: discarding forgets them on this device. */
  'notSent.refused.about':
    '{count, plural, one {Esta ação foi feita} other {Estas ações foram feitas}} sem conexão e o servidor não {count, plural, one {a aceitou} other {as aceitou}} quando a conexão voltou: o jogo já não podia começar ou terminar (outro estava em jogo, ou a pelada foi encerrada). Confira o que ficou de fora e registre de novo, se for o caso.',
}
