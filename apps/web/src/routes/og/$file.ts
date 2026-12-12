import { createFileRoute } from '@tanstack/react-router'

/*
 * A share card's former address, `/og/{card}-{hash}.png`: the current files
 * are served before any route, so only an address whose file was replaced
 * when the card was drawn again gets here (`@/lib/link-preview`). It is
 * answered with the card as it is now. Everything is imported on demand:
 * none of it reaches the browser.
 */
export const Route = createFileRoute('/og/$file')({
  server: {
    handlers: {
      async GET({ params }) {
        const { oldCardResponse } = await import('@/lib/link-preview/preview')
        return oldCardResponse(params.file)
      },
    },
  },
})
