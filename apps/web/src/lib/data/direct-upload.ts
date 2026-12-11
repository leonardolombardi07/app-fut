import { type SendDirect } from '@repo/api-client'

/*
 * A file's bytes straight to the file store (docs/backend.md, "Files"), by
 * XMLHttpRequest because `fetch` cannot tell how much of a body has gone. No
 * cookie and no header but the signed ones: the store is another origin.
 */

/** A long video on a slow phone: well past what a normal request takes. */
const timeoutMs = 30 * 60 * 1000

export function sendDirect(
  ...[direct, bytes, progress, signal]: Parameters<SendDirect>
): ReturnType<SendDirect> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Cancelled', 'AbortError'))
      return
    }
    const request = new XMLHttpRequest()
    request.open(direct.method, direct.url)
    request.timeout = timeoutMs
    for (const [name, value] of Object.entries(direct.headers)) {
      request.setRequestHeader(name, value)
    }
    if (progress) {
      request.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && event.total > 0) progress(event.loaded / event.total)
      })
    }
    request.addEventListener('load', () => {
      resolve(request.status)
    })
    request.addEventListener('error', () => {
      reject(new Error('The file store did not answer'))
    })
    request.addEventListener('timeout', () => {
      reject(new Error('The upload took too long'))
    })
    request.addEventListener('abort', () => {
      reject(new DOMException('Cancelled', 'AbortError'))
    })
    signal?.addEventListener(
      'abort',
      () => {
        request.abort()
      },
      { once: true },
    )
    request.send(bytes)
  })
}
