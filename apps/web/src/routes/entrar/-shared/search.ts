import { z } from 'zod'

/** Why someone was sent back to `/entrar`: a link that did not work, a provider, or the session. */
export const SignInSearch = z.object({
  erro: z.enum(['link', 'conta', 'sessao']).optional().catch(undefined),
})
