/*
 * A championship's or a pelada's own address (`/c/{slug}`, `/p/{slug}`): the
 * setting, its checks, the page a pelada's address leads to, and the group's
 * fixed link to its pelada of the moment.
 */
export const address = {
  'address.competition.label': 'Link do campeonato',
  'address.competition.help':
    'Dar um endereço publica o campeonato: a página pública passa a abrir para qualquer pessoa, mesmo sem conta. Escolha um endereço fácil de dizer, como /c/copa-do-bairro. Sem endereço, o campeonato de um grupo é só do grupo; remover o endereço tira a página do ar para quem é de fora. Um campeonato aberto, sem grupo, é sempre público.',
  'address.competition.title': 'Endereço do campeonato',
  'address.session.label': 'Link da pelada',
  'address.session.help':
    'O endereço para compartilhar esta pelada. Quem é do grupo abre a pelada no app; os outros são levados a entrar. Qualquer pessoa que tiver ou adivinhar o link vê o nome da pelada, e nada mais.',
  'address.session.title': 'Endereço da pelada',
  'address.group.label': 'Link fixo das peladas',
  'address.group.help':
    'Um link só, para fixar no grupo do WhatsApp: abre sempre a pelada da vez. A que está rolando, senão a próxima marcada, senão a última jogada; com mais de um dia de pelada, a que vem primeiro. Quem é do grupo cai direto nela; quem não entrou no app entra antes; quem é de fora não vê nada das peladas. A prévia do link diz só que é uma pelada.',
  'address.choose': 'Personalizar',
  'address.publish': 'Publicar',
  'address.unpublished': 'Não publicado: só o grupo vê',
  'address.change': 'Alterar',
  'address.copy': 'Copiar link',
  'address.copied': 'Link copiado',
  'address.field': 'Endereço',
  'address.field.help':
    'Letras minúsculas sem acento, números e hífens, de 3 a 40 caracteres. Cada endereço é de um só campeonato ou pelada no app inteiro.',
  'address.field.placeholder': 'seu-endereco',
  'address.save': 'Salvar endereço',
  'address.remove': 'Remover endereço',
  'address.oldKept.session':
    'Ao salvar ou remover, {old} continua levando para cá: links já compartilhados seguem abrindo, e ninguém mais pode usar esse endereço. Você pode voltar a ele quando quiser. {id} continua funcionando sempre.',
  'address.oldKept.competition':
    'Ao trocar, {old} continua levando para cá: links já compartilhados seguem abrindo, e ninguém mais pode usar esse endereço. Você pode voltar a ele quando quiser. Ao remover, a página de um campeonato de grupo sai do ar para quem é de fora, por qualquer link.',
  'address.problem.shape':
    'Use de 3 a 40 letras minúsculas, números e hífens, sem hífen no começo, no fim ou repetido.',
  'address.problem.reserved': 'Este endereço é reservado pelo app. Escolha outro.',
  'address.problem.idShaped': 'Este endereço parece um código do app. Escolha outro.',
  'address.problem.taken':
    'Este endereço já é ou já foi de outro campeonato ou pelada. Escolha outro.',

  'session.address.missing': 'Esta pelada não está entre as suas',
  'session.address.missing.hint':
    'O link pode ter mudado, ou a pelada é de um grupo em que você não está. Peça um novo link a quem organiza.',
  'group.pelada.outsider': 'Estas peladas são de um grupo em que você não está',
  'group.pelada.outsider.hint': 'Veja quem organiza o grupo e peça para entrar.',
  'group.pelada.outsider.action': 'Ver o grupo',
}
