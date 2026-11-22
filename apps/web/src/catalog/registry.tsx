import type { ReactNode } from 'react'
import { Button } from '../components/Button'

export type CatalogEntry = {
  id: string
  title: string
  /** Every state the component can be in. Each one is snapshot-tested in all themes. */
  states: { name: string; render: () => ReactNode }[]
}

// Dev-only fixtures: text here is not user-facing and is exempt from the i18n lint rule.
export const catalog: CatalogEntry[] = [
  {
    id: 'button',
    title: 'Button',
    states: [
      { name: 'primary', render: () => <Button>Confirmar presença</Button> },
      { name: 'secondary', render: () => <Button variant="secondary">Agora não</Button> },
      { name: 'disabled', render: () => <Button disabled>Confirmar presença</Button> },
      { name: 'pending', render: () => <Button pending>Confirmando</Button> },
      { name: 'court size', render: () => <Button size="court">Fim de jogo</Button> },
      {
        name: 'court size, secondary',
        render: () => (
          <Button size="court" variant="secondary">
            Desfazer
          </Button>
        ),
      },
    ],
  },
]
