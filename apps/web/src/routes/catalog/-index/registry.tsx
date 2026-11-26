import { cardNames, kitColour, kitNames, namedColour } from '@repo/design-tokens'
import { BarChart3, List, Share2, Undo2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, StageCard } from '@/components/ui/card'
import { CardMark } from '@/components/ui/card-mark'
import { Chip, chipClass } from '@/components/ui/chip'
import { ColourPicker } from '@/components/ui/colour-picker'
import { Combobox, ComboboxMenu, type ComboboxOption } from '@/components/ui/combobox'
import { Drawer } from '@/components/ui/drawer'
import { EmptyState } from '@/components/ui/empty-state'
import { TextArea, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { KitBadge } from '@/components/ui/kit-badge'
import { MarkdownText } from '@/components/ui/markdown'
import { MarkdownEditor } from '@/components/ui/markdown-editor'
import {
  Menu,
  MenuGroup,
  MenuItem,
  MenuLink,
  MenuRadioGroup,
  MenuRadioItem,
} from '@/components/ui/menu'
import { Meter } from '@/components/ui/meter'
import { Popover } from '@/components/ui/popover'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { SidePanel } from '@/components/ui/side-panel'
import { Slider } from '@/components/ui/slider'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { TeamPaint } from '@/components/ui/team-paint'
import { Tooltip } from '@/components/ui/tooltip'

/* Colours come from the token package: the catalog holds no raw colour either. */
const wine = namedColour('vinho') ?? kitColour('red')
const sky = namedColour('celeste') ?? kitColour('blue')
const navy = namedColour('azul marinho') ?? kitColour('black')

function ColourPickerDemo() {
  const [value, setValue] = useState(wine)
  return (
    <div className="w-80">
      <ColourPicker
        value={value}
        onChange={setValue}
        presets={[
          { label: 'Vinho', hex: wine },
          { label: 'Celeste', hex: sky },
        ]}
        readName={(name) => (name === 'vinho' ? wine : undefined)}
        labels={{
          area: 'Tom da cor',
          areaValue: (s, v) => `Saturação ${String(s)}%, brilho ${String(v)}%`,
          hue: 'Matiz',
          hex: 'Código (hex)',
          name: 'Ou escreva o nome de uma cor',
          unknownName: 'Não conhecemos essa cor.',
          presets: 'Cores comuns',
        }}
      />
    </div>
  )
}

function ViewMenuDemo() {
  const [view, setView] = useState<'board' | 'pitch'>('board')
  return (
    <Menu align="start" trigger={<Button variant="secondary">Visualização</Button>}>
      <MenuRadioGroup value={view} onValueChange={setView} heading="Ver como">
        <MenuRadioItem value="board">Quadro</MenuRadioItem>
        <MenuRadioItem value="pitch">Campo</MenuRadioItem>
      </MenuRadioGroup>
    </Menu>
  )
}

const venues: ComboboxOption<string>[] = [
  { value: 'aterro-1', label: 'Quadra 1', group: 'Campo do Aterro' },
  { value: 'aterro-2', label: 'Quadra 2', group: 'Campo do Aterro' },
  { value: 'aterro', label: 'Qualquer quadra', group: 'Campo do Aterro' },
  { value: 'sao-januario', label: 'Quadra coberta', group: 'São Januário' },
]

const players: ComboboxOption<string>[] = [
  'Ana Souza',
  'Bruno Lima',
  'Caio Mendes',
  'Diego Rocha',
  'Eduardo Pires',
  'Fábio Nunes',
  'Gabriel Costa',
  'Henrique Alves',
  'Igor Santos',
  'João Pedro',
  'Lucas Ferreira',
  'Marcos Vinícius',
  'Nathan Ribeiro',
  'Otávio Dias',
  'Paulo Henrique',
  'Rafael Gomes',
].map((name) => ({ value: name, label: name }))

function ComboboxMenuDemo() {
  const [value, setValue] = useState('')
  return (
    <ComboboxMenu
      label="Jogador"
      value={value}
      options={[{ value: '', label: 'Todo mundo' }, ...players]}
      onValueChange={setValue}
      trigger={
        <button type="button" className={chipClass(value !== '')}>
          {value === '' ? 'Jogador' : value}
        </button>
      }
    />
  )
}

function ComboboxActionsDemo() {
  const [last, setLast] = useState('nada')
  return (
    <div className="flex items-center gap-3">
      <ComboboxMenu
        label="Atalhos"
        value={undefined}
        options={[
          { value: 'quadra', label: 'Aluguel da quadra' },
          { value: 'goleiro', label: 'Goleiro de aluguel', disabled: true },
          { value: 'bolas', label: 'Bolas e coletes' },
        ]}
        onValueChange={setLast}
        trigger={<Button variant="ghost">Atalhos</Button>}
      />
      <span className="text-sm text-text-muted">{last}</span>
    </div>
  )
}

function ComboboxDemo({
  options,
  initial,
  ...props
}: {
  options: ComboboxOption<string>[]
  initial: string | undefined
  label?: string
  hint?: string
  error?: string
  disabled?: boolean
  placeholder?: string
}) {
  const [value, setValue] = useState(initial)
  return (
    <div className="w-80">
      <Combobox label="Local" {...props} options={options} value={value} onValueChange={setValue} />
    </div>
  )
}

function MarkdownEditorDemo({ initial, error }: { initial: string; error?: string }) {
  const [value, setValue] = useState(initial)
  return (
    <div className="w-96 max-w-full">
      <MarkdownEditor
        label="Descrição"
        value={value}
        onValueChange={setValue}
        maxLength={2000}
        placeholder="Uma bicicleta de fora da área..."
        {...(error === undefined ? {} : { error })}
      />
    </div>
  )
}

const lineBreak = '\n'

const sampleMarkdown = [
  'Bola **no ângulo**, de _primeira_.',
  ['- Passe de calcanhar', '- Goleiro nem viu'].join(lineBreak),
  '> Golaço da noite',
  'Vídeo em [instagram.com](https://instagram.com).',
].join(lineBreak + lineBreak)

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

function StepperDemo({ initial, disabled }: { initial: number; disabled?: boolean }) {
  const [value, setValue] = useState(initial)
  return (
    <div className="w-64">
      <Stepper
        label="Gols do Azul"
        decreaseLabel="Um gol a menos"
        increaseLabel="Um gol a mais"
        value={value}
        onValueChange={setValue}
        min={0}
        max={9}
        {...(disabled === undefined ? {} : { disabled })}
      />
    </div>
  )
}

function SliderDemo({
  initial,
  size,
  disabled,
}: {
  initial: number | null
  size?: 'sm' | 'base'
  disabled?: boolean
}) {
  const [value, setValue] = useState(initial)
  return (
    <div className="w-80">
      <Slider
        label="Ritmo"
        value={value}
        onValueChange={setValue}
        {...(size === undefined ? {} : { size })}
        {...(disabled === undefined ? {} : { disabled })}
      />
    </div>
  )
}

function TabsDemo({ width = 'w-96' }: { width?: 'w-96' | 'w-60' }) {
  const [value, setValue] = useState<'overview' | 'stats' | 'similar'>('overview')
  return (
    <div className={width}>
      <Tabs
        label="Perfil"
        value={value}
        onValueChange={setValue}
        items={[
          { value: 'overview', label: 'Visão geral', icon: <List /> },
          { value: 'stats', label: 'Estatísticas', icon: <BarChart3 /> },
          { value: 'similar', label: 'Parecidos' },
        ]}
      >
        <TabPanel value="overview">Posição, país e idade.</TabPanel>
        <TabPanel value="stats">Jogos, gols e assistências.</TabPanel>
        <TabPanel value="similar">Quem joga parecido.</TabPanel>
      </Tabs>
    </div>
  )
}

function SidePanelDemo({
  initiallyOpen,
  stacked = false,
}: {
  initiallyOpen: boolean
  /** Opens on a view stacked over the first one, with the way back. */
  stacked?: boolean
}) {
  const [open, setOpen] = useState(initiallyOpen)
  const [over, setOver] = useState(stacked)
  return (
    <div className="flex h-96 w-full overflow-hidden rounded-xl border border-border">
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        {['Renan Albuquerque', 'Davi Nogueira', 'Otávio Prates'].map((name) => (
          <Button
            key={name}
            variant="secondary"
            onClick={() => {
              setOpen(true)
            }}
          >
            {name}
          </Button>
        ))}
      </div>
      <SidePanel
        open={open}
        fill="parent"
        onClose={() => {
          setOpen(false)
        }}
        kicker={over ? 'Comparar jogadores' : 'Jogador'}
        title="Renan Albuquerque"
        labels={{ close: 'Fechar painel', resize: 'Largura do painel' }}
        {...(over
          ? {
              back: {
                label: 'Voltar',
                onBack: () => {
                  setOver(false)
                },
              },
            }
          : {})}
      >
        {over ? (
          <p>Renan Albuquerque contra Davi Nogueira</p>
        ) : (
          <>
            <p>Atacante · 6 peladas · 100% de presença</p>
            <Button
              variant="secondary"
              onClick={() => {
                setOver(true)
              }}
            >
              Comparar
            </Button>
          </>
        )}
      </SidePanel>
    </div>
  )
}

function DrawerDemo({
  size = 'base',
  initiallyOpen = false,
  footer = true,
}: {
  size?: 'base' | 'wide'
  initiallyOpen?: boolean
  footer?: boolean
}) {
  const [open, setOpen] = useState(initiallyOpen)
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setOpen(true)
        }}
      >
        Abrir gaveta
      </Button>
      <Drawer
        open={open}
        size={size}
        onOpenChange={setOpen}
        title="Adicionar jogador"
        description="Entra como convidado e assume o perfil depois."
        labels={{ close: 'Fechar' }}
        {...(footer
          ? {
              footer: (
                <Button
                  fullWidth
                  onClick={() => {
                    setOpen(false)
                  }}
                >
                  Adicionar
                </Button>
              ),
            }
          : {})}
      >
        <TextField label="Nome" />
        <ComboboxDemo options={players} initial="Rafael Gomes" label="Copiar de" />
      </Drawer>
    </>
  )
}

