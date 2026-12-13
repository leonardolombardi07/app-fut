/*
 * The shell's line about actions made with no connection and not yet sent.
 * Apart from `queue`, which loads with the sheet it opens: this one loads
 * with the signed-in area's layout.
 */
export const queueBar = {
  /** On every screen while something waits; it opens the list. */
  'queueBar.label':
    '{waiting, plural, =0 {{notSent, plural, one {# ação não enviada} other {# ações não enviadas}}} one {# ação a enviar} other {# ações a enviar}}',
  'queueBar.open': 'Ver o que falta enviar',
}
