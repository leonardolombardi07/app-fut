/*
 * What the legal pages (`/privacidade`, `/termos`) share: their chrome and who
 * to write to. Named only by the shared legal page, so the area loads with
 * those pages and never in another page's first script. The contact is the
 * only way the texts name who answers for the app (the owner, 2026-12-11: no
 * name or address, so the texts stay true as that changes).
 */
export const legal = {
  'legal.back': 'Ir para o app',
  'legal.contents': 'Nesta página',
  /** Read after a section's "#" link by a screen reader. */
  'legal.anchor': 'Link para esta seção',
  'legal.toTop': 'Voltar ao topo',
  'legal.contact.label': 'Contato',
  /** The app's own address, never a person's: the one place both pages read it from. */
  'legal.contact.email': 'fale.jogabonito@gmail.com',
} as const
