import { createFileRoute, notFound } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'
/* Not the barrel: `beforeLoad` runs with the app's first script. */
import { prototypeEnabled } from '@/lib/data/prototype'
import { DeviceProof } from './-index/device-proof'

/* Dev-only tooling (D2 piece 6's proof); text here is exempt from the i18n rule. */
export const Route = createFileRoute('/dev/device/')({
  head: () => pageHead({ title: 'meta.dev.device.title', hidden: true }),
  ssr: false,
  beforeLoad: () => {
    /* Also on the real API in development (`pnpm local`), to prove device storage against it. */
    if (!prototypeEnabled && !import.meta.env.DEV) throw notFound()
  },
  component: DeviceProof,
})