function SheetDemo({ size = 'base' }: { size?: 'base' | 'wide' }) {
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
        size={size}
        onOpenChange={setOpen}
        title="Registrar pagamento"
        description="Pedro Henrique"
      >
        <div className="mb-4">
          <ComboboxDemo options={players} initial="Rafael Gomes" label="De" />
        </div>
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
      { name: 'square', render: () => <Avatar initials="AG" shape="square" /> },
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
    id: 'card-mark',
    title: 'Card mark',
    states: [
      ...cardNames.map((colour) => ({
        name: colour,
        render: () => <CardMark colour={colour} />,
      })),
      { name: 'small', render: () => <CardMark colour="yellow" size="sm" /> },
      { name: 'large', render: () => <CardMark colour="red" size="lg" /> },
    ],
  },
  {
    id: 'chip',
    title: 'Chip',
    states: [
      { name: 'active', render: () => <Chip active>Times</Chip> },
      { name: 'inactive', render: () => <Chip active={false}>Partidas</Chip> },
      {
        name: 'disabled',
        render: () => (
          <Chip active={false} disabled>
            Jogadores
          </Chip>
        ),
      },
      {
        name: 'wrapping',
        render: () => (
          <div className="flex w-64 flex-wrap gap-1.5">
            <Chip active>Visão geral</Chip>
            <Chip active={false}>Partidas</Chip>
            <Chip active={false}>Times</Chip>
          </div>
        ),
      },
    ],
  },
  {
    id: 'combobox',
    title: 'Combobox',
    states: [
      {
        name: 'default',
        render: () => <ComboboxDemo options={players} initial="Caio Mendes" label="Jogador" />,
      },
      {
        name: 'options with details',
        render: () => (
          <ComboboxDemo
            options={players.map((option, index) => ({
              ...option,
              detail: `MC · ${String(90 - index)}`,
            }))}
            initial={undefined}
            label="Copiar atributos de"
            placeholder="Busque alguém do grupo"
          />
        ),
      },
      {
        name: 'placeholder and hint',
        render: () => (
          <ComboboxDemo
            options={players}
            initial={undefined}
            label="Jogador"
            placeholder="Escolha um jogador"
            hint="Digite para buscar."
          />
        ),
      },
      { name: 'grouped', render: () => <ComboboxDemo options={venues} initial="aterro-2" /> },
      {
        name: 'with avatars',
        render: () => (
          <ComboboxDemo
            options={players.map((option) => ({
              ...option,
              group: 'Azul em campo',
              media: (
                <Avatar
                  initials={option.label
                    .split(' ')
                    .map((part) => part.charAt(0))
                    .join('')}
                  size="sm"
                />
              ),
            }))}
            initial={players[0]?.value}
            label="Quem fez"
          />
        ),
      },
      {
        name: 'none option',
        render: () => (
          <ComboboxDemo
            options={[{ value: '', label: 'Sem árbitro' }, ...players]}
            initial=""
            label="Árbitro"
          />
        ),
      },
      {
        name: 'with error',
        render: () => (
          <ComboboxDemo
            options={players}
            initial="Ana Souza"
            label="Para"
            error="Escolha outra pessoa."
          />
        ),
      },
      {
        name: 'disabled',
        render: () => <ComboboxDemo options={venues} initial="aterro" disabled />,
      },
      {
        name: 'disabled option',
        render: () => (
          <ComboboxDemo
            options={players.map((option, index) => ({ ...option, disabled: index % 3 === 0 }))}
            initial="Bruno Lima"
            label="Jogador"
          />
        ),
      },
      { name: 'menu from a filter chip', render: () => <ComboboxMenuDemo /> },
      { name: 'menu of actions', render: () => <ComboboxActionsDemo /> },
    ],
  },
  {
    id: 'drawer',
    title: 'Drawer',
    states: [
      { name: 'closed, with trigger', render: () => <DrawerDemo /> },
      { name: 'closed, wide', render: () => <DrawerDemo size="wide" /> },
      { name: 'closed, no footer', render: () => <DrawerDemo footer={false} /> },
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
            title="Nenhuma pelada marcada"
            description="Marque o próximo e mande o link no grupo."
            action={<Button>Marcar pelada</Button>}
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
    states: [
      ...kitNames.map((kit) => ({
        name: kit,
        render: () => <KitBadge kit={kit} name={kit} />,
      })),
      {
        name: 'one, two and three colours, at every size',
        render: () => (
          <div className="flex flex-col gap-2">
            {(['sm', 'base', 'lg'] as const).map((size) => (
              <div key={size} className="flex items-center gap-2">
                <KitBadge kit="red" colours={[wine]} name="Vinho" size={size} />
                <KitBadge
                  kit="blue"
                  colours={[navy, kitColour('white')]}
                  name="Marinho"
                  size={size}
                />
                <KitBadge
                  kit="yellow"
                  colours={[kitColour('yellow'), kitColour('green'), kitColour('blue')]}
                  name="Canarinho"
                  size={size}
                />
                <KitBadge
                  kit="white"
                  colours={[sky, kitColour('white')]}
                  name="Celeste"
                  size={size}
                  className="rounded-full"
                />
              </div>
            ))}
          </div>
        ),
      },
    ],
  },
  {
    id: 'markdown',
    title: 'Markdown',
    states: [
      { name: 'base', render: () => <MarkdownText source={sampleMarkdown} className="w-96" /> },
      {
        name: 'small muted',
        render: () => (
          <MarkdownText source={sampleMarkdown} size="sm" tone="muted" className="w-96" />
        ),
      },
      {
        name: 'unsafe input stays text',
        render: () => (
          <MarkdownText
            source={
              '<script>alert(1)</script> [link](javascript:alert(1)) ![foto](https://x.test/a.png) # Título'
            }
            className="w-96"
          />
        ),
      },
    ],
  },
  {
    id: 'markdown-editor',
    title: 'Markdown editor',
    states: [
      { name: 'empty', render: () => <MarkdownEditorDemo initial="" /> },
      { name: 'filled', render: () => <MarkdownEditorDemo initial={sampleMarkdown} /> },
      {
        name: 'error',
        render: () => (
          <MarkdownEditorDemo initial="" error="Diga quem foi ou escreva o que aconteceu." />
        ),
      },
    ],
  },
  {
    id: 'menu',
    title: 'Menu',
    states: [
      {
        name: 'trigger, with items, a group, a link, disabled and danger',
        render: () => (
          <Menu trigger={<Button variant="secondary">Opções</Button>}>
            <MenuItem onSelect={() => undefined}>Comparar</MenuItem>
            <MenuLink link={<a href="/catalog" />}>Ver perfil</MenuLink>
            <MenuGroup heading="Mover para">
              <MenuItem onSelect={() => undefined}>Azul</MenuItem>
              <MenuItem disabled onSelect={() => undefined}>
                Laranja
              </MenuItem>
            </MenuGroup>
            <MenuItem tone="danger" onSelect={() => undefined}>
              Remover
            </MenuItem>
          </Menu>
        ),
      },
      {
        name: 'a choice of one',
        render: () => <ViewMenuDemo />,
      },
    ],
  },
  {
    id: 'colour-picker',
    title: 'Colour picker',
    states: [{ name: 'a picked colour', render: () => <ColourPickerDemo /> }],
  },
  {
    id: 'tabs',
    title: 'Tabs',
    states: [
      { name: 'first active', render: () => <TabsDemo /> },
      { name: 'narrow, scrolls', render: () => <TabsDemo width="w-60" /> },
    ],
  },
  {
    id: 'team-paint',
    title: 'Team paint',
    states: [
      {
        name: 'a kit, and the same kit with a picked colour',
        render: () => (
          <div className="flex gap-2">
            <KitBadge kit="blue" name="Azul" />
            <TeamPaint colours={[wine]}>
              <KitBadge kit="blue" name="Vinho" />
            </TeamPaint>
            <KitBadge kit="yellow" colours={[navy]} name="Marinho" />
          </div>
        ),
      },
    ],
  },
  {
    id: 'popover',
    title: 'Popover',
    states: [
      {
        name: 'closed trigger',
        render: () => (
          <Popover title="Nível por grupo" trigger={<Button variant="secondary">Detalhes</Button>}>
            <p className="text-sm">Ataque 70, defesa 64.</p>
          </Popover>
        ),
      },
      {
        name: 'opens on hover',
        render: () => (
          <Popover
            title="Aceleração"
            openOnHover
            trigger={<Button variant="secondary">Passe o mouse</Button>}
          >
            <p className="text-sm">Rapidez para atingir a velocidade máxima.</p>
          </Popover>
        ),
      },
    ],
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
    states: [
      { name: 'closed, with trigger', render: () => <SheetDemo /> },
      { name: 'closed, wide', render: () => <SheetDemo size="wide" /> },
    ],
  },
  {
    id: 'side-panel',
    title: 'SidePanel',
    states: [
      { name: 'closed', render: () => <SidePanelDemo initiallyOpen={false} /> },
      { name: 'open beside a list', render: () => <SidePanelDemo initiallyOpen /> },
      { name: 'stacked, with back', render: () => <SidePanelDemo initiallyOpen stacked /> },
    ],
  },
  {
    id: 'slider',
    title: 'Slider',
    states: [
      { name: 'set', render: () => <SliderDemo initial={87} /> },
      { name: 'unset', render: () => <SliderDemo initial={null} /> },
      { name: 'small', render: () => <SliderDemo initial={92} size="sm" /> },
      { name: 'disabled', render: () => <SliderDemo initial={70} disabled /> },
    ],
  },
  {
    id: 'stepper',
    title: 'Stepper',
    states: [
      { name: 'in range', render: () => <StepperDemo initial={3} /> },
      { name: 'at minimum', render: () => <StepperDemo initial={0} /> },
      { name: 'at maximum', render: () => <StepperDemo initial={9} /> },
      { name: 'disabled', render: () => <StepperDemo initial={3} disabled /> },
    ],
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
      {
        name: 'beside a rail icon',
        render: () => (
          <Tooltip label="Recolher menu lateral" side="right">
            <Button variant="ghost">Menu</Button>
          </Tooltip>
        ),
      },
      {
        name: 'as a card',
        render: () => (
          <Tooltip
            card={
              <div className="flex flex-col gap-1">
                <p className="font-semibold">Meia</p>
                <p className="text-xs text-text-muted">Também joga de zagueiro e atacante</p>
              </div>
            }
          >
            <Button variant="secondary">MEI +2</Button>
          </Tooltip>
        ),
      },
    ],
  },
]
