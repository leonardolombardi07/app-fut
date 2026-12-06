import { z } from 'zod'

/* Apart from the view: routes read it for their address (see `profile-tab.ts`). */
export const ScopedStatsTab = z.enum(['geral', 'voce', 'destaques', 'rankings', 'tabela'])
export type ScopedStatsTab = z.infer<typeof ScopedStatsTab>
