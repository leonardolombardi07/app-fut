import { createFileRoute, notFound } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'
/* Not the barrel: `beforeLoad` runs with the app's first script. */
import { prototypeEnabled } from '@/lib/data/prototype'
import { SubjectsProof } from './-index/subjects-proof'

/* Dev-only tooling (D2 piece 4's proof); text here is exempt from the i18n rule. */
export const Route = createFileRoute('/dev/subjects/')({
  head: () => pageHead({ title: 'meta.dev.subjects.title', hidden: true }),
  ssr: false,
  beforeLoad: () => {
    /* Also on the real API in development (`pnpm local`), to prove the store against it. */
    if (!prototypeEnabled && !import.meta.env.DEV) throw notFound()
  },
  component: SubjectsProof,
})
