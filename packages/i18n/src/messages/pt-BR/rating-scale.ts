/*
 * The scale organizers rate a whole group on (backlog C19.5,
 * docs/rating-editor.md). Its own first segment, so it loads with the editor,
 * on demand, and never with the table that opens it.
 */
export const ratingScale = {
  'ratingScale.title': 'Régua de notas',
  'ratingScale.help':
    'O grupo todo numa escala só, um número de cada vez. Cada linha é uma nota, e quem está na mesma linha joga parecido: trocar um pelo outro não deveria mudar o jogo. Para mover alguém, arraste, ou toque no jogador e depois numa linha, ou use os botões. No teclado, as setas para cima e para baixo movem um ponto; Page Up e Page Down, cinco. Nada vale até você salvar.',
  'ratingScale.attribute': 'Número na régua',
  'ratingScale.overall': 'Geral',
  'ratingScale.summary':
    '{rated, plural, one {# com nota} other {# com nota}}, mediana {median}, de {bottom} a {top}',
  'ratingScale.summary.none': 'Ninguém tem nota aqui ainda.',
  'ratingScale.median': 'mediana',

  'ratingScale.band.rare': 'Raro: 90 ou mais',
  'ratingScale.band.best': 'Os melhores do grupo',
  'ratingScale.band.good': 'Acima do típico',
  'ratingScale.band.typical': 'O jogador típico',
  'ratingScale.band.below': 'Abaixo do típico',
  'ratingScale.band.low': 'Raro: abaixo de 65',
  'ratingScale.band.short.rare': 'Raro',
  'ratingScale.band.short.best': 'Melhores',
  'ratingScale.band.short.good': 'Acima',
  'ratingScale.band.short.typical': 'Típico',
  'ratingScale.band.short.below': 'Abaixo',
  'ratingScale.band.short.low': 'Bem abaixo',
  'ratingScale.bands': 'Colocar numa faixa',
  'ratingScale.bandTarget': '{band} {score}',

  'ratingScale.rung':
    'Nota {score}: {count, plural, =0 {ninguém} one {# jogador} other {# jogadores}}',
  'ratingScale.rung.place': 'Colocar {name} na nota {score}',
  'ratingScale.unrated': 'Sem nota ({count})',
  'ratingScale.unrated.hint':
    'Toque em alguém e escolha uma faixa, ou compare com quem já tem nota.',
  'ratingScale.chip.rated': '{name}, nota {score}',
  'ratingScale.chip.unrated': '{name}, sem nota',
  'ratingScale.chip.changed': 'alterado, ainda não salvo',
  'ratingScale.chip.conflict': 'alterado por outra pessoa',

  'ratingScale.player.none': 'Toque em um jogador para mover a nota dele.',
  'ratingScale.player.less': 'Um ponto a menos',
  'ratingScale.player.more': 'Um ponto a mais',
  'ratingScale.player.deselect': 'Soltar {name}',
  'ratingScale.player.same':
    'Na mesma nota: {names}. Trocar um pelo outro não deveria mudar o jogo.',
  'ratingScale.player.alone': 'Ninguém mais nesta nota.',
  'ratingScale.player.unrated': 'Ainda sem nota aqui.',
  'ratingScale.player.rating': 'Nota {rating}',
  'ratingScale.player.rating.help':
    'A Nota junta o geral dos atributos com as avaliações dos colegas e os resultados. É ela que o sorteio dos times lê; aqui ela já conta com as suas mudanças.',
  'ratingScale.player.back': 'Voltar ao salvo: {score}',
  'ratingScale.player.back.unrated': 'Voltar ao salvo: sem nota',
  'ratingScale.player.compare': 'Comparar',
  'ratingScale.player.attributes': 'Atributos',

  'ratingScale.conflict':
    'Outra pessoa salvou uma nota para {name} enquanto você editava: {theirs}. A sua é {mine}.',
  'ratingScale.conflict.theirs': 'Ficar com a salva',
  'ratingScale.conflict.mine': 'Manter a minha',

  'ratingScale.duel.overall': 'Quem pesa mais num time?',
  'ratingScale.duel.group': 'Quem é melhor em {attribute}?',
  'ratingScale.duel.same': 'Parecidos',
  'ratingScale.duel.step': 'Pergunta {step}',
  'ratingScale.duel.stop': 'Parar',
  'ratingScale.duel.empty': 'Ainda não há com quem comparar: coloque alguém numa faixa primeiro.',

  'ratingScale.teams.title': 'Times de teste',
  'ratingScale.teams.help':
    'O sorteio como sairia agora, com as suas mudanças, entre quem tem nota na régua. Ele lê a Nota, que junta o geral com colegas e resultados. Nos números os times sempre saem parelhos; o teste é o seu olho: se eles não parecem equilibrados, alguma nota está errada. Toque em dois jogadores de times diferentes para fazer o teste da troca.',
  'ratingScale.teams.count': 'Times',
  'ratingScale.teams.less': 'Um time a menos',
  'ratingScale.teams.more': 'Um time a mais',
  'ratingScale.teams.team': 'Time {number}',
  'ratingScale.teams.average': 'média {average}',
  'ratingScale.teams.few':
    'É preciso pelo menos quatro jogadores com nota para montar times de teste.',
  'ratingScale.teams.left':
    '{count, plural, one {# jogador sem nota fica de fora} other {# jogadores sem nota ficam de fora}}.',
  'ratingScale.teams.player': '{name}, Nota {rating}',

  'ratingScale.swap.title': 'Teste da troca',
  'ratingScale.swap.pick':
    'Toque em dois jogadores de times diferentes para ver o que a troca faz.',
  'ratingScale.swap.one': 'Agora toque em alguém de outro time para trocar com {name}.',
  'ratingScale.swap.result':
    'Trocar {a} ({aScore}) por {b} ({bScore}): o {teamA} vai de {aBefore} para {aAfter} e o {teamB} de {bBefore} para {bAfter}.',
  'ratingScale.swap.gap.none':
    'As Notas são quase iguais: a troca não deveria mudar o jogo. Se mudaria, uma das duas está errada.',
  'ratingScale.swap.gap.small':
    '{gap} pontos de diferença: dá para notar ao longo da partida, sem um dominar o outro. Se na quadra a troca não mudaria nada, aproxime as notas.',
  'ratingScale.swap.gap.large':
    '{gap} pontos de diferença: deveria aparecer em quase todo lance. Se na quadra não é assim, as notas estão exagerando.',
  'ratingScale.swap.clear': 'Limpar',
  'ratingScale.swap.show': 'Ver {name} na régua',

  'ratingScale.fit.note':
    'O grupo está fora da faixa do guia: típico entre 72 e 76, os melhores perto de 85.',
  'ratingScale.fit.open': 'Ajustar à faixa',
  'ratingScale.fit.title': 'Ajustar à faixa?',
  'ratingScale.fit.description':
    'A mediana vai de {median} para {toMedian}, a maior nota de {top} para {toTop} e a menor de {bottom} para {toBottom}. {count, plural, one {# jogador muda} other {# jogadores mudam}}. A ordem fica igual; quem estava perto pode empatar. Nada vale até você salvar.',
  'ratingScale.fit.confirm': 'Ajustar',
} as const
