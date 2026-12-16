/*
 * Why a change was refused (C30.8), shown in the failure notice in place of
 * the code's words when the API names a reason this build knows. Calm and
 * short: what happened, then what to do. A `stale` reason asks to check
 * what is there now (a reload is tried, never promised); a `refused` one
 * says the rule. `subject` is what it is about; `other` when unnamed.
 */
export const refusal = {
  'refusal.changed':
    '{subject, select, session {Alguém mudou esta pelada} match {Alguém mudou este jogo} competition {Alguém mudou este campeonato} payment {Alguém mudou este lançamento} team {Alguém mudou este time} other {Alguém mudou isso}} enquanto você olhava. Confira e tente de novo.',
  'refusal.alreadyDone':
    '{subject, select, claim {Este pedido já foi respondido} payment {Este lançamento já foi resolvido} invitation {Este convite já foi respondido} other {Alguém já resolveu isso}}. Confira como ficou.',
  'refusal.gone':
    '{subject, select, match {Este jogo foi descartado} venue {Este local foi apagado} team {Este time saiu do campeonato} payment {Este lançamento foi estornado} other {Isso foi removido}}. Confira como ficou.',
  'refusal.alreadySaved':
    'Isso já tinha sido enviado antes. Confira se está lá antes de enviar de novo.',
  'refusal.closed':
    '{subject, select, call {Esta convocação está fechada} poll {Esta votação já fechou} invitation {Este convite não está mais aberto} competition {As inscrições deste campeonato estão fechadas} session {Esta pelada não recebe mais respostas} other {Isso não está mais aberto}}.',
  'refusal.full':
    '{subject, select, call {Esta convocação já está completa} competition {O campeonato já tem o máximo de times} other {Chegou ao limite: tire um antes de pôr outro}}.',
  'refusal.over':
    '{subject, select, session {Esta pelada já terminou} match {Este jogo já terminou} competition {Este campeonato já terminou} other {Isso já terminou}}.',
  'refusal.notYet':
    '{subject, select, session {A pelada ainda não terminou} match {Este jogo ainda não começou} competition {O campeonato ainda não terminou} other {Ainda não dá: falta um passo antes}}.',
  'refusal.cancelled': 'Esta pelada foi cancelada. Reative-a antes de mudar algo nela.',
  'refusal.inUse':
    '{subject, select, court {Esta quadra está ocupada nesse horário} venue {Este local está em uso} other {Isso já está em uso: escolha outro}}.',
  'refusal.already':
    '{subject, select, group {Já faz parte do grupo} invitation {Já há um convite esperando resposta} poll {Já há uma votação para isso} claim {Já há um pedido esperando resposta} other {Isso já está feito}}.',
  'refusal.lastOne':
    '{subject, select, group {O grupo precisa de pelo menos um organizador} venue {O local precisa de pelo menos uma quadra} other {Precisa ficar pelo menos um}}.',
  'refusal.played': 'Já há jogos disputados: o que eles contaram fica como está.',
  'refusal.moneyFirst': 'Ainda há lançamentos no caixa ligados a isso. Estorne-os no caixa antes.',
  'refusal.linked':
    '{subject, select, player {Este perfil é de uma pessoa com conta no app} other {Isso está ligado ao perfil de uma pessoa}}.',
  'refusal.notNow': 'Isso não pode ser feito agora.',
  'refusal.retry': 'Não deu certo desta vez. Tente de novo.',
} as const
