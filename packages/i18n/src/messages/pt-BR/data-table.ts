/* What every table and list of people shares: pages, the count, the toolbar. */
export const dataTable = {
  'table.pages': 'Páginas',
  'table.pages.range': '{first}–{last} de {total}',
  'table.pages.rangeFiltered': '{first}–{last} de {total} (filtrados de {all})',
  'table.pages.jump': 'Página, de {count}',
  'table.pages.of': 'de {count}',
  'table.pages.previous': 'Página anterior',
  'table.pages.next': 'Próxima página',
  'table.pages.size': 'Linhas por página',
  'table.pages.sizeValue': '{count} por página',
  'table.count.short': '{filtered, select, true {{shown}/{total}} other {{total}}}',
  'table.filters': 'Filtros',
  'table.filters.count':
    '{count, plural, =0 {Filtros} one {Filtros, # ativo} other {Filtros, # ativos}}',
  'table.filters.done': 'Ver resultados',
} as const
