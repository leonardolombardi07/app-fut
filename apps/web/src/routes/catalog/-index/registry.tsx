import { kitNames } from '@repo/design-tokens'
import { Share2, Undo2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, StageCard } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { TextArea, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { KitBadge } from '@/components/ui/kit-badge'
import { Meter } from '@/components/ui/meter'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Tooltip } from '@/components/ui/tooltip'

export type CatalogEntry = {
  /** The component's file name in `src/components/ui`, without extension. */
  id: string
  title: string
  /** Every state the component can be in. Each one is snapshot-tested in all themes. */
  states: { name: string; render: () => ReactNode }[]
}

function SegmentedDemo() {
  const [value, setValue] = useState<'in' | 'out'>('in')
  return (
    <Segmented
      label="Resposta"
      value={value}
      onValueChange={setValue}
      options={[
        { value: 'in', label: 'Vou' },
        { value: 'out', label: 'Não vou' },
      ]}
    />
  )
}

function SwitchDemo({ initial, disabled }: { initial: boolean; disabled?: boolean }) {
  const [checked, setChecked] = useState(initial)
  return (
    <Switch
      label="Lembretes automáticos"
      description="O app cobra quem está devendo."
      checked={checked}
      onCheckedChange={setChecked}
      {...(disabled === undefined ? {} : { disabled })}
    />
  )
}

function SheetDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setOpen(true)
        }}
      >
        Abrir painel
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Registrar pagamento"
        description="Pedro Henrique"
      >
        <Button
          fullWidth
          onClick={() => {
            setOpen(false)
          }}
        >
          Fechar
        </Button>
      </Sheet>
    </>
  )
}

// Dev-only fixtures: text here is not user-facing and is exempt from the i18n lint rule.
export const catalog: CatalogEntry[] = [
  {
    id: 'avatar',
    title: 'Avatar',
    states: [
      { name: 'small', render: () => <Avatar initials="LL" size="sm" /> },
      { name: 'base', render: () => <Avatar initials="PH" /> },
      { name: 'large', render: () => <Avatar initials="JB" size="lg" /> },
    ],
  },
  {
    id: 'badge',
    title: 'Badge',
    states: [
      { name: 'neutral', render: () => <Badge>Convidado</Badge> },
      { name: 'positive', render: () => <Badge tone="positive">Confirmado</Badge> },
      { name: 'warning', render: () => <Badge tone="warning">1º na espera</Badge> },
      { name: 'danger', render: () => <Badge tone="danger">Deve R$ 30,00</Badge> },
    ],
  },
  {
    id: 'button',
    title: 'Button',
    states: [
      { name: 'primary', render: () => <Button>Confirmar presença</Button> },
      { name: 'secondary', render: () => <Button variant="secondary">Agora não</Button> },
      { name: 'ghost', render: () => <Button variant="ghost">Ver todos</Button> },
      { name: 'danger', render: () => <Button variant="danger">Remover</Button> },
      { name: 'disabled', render: () => <Button disabled>Confirmar presença</Button> },
      { name: 'pending', render: () => <Button pending>Confirmando</Button> },
      { name: 'small', render: () => <Button size="sm">Cobrar</Button> },
      { name: 'court size', render: () => <Button size="court">Fim de jogo</Button> },
    ],
  },
  {
    id: 'card',
    title: 'Card',
    states: [
      {
        name: 'base register',
        render: () => (
          <Card className="w-64">
            <p className="font-semibold">Quinta, 21h</p>
            <p className="text-sm text-text-muted">14 de 16 confirmados</p>
          </Card>
        ),
      },
      {
        name: 'celebration register',
        render: () => (
          <StageCard className="w-64">
            <p className="font-teletext text-xl text-volt">AO VIVO</p>
            <p className="font-stencil text-4xl uppercase">Azul passeou</p>
          </StageCard>
        ),
      },
    ],
  },
  {
    id: 'empty-state',
    title: 'Empty state',
    states: [
      {
        name: 'with action',
        render: () => (
          <EmptyState
            title="Nenhum jogo marcado"
            description="Marque o próximo e mande o link no grupo."
            action={<Button>Marcar jogo</Button>}
          />
        ),
      },
      { name: 'title only', render: () => <EmptyState title="Ninguém na espera" /> },
    ],
  },
  {
    id: 'field',
    title: 'Field',
    states: [
      {
        name: 'empty',
        render: () => <TextField label="Seu nome" placeholder="Como te chamam na pelada" />,
      },
      {
        name: 'with hint',
        render: () => (
          <TextField
            label="Celular"
            hint="Só para confirmar que é você."
            defaultValue="21 99999-0000"
          />
        ),
      },
      {
        name: 'with error',
        render: () => <TextField label="Seu nome" error="Digite seu nome para confirmar." />,
      },
      {
        name: 'disabled',
        render: () => <TextField label="Grupo" defaultValue="Pelada de Quinta" disabled />,
      },
      {
        name: 'text area',
        render: () => <TextArea label="Lista do WhatsApp" placeholder="Cole a lista aqui" />,
      },
    ],
  },
  {
    id: 'icon-button',
    title: 'Icon button',
    states: [
      {
        name: 'default',
        render: () => (
          <IconButton label="Compartilhar link">
            <Share2 aria-hidden="true" />
          </IconButton>
        ),
      },
      {
        name: 'disabled',
        render: () => (
          <IconButton label="Desfazer" disabled>
            <Undo2 aria-hidden="true" />
          </IconButton>
        ),
      },
    ],
  },
  {
    id: 'kit-badge',
    title: 'Kit badge',
    states: kitNames.map((kit) => ({
      name: kit,
      render: () => <KitBadge kit={kit} name={kit} />,
    })),
  },
  {
    id: 'meter',
    title: 'Meter',
    states: [
      {
        name: 'partly full',
        render: () => (
          <div className="w-64">
            <Meter label="Vagas preenchidas" value={14} max={16} valueText="14 de 16 confirmados" />
          </div>
        ),
      },
      {
        name: 'full',
        render: () => (
          <div className="w-64">
            <Meter label="Vagas preenchidas" value={16} max={16} valueText="16 de 16 confirmados" />
          </div>
        ),
      },
      {
        name: 'empty',
        render: () => (
          <div className="w-64">
            <Meter label="Vagas preenchidas" value={0} max={16} valueText="0 de 16 confirmados" />
          </div>
        ),
      },
    ],
  },
  {
    id: 'segmented',
    title: 'Segmented',
    states: [{ name: 'two options', render: () => <SegmentedDemo /> }],
  },
  {
    id: 'sheet',
    title: 'Sheet',
    states: [{ name: 'closed, with trigger', render: () => <SheetDemo /> }],
  },
  {
    id: 'switch',
    title: 'Switch',
    states: [
      { name: 'off', render: () => <SwitchDemo initial={false} /> },
      { name: 'on', render: () => <SwitchDemo initial /> },
      { name: 'disabled', render: () => <SwitchDemo initial={false} disabled /> },
    ],
  },
  {
    id: 'tooltip',
    title: 'Tooltip',
    states: [
      {
        name: 'on a button',
        render: () => (
          <Tooltip label="Desfaz o último lance">
            <Button variant="secondary">Desfazer</Button>
          </Tooltip>
        ),
      },
    ],
  },
]
