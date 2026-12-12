/*
 * What each attribute means: a one-line summary for the hover card and a
 * longer text for the panel, for every group and every detail.
 */
export const attributeInfo = {
  'attribute.info.help': 'O que é {attribute}?',
  'attribute.info.more': 'Mais informações',
  'attribute.info.moreAbout': 'Mais informações sobre {attribute}',
  'attribute.info.summary': 'Resumo',
  'attribute.info.about': 'Mais informações',
  'attribute.info.ranking': 'Classificação',
  'attribute.info.ranking.hint': 'Quem tem nota neste atributo no grupo. Sem nota fica de fora.',
  'attribute.info.ranking.empty': 'Ninguém do grupo tem nota neste atributo ainda.',
  'attribute.info.ranking.you': 'Este jogador',
  'attribute.info.ranking.candidate': 'Quem você está adicionando',
  'attribute.info.kicker.overall': 'Atributos',
  'attribute.info.overall.about':
    'Um número só, o mesmo em qualquer posição, que quem avalia define. Enquanto ninguém o define, vale a média dos grupos com nota, cada um com o peso que tem na linha da posição do jogador: um goleiro conta só o grupo de goleiro e, sem posição, todos os grupos de linha valem o mesmo.',
  'attribute.info.kicker.group': 'Grupo de atributos',
  'attribute.info.kicker.detail': 'Atributo de {group}',
  'attribute.info.resize': 'Largura do painel do atributo',
  'attribute.info.column': 'Sobre {column}',
  'attribute.info.weight': 'Vale {share, number, percent} da nota de {group}.',
  'attribute.info.rate': 'Como dar nota',
  'attribute.info.rate.hint':
    'O guia explica a escala do grupo, o teste da troca e um exemplo em campo de cada atributo.',

  /* The way into the guide (ratingGuide.*), named where it opens from. */
  'attribute.guide.open': 'Guia dos atributos',
  'attribute.guide.help': 'Guia dos atributos: o que significam e como dar nota',
  'attribute.guide.offer.title': 'Primeira vez dando notas?',
  'attribute.guide.offer.body':
    'Um guia curto explica para que servem os atributos e como escolher cada número.',
  'attribute.guide.offer.open': 'Ver o guia',
  'attribute.guide.offer.dismiss': 'Agora não',

  /* The way into the scale (ratingScale.*), named where it opens from. */
  'attribute.scale.open': 'Régua',
  'attribute.scale.help': 'Régua de notas: dar nota comparando o grupo todo',

  /* The quiet aid under a number being rated. */
  'attribute.place':
    '{place, selectordinal, other {#º}} de {total} no grupo{tied, plural, =0 {} one { (empatado com 1)} other { (empatado com #)}}, mediana {median}',
  'attribute.place.open': 'ver a classificação do grupo',
  'attribute.place.few': 'Poucos jogadores do grupo têm nota aqui para comparar.',

  'attribute.summary.pace': 'Quão rápido o jogador é, na arrancada e na corrida.',
  'attribute.about.pace':
    'Junta aceleração e pique. Mostra quem chega antes na bola, puxa contra-ataques e acompanha o adversário em velocidade.',
  'attribute.summary.shooting': 'Capacidade de transformar chances em gol.',
  'attribute.about.shooting':
    'Reúne posicionamento de ataque, conclusão, força do chute, chutes de longe, voleio e pênaltis. A conclusão pesa mais: é o que decide se a bola entra.',
  'attribute.summary.passing': 'Qualidade para fazer a bola chegar ao companheiro.',
  'attribute.about.passing':
    'Reúne visão de jogo, cruzamento, faltas, passes curtos, lançamentos e curva. Os passes curtos pesam mais, porque são a maior parte do jogo.',
  'attribute.summary.dribbling': 'Domínio da bola em movimento e no um contra um.',
  'attribute.about.dribbling':
    'Reúne agilidade, equilíbrio, reação, controle de bola, drible e frieza. Mostra quem segura a bola sob pressão e passa pelo marcador.',
  'attribute.summary.defending': 'Capacidade de impedir o ataque adversário.',
  'attribute.about.defending':
    'Reúne interceptação, cabeceio, noção defensiva, desarme e carrinho. Noção defensiva e desarme pesam mais: estar no lugar certo e tirar a bola.',
  'attribute.summary.physical': 'Força, fôlego e presença no corpo a corpo.',
  'attribute.about.physical':
    'Reúne impulsão, fôlego, força e agressividade. Mostra quem aguenta o jogo inteiro e ganha as divididas.',
  'attribute.summary.goalkeeping': 'Tudo o que um goleiro precisa para fechar o gol.',
  'attribute.about.goalkeeping':
    'Reúne elasticidade, manejo, reposição, reflexos e colocação. É o único grupo que conta na média de um goleiro.',

  'attribute.summary.acceleration': 'Rapidez para atingir a velocidade máxima.',
  'attribute.about.acceleration':
    'Define o tempo que o atleta leva para sair da inércia e chegar ao pico de velocidade, crucial em arrancadas, dribles curtos e disputas pela bola.',
  'attribute.summary.sprintSpeed': 'Velocidade máxima em corrida.',
  'attribute.about.sprintSpeed':
    'A velocidade que o jogador mantém depois de embalar. Decide corridas longas, contra-ataques e a recomposição quando o time perde a bola.',
  'attribute.summary.attackPositioning': 'Saber onde estar para receber e finalizar.',
  'attribute.about.attackPositioning':
    'Leitura do espaço no ataque: aparecer livre na área, atacar o segundo pau e se desmarcar no momento certo do passe.',
  'attribute.summary.finishing': 'Precisão ao chutar para o gol de dentro da área.',
  'attribute.about.finishing':
    'Acertar o canto e tirar do goleiro nas chances claras. É o detalhe que mais pesa na finalização.',
  'attribute.summary.shotPower': 'Força que o jogador coloca na bola ao chutar.',
  'attribute.about.shotPower':
    'Um chute forte dá menos tempo de reação ao goleiro e ajuda nas finalizações de média e longa distância.',
  'attribute.summary.longShots': 'Precisão em chutes de fora da área.',
  'attribute.about.longShots':
    'Acertar o gol de longe, quando a defesa está fechada e só resta arriscar.',
  'attribute.summary.volleys': 'Finalizar de primeira, com a bola no ar.',
  'attribute.about.volleys':
    'Bater na bola antes de ela tocar o chão: voleios, meias-bicicletas e chutes de primeira após cruzamento.',
  'attribute.summary.penalties': 'Aproveitamento nas cobranças de pênalti.',
  'attribute.about.penalties':
    'Frieza e precisão na marca da cal, em jogo e nas disputas por pênaltis.',
  'attribute.summary.vision': 'Enxergar o passe que ninguém viu.',
  'attribute.about.vision':
    'Perceber companheiros livres e espaços antes dos outros, criando jogadas que quebram a marcação.',
  'attribute.summary.crossing': 'Qualidade dos cruzamentos para a área.',
  'attribute.about.crossing':
    'Colocar a bola na cabeça ou no pé de quem ataca a área, vindo dos lados do campo.',
  'attribute.summary.freeKickAccuracy': 'Precisão nas cobranças de falta.',
  'attribute.about.freeKickAccuracy':
    'Acertar o alvo em bola parada, seja direto para o gol ou alçando na área.',
  'attribute.summary.shortPassing': 'Acerto nos passes curtos.',
  'attribute.about.shortPassing':
    'Tocar a bola com segurança a quem está perto. É o detalhe que mais pesa nos passes, porque é a base de manter a posse.',
  'attribute.summary.longPassing': 'Acerto nos passes longos e lançamentos.',
  'attribute.about.longPassing':
    'Virar o jogo e achar um companheiro longe com uma bola só, pulando linhas da marcação.',
  'attribute.summary.curve': 'Efeito que o jogador consegue dar à bola.',
  'attribute.about.curve':
    'Fazer a bola fazer a curva em passes, cruzamentos, faltas e chutes colocados.',
  'attribute.summary.agility': 'Rapidez para mudar de direção.',
  'attribute.about.agility':
    'Girar, frear e trocar de direção sem perder velocidade, essencial em espaços curtos.',
  'attribute.summary.balance': 'Manter-se de pé e no controle durante o contato.',
  'attribute.about.balance':
    'Seguir com a bola depois de um esbarrão ou de uma mudança brusca de direção.',
  'attribute.summary.reactions': 'Rapidez para reagir ao que acontece em campo.',
  'attribute.about.reactions':
    'Chegar antes no rebote, na bola espirrada e em qualquer lance que muda de repente.',
  'attribute.summary.ballControl': 'Dominar e proteger a bola.',
  'attribute.about.ballControl':
    'Matar a bola no primeiro toque e mantê-la perto do corpo, mesmo sob pressão.',
  'attribute.summary.closeControl': 'Conduzir a bola colada ao pé e passar pelo marcador.',
  'attribute.about.closeControl':
    'O drible em si: carregar a bola em velocidade e vencer o um contra um. É o detalhe que mais pesa na condução.',
  'attribute.summary.composure': 'Calma nas decisões sob pressão.',
  'attribute.about.composure':
    'Não se apressar quando o adversário aperta: escolher bem o passe, o drible ou o chute no momento decisivo.',
  'attribute.summary.interceptions': 'Antecipar e cortar os passes do adversário.',
  'attribute.about.interceptions':
    'Ler a jogada e se colocar na linha do passe para roubar a bola antes que ela chegue.',
  'attribute.summary.headingAccuracy': 'Precisão nas cabeçadas.',
  'attribute.about.headingAccuracy':
    'Direcionar a bola de cabeça, para afastar o perigo na defesa ou finalizar no ataque.',
  'attribute.summary.defensiveAwareness': 'Posicionamento e leitura defensiva.',
  'attribute.about.defensiveAwareness':
    'Estar no lugar certo para fechar espaços, acompanhar o atacante e cobrir o companheiro.',
  'attribute.summary.standingTackle': 'Tirar a bola do adversário sem ir ao chão.',
  'attribute.about.standingTackle':
    'Desarmar no tempo certo, ficando com a bola e sem cometer falta.',
  'attribute.summary.slidingTackle': 'Desarme de carrinho.',
  'attribute.about.slidingTackle':
    'O último recurso: ir ao chão para tirar a bola de quem já passou, sem cometer falta.',
  'attribute.summary.jumping': 'Altura e tempo de salto.',
  'attribute.about.jumping':
    'Subir mais alto que o adversário nas bolas aéreas, na defesa e no ataque.',
  'attribute.summary.stamina': 'Resistência para manter o ritmo o jogo inteiro.',
  'attribute.about.stamina':
    'Quanto o jogador aguenta correr antes de cansar. Na pelada, decide quem ainda rende na última partida.',
  'attribute.summary.strength': 'Força física no contato.',
  'attribute.about.strength':
    'Ganhar as divididas, proteger a bola com o corpo e não ser derrubado. É o detalhe que mais pesa no físico.',
  'attribute.summary.aggression': 'Intensidade na disputa pela bola.',
  'attribute.about.aggression':
    'Disposição para pressionar, chegar junto e não aliviar na marcação, sempre dentro das regras.',
  'attribute.summary.diving': 'Alcance do goleiro ao se jogar na bola.',
  'attribute.about.diving': 'Esticar-se para chegar nos cantos e defender chutes longe do corpo.',
  'attribute.summary.handling': 'Segurança do goleiro ao agarrar a bola.',
  'attribute.about.handling': 'Encaixar a bola sem dar rebote, em chutes e cruzamentos.',
  'attribute.summary.kicking': 'Qualidade da reposição do goleiro.',
  'attribute.about.kicking':
    'Tiros de meta, saídas com o pé e lançamentos que começam o ataque do time.',
  'attribute.summary.reflexes': 'Rapidez de reação do goleiro.',
  'attribute.about.reflexes':
    'Defender chutes à queima-roupa e desvios inesperados, quando não há tempo para pensar.',
  'attribute.summary.keeperPositioning': 'Posicionamento do goleiro no gol.',
  'attribute.about.keeperPositioning':
    'Estar no lugar certo para fechar o ângulo e facilitar a defesa antes mesmo do chute.',
} as const
