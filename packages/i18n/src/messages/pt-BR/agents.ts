/** Connecting an AI assistant (an MCP client) to an account, and the list of the ones connected. */
export const agents = {
  'agents.consent.title': 'Conectar assistente',
  'agents.consent.asking': '{name} quer acessar o app em seu nome.',
  'agents.consent.unnamed': 'Um assistente sem nome',
  'agents.consent.verified': 'Identificado por {host}',
  'agents.consent.unverified': 'Sem endereço que confirme quem é',
  'agents.consent.unverifiedHelp':
    'Este assistente se registrou sozinho, sem um endereço próprio que confirme o nome que ele dá. Só permita se foi você quem acabou de conectá-lo.',
  'agents.consent.returnTo': 'Depois você volta para {host}.',
  'agents.consent.can': 'O que ele vai poder fazer',
  'agents.consent.as': 'Ele age como você, com o mesmo papel que você tem em cada grupo.',
  'agents.scope.read': 'Ver seus grupos, peladas e campeonatos',
  'agents.scope.readHelp':
    'Ler o que você já pode ver no app: grupos, jogos, estatísticas, finanças que você enxerga. Não muda nada.',
  'agents.scope.write': 'Registrar e editar',
  'agents.scope.writeHelp':
    'Fazer o que você faz no app sem confirmação: marcar presença, registrar gols, montar times, editar jogos.',
  'agents.scope.sensitive': 'Dinheiro, confiança e exclusões',
  'agents.scope.sensitiveHelp':
    'Cobranças e pagamentos, papéis e convites, e o que apaga dados. Mesmo com isso permitido, cada ação dessas é mostrada antes e só vale depois de uma confirmação.',
  'agents.scope.sensitiveWarning':
    'Inclui mexer em dinheiro e apagar dados em seu nome. Deixe desligado se não precisar.',
  'agents.scope.offline': 'Continuar conectado',
  'agents.scope.offlineHelp':
    'Sem isso, o acesso acaba quando você sair deste aparelho. Com isso, ele dura até você desconectar o assistente (ou 30 dias sem uso).',
  'agents.consent.allow': 'Permitir',
  'agents.consent.refuse': 'Recusar',
  'agents.consent.invalid':
    'Este pedido de conexão não é válido ou já expirou. Volte ao assistente e tente conectar de novo.',
  'agents.consent.stepUp':
    'Este assistente já está conectado e agora pede mais, porque tentou algo que precisa disso. Desligue o que não quiser permitir.',
  'agents.consent.minor': 'Contas de menores de idade não podem conectar assistentes.',
  'agents.consent.failed': 'Não deu para responder agora. Tente de novo.',
  'agents.consent.back': 'Ir para o app',

  'agents.list.title': 'Assistentes conectados',
  'agents.list.help':
    'Assistentes de IA (como Claude ou ChatGPT) que você permitiu agir em seu nome. Desconectar um corta o acesso na hora; para voltar, ele precisa pedir de novo.',
  'agents.list.empty': 'Nenhum assistente conectado.',
  'agents.list.since': 'Conectado em {date}',
  'agents.list.lastUsed': 'Último uso em {date}',
  'agents.list.scopes': '{count, plural, one {# permissão} other {# permissões}}',
  'agents.list.revoke': 'Desconectar',
} as const
