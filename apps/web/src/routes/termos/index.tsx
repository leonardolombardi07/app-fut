import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'
import { Terms } from './-index/terms'

/*
 * The terms of use: public, server-rendered and the same in both builds,
 * like the privacy policy beside them. Its text is one message area named
 * only by `Terms`, which the router splits off with the component.
 */
export const Route = createFileRoute('/termos/')({
  head: () =>
    pageHead({
      title: 'meta.terms.title',
      description: 'meta.terms.description',
      path: '/termos',
      card: 'plain',
    }),
  component: Terms,
})
