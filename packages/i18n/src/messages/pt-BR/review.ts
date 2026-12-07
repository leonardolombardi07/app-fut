/* Player reviews: giving one, and reading what the group thinks. Calm register: this is trust. */
export const review = {
  'review.action.review': 'Avaliar',
  'review.action.again': 'Avaliar de novo',
  'review.action.reviewPlayer': 'Avaliar {name}',
  'review.action.withdraw': 'Retirar',
  'review.action.withdrawNamed': 'Retirar sua avaliação de {date}',

  'review.sheet.title': 'Avaliar {name}',
  'review.sheet.queueTitle': 'Avaliar quem jogou',
  'review.sheet.listTitle': 'Avaliar jogadores',
  'review.sheet.send': 'Enviar',
  'review.sheet.lastMine': 'Sua última avaliação: {score}, em {date}',
  'review.sheet.overall': 'Nota geral',
  'review.sheet.overallHelp':
    'De 0 a 100, na mesma escala dos atributos: 70 é um jogador mediano do grupo.',
  'review.sheet.followsAttributes': 'Segue os atributos que você deu. Mexa para dar outra.',
  'review.sheet.attributes': 'Avaliar atributos também',
  'review.sheet.attributesHint': 'Opcional. Avalie só o que você viu.',
  'review.sheet.details': 'Detalhar {group}',
  'review.sheet.simplify': 'Só a nota de {group}',
  'review.sheet.privacy':
    'Os jogadores veem só a média, a partir de 3 avaliações. Os organizadores veem quem avaliou. Só a sua última avaliação conta.',

  'review.pick.group': 'Grupo',
  'review.pick.search': 'Buscar jogador',
  'review.pick.placeholder': 'Buscar pelo nome',
  'review.pick.reviewed': 'Avaliado',
  'review.pick.reviewedOn': 'avaliado em {date}',
  'review.pick.empty': 'Ninguém com esse nome.',
  'review.pick.nobody': 'Ninguém para avaliar aqui ainda: você avalia quem já jogou com você.',
  'review.pick.allDone': 'Você avaliou todo mundo. Toque em alguém para avaliar de novo.',
  'review.pick.back': 'Todos',

  'review.about.label': 'Sobre:',
  'review.about.choose': 'Sobre o que é a avaliação',
  'review.about.change': 'Mudar sobre o que é a avaliação',
  'review.about.overall': 'Impressão geral',
  'review.about.session': 'Pelada de {date}',
  'review.about.someSession': 'Uma pelada',
  'review.about.match': 'Partida {number} da pelada de {date}',
  'review.about.championshipMatch': '{home} x {away}, {date}',
  'review.about.someMatch': 'Um jogo',
  'review.about.competition': 'Campeonato {name}',
  'review.about.day': '{name}, dia {date}',

  'review.summary.title': 'Avaliação do grupo',
  'review.summary.reviewers':
    '{count, plural, =0 {Nenhuma avaliação} one {# pessoa avaliou} other {# pessoas avaliaram}}',
  'review.summary.last': 'Última em {date}',
  'review.summary.organizers': 'Organizadores',
  'review.summary.players': 'Jogadores',
  'review.summary.voiceCount': '{count, plural, one {# avaliação} other {# avaliações}}',
  'review.summary.none': 'Ninguém avaliou ainda.',
  'review.summary.tooFew':
    'Com {count, plural, =0 {nenhuma avaliação} one {# avaliação} other {# avaliações}}, a média ainda não aparece: com menos de 3, daria para saber o que alguém disse.',
  'review.summary.hiddenMinor': 'As avaliações de menores ficam só com os organizadores.',
  'review.summary.feeds':
    'A média entra na nota do jogador como a parte dos colegas. Os atributos continuam sendo dos organizadores.',

  'review.mine.title': 'Sua avaliação',
  'review.mine.none': 'Você ainda não avaliou.',
  'review.mine.current': 'Vale a de {date}',
  'review.mine.history': 'Suas avaliações',
  'review.mine.withdrawn': 'Retirada',
  'review.mine.counts': 'Vale esta',
  'review.mine.withdrawTitle': 'Retirar esta avaliação?',
  'review.mine.withdrawBody':
    'Ela deixa de contar na média e na nota. Não dá para desfazer, mas você pode avaliar de novo.',

  'review.refusal.self': 'Você não avalia a si mesmo.',
  'review.refusal.outsider': 'Só quem está no grupo avalia os jogadores dele.',
  'review.refusal.notInGroup': 'Esta pessoa não está no grupo.',
  'review.refusal.minor': 'Menores de idade são avaliados só pelos organizadores.',
  'review.refusal.neverPlayedTogether':
    'Você avalia quem já jogou com você: depois da primeira pelada juntos, dá para avaliar.',
  'review.refusal.notThere': 'Só vale para quem jogou.',
  'review.refusal.notFinished': 'Dá para avaliar quando terminar.',
  'review.refusal.otherGroup': 'Isso não é deste grupo.',

  'review.trend.title': 'Ao longo do tempo',
  'review.trend.group': 'Média do grupo',
  'review.trend.mine': 'Você',
  'review.trend.empty': 'A linha aparece depois de alguns dias de avaliações.',
  'review.trend.point': '{date}: {score} ({count, plural, one {# pessoa} other {# pessoas}})',

  'review.attributes.title': 'Atributos',
  'review.attributes.hint': 'O que o grupo deu, ao lado do que os organizadores registraram.',
  'review.attributes.attribute': 'Atributo',
  'review.attributes.group': 'Grupo',
  'review.attributes.organizers': 'Organizadores',
  'review.attributes.count': '{count, plural, one {# pessoa} other {# pessoas}}',
  'review.attributes.none': 'Ninguém avaliou atributos ainda.',
  'review.attributes.tooFew':
    'Poucas pessoas avaliaram atributos: cada um aparece quando 3 pessoas o avaliarem.',

  'review.list.title': 'Quem avaliou',
  'review.list.hint': 'Só os organizadores veem. Vale a última avaliação de cada pessoa.',
  'review.list.organizer': 'Organizador',
  'review.list.outlier': 'Longe da média',
  'review.list.outlierHint': 'Está a {gap} pontos ou mais da média do grupo.',
  'review.list.withAttributes': '{count, plural, one {# atributo} other {# atributos}}',
  'review.list.empty': 'Ninguém avaliou ainda.',

  'review.session.title': 'Avalie quem jogou',
  'review.session.body':
    'Leva um minuto: uma nota para cada um. Só a média aparece para os jogadores.',
  'review.session.progress':
    '{done, plural, =0 {Você não avaliou ninguém} one {Você avaliou #} other {Você avaliou #}} de {total}',
  'review.session.start': 'Avaliar',
  'review.session.allDone': 'Você avaliou todo mundo desta pelada.',
  'review.game.allDone': 'Você avaliou todo mundo deste jogo.',
  'review.competition.allDone': 'Você avaliou todo mundo deste campeonato.',

  'review.you.title': 'Avaliações',
  'review.you.body':
    'Diga o que acha de quem joga com você. Os jogadores veem só a média, a partir de 3 avaliações.',
  'review.you.action': 'Avaliar alguém',

  'review.menu.open': 'Mais sobre {player}',
  'review.menu.details': 'Ver atributos',
} as const
