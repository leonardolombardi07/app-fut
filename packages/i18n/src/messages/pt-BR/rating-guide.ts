/*
 * The guide to what attributes mean and how to rate (backlog C19.4). Its own
 * first segment, so the code that names `attribute.` ids never pulls it in:
 * it loads with the guide's sheet, on demand.
 */
export const ratingGuide = {
  'ratingGuide.title': 'Guia dos atributos',
  'ratingGuide.kicker': 'Como dar notas',
  'ratingGuide.jump': 'Seções do guia',

  'ratingGuide.section.purpose': 'Para que servem',
  'ratingGuide.purpose.teams':
    'Os atributos existem para montar times equilibrados. No sorteio automático, os times saem da Nota de cada jogador, que parte dos atributos. Quem monta os times à mão olha os mesmos números para dividir a turma.',
  'ratingGuide.purpose.notRanking':
    'Não são um ranking nem um elogio. Um número só precisa dizer, com honestidade, quanto aquele jogador pesa num time deste grupo.',
  'ratingGuide.purpose.relative':
    'Os números valem dentro do grupo. Um 75 aqui não quer dizer o mesmo que um 75 em outro grupo, e tudo bem: o que importa é a ordem e a distância entre quem joga junto.',

  'ratingGuide.section.who': 'Quem dá as notas',
  'ratingGuide.who.organizers':
    'Os organizadores do grupo. Só eles mudam os atributos, e cada mudança fica no histórico do jogador.',
  'ratingGuide.who.peers':
    'As avaliações dos colegas ajudam: entram na Nota ao lado dos atributos e mostram ao organizador onde a turma enxerga diferente. Mas não mudam os atributos. Quem decide é o organizador.',
  'ratingGuide.who.results':
    'Os resultados também entram na Nota: quem vence muito sobe um pouco, quem perde muito desce um pouco.',

  'ratingGuide.section.scale': 'Como escolher o número',
  'ratingGuide.scale.intro':
    'A escala vai de 0 a 100, mas quase todo o grupo cabe numa faixa estreita. É de propósito: diferenças grandes exageram quanto um jogador forte muda um time.',
  'ratingGuide.scale.anchors': 'Onde cada um fica',
  'ratingGuide.scale.rare.value': '90 ou mais',
  'ratingGuide.scale.rare':
    'Quase nunca. Só para quem destoa de todo mundo, como alguém que jogou profissionalmente.',
  'ratingGuide.scale.best.value': 'Por volta de 85',
  'ratingGuide.scale.best': 'Os melhores do grupo.',
  'ratingGuide.scale.good.value': '77 a 82',
  'ratingGuide.scale.good': 'Acima do típico: quem costuma decidir as partidas.',
  'ratingGuide.scale.typical.value': '72 a 76',
  'ratingGuide.scale.typical': 'O jogador típico do grupo. Na dúvida, comece aqui.',
  'ratingGuide.scale.below.value': '65 a 71',
  'ratingGuide.scale.below': 'Quem ainda está pegando o ritmo ou rende menos que a maioria.',
  'ratingGuide.scale.low.value': 'Abaixo de 65',
  'ratingGuide.scale.low': 'Raro: quem mal acompanha o jogo, como alguém que está começando.',

  'ratingGuide.scale.gaps': 'O que uma diferença quer dizer',
  'ratingGuide.scale.gap5.value': '5 pontos',
  'ratingGuide.scale.gap5':
    'Dá para notar ao longo de uma partida, mas um não domina o outro. Um 79 ganha mais divididas que um 74, e o 74 ainda segura o jogo.',
  'ratingGuide.scale.gap10.value': '10 pontos',
  'ratingGuide.scale.gap10':
    'Aparece em quase todo lance. É a distância entre o jogador típico e o melhor do grupo; mais do que isso é raro entre quem joga junto toda semana.',

  'ratingGuide.scale.rank.title': 'Primeiro a ordem, depois o número',
  'ratingGuide.scale.rank':
    'Antes de pensar em números, ponha os jogadores em ordem, do mais forte ao mais fraco, um atributo de cada vez. Só depois dê o número: o típico entre 72 e 76, os de cima subindo até perto de 85, os de baixo descendo devagar. A ordem vem primeiro; o número só registra a distância.',

  'ratingGuide.scale.swap.title': 'O teste da troca',
  'ratingGuide.scale.swap':
    'Imagine trocar dois jogadores de time. Se a troca não mudaria o jogo, os números deles devem estar perto. Vale para duplas também: um time com um 85 e um 65 deve ser mais ou menos tão bom quanto um com dois 75. Se não for, as notas estão exagerando a diferença.',

  'ratingGuide.scale.place.title': 'O lugar no grupo',
  'ratingGuide.scale.place':
    'Enquanto você dá a nota, aparece embaixo onde ela fica entre quem já tem nota no grupo: a posição e a mediana. Use para conferir a ordem, não para puxar todo mundo para a média.',

  'ratingGuide.section.attributes': 'O que cada atributo quer dizer',
  'ratingGuide.attributes.intro':
    'Os atributos vêm em grupos. Cada grupo tem a sua nota, que pode ser um número só ou sair dos detalhes, e o geral é a média dos grupos que contam na posição do jogador. Comece pelos grupos; abra os detalhes só quando souber dizer a diferença entre um e outro.',
  'ratingGuide.attributes.example': 'Em campo',
  'ratingGuide.attributes.details': 'Os detalhes',

  'ratingGuide.section.playstyles': 'Habilidades',
  'ratingGuide.playstyles':
    'As habilidades contam como alguém joga: o que tem de especial. Completam o retrato, mas não entram em número nenhum nem no sorteio dos times.',

  'ratingGuide.section.professionals': 'Partir de um profissional',
  'ratingGuide.professionals.shape':
    'Ao adicionar alguém, dá para começar pelos atributos de um profissional que joga parecido (as notas são do EA FC 25). Use para o formato: onde o jogador é mais forte e mais fraco, se é rápido mas pouco técnico, se passa bem e perde no corpo a corpo.',
  'ratingGuide.professionals.level':
    'O nível não vem junto. Um profissional tem 85 ou 90 porque é comparado com profissionais. Depois de copiar, desça o geral até o lugar do jogador entre os colegas: os grupos descem juntos e o formato fica.',

  'ratingGuide.example.pace':
    'Na bola espirrada no meio-campo, ele chega primeiro e já sai em contra-ataque.',
  'ratingGuide.example.shooting': 'Quando a bola sobra na área, é ele que você quer que chute.',
  'ratingGuide.example.passing':
    'O time anda quando a bola passa por ele: o toque sai no pé de quem está livre.',
  'ratingGuide.example.dribbling':
    'Pressionado perto da lateral, ele sai jogando sem perder a bola.',
  'ratingGuide.example.defending':
    'O atacante adversário passa a partida sem conseguir virar de frente para o gol.',
  'ratingGuide.example.physical':
    'Na última partida da noite ele ainda chega junto e ganha as divididas.',
  'ratingGuide.example.goalkeeping':
    'Com ele no gol, o time arrisca mais na frente, porque o que chega ele segura.',

  'ratingGuide.example.acceleration':
    'Em três passos ele já deixou o marcador para trás numa bola curta.',
  'ratingGuide.example.sprintSpeed':
    'Num lançamento longo, ninguém o alcança na corrida até a área.',
  'ratingGuide.example.attackPositioning': 'A bola cruza a área e ele está sozinho no segundo pau.',
  'ratingGuide.example.finishing':
    'Cara a cara com o goleiro, ele escolhe o canto e não desperdiça.',
  'ratingGuide.example.shotPower':
    'Da entrada da área, o chute sai tão forte que o goleiro só vê passar.',
  'ratingGuide.example.longShots': 'Com a defesa fechada, ele arrisca de longe e acerta o gol.',
  'ratingGuide.example.volleys':
    'O cruzamento vem alto e ele bate de primeira, sem deixar a bola cair.',
  'ratingGuide.example.penalties': 'Na disputa de pênaltis, todo mundo quer que ele bata.',
  'ratingGuide.example.vision':
    'Ele vê o companheiro correndo nas costas da defesa antes de todo mundo.',
  'ratingGuide.example.crossing':
    'Da linha de fundo, a bola chega na cabeça de quem entrou na área.',
  'ratingGuide.example.freeKickAccuracy':
    'Falta perto da área: ele cobra por cima da barreira, no canto.',
  'ratingGuide.example.shortPassing':
    'Toca de primeira para quem está perto e quase nunca entrega a bola.',
  'ratingGuide.example.longPassing':
    'Vira o jogo de um lado para o outro do campo com uma bola só.',
  'ratingGuide.example.curve':
    'O passe faz a curva por fora do marcador e cai no pé do companheiro.',
  'ratingGuide.example.agility':
    'Num espaço curto, ele gira e muda de direção sem perder velocidade.',
  'ratingGuide.example.balance': 'Leva um esbarrão, quase cai e segue com a bola dominada.',
  'ratingGuide.example.reactions': 'O goleiro solta o rebote e ele é o primeiro a chegar na bola.',
  'ratingGuide.example.ballControl':
    'Mata no peito um lançamento forte e a bola fica colada no pé.',
  'ratingGuide.example.closeControl':
    'No um contra um, ele leva a bola colada e passa pelo marcador.',
  'ratingGuide.example.composure': 'Pressionado por dois, ele não se apressa e acha o passe certo.',
  'ratingGuide.example.interceptions':
    'Lê o passe do adversário e se coloca no caminho antes que a bola chegue.',
  'ratingGuide.example.headingAccuracy':
    'No escanteio, ele sobe e manda a bola para onde quer, para longe ou para o gol.',
  'ratingGuide.example.defensiveAwareness':
    'Está sempre no lugar certo para cobrir o companheiro que subiu.',
  'ratingGuide.example.standingTackle':
    'Tira a bola do atacante no tempo certo, em pé, sem fazer falta.',
  'ratingGuide.example.slidingTackle':
    'O atacante já passou e ele vai ao chão para tirar a bola limpo.',
  'ratingGuide.example.jumping': 'Na bola alta, ele sobe mais do que todo mundo.',
  'ratingGuide.example.stamina': 'Na última partida da noite, ele ainda corre como na primeira.',
  'ratingGuide.example.strength':
    'Protege a bola de costas para o marcador e ninguém consegue tirar.',
  'ratingGuide.example.aggression':
    'Não deixa o adversário respirar: pressiona e chega junto em toda bola.',
  'ratingGuide.example.diving': 'Voa no canto e alcança a bola que parecia gol.',
  'ratingGuide.example.handling': 'Encaixa o chute forte sem dar rebote para quem vem chegando.',
  'ratingGuide.example.kicking': 'A reposição já sai como um passe para o atacante lá na frente.',
  'ratingGuide.example.reflexes': 'Defende o desvio a dois metros do gol, sem tempo de pensar.',
  'ratingGuide.example.keeperPositioning':
    'Fecha o ângulo antes do chute, e o atacante não acha onde bater.',
} as const
