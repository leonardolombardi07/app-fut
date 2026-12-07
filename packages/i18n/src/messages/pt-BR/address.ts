/*
 * A championship's or a pelada's own address (`/c/{slug}`, `/p/{slug}`): the
 * setting, its checks, and the page a pelada's address leads to.
 */
export const address = {
  'address.competition.label': 'Link do campeonato',
  'address.competition.help':
    'O endereço para compartilhar a página pública do campeonato. Escolha um endereço fácil de dizer, como /c/copa-do-bairro. Com um endereço, qualquer pessoa que adivinhar o link encontra a página. Remover o endereço não torna o campeonato privado: o link com o código continua abrindo a página sempre.',
  'address.competition.title': 'Endereço do campeonato',
  'address.session.label': 'Link da pelada',
  'address.session.help':
    'O endereço para compartilhar esta pelada. Quem é do grupo abre a pelada no app; os outros são levados a entrar. Qualquer pessoa que tiver ou adivinhar o link vê o nome da pelada, e nada mais.',
  'address.session.title': 'Endereço da pelada',
  'address.choose': 'Personalizar',
  'address.change': 'Alterar',
  'address.copy': 'Copiar link',
  'address.copied': 'Link copiado',
  'address.field': 'Endereço',
  'address.field.help':
    'Letras minúsculas sem acento, números e hífens, de 3 a 40 caracteres. Cada endereço é de um só campeonato ou pelada no app inteiro.',
  'address.field.placeholder': 'seu-endereco',
  'address.save': 'Salvar endereço',
  'address.remove': 'Remover endereço',
  'address.oldKept':
    'Ao salvar ou remover, {old} continua levando para cá: links já compartilhados seguem abrindo, e ninguém mais pode usar esse endereço. Você pode voltar a ele quando quiser. {id} continua funcionando sempre.',
  'address.problem.shape':
    'Use de 3 a 40 letras minúsculas, números e hífens, sem hífen no começo, no fim ou repetido.',
  'address.problem.reserved': 'Este endereço é reservado pelo app. Escolha outro.',
  'address.problem.idShaped': 'Este endereço parece um código do app. Escolha outro.',
  'address.problem.taken':
    'Este endereço já é ou já foi de outro campeonato ou pelada. Escolha outro.',

  'session.address.missing': 'Esta pelada não está entre as suas',
  'session.address.missing.hint':
    'O link pode ter mudado, ou a pelada é de um grupo em que você não está. Peça um novo link a quem organiza.',
  'session.address.openApp': 'Abrir o app',
}
