/*
 * Who a Player is: offering a group's record of someone to the person, the
 * person's answer, undoing a link, joining two records of one person and the
 * group's log of it (docs/design/notes/w25-link-players.md). Calm register:
 * money and trust.
 */
export const links = {
  'link.menu.offer': 'Enviar o perfil à pessoa',
  'link.menu.undo': 'Desfazer o vínculo',
  'link.menu.undo.left':
    '{days, plural, =0 {Último dia para desfazer} one {# dia para desfazer} other {# dias para desfazer}}',
  'link.menu.join': 'Juntar com...',
  'link.menu.log': 'Histórico de vínculos',
  'link.menu.notMe': 'Este perfil não é meu',
  'link.menu.forget': 'Esquecer este jogador',

  'link.offer.title': 'Enviar o perfil de {name}',
  'link.offer.description':
    'A pessoa vê o grupo, o nome, os dias jogados e o saldo deste perfil antes de aceitar. Nada muda até ela aceitar; se ela já estiver no grupo, aceitar junta os dois perfis.',
  'link.offer.noAccount': 'Sem conta no app',
  'link.offer.noAccount.help':
    'Mande o link de vínculo: quem abrir, depois de entrar, passa a ser este perfil.',
  'link.offer.account': 'Com conta no app',
  'link.offer.search': 'Buscar a pessoa',
  'link.offer.search.help':
    'Pelo nome você encontra quem está em outro grupo com você; qualquer outra pessoa, só pelo código que ela te passar.',
  'link.offer.search.placeholder': 'Nome ou código',
  'link.offer.results': 'Pessoas encontradas',
  'link.offer.empty': 'Ninguém encontrado com esse nome ou código.',
  'link.offer.send': 'Enviar',
  'link.offer.waiting': 'Aguardando a resposta',
  'link.offer.withdraw': 'Retirar',

  'link.undo.title': 'Desfazer o vínculo de {name}?',
  'link.undo.description':
    'O perfil volta a ser só do grupo, com os mesmos jogos e o mesmo saldo. A pessoa fica sabendo. Depois dá para enviar o perfil a quem for de fato.',
  'link.undo.confirm': 'Desfazer o vínculo',

  'link.forget.title': 'Esquecer {name}?',
  'link.forget.description':
    'Para quem pediu para sair do app sem nunca ter tido conta. O nome vira "Jogador N" e saem a foto, o apelido, o contato, a data de nascimento, a altura, o peso e o clube. Ficam os jogos, as notas do grupo e o dinheiro: um saldo em aberto fica em "Jogador N", e ninguém mais saberá de quem era. Não dá para desfazer.',
  'link.forget.confirm': 'Esquecer o jogador',

  'link.notMe.title': 'Este perfil não é seu?',
  'link.notMe.description':
    'O registro de {group} sob o nome {name}, com os jogos e o saldo dele, deixa de ser seu. O que você trouxe dele para o seu perfil continua lá, para você apagar se quiser.',
  'link.notMe.confirm': 'Não sou eu',

  'link.join.title': 'Juntar {name} com...',
  'link.join.description':
    'Para quando dois perfis do grupo são a mesma pessoa. Tudo do outro passa para o que fica: jogos, caixa e notas. Só perfis sem conta vinculada; com conta, envie o perfil à pessoa e ela junta ao aceitar.',
  'link.join.search': 'Buscar no grupo',
  'link.join.search.placeholder': 'Nome',
  'link.join.results': 'Perfis sem vínculo no grupo',
  'link.join.empty': 'Nenhum outro perfil sem vínculo no grupo.',
  'link.join.keep': 'Fica o perfil de',
  'link.join.days': 'Dias jogados',
  'link.join.balance': 'Saldo',
  'link.join.after': 'Depois de juntar',
  'link.join.owes': 'deve {amount}',
  'link.join.credit': 'crédito de {amount}',
  'link.join.settled': 'em dia',
  'link.join.met':
    'Os dois estiveram no mesmo dia, então não podem ser a mesma pessoa. Se for engano, corrija esse dia antes.',
  'link.join.met.open': 'Abrir o dia',
  'link.join.question': 'Juntar os dois? Não dá para desfazer.',
  'link.join.confirm': 'Juntar',
  'link.join.back': 'Escolher outro',

  'link.log.title': 'Histórico de vínculos de {name}',
  'link.log.description':
    'Quem assumiu este perfil, quem desfez e quando, e os perfis juntados a ele.',
  'link.log.empty': 'Nada registrado ainda.',
  'link.log.someone': 'Alguém',
  'link.log.linked.invitation': '{person} aceitou o perfil',
  'link.log.linked.claim': '{person} assumiu o perfil pelo link de vínculo',
  'link.log.unlinked.by': '{by} desfez o vínculo com {person}',
  'link.log.unlinked.self': '{person} disse que o perfil não era seu',
  'link.log.unlinked.erased': 'A conta ligada a este jogador foi apagada',
  'link.erased.notice':
    'Uma conta ligada a um jogador do grupo foi apagada. O jogador continua no grupo com o nome que vocês registraram.',
  'link.log.joined.by': '{by} juntou {merged} a este perfil',
  'link.log.joined.person': '{person} juntou {merged} a este perfil ao aceitar',
  'link.log.joined.into': 'Juntado a {kept}',

  'link.offer.summary.knows': '{group} conhece você como {name}',
  'link.offer.summary.days':
    '{days, plural, =0 {Nenhum dia jogado} one {# dia jogado} other {# dias jogados}}',
  'link.offer.summary.owes': 'Você passa a dever {amount} no caixa',
  'link.offer.summary.credit': 'Você fica com crédito de {amount} no caixa',
  'link.offer.summary.settled': 'Saldo em dia no caixa',
  'link.offer.take': 'Completar meu perfil',
  'link.offer.take.help':
    'O que o grupo anotou e falta no seu perfil. Marque o que quiser trazer; o que o grupo não anotou não muda nada.',
  'link.offer.notMe': 'Não sou eu',
  'link.trait.firstName': 'Nome',
  'link.trait.lastName': 'Sobrenome',
  'link.trait.nickname': 'Apelido',
  'link.trait.photo': 'Foto',
  'link.trait.birthDate': 'Nascimento',
  'link.trait.country': 'País',
  'link.trait.heightCm': 'Altura',
  'link.trait.weightKg': 'Peso',
  'link.trait.club': 'Time',
  'link.trait.position': 'Posição',
  'link.trait.otherPositions': 'Outras posições',
  'link.trait.foot': 'Pé bom',
  'link.trait.weakFoot': 'Pé fraco',
  'link.trait.skillMoves': 'Dribles',

  'link.notice.title': 'Vínculos desfeitos',
  'link.notice.row': 'Em {date}, quem organiza {group} desfez seu vínculo com um perfil do grupo.',
  'link.notice.row.unknown':
    'Em {date}, quem organiza um grupo desfez seu vínculo com um perfil de lá.',
  'link.notice.help':
    'Quem organiza um grupo pode desfazer um vínculo nos 30 dias seguintes, quando o perfil foi enviado à pessoa errada. Se era você, peça para enviarem de novo.',

  'link.startFrom.option': 'Outro grupo meu',
  'link.startFrom.search': 'Jogador de outro grupo seu',
  'link.startFrom.help':
    'Copia o cadastro de um jogador de outro grupo que você organiza: o que vier marcado. Nunca vêm jogos, caixa, avaliações nem vínculos. A foto vem como uma cópia: apagar uma não apaga a outra.',
  'link.startFrom.placeholder': 'Busque pelo nome',
  'link.startFrom.empty': 'Ninguém com esse nome nos seus outros grupos.',
  'link.startFrom.in': 'Em {group}',
  'link.startFrom.picked': 'Começa de {name}, de {group}',
  'link.startFrom.take': 'O que vem junto',
  'link.startFrom.ratings': 'Notas',
  'link.startFrom.playstyles': 'Habilidades',
  'link.startFrom.ratings.warning':
    'Quem organiza este grupo vai ver as notas e habilidades que {group} deu a {name}.',
  'link.startFrom.clear': 'Não começar de ninguém',
} as const
