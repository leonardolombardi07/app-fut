/*
 * What the legal pages (`/privacidade`, `/termos`) share: their chrome and who
 * answers for the app. Named only by the shared legal page, so the area loads
 * with those pages and never in another page's first script. The two
 * `provider` values are placeholders the owner fills in before publishing.
 */
export const legal = {
  'legal.back': 'Ir para o app',
  'legal.contents': 'Nesta página',
  /** Read after a section's "#" link by a screen reader. */
  'legal.anchor': 'Link para esta seção',
  'legal.toTop': 'Voltar ao topo',
  'legal.provider.label': 'Responsável',
  'legal.provider.contactLabel': 'Contato',
  /* Placeholders: the owner fills these in. Never a real name or address in the code before that. */
  'legal.provider.name': '[A PREENCHER: nome do responsável]',
  'legal.provider.email': '[A PREENCHER: email de contato]',
} as const
