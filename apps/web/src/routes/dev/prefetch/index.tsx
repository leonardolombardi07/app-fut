import { createFileRoute, notFound } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'
/* Not the barrel: `beforeLoad` runs with the app's first script. */
import { prototypeEnabled } from '@/lib/data/prototype'
import { PrefetchProof } from './-index/prefetch-proof'

/* Dev-only tooling (D2 piece 8's proof); text here is exempt from the i18n rule. */
export const Route = createFileRoute('/dev/prefetch/')({
  head: () => pageHead({ title: 'meta.dev.prefetch.title', hidden: true }),
  ssr: false,
  beforeLoad: () => {
    /* Also on the real API in development (`pnpm local`). */
    if (!prototypeEnabled && !import.meta.env.DEV) throw notFound()
  },
  component: PrefetchProof,
})
