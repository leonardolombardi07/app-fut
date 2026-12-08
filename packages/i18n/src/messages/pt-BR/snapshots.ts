/* Attribute snapshots: saving from a table, and each player's history of saves. */
export const snapshots = {
  'snapshot.bulk.title': 'Editando atributos',
  'snapshot.bulk.count':
    '{count, plural, one {# pessoa alterada, ainda não salva} other {# pessoas alteradas, ainda não salvas}}',
  'snapshot.bulk.hint': 'Tudo é salvo junto, com a mesma data.',
  'snapshot.bulk.conflicts':
    '{count, plural, one {# já foi alterado} other {# já foram alterados}} por outra pessoa desde que você começou; salvar fica com os seus números.',
  'snapshot.bulk.save': 'Salvar',
  'snapshot.bulk.discard': 'Descartar',
  'snapshot.discard.title': 'Descartar as mudanças?',
  'snapshot.discard.confirm': 'Descartar',
  'snapshot.leave.title': 'Sair sem salvar?',
  'snapshot.leave.confirm': 'Descartar e sair',
  'snapshot.unsaved':
    '{count, plural, one {A mudança em # pessoa ainda não foi salva.} other {As mudanças em # pessoas ainda não foram salvas.}}',
  'snapshot.stay': 'Continuar editando',
  'snapshot.sheet.description':
    'O que mudar aqui entra na edição da tabela e é salvo junto com o resto.',
  'snapshot.sheet.done': 'Pronto',
  'snapshot.pending': 'Não salvo: era {from}',
  'championship.area.players': 'Jogadores',
  'competition.players.title': 'Jogadores dos times',
  'competition.players.empty': 'Nenhum time tem jogadores ainda.',
  'snapshot.history.title': 'Histórico de atributos',
  'snapshot.history.open': 'Ver histórico',
  'snapshot.history.hint':
    'Cada vez que os atributos são salvos fica uma versão com a data. A diferença é sempre contra a versão anterior.',
  'snapshot.history.what': 'Atributo no gráfico',
  'snapshot.history.details': 'Detalhes de {group}',
  'snapshot.history.compare': 'Comparar com',
  'snapshot.history.compare.choose': 'Escolha alguém',
  'snapshot.history.compare.remove': 'Tirar {name} da comparação',
  'snapshot.history.compare.full': 'Até duas pessoas na comparação',
  'snapshot.history.legend': 'Legenda',
  'snapshot.history.saves': 'Versões',
  'snapshot.history.count':
    '{count, plural, =0 {Nenhuma versão salva} one {# versão} other {# versões}}',
  'snapshot.history.empty': 'Os atributos ainda não foram salvos nenhuma vez.',
  'snapshot.history.current': 'Hoje: {value}',
  'snapshot.history.initial': 'Nota inicial',
  'snapshot.history.initial.description': 'Como entrou no grupo, antes de qualquer edição.',
  'snapshot.history.first': 'Primeira nota',
  'snapshot.history.unchanged': 'Salvo sem mudanças',
  'snapshot.history.by': 'por {names}',
  'snapshot.history.batch':
    '{count, plural, one {salvo junto com mais # pessoa} other {salvo junto com mais # pessoas}}',
  'snapshot.history.live': 'editado ao vivo',
  'snapshot.history.move': '{from} → {to}',
  'snapshot.history.unknown': 'Sem nota de {attribute} para mostrar no gráfico.',
} as const
