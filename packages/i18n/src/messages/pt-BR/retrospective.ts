/*
 * The yearly retrospective's own page (`grupo/$groupId/retrospectiva`). ICU
 * message syntax. Written with no subject ("Marcou 12 gols"), so one text
 * reads true of oneself and of anyone else, and takes no gender.
 */
export const retrospective = {
  'retrospective.title': 'Retrospectiva {year}',
  'retrospective.pick.player': 'Escolher jogador',
  'retrospective.pick.player.of': 'Retrospectiva de {name}, trocar jogador',
  'retrospective.pick.year': 'Escolher ano',
  'retrospective.pick.year.of': 'Ano {year}, trocar ano',
  'retrospective.chapters': 'Capítulos',
  'retrospective.chapters.count': '{at}/{total}',
  'retrospective.chapters.status': 'Capítulo {at} de {total}: {title}',
  'retrospective.next': 'Próximo capítulo',
  'retrospective.previous': 'Capítulo anterior',
  'retrospective.region': 'Capítulos da retrospectiva',

  /*
   * Where a figure puts them among the group's players of the year, read from
   * the Rankings tab's lists. The lower half is told only by how many it is
   * ahead of; the bottom is never told.
   */
  'retrospective.standing':
    '{told, select, first {Líder do grupo em {metric}} sharedFirst {Divide a liderança do grupo em {metric}} shared {Divide o {place}º lugar do grupo em {metric}} place {{place}º do grupo em {metric}} other {À frente de {ahead} no grupo em {metric}}}',
  'retrospective.standing.short':
    '{shared, select, yes {{place}º, dividido} other {{place}º no grupo}}',
  'retrospective.standing.metric.sessions': 'peladas',
  'retrospective.standing.metric.days': 'dias de jogo',
  'retrospective.standing.metric.games': 'jogos',
  'retrospective.standing.metric.won': 'vitórias',
  'retrospective.standing.metric.pointsRate': 'aproveitamento',
  'retrospective.standing.metric.bestRun': 'sequência de vitórias',
  'retrospective.standing.metric.minutes': 'tempo em campo',
  'retrospective.standing.metric.goals': 'gols',
  'retrospective.standing.metric.assists': 'assistências',
  'retrospective.standing.metric.goalsPerGame': 'gols por jogo',
  'retrospective.standing.metric.minutesPerGoal': 'menos minutos por gol',
  'retrospective.standing.metric.hatTricks': 'jogos de três gols ou mais',
  'retrospective.standing.metric.cleanSheets': 'jogos sem sofrer gol',
  'retrospective.standing.metric.concededPerGame': 'menos gols sofridos por jogo',
  'retrospective.standing.metric.crowns': 'votações de melhor do dia',
  'retrospective.standing.metric.bestGoals': 'votações de gol mais bonito do dia',

  'retrospective.cover.title': 'Abertura',
  'retrospective.cover.kicker': 'Retrospectiva',
  'retrospective.cover.soFar': 'O ano até aqui, em {group}.',
  'retrospective.cover.whole': 'O ano inteiro, em {group}.',
  'retrospective.cover.start': 'Começar',

  'retrospective.presence.title': 'Presença',
  'retrospective.presence.number': '{count, plural, one {pelada} other {peladas}}',
  'retrospective.presence.matchDays':
    '{count, plural, one {dia de campeonato} other {dias de campeonato}}',
  'retrospective.presence.lead':
    '{share, select, all {Não faltou a nenhuma: foi a todas do grupo no ano.} other {O grupo jogou {total} no ano.}}',
  'retrospective.presence.lead.competition': 'O ano foi de campeonato.',
  'retrospective.presence.streak': 'Maior sequência',
  'retrospective.presence.streak.value':
    '{count, plural, one {# pelada} other {# peladas seguidas}}',
  'retrospective.presence.month': 'Mês mais cheio',
  'retrospective.presence.month.value':
    '{month}, {count, plural, one {# dia de jogo} other {# dias de jogo}}',
  'retrospective.presence.cups': 'Em campeonatos',
  'retrospective.presence.cups.value':
    '{count, plural, one {# dia de jogo} other {# dias de jogo}}',
  'retrospective.presence.calendar': 'Os dias do ano, mês a mês',
  'retrospective.presence.calendar.month':
    '{month}: {total, plural, =0 {nenhum dia de jogo} other {jogou {played} de {total}}}',
  'retrospective.presence.legend.played': 'Jogou',
  'retrospective.presence.legend.missed': 'O grupo jogou sem {name}',

  'retrospective.results.title': 'Resultados',
  'retrospective.results.kicker': 'Em campo',
  'retrospective.results.number': '{count, plural, one {jogo} other {jogos}}',
  'retrospective.results.lead':
    'Com {rate} de aproveitamento: três pontos por vitória, um por empate.',
  'retrospective.results.won': '{count, plural, one {vitória} other {vitórias}}',
  'retrospective.results.drawn': '{count, plural, one {empate} other {empates}}',
  'retrospective.results.lost': '{count, plural, one {derrota} other {derrotas}}',
  'retrospective.results.run': 'Melhor sequência',
  'retrospective.results.run.value': '{count, plural, one {# vitória} other {# vitórias seguidas}}',
  'retrospective.results.minutes': 'Bola rolando (jogos cronometrados)',

  'retrospective.attack.title': 'Gols e assistências',
  'retrospective.attack.kicker': 'No ataque',
  'retrospective.attack.goals': '{count, plural, one {gol} other {gols}}',
  'retrospective.attack.assists': '{count, plural, one {assistência} other {assistências}}',
  'retrospective.attack.lead.both':
    'E {assists, plural, one {# assistência} other {# assistências}} para os gols dos outros.',
  'retrospective.attack.lead.goals': 'A rede balançou.',
  'retrospective.attack.lead.assists': 'O ano foi de servir.',
  'retrospective.attack.perGame': 'Gols por jogo',
  'retrospective.attack.minutes': 'Um gol a cada',
  'retrospective.attack.hatTricks': 'Três ou mais num jogo',
  'retrospective.attack.hatTricks.value': '{count, plural, one {# vez} other {# vezes}}',
  'retrospective.attack.months': 'Gols e assistências, mês a mês',
  'retrospective.attack.months.month':
    '{month}: {goals, plural, =0 {nenhum gol} one {# gol} other {# gols}}, {assists, plural, =0 {nenhuma assistência} one {# assistência} other {# assistências}}',
  'retrospective.attack.legend.goals': 'Gols',
  'retrospective.attack.legend.assists': 'Assistências',

  'retrospective.goal.title': 'No gol',
  'retrospective.goal.kicker': 'Debaixo das traves',
  'retrospective.goal.clean':
    '{count, plural, one {jogo sem sofrer gol} other {jogos sem sofrer gol}}',
  'retrospective.goal.games': '{count, plural, one {jogo no gol} other {jogos no gol}}',
  'retrospective.goal.lead.clean':
    'Em {games, plural, one {# jogo começando no gol} other {# jogos começando no gol}}.',
  'retrospective.goal.lead.games': 'Alguém precisava ir para o gol, e foi.',
  'retrospective.goal.conceded': 'Gols sofridos',
  'retrospective.goal.perGame': 'Por jogo',

  'retrospective.bestDay.title': 'Melhor dia',
  'retrospective.bestDay.kicker': 'O dia do ano',
  'retrospective.bestDay.goals': '{count, plural, one {# gol} other {# gols}}',
  'retrospective.bestDay.assists': '{count, plural, one {# assistência} other {# assistências}}',
  'retrospective.bestDay.wins': '{count, plural, one {# vitória} other {# vitórias}}',
  'retrospective.bestDay.lead.contributions':
    'Em nenhum outro dia a soma de gols e assistências foi maior.',
  'retrospective.bestDay.lead.wins': 'Em nenhum outro dia ganhou mais jogos.',
  'retrospective.bestDay.session': 'Pelada',
  'retrospective.bestDay.undated': 'Sem data',
  'retrospective.bestDay.open.session': 'Ver a pelada',
  'retrospective.bestDay.open.competition': 'Ver o campeonato',
  'retrospective.bestDay.photo': 'Foto do dia',

  'retrospective.bestGame.title': 'Jogo do ano',
  'retrospective.bestGame.kicker': 'O jogo do ano',
  'retrospective.bestGame.lead.contributions': 'O jogo em que mais decidiu: {day}, {date}.',
  'retrospective.bestGame.lead.margin': 'A vitória mais folgada do ano: {day}, {date}.',
  'retrospective.bestGame.score': '{home} {homeScore}, {away} {awayScore}',
  'retrospective.bestGame.side': 'Jogou aqui',

  'retrospective.partners.title': 'Parcerias',
  'retrospective.partners.kicker': 'Do mesmo lado',
  'retrospective.partners.lead': 'Ninguém joga pelada sem companhia.',
  'retrospective.partners.closest': 'Dupla de sempre',
  'retrospective.partners.closest.detail':
    '{games, plural, one {# jogo} other {# jogos}} no mesmo time',
  'retrospective.partners.best': 'Parceria que mais rende',
  'retrospective.partners.best.detail':
    '{rate} de aproveitamento em {games, plural, one {# jogo} other {# jogos}}',
  'retrospective.partners.feeder': 'De quem mais recebeu',
  'retrospective.partners.feeder.detail':
    '{goals, plural, one {# gol marcado} other {# gols marcados}} com esse passe',
  'retrospective.partners.target': 'A quem mais serviu',
  'retrospective.partners.target.detail':
    '{goals, plural, one {# passe que virou gol} other {# passes que viraram gol}}',
  'retrospective.people.more': '{names} e mais {count}',

  'retrospective.rivals.title': 'Rivalidades',
  'retrospective.rivals.kicker': 'Do outro lado',
  'retrospective.rivals.lead': 'Frente a frente, em times opostos.',
  'retrospective.rivals.nemesis': 'Pedra no sapato',
  'retrospective.rivals.nemesis.detail':
    'Perdeu {lost} de {games, plural, one {# jogo} other {# jogos}}',
  'retrospective.rivals.victim': 'Contra quem mais ganha',
  'retrospective.rivals.victim.detail':
    'Ganhou {won} de {games, plural, one {# jogo} other {# jogos}}',

  'retrospective.positions.title': 'Posições',
  'retrospective.positions.kicker': 'Onde jogou',
  'retrospective.positions.lead':
    '{count, plural, one {O ano todo no mesmo lugar do campo.} other {Passou por # posições no ano.}}',
  'retrospective.positions.games': '{count, plural, one {# jogo} other {# jogos}}',
  'retrospective.positions.pitch': 'Meio campo com as posições em que começou os jogos',

  'retrospective.honours.title': 'Conquistas',
  'retrospective.honours.kicker': 'Para a estante',
  'retrospective.honours.crowns': 'Melhor do dia, na votação do grupo',
  'retrospective.honours.bestGoals': 'Gol mais bonito do dia, na votação do grupo',
  'retrospective.honours.titleWon': 'Título: {name}',
  'retrospective.honours.times': '{count}x',

  'retrospective.style.title': 'O estilo do ano',
  'retrospective.style.kicker': 'O ano em poucas palavras',
  'retrospective.style.star': 'Estrela do dia',
  'retrospective.style.wall': 'Muralha',
  'retrospective.style.scorer': 'Fome de gol',
  'retrospective.style.creator': 'Visão de jogo',
  'retrospective.style.winner': 'Pé quente',
  'retrospective.style.present': 'Presença confirmada',
  'retrospective.style.squad': 'Peça do elenco',
  'retrospective.style.why': '{place}º lugar do grupo em: {metric}.',
  'retrospective.style.why.squad': 'Sem gente assim, não tem pelada.',
  'retrospective.style.places': 'Melhores colocações no ano',
  'retrospective.style.place': '{place}º',
  'retrospective.style.place.of': 'de {total}',

  'retrospective.closing.title': 'Resumo',
  'retrospective.closing.kicker': 'Fim de {year}',
  'retrospective.closing.kicker.soFar': '{year} até aqui',
  'retrospective.closing.days': 'Dias de jogo',
  'retrospective.closing.games': 'Jogos',
  'retrospective.closing.wins': 'Vitórias',
  'retrospective.closing.goals': 'Gols',
  'retrospective.closing.assists': 'Assistências',
  'retrospective.closing.rate': 'Aproveitamento',
  'retrospective.closing.rate.short': 'Aprov.',
  'retrospective.closing.style': 'Estilo',
  'retrospective.closing.partner': 'Dupla de sempre',
  'retrospective.closing.bestDay': 'Melhor dia',
  'retrospective.closing.profile': 'Ver o perfil',
  'retrospective.closing.rankings': 'Ver os rankings',
  'retrospective.closing.again': 'Rever do começo',
  'retrospective.closing.share': 'Retrospectiva {year} de {name}, em {group}.',

  'retrospective.noOne.title': 'Ninguém por aqui',
  'retrospective.noOne.hint':
    'Este link aponta para alguém que não está no grupo. Escolha outra pessoa ali em cima.',
  'retrospective.empty.title': 'Nada anotado em {year}',
  'retrospective.empty.hint':
    'A retrospectiva de {name} aparece quando houver uma presença, um jogo ou um gol no ano. Escolha outra pessoa ou outro ano ali em cima.',
  'retrospective.empty.other': 'Ver {year}',
} as const
