/*
 * Why a change was refused (C30.8), shown in the failure notice in place of
 * the code's words when the API names a reason this build knows. Calm and
 * short: what happened, then what to do. A `stale` reason asks to check
 * what is there now (a reload is tried, never promised); a `refused` one
 * says the rule. `subject` is what it is about; `other` when unnamed.
 */
export const refusal = {
  'refusal.changed':
    '{subject, select, session {Alguém mudou esta pelada} match {Alguém mudou este jogo} competition {Alguém mudou este campeonato} payment {Alguém mudou este lançamento} team {Alguém mudou este time} call {Alguém mudou esta vaga} balance {Alguém mudou o saldo inicial} erasure {O pedido para apagar a conta mudou} other {Alguém mudou isso}} enquanto você olhava. Confira e tente de novo.',
  'refusal.alreadyDone':
    '{subject, select, claim {Este pedido já foi respondido} payment {Este lançamento já foi resolvido} invitation {Este convite já foi respondido} booking {Esta reserva já foi respondida} other {Alguém já resolveu isso}}. Confira como ficou.',
  'refusal.gone':
    '{subject, select, match {Este jogo foi descartado} venue {Este local foi apagado} team {Este time saiu do campeonato} payment {Este lançamento já foi estornado ou corrigido} invitation {Este convite não existe mais} erasure {Não há pedido para apagar esta conta} other {Isso foi removido}}. Confira como ficou.',
  'refusal.alreadySaved':
    'Isso já tinha sido enviado antes. Confira se está lá antes de enviar de novo.',
  'refusal.closed':
    '{subject, select, call {Esta vaga não está mais aberta} poll {Esta votação já fechou} invitation {Este convite não está mais aberto} competition {As inscrições deste campeonato estão fechadas} session {Esta pelada não recebe mais respostas} other {Isso não está mais aberto}}.',
  'refusal.full':
    '{subject, select, call {Esta vaga já foi preenchida} competition {O campeonato já tem o máximo de times} other {Chegou ao limite: tire um antes de pôr outro}}.',
  'refusal.over':
    '{subject, select, session {Esta pelada já terminou} match {Este jogo já terminou} competition {Este campeonato já terminou} other {Isso já terminou}}.',
  'refusal.started':
    '{subject, select, session {Esta pelada já começou} match {Este jogo já começou} competition {Este campeonato já começou} other {Isso já começou}}.',
  'refusal.notYet':
    '{subject, select, session {A pelada ainda não terminou} match {Este jogo ainda não começou} competition {O campeonato ainda não terminou} erasure {O prazo para desistir de apagar a conta ainda não acabou} other {Ainda não dá: falta um passo antes}}.',
  'refusal.cancelled': 'Esta pelada foi cancelada. Reative-a antes de mudar algo nela.',
  'refusal.inUse':
    '{subject, select, court {Este campo já está reservado nesse horário} other {Isso já está em uso: escolha outro}}.',
  'refusal.stillUsed':
    '{subject, select, court {Este campo tem peladas, jogos, reservas ou preços ligados a ele, por isso continua} venue {Este local tem peladas ou jogos ligados a ele, por isso continua} other {Há coisas ligadas a isso, por isso continua}}.',
  'refusal.already':
    '{subject, select, group {Já faz parte do grupo} organizer {Já é organizador do grupo} match {Já há um jogo em andamento} invitation {Já há um convite esperando resposta} poll {Já há uma votação para isso} claim {Já há um pedido esperando resposta} erasure {Já há um pedido para apagar esta conta} balance {O caixa já tem um saldo inicial} courtSplit {O campo desta pelada já foi dividido} other {Isso já está feito}}.',
  'refusal.lastOne':
    '{subject, select, group {O grupo precisa de pelo menos um organizador} venue {O local precisa de pelo menos um campo} manager {O local precisa de pelo menos um gestor} usualDay {O grupo precisa de pelo menos um dia de pelada} account {Você é o único organizador de um grupo: passe a organização ou exclua o grupo antes} other {Precisa ficar pelo menos um}}.',
  'refusal.played':
    '{subject, select, team {Este time já jogou: em vez de tirá-lo, registre a desistência} other {Já há jogos disputados: o que eles contaram fica como está}}.',
  'refusal.moneyFirst': 'Ainda há lançamentos no caixa ligados a isso. Estorne-os no caixa antes.',
  'refusal.linked':
    '{subject, select, player {Este perfil é de uma pessoa com conta no app} account {Este é o perfil da própria pessoa, ligado à conta dela} other {Isso está ligado ao perfil de uma pessoa}}.',
  'refusal.sameDay':
    'Os dois perfis estiveram na mesma pelada. Corrija a presença desse dia antes de juntá-los.',
  'refusal.declinedRecently':
    'Esta pessoa recusou um convite há pouco tempo. Espere um pouco antes de convidar de novo.',
  'refusal.matchOpen':
    'Ainda há uma partida em andamento. Encerre a partida antes de encerrar a pelada.',
  'refusal.onTeam': 'Este jogador está num time. Tire-o do time antes.',
  'refusal.needsPlayers': 'Os dois times precisam de jogadores antes de o jogo começar.',
  'refusal.notNow':
    '{subject, select, reversal {Um estorno não pode ser estornado. Se for preciso, lance o valor de novo} courtSplit {Ninguém marcou presença nesta pelada, então não há com quem dividir o campo} other {Isso não pode ser feito agora}}.',
  'refusal.retry': 'Não deu certo desta vez. Tente de novo.',
} as const
