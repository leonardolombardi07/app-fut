/*
 * The sheet behind the shell's line of actions not yet sent: what waits, what
 * was never sent, and what this device keeps to work with no connection.
 * Plain register: it is about trust in what was recorded.
 */
export const queue = {
  'queue.title': 'A enviar',
  'queue.help':
    'O que você faz sem conexão fica guardado neste aparelho e é enviado, na ordem em que foi feito, quando a conexão volta. Pode fechar o app: nada se perde.',
  'queue.waiting.title': 'Esperando conexão',
  'queue.waiting.about':
    '{count, plural, one {Esta ação já aparece para você e será enviada} other {Estas ações já aparecem para você e serão enviadas}} assim que der.',
  'queue.waiting.empty': 'Tudo o que você fez foi enviado.',
  'queue.offline': 'Sem conexão agora.',
  'queue.madeAt': 'Feita às {at, time, short}',
  'queue.kept.title': 'Neste aparelho',
  'queue.kept.days':
    '{days, plural, one {# pelada guardada} other {# peladas guardadas}} para usar sem conexão.',
  'queue.kept.saving': 'Guardando a pelada neste aparelho.',
  'queue.kept.none':
    'Nenhuma pelada guardada. Abra uma pelada com conexão e ela fica neste aparelho até terminar.',
  'queue.kept.mayBeCleared':
    'O navegador pode apagar o que está guardado se o aparelho ficar sem espaço ou muitos dias sem abrir o app.',
}
