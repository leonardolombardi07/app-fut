import { createFileRoute } from '@tanstack/react-router'

/*
 * A championship's share picture, `/og/c/{id}/{version}.png`, drawn by the
 * web app's server from what the API answers (`@/lib/link-preview`). The
 * version is in the address, so a championship that is renamed, moved or
 * won gets a new picture and chat apps may keep each one for ever. Everything is imported on
 * demand: none of it reaches the browser.
 */
export const Route = createFileRoute('/og/c/$id/$file')({
  server: {
    handlers: {
      async GET({ params }) {
        const [{ competitionPictureResponse }, { ApiUnreachable, unreachableResponse }] =
          await Promise.all([import('@/lib/link-preview/preview'), import('@/lib/api-link/ask')])
        try {
          return await competitionPictureResponse(params.id, params.file)
        } catch (error) {
          if (!(error instanceof ApiUnreachable)) throw error
          /* Written to the log where it was thrown (`ask.unreachable`), with this id. */
          return unreachableResponse()
        }
      },
    },
  },
})
