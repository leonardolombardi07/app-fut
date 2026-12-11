/*
 * The shell's line about files still on their way. Apart from `common`, which
 * is in the first script: these load with the signed-in area's layout.
 */
export const uploadsBar = {
  /** The shell's line about files still on their way, on every screen; it opens the list of them. */
  'uploadsBar.label':
    '{pending, plural, =0 {{failed, plural, one {# envio não foi} other {# envios não foram}}} other {Enviando {done} de {total}}}',
  /** The queue waits out the server's limit by itself. */
  'uploadsBar.resumes': 'continua em {seconds, number} s',
  'uploadsBar.open': 'Ver envios',
}
