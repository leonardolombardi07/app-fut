/*
 * A championship's or a pelada's own address (`/c/{slug}`, `/p/{slug}`): the
 * setting, its checks, and the page a pelada's address leads to.
 */
export const address = {
  'address.competition.label': 'Link do campeonato',
  'address.competition.help':
    'O endereço para compartilhar a página pública do campeonato. Escolha um endereço fácil de dizer, como /c/copa-do-bairro; o link com o código continua funcionando sempre.',
  'address.competition.title': 'Endereço do campeonato',
  'address.session.label': 'Link da pelada',
  'address.session.help':
    'O endereço para compartilhar esta pelada. Quem é do grupo abre a pelada no app; os outros são levados a entrar. Quem recebe o link vê só o nome da pelada.',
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
  'address.oldStops':
    'Ao salvar ou remover, {old} deixa de funcionar na hora e fica livre para qualquer pessoa usar. Links já compartilhados com ele param de abrir. {id} continua funcionando sempre.',
  'address.problem.shape':
    'Use de 3 a 40 letras minúsculas, números e hífens, sem hífen no começo, no fim ou repetido.',
  'address.problem.reserved': 'Este endereço é reservado pelo app. Escolha outro.',
  'address.problem.idShaped': 'Este endereço parece um código do app. Escolha outro.',
  'address.problem.taken': 'Este endereço já está em uso. Escolha outro.',

  'session.address.missing': 'Esta pelada não está entre as suas',
  'session.address.missing.hint':
    'O link pode ter mudado, ou a pelada é de um grupo em que você não está. Peça um novo link a quem organiza.',
  'session.address.openApp': 'Abrir o app',
}
