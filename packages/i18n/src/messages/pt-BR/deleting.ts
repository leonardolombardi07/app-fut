/*
 * Deleting things: the header action, and the question asked before it is done.
 * `bookings` is `true` where court bookings are shown (C23.7): elsewhere they are not mentioned.
 */
export const deleting = {
  'delete.more': 'Mais ações',
  'delete.keep': 'Manter',

  'delete.session.action': 'Excluir pelada',
  'delete.session.title': 'Excluir esta pelada?',
  'delete.session.description':
    '{told, select, true {Ela some para todos, com partidas, times, presenças, gols e mídia, e nada disso conta mais nas estatísticas. Quem respondeu vai saber que ela não existe mais, então não dá para desfazer.} other {Ela some para todos, com partidas, times, presenças, gols e mídia, e nada disso conta mais nas estatísticas.{bookings, select, true { Uma quadra reservada para ela é liberada.} other {}} Não dá para desfazer.}}',
  'delete.session.money':
    'Esta pelada tem lançamentos no caixa que ainda contam. Estorne-os no caixa antes de excluir: dinheiro nunca é apagado.',

  'delete.competition.action': 'Excluir campeonato',
  'delete.competition.title': 'Excluir {name}?',
  'delete.competition.description':
    'Ele some para todos, com jogos, tabela, decisões, histórico e mídia, e nada disso conta mais nas estatísticas.{bookings, select, true { Quadras reservadas para ele são liberadas.} other {}} Não dá para desfazer.',
  'delete.competition.money':
    'Este campeonato tem lançamentos no caixa que ainda contam. Estorne-os no caixa antes de excluir: dinheiro nunca é apagado.',
  'delete.competition.series':
    'Este campeonato é uma divisão de uma liga, e a próxima temporada parte dele. Não dá para excluir.',

  'delete.group.action': 'Excluir grupo',
  'delete.group.title': 'Excluir o grupo {name}?',
  'delete.group.description':
    'O grupo some para {count, plural, one {# membro} other {os # membros}}, com peladas, campeonatos e mídia. O caixa sai junto, com saldos em aberto e tudo, sem nenhum lançamento apagado.{bookings, select, true { Quadras reservadas pelo grupo são liberadas.} other {}} Os jogadores mantêm seus perfis. Não dá para desfazer.',

  'delete.venue.action': 'Excluir local',
  'delete.venue.title': 'Excluir {name}?',
  'delete.venue.description':
    '{bookings, select, true {O local some da busca, do mapa e da agenda para todos.} other {O local some da busca e do mapa para todos.}} Não dá para desfazer.',
  'delete.venue.held':
    'Uma reserva ainda segura um campo aqui. Cancele as reservas abaixo para poder excluir o local.',
  'delete.venue.held.title': '{count, plural, one {# reserva} other {# reservas}} neste local',
  'delete.venue.held.when': '{when} · {court}{weekly, select, true { · toda semana} other {}}',
  'delete.venue.held.others':
    'Quem fez a reserva, o local ou quem organiza o grupo dela também pode cancelar.',
  'delete.venue.inUse':
    '{bookings, select, true {Peladas, dias fixos, campeonatos ou reservas usam este local.} other {Peladas, dias fixos ou campeonatos usam este local.}} Só dá para excluir um local que ninguém usa.',

  'delete.match.title': 'Descartar esta partida?',
  'delete.match.description':
    'O placar, os gols e os lances deixam de contar em tudo. Ela continua na lista da pelada como descartada. Não dá para desfazer.',

  'delete.invite.action': 'Encerrar link',
  'delete.invite.title': 'Encerrar este link de convite?',
  'delete.invite.description':
    'O link para de funcionar agora. Quem já entrou por ele continua no grupo. Não dá para desfazer: se precisar, crie outro link.',
} as const
