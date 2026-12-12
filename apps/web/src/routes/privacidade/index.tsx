import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'
import { Policy } from './-index/policy'

/*
 * The privacy policy: public, server-rendered and the same in both builds,
 * since signed-out people, crawlers and Google's review of the sign-in client
 * read it. Its text is one message area named only by `Policy`, which the
 * router splits off with the component: no other page pays for it.
 */
export const Route = createFileRoute('/privacidade/')({
  head: () =>
    pageHead({
      title: 'meta.privacy.title',
      description: 'meta.privacy.description',
      path: '/privacidade',
      card: 'plain',
    }),
  component: Policy,
})
