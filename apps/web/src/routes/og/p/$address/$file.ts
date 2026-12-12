import { createFileRoute } from '@tanstack/react-router'

/*
 * A pelada's share picture, `/og/p/{address}/{version}.png`: its name on the
 * calm card, drawn by the web app's server (`@/lib/link-preview`) only for
 * the address its organizers chose, which is all a stranger is told of it. A
 * renamed pelada gets a new picture. Everything is imported on demand: none
 * of it reaches the browser.
 */
export const Route = createFileRoute('/og/p/$address/$file')({
  server: {
    handlers: {
      async GET({ params }) {
        const [{ sessionPictureResponse }, { ApiUnreachable, unreachableResponse }] =
          await Promise.all([import('@/lib/link-preview/preview'), import('@/lib/api-link/ask')])
        try {
          return await sessionPictureResponse(params.address, params.file)
        } catch (error) {
          if (!(error instanceof ApiUnreachable)) throw error
          /* Written to the log where it was thrown (`ask.unreachable`), with this address. */
          return unreachableResponse()
        }
      },
    },
  },
})
