/* The home screen: what needs the person now, and a way into everything. ICU message syntax. */
export const home = {
  'home.noGroup.discover': 'Procurar onde jogar',
  'home.create.person': 'Adicionar jogador',
  'home.create.championship': 'Novo campeonato',
  'home.todo.title': 'Para resolver',
  'home.todo.owed':
    '{amount} em aberto no grupo ({count, plural, one {# pessoa deve} other {# pessoas devem}})',
  'home.todo.unrecorded':
    'A pelada de {date} ainda não foi lançada: dá para lançar só o total de gols.',
  'home.todo.empty': 'Tudo em dia por aqui.',
  'home.todo.unanswered':
    '{count, plural, one {# pessoa ainda não respondeu} other {# pessoas ainda não responderam}} para {day}',
  'home.todo.unanswered.action': 'Mandar link',
  'home.todo.spots':
    '{count, plural, one {Falta # para fechar} other {Faltam # para fechar}} a pelada de {day}',
  'home.todo.spots.action': 'Buscar reforço',
  'home.todo.applicants':
    '{count, plural, one {# candidato esperando sua resposta} other {# candidatos esperando sua resposta}}',
  'home.todo.applicants.action': 'Avaliar',
  'home.todo.monthly': 'Mensalidade de {month} ainda não cobrada',
  'home.todo.monthly.action': 'Cobrar',
  'home.todo.results':
    '{count, plural, one {# jogo de campeonato sem resultado} other {# jogos de campeonato sem resultado}}',
  'home.todo.results.action': 'Lançar',
  'home.todo.vote': 'Monte o ranking dos melhores de {day}',
  'home.todo.vote.action': 'Ranquear',
  'home.todo.invited':
    '{count, plural, one {Um grupo te chamou para jogar} other {# grupos te chamaram para jogar}}',
  'home.todo.invited.action': 'Ver',

  'home.mine.title': 'Seus números em {year}',
  'home.mine.games': 'Jogos',
  'home.mine.goals': 'Gols',
  'home.mine.assists': 'Assistências',
  'home.mine.rate': 'Aproveitamento',
  'home.mine.run': '{count, plural, one {# vitória seguida} other {# vitórias seguidas}} agora',
  'home.mine.place': '{place}º em gols no grupo',
  'home.mine.none': 'Você ainda não jogou este ano.',
  'home.mine.open': 'Ver tudo',

  'home.champs.title': 'Campeonatos rolando',
  'home.champs.yourTeam': 'Seu time: {team}',
  'home.champs.next': 'Próximo jogo: {home} x {away}, {when}',
  'home.champs.noNext': 'Sem jogo marcado agora',
  'home.champs.played': '{played} de {total} jogos',

  'home.keeper.title': 'Goleiro de aluguel',
  'home.keeper.none': 'Nenhuma vaga de goleiro aberta para você agora.',
  'home.keeper.invited':
    '{count, plural, one {Um grupo te chamou para o gol} other {# grupos te chamaram para o gol}}',
  'home.keeper.offers':
    '{count, plural, one {# vaga de goleiro aberta} other {# vagas de goleiro abertas}}',
  'home.keeper.waiting':
    '{count, plural, one {# candidatura esperando o organizador} other {# candidaturas esperando o organizador}}',
  'home.keeper.next': 'Próximo jogo: {when}{pay, select, none {} other { por {pay}}}',
  'home.keeper.open': 'Abrir agenda de goleiro',
  'home.explore.title': 'Tudo do grupo',
  'home.explore.sessions': 'Todas as peladas, marcadas e jogadas',
  'home.explore.competitions': 'Tabelas, chaves e jogos',
  'home.explore.roster': 'Quem joga, atributos e notas',
  'home.explore.stats': 'Artilharia, rankings e destaques',
  'home.explore.ledger': 'Quem pagou, quem deve, o que foi gasto',
  'home.explore.ranking': 'A nota de cada um',
  'home.explore.compare': 'Dois jogadores lado a lado',
  'home.explore.group': 'Dias, locais e regras do grupo',
  'home.explore.discover': 'Vagas, reforços e quem está livre',
  'home.explore.keeper': 'Suas vagas e reservas de goleiro',
  'home.explore.compareTitle': 'Mano a mano',
  'home.explore.rankingTitle': 'Ranking geral',
  'home.explore.keeperTitle': 'Goleiro',
  'home.moves.title': 'Quem subiu e quem caiu',
  'home.moves.when': 'Em {date}',
  'home.moves.list': 'Mudanças recentes no geral dos jogadores',
} as const
