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

  'home.mine.title': 'Você em {year}',
  'home.mine.games': 'Jogos',
  'home.mine.goals': 'Gols',
  'home.mine.assists': 'Assistências',
  'home.mine.rate': 'Aproveitamento',
  'home.mine.run': '{count, plural, one {# vitória seguida} other {# vitórias seguidas}} agora',
  'home.mine.place': '{place}º em gols no grupo',
  'home.mine.none': 'Você ainda não jogou este ano.',
  'home.mine.open': 'Ver tudo',
  'home.mine.story.kicker': 'Retrospectiva',
  'home.mine.story.title': 'O seu {year}',
  'home.mine.story.full': 'O ano até aqui, capítulo por capítulo.',
  'home.mine.story.empty': 'Nada anotado ainda: a história do ano começa no primeiro jogo.',

  'home.pulse.title': 'O grupo agora',
  'home.pulse.empty': 'As histórias do grupo aparecem aqui depois da primeira pelada registrada.',
  'home.pulse.help':
    'Contado de toda a história do grupo, peladas e campeonatos. Duplas e rivalidades precisam de times lançados nas partidas.',
  'home.pulse.open': 'Destaques',
  'home.pulse.run.kicker': '[ Em chamas ]',
  'home.pulse.run.value': '{count, plural, one {# vitória seguida} other {# vitórias seguidas}}',
  'home.pulse.run.record':
    '{state, select, equal {É o recorde do grupo} near {{left, plural, one {Falta # para o recorde do grupo ({record})} other {Faltam # para o recorde do grupo ({record})}}} other {Recorde do grupo: {record}}}',
  'home.pulse.chase.kicker': '[ Artilharia ]',
  'home.pulse.chase.tie': 'Empatados na ponta com {goals, plural, one {# gol} other {# gols}}',
  'home.pulse.chase.gap': '{chaser} está a {gap, plural, one {# gol} other {# gols}} de {leader}',
  'home.pulse.chase.leader': 'Na ponta com {goals, plural, one {# gol} other {# gols}}',
  'home.pulse.form.kicker': '[ Em boa fase ]',
  'home.pulse.form.more': '{count, plural, one {e mais # jogador} other {e mais # jogadores}}',
  'home.pulse.duo.kicker': '[ Dupla de ouro ]',
  'home.pulse.duo.games': '{count, plural, one {# jogo juntos} other {# jogos juntos}}',
  'home.pulse.classic.kicker': '[ O clássico ]',
  'home.pulse.classic.games':
    '{games, plural, one {# jogo} other {# jogos}} frente a frente, {drawn, plural, =0 {nenhum empate} one {# empate} other {# empates}}',
  'home.pulse.service.kicker': '[ Garçom ]',
  'home.pulse.service.text': '{assist} para {scorer}',
  'home.pulse.tied': '{count, plural, one {e mais # empatado} other {e mais # empatados}}',
  'home.pulse.mine.title': 'Você no grupo',
  'home.pulse.mine.partner': 'Seu parceiro ideal',
  'home.pulse.mine.partnerDetail':
    '{rate} em {count, plural, one {# jogo juntos} other {# jogos juntos}}',
  'home.pulse.mine.victim': 'Seu freguês',
  'home.pulse.mine.nemesis': 'Seu carrasco',

  'recent.when': '{day} · {time}',
  'recent.phase':
    '{kind, select, session {{phase, select, ongoing {Acontecendo} upcoming {Marcada} unrecorded {Não lançada} other {Encerrada}}} other {{phase, select, ongoing {Em andamento} upcoming {Vai começar} other {Encerrado}}}}',
  'recent.links': 'Mais sobre {name}',
  'recent.competition.next': 'Próximo jogo {when}',
  'recent.competition.last': 'Último jogo {when}',
  'recent.competition.undated': 'Sem jogo marcado',
  'recent.competition.played': '{played} de {total} jogos',
  'recent.sessions.empty': 'Nenhuma pelada marcada ou jogada ainda.',
  'recent.competitions.empty': 'Nenhum campeonato ainda.',
  'recent.seeAll': 'Ver tudo',
  'debt.badge': 'Você deve {amount}',
  'debt.nav.prefix': 'Você deve',
  'debt.nav.label': 'Você deve {amount}',

  'home.keeper.title': 'Goleiro de aluguel',
  'home.keeper.none': 'Nenhuma vaga de goleiro aberta para você agora.',
  'home.keeper.invited':
    '{count, plural, one {Um grupo te chamou para o gol} other {# grupos te chamaram para o gol}}',
  'home.keeper.offers':
    '{count, plural, one {# vaga de goleiro aberta} other {# vagas de goleiro abertas}}',
  'home.keeper.waiting':
    '{count, plural, one {# candidatura esperando o organizador} other {# candidaturas esperando o organizador}}',
  'home.keeper.next': 'Próxima pelada: {when}{pay, select, none {} other { por {pay}}}',
  'home.keeper.open': 'Abrir agenda de goleiro',
  'home.sessions.title': 'Peladas',
  'home.competitions.title': 'Campeonatos',
  'home.sessions.empty': 'Nenhuma pelada ainda. A próxima marcada aparece aqui.',
  'home.competitions.empty': 'Nenhum campeonato ainda. Os do grupo aparecem aqui.',
  'home.links.about': 'Sobre o grupo',
  'home.links.allSessions': 'Ver todas',
  'home.links.allCompetitions': 'Ver todos',
  'home.links.compare': 'Mano a mano',
  'home.links.affinity': 'Afinidade',
  'home.links.ledger': 'Caixa',
  'home.abilities.title': 'Carta do dia',
  'home.abilities.hint':
    'Uma habilidade do grupo por dia. Vire a carta para ver quem tem, e complete a coleção no baralho.',
  'home.abilities.open': 'Abrir o baralho',
  'home.abilities.empty': 'Ninguém do grupo tem uma habilidade marcada ainda.',
  'home.moves.title': 'Quem subiu e quem caiu',
  'home.moves.empty': 'Ninguém subiu nem caiu no último mês.',
  'home.moves.when': 'Em {date}',
  'home.moves.list': 'Mudanças recentes no geral dos jogadores',
  'home.stats.title': 'Jogadores',
  'home.stats.help':
    'Cada visão de Jogadores a um toque: os atributos de cada um, os números do grupo, os seus, o mano a mano, os destaques e os rankings.',
  'home.places.title': 'No grupo',
  'home.places.deck': 'Baralho',
  'home.affinity.title': 'Afinidades',
  'home.affinity.help':
    'Quem é melhor separar e quem rende mais junto. Só os organizadores veem, e o sorteio de times leva em conta.',
  'home.affinity.open': 'Ajustar',
  'home.affinity.counts':
    '{apart, plural, =0 {Nenhuma dupla separada} one {# dupla separada} other {# duplas separadas}} · {together, plural, =0 {nenhuma junta} one {# junta} other {# juntas}}',
  'home.affinity.pair': '{a} e {b}',
  'home.affinity.together': 'Juntos',
  'home.affinity.apart': 'Separados',
  'home.affinity.more': '{count, plural, one {e mais # dupla} other {e mais # duplas}}',
  'home.affinity.empty': 'Nenhuma afinidade marcada ainda.',
  'home.affinity.start': 'Marcar afinidades',

  /**
   * The profile's line on Voce where the notification switches are hidden (C23.7). Here, not in
   * `common`, so the first script does not carry it: Voce loads this area already.
   */
  'you.profile.hint.noNotifications': 'Verificações e aparência',
} as const
