/* Statistics and caixa inside a pelada, a championship and a player. ICU message syntax. */
export const embedded = {
  'embedded.stats': 'Estatísticas',
  'embedded.ledger': 'Caixa',
  'embedded.stats.session.empty': 'Nada anotado ainda',
  'embedded.stats.session.emptyHint':
    'Os números aparecem com o primeiro jogo encerrado ou com os gols do dia.',
  'embedded.stats.competition.empty': 'Nenhum jogo terminado ainda',
  'embedded.stats.competition.emptyHint':
    'Artilharia, rankings e destaques aparecem com o primeiro resultado.',
  'embedded.stats.inGroup': 'Ver nas estatísticas do grupo',
  'embedded.stats.session.hint':
    'Os números desta pelada, com as mesmas regras das estatísticas do grupo.',
  'embedded.stats.competition.hint':
    'Os números deste campeonato, com as mesmas regras das estatísticas do grupo.',
  'embedded.ledger.inGroup': 'Abrir no caixa do grupo',
  'embedded.ledger.session.hint':
    'O que foi gasto e cobrado nesta pelada, e quem ainda deve o quê.',
  'embedded.ledger.competition.hint':
    'O que foi gasto e cobrado neste campeonato, e quem ainda deve o quê.',
  'embedded.ledger.player.hint':
    'Tudo o que envolve {name} no caixa do grupo: o que deve, o que tem a receber e cada lançamento.',
  'embedded.ledger.player.hidden': 'O caixa do grupo não mostra o dinheiro dos outros para você.',
  'embedded.ledger.none': 'O caixa é só para quem é do grupo.',
  'embedded.ledger.noGroup': 'Este campeonato não é de um grupo, então não tem caixa.',
  'embedded.ledger.spent': 'Gasto',
  'embedded.ledger.charged': 'Cobrado',
  'embedded.ledger.pending': 'Falta pagar',
  'embedded.ledger.perHead': 'Por pessoa',
  'embedded.ledger.perHead.detail':
    '{count, plural, one {# pessoa dividiu} other {# pessoas dividiram}}',
  'embedded.ledger.position': 'Saldo no caixa',
  'embedded.ledger.position.owes': 'Deve {amount}',
  'embedded.ledger.position.owed': 'Tem {amount} a receber',
  'embedded.ledger.position.even': 'Em dia',
  'embedded.ledger.fees': 'Mensalidades e avulsos',
  'embedded.ledger.fees.detail': '{paid} de {total} {total, plural, one {paga} other {pagas}}',
  'embedded.ledger.activity': 'Lançamentos',
  'embedded.ledger.empty': 'Nada lançado ainda',
  'embedded.ledger.empty.session': 'Divida a quadra, o goleiro ou outra despesa desta pelada.',
  'embedded.ledger.empty.competition':
    'Lance a inscrição, a arbitragem, a premiação ou outra despesa.',
  'embedded.ledger.empty.player': 'Nenhum lançamento envolve este jogador.',
  'embedded.ledger.splitCourt': 'Dividir a quadra',
  'embedded.ledger.goalkeeper': 'Pagar goleiro',
  'embedded.ledger.referee': 'Arbitragem',
  'embedded.ledger.otherExpense': 'Outra despesa',
} as const
