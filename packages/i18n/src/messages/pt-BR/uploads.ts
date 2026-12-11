/* The upload queue: every photo, video and file on its way, on any screen. ICU message syntax. */
export const uploads = {
  'uploads.title': 'Envios',
  'uploads.help':
    'Os arquivos vão aos poucos, no ritmo que o servidor aceita, e esperam sozinhos quando ele pede uma pausa. Pode fechar esta janela e seguir usando o app; só não feche nem recarregue a página antes de terminar, ou o que faltar não vai.',
  /** One file's step, under its picture. */
  'uploads.state':
    '{state, select, waiting {Na fila} sending {Enviando} confirming {Conferindo} saving {Publicando} done {Enviado} failed {Não foi} other {}}',
  'uploads.sent': 'Enviando {sent, number, percent}',
  /** The line over a batch: how far it got, and what is left. */
  'uploads.overview':
    '{done} de {total} {total, plural, one {enviado} other {enviados}}{failed, plural, =0 {} one {, # não foi} other {, # não foram}}',
  /** The server asked for a pause: the queue starts again by itself. */
  'uploads.resumes': 'Pausa pedida pelo servidor: continua sozinho em {seconds, number} s.',
  'uploads.cancel': 'Tirar {name} do envio',
  'uploads.retry': 'Enviar {name} de novo',
  'uploads.retryAll': '{count, plural, one {Tentar de novo} other {Tentar os # de novo}}',
  'uploads.cancelAll': 'Cancelar o que falta',
  /** Closes the sheet; the files keep going. */
  'uploads.keepGoing': 'Continuar em segundo plano',
  'uploads.empty': 'Nada sendo enviado agora.',
  /** A file without a name of its own (a pasted picture). */
  'uploads.unnamed': 'Arquivo sem nome',
}
