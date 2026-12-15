import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { prototypeEnabled } from '@/lib/data/prototype'
import { pageHead } from '@/lib/head'
import { Claim } from './-passo/claim'
import { Confirm } from './-passo/confirm'
import { Erasure } from './-passo/erasure'
import { Profile } from './-passo/profile'
import { noFraming } from './-shared/no-framing'

/*
 * The steps after `/entrar`: confirming an emailed link (`confirmar`), saying
 * a name (`perfil`), claiming a profile (`vincular`) and asking to be erased
 * (`apagar`). One route for the four because every route's record is in the first script every page pays
 * for; the pages themselves load only when opened.
 */
function titleOf(passo: string) {
  if (passo === 'confirmar') return 'meta.signIn.confirm.title'
  if (passo === 'perfil') return 'meta.signIn.profile.title'
  if (passo === 'vincular') return 'meta.signIn.claim.title'
  if (passo === 'apagar') return 'meta.signIn.erasure.title'
  return 'meta.signIn.title'
}

export const Route = createFileRoute('/entrar/$passo')({
  beforeLoad: ({ params }) => {
    if (prototypeEnabled) throw redirect({ to: '/app' })
    if (!['confirmar', 'perfil', 'vincular', 'apagar'].includes(params.passo)) throw notFound()
  },
  head: ({ params }) => pageHead({ title: titleOf(params.passo), hidden: true, card: 'plain' }),
  headers: noFraming,
  ssr: false,
  component: Step,
})

function Step() {
  const { passo } = Route.useParams()
  if (passo === 'confirmar') return <Confirm />
  if (passo === 'perfil') return <Profile />
  if (passo === 'apagar') return <Erasure />
  return <Claim />
}
