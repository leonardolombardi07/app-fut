import { createFileRoute } from '@tanstack/react-router'

/*
 * A pelada's share picture by its id, `/og/s/{id}/{version}.png`: when and
 * where it is on the calm card, drawn by the web app's server
 * (`@/lib/link-preview`), which is all a stranger holding its link is told of
 * it. A pelada moved to another day or place gets a new picture. Everything
 * is imported on demand: none of it reaches the browser.
 */
export const Route = createFileRoute('/og/s/$id/$file')({
  server: {
    handlers: {
      async GET({ params }) {
        const [{ sessionFactsPictureResponse }, { ApiUnreachable, unreachableResponse }] =
          await Promise.all([import('@/lib/link-preview/preview'), import('@/lib/api-link/ask')])
        try {
          return await sessionFactsPictureResponse(params.id, params.file)
        } catch (error) {
          if (!(error instanceof ApiUnreachable)) throw error
          /* Written to the log where it was thrown (`ask.unreachable`), with this address. */
          return unreachableResponse()
        }
      },
    },
  },
})
