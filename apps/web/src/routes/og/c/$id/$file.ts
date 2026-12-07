import { createFileRoute } from '@tanstack/react-router'

/*
 * A championship's share picture, `/og/c/{id}/{version}.png`, drawn on the
 * server (`@/lib/server/share-image`). The version is in the address, so a
 * renamed championship gets a new picture and chat apps may keep each one
 * for ever. Everything is imported on demand: none of it reaches the browser.
 */
export const Route = createFileRoute('/og/c/$id/$file')({
  server: {
    handlers: {
      async GET({ request, params }) {
        const [{ observe }, { shareImageResponse }] = await Promise.all([
          import('@/lib/server/observe'),
          import('@/lib/server/preview'),
        ])
        return observe(request, () => shareImageResponse(params.id, params.file))
      },
    },
  },
})
