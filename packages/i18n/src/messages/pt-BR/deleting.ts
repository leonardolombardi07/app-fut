/* Deleting things: the header action, and the question asked before it is done. */
export const deleting = {
  'delete.more': 'Mais ações',
  'delete.keep': 'Manter',

  'delete.session.action': 'Excluir pelada',
  'delete.session.title': 'Excluir esta pelada?',
  'delete.session.description':
    '{told, select, true {Ela some para todos, com partidas, times, presenças, gols e mídia, e nada disso conta mais nas estatísticas. Quem respondeu vai saber que ela não existe mais, então não dá para desfazer.} other {Ela some para todos, com partidas, times, presenças, gols e mídia, e nada disso conta mais nas estatísticas. Uma quadra reservada para ela é liberada. Nada é apagado de vez: dá para desfazer logo em seguida.}}',
  'delete.session.money':
    'Esta pelada tem lançamentos no caixa que ainda contam. Estorne-os no caixa antes de excluir: dinheiro nunca é apagado.',

  'delete.competition.action': 'Excluir campeonato',
  'delete.competition.title': 'Excluir {name}?',
  'delete.competition.description':
    'Ele some para todos, com jogos, tabela, decisões, histórico e mídia, e nada disso conta mais nas estatísticas. Quadras reservadas para ele são liberadas. Nada é apagado de vez: dá para desfazer logo em seguida.',
  'delete.competition.money':
    'Este campeonato tem lançamentos no caixa que ainda contam. Estorne-os no caixa antes de excluir: dinheiro nunca é apagado.',
  'delete.competition.series':
    'Este campeonato é uma divisão de uma liga, e a próxima temporada parte dele. Não dá para excluir.',

  'delete.group.action': 'Excluir grupo',
  'delete.group.title': 'Excluir o grupo {name}?',
  'delete.group.description':
    'O grupo some para {count, plural, one {# membro} other {os # membros}}, com peladas, campeonatos e mídia. O caixa sai junto, com saldos em aberto e tudo, sem nenhum lançamento apagado. Quadras reservadas pelo grupo são liberadas. Os jogadores mantêm seus perfis e dá para desfazer logo em seguida.',

  'delete.venue.action': 'Excluir local',
  'delete.venue.title': 'Excluir {name}?',
  'delete.venue.description':
    'O local some da busca, do mapa e da agenda para todos. Nada é apagado de vez: dá para desfazer logo em seguida.',
  'delete.venue.inUse':
    'Peladas, dias fixos, campeonatos ou reservas usam este local. Só dá para excluir um local que ninguém usa.',

  'delete.match.title': 'Descartar esta partida?',
  'delete.match.description':
    'O placar, os gols e os lances deixam de contar em tudo. Ela continua na lista da pelada como descartada, e dá para desfazer logo em seguida.',

  'delete.invite.action': 'Encerrar link',
  'delete.invite.title': 'Encerrar este link de convite?',
  'delete.invite.description':
    'O link para de funcionar agora. Quem já entrou por ele continua no grupo. Não dá para desfazer: se precisar, crie outro link.',
} as const
