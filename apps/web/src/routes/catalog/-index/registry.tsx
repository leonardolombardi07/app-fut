import { cardNames, kitColour, namedColour } from '@repo/design-tokens'
import { teamPalette } from '@repo/domain'
import { BarChart3, ExternalLink, List, Share2, Undo2 } from 'lucide-react'
import { type ReactNode, use, useEffect, useState } from 'react'
import { AbbreviationChip } from '@/components/ui/abbreviation-chip'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Camera } from '@/components/ui/camera'
import { Card, StageCard } from '@/components/ui/card'
import { CardMark } from '@/components/ui/card-mark'
import { Chip, chipClass } from '@/components/ui/chip'
import { ColourPicker } from '@/components/ui/colour-picker'
import {
  Combobox,
  ComboboxMenu,
  ComboboxMulti,
  type ComboboxOption,
} from '@/components/ui/combobox'
import { Drawer } from '@/components/ui/drawer'
import { EmptyState } from '@/components/ui/empty-state'
import { FieldHelp, FieldWarning, TextArea, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { ImageCropper, initialCrop, type Crop } from '@/components/ui/image-cropper'
import { ImageZoom } from '@/components/ui/image-zoom'
import { TeamBadge } from '@/components/ui/team-badge'
import { MarkdownText } from '@/components/ui/markdown'
import { MarkdownEditor } from '@/components/ui/markdown-editor'
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuLink,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSubmenu,
} from '@/components/ui/menu'
import { Meter } from '@/components/ui/meter'
import { NavigationProgress } from '@/components/ui/navigation-progress'
import { NumberField } from '@/components/ui/number-field'
import { Popover } from '@/components/ui/popover'
import { Rating } from '@/components/ui/rating'
import { Segmented } from '@/components/ui/segmented'
import { lazySheet, Sheet, SheetFooter } from '@/components/ui/sheet'
import { SidePanel } from '@/components/ui/side-panel'
import { Bar, Block, Loading, TitleLoading } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { NumberInput } from '@/components/ui/number-input'
import { Stepper } from '@/components/ui/stepper'
import { StripArrows } from '@/components/ui/strip-arrows'
import { Switch } from '@/components/ui/switch'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { TeamPaint } from '@/components/ui/team-paint'
import { Toast } from '@/components/ui/toast'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'

/* Colours come from the token package: the catalog holds no raw colour either. */
const wine = namedColour('vinho') ?? kitColour('red')
const sky = namedColour('celeste') ?? kitColour('blue')
const navy = namedColour('azul marinho') ?? kitColour('black')

function noop(): void {
  /* A demo's button does nothing. */
}

/** In the theme's own colours, wider than tall. */
function useDemoPicture(): ImageBitmap | undefined {
  const [picture, setPicture] = useState<ImageBitmap>()
  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 800
    const context = canvas.getContext('2d')
    if (!context) return
    function token(name: string): string {
      return getComputedStyle(document.documentElement).getPropertyValue(`--token-${name}`).trim()
    }
    context.fillStyle = token('pitch')
    context.fillRect(0, 0, 1200, 800)
    context.fillStyle = token('pitch-stripe')
    for (let x = 0; x < 1200; x += 200) context.fillRect(x, 0, 100, 800)
    context.fillStyle = token('volt')
    context.beginPath()
    context.arc(760, 360, 170, 0, Math.PI * 2)
    context.fill()
    void createImageBitmap(canvas).then(setPicture)
  }, [])
  return picture
}

function CropperDemo() {
  const picture = useDemoPicture()
  const [crop, setCrop] = useState<Crop>(initialCrop)
  if (!picture) return null
  return (
    <ImageCropper
      image={picture}
      crop={crop}
      onCropChange={setCrop}
      labels={{
        area: 'Enquadramento da foto',
        hint: 'Arraste para posicionar. Pince, role ou use o controle para aproximar.',
        zoom: 'Zoom',
        zoomIn: 'Aproximar',
        zoomOut: 'Afastar',
        rotateLeft: 'Girar para a esquerda',
        rotateRight: 'Girar para a direita',
      }}
    />
  )
}

const zoomLabels = {
  open: 'Ampliar a foto de Rafael Gomes',
  title: 'Foto de Rafael Gomes',
  close: 'Fechar',
}

/** Revoked when it is no longer shown. */
function useDemoPictureUrl(
  crop: { x: number; y: number; width: number; height: number },
  size: { width: number; height: number },
): string | undefined {
  const picture = useDemoPicture()
  const [src, setSrc] = useState<string>()
  const { x, y, width, height } = crop
  useEffect(() => {
    if (!picture) return undefined
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    canvas.getContext('2d')?.drawImage(picture, x, y, width, height, 0, 0, size.width, size.height)
    let url: string | undefined
    let live = true
    canvas.toBlob((blob) => {
      if (!blob || !live) return
      url = URL.createObjectURL(blob)
      setSrc(url)
    })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [picture, x, y, width, height, size.width, size.height])
  return src
}

/** The whole demo picture, wide, as a thumbnail that crops it to a card. */
function WideZoomDemo() {
  const src = useDemoPictureUrl(
    { x: 0, y: 0, width: 1200, height: 800 },
    { width: 1200, height: 800 },
  )
  if (src === undefined) return null
  return (
    <ImageZoom
      src={src}
      labels={{ ...zoomLabels, open: 'Ampliar a foto do campo', title: 'Foto do campo' }}
    >
      <button type="button" className="h-24 w-40 overflow-hidden rounded-xl border border-border">
        <img src={src} alt="" className="size-full object-cover" />
      </button>
    </ImageZoom>
  )
}

function PhotoAvatarDemo({ shape, zoom = false }: { shape?: 'square'; zoom?: boolean }) {
  const src = useDemoPictureUrl(
    { x: 460, y: 60, width: 600, height: 600 },
    { width: 256, height: 256 },
  )
  return (
    <Avatar
      initials="RG"
      src={src}
      size="lg"
      zoom={zoom ? zoomLabels : undefined}
      {...(shape ? { shape } : {})}
    />
  )
}

function ColourPickerDemo({ text }: { text?: string }) {
  const [value, setValue] = useState(wine)
  return (
    <div className="w-80">
      <ColourPicker
        value={value}
        onChange={setValue}
        {...(text === undefined ? {} : { defaultText: text })}
        presets={[
          { label: 'Vinho', hex: wine },
          { label: 'Celeste', hex: sky },
        ]}
        readName={(name) => (name === 'vinho' ? wine : undefined)}
        labels={{
          area: 'Tom da cor',
          areaValue: (s, v) => `Saturação ${String(s)}%, brilho ${String(v)}%`,
          hue: 'Matiz',
          typed: 'Escreva a cor',
          typedHelp: 'Hex, RGB ou o nome de uma cor.',
          typedInvalid: 'Não reconhecemos essa cor.',
          typedPreview: (hex) => `Cor lida: ${hex}`,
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

function ColumnsMenuDemo() {
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set(['Pontos', 'Jogos']))
  return (
    <Menu align="start" trigger={<Button variant="secondary">Colunas</Button>}>
      <MenuGroup heading="Mostrar">
        {['Pontos', 'Jogos', 'Vitórias', 'Saldo'].map((column) => (
          <MenuCheckboxItem
            key={column}
            checked={shown.has(column)}
            onCheckedChange={(checked) => {
              const next = new Set(shown)
              if (checked) next.add(column)
              else next.delete(column)
              setShown(next)
            }}
          >
            {column}
          </MenuCheckboxItem>
        ))}
      </MenuGroup>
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

function ComboboxMultiDemo({ initial }: { initial: string[] }) {
  const [value, setValue] = useState<string[]>(initial)
  return (
    <div className="w-80">
      <ComboboxMulti
        label="Campos em uso"
        emptyText="Todos os campos"
        options={venues}
        value={value}
        onValueChange={setValue}
      />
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
  '## Segundo tempo',
  'Bola **no ângulo**, de _primeira_.',
  ['- Passe de calcanhar', '- Goleiro nem viu'].join(lineBreak),
  '> Golaço da noite',
  'Vídeo em [instagram.com](https://instagram.com).',
].join(lineBreak + lineBreak)

/* Everything the editors' toolbars write, for the renderer and the editors. */
const everyFormat = [
  '## Regras da casa',
  '### Antes do jogo',
  'Chegue **15 minutos** antes, _sem atraso_. ~~Chuteira de trava~~ só society.',
  ['1. Aquecimento', '2. Sorteio dos times', '3. Bola rolando'].join(lineBreak),
  ['- Colete por conta do grupo', '- Água por conta de cada um'].join(lineBreak),
  '> Quem chega primeiro escolhe o lado.',
  '---',
  'Dúvidas no [grupo](https://example.com).',
].join(lineBreak + lineBreak)

/* Loaded on demand here too: a static import would undo the editors' split. */
const fullScreenDemo = lazySheet(() =>
  import('@/components/ui/markdown-full-screen').then((module) => module.MarkdownFullScreen),
)

function MarkdownFullScreenDemo({ initial }: { initial: string }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(initial)
  return (
    <>
      <Button
        variant="secondary"
        {...fullScreenDemo.intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        Abrir em tela cheia
      </Button>
      <fullScreenDemo.Sheet
        open={open}
        onOpenChange={setOpen}
        title="Sobre a pelada"
        source={value}
        write={
          <div className="p-4">
            <TextArea
              label="Texto"
              value={value}
              onChange={(event) => {
                setValue(event.target.value)
              }}
              className="min-h-60"
            />
          </div>
        }
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setOpen(false)
              }}
            >
              Descartar
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setOpen(false)
              }}
            >
              Salvar
            </Button>
          </>
        }
      />
    </>
  )
}

export type CatalogEntry = {
  /** The component's file name in `src/components/ui`, without extension. */
  id: string
  title: string
  states: { name: string; render: () => ReactNode }[]
}

function SegmentedDemo({ media = false }: { media?: boolean }) {
  const [value, setValue] = useState<'in' | 'out'>('in')
  return (
    <Segmented
      label="Resposta"
      value={value}
      onValueChange={setValue}
      options={[
        { value: 'in', label: 'Vou', ...(media ? { media: '👍' } : {}) },
        { value: 'out', label: 'Não vou', ...(media ? { media: '👎' } : {}) },
      ]}
    />
  )
}

/** Wider labels than the column: they shrink and wrap inside the pill. */
function NarrowSegmentedDemo() {
  const [value, setValue] = useState<'me' | 'groups' | 'network'>('groups')
  return (
    <div className="w-64">
      <Segmented
        label="Quem vê"
        value={value}
        onValueChange={setValue}
        options={[
          { value: 'me', label: 'Só eu' },
          { value: 'groups', label: 'Quem joga comigo' },
          { value: 'network', label: 'Toda a rede' },
        ]}
      />
    </div>
  )
}

/** A choice with no default: nothing is picked until someone picks, and a try without it says so. */
function UnchosenSegmentedDemo({ error = false }: { error?: boolean }) {
  const [value, setValue] = useState<'member' | 'guest' | 'admin'>()
  return (
    <div className="w-80">
      <Segmented
        label="Papel no grupo"
        showLabel
        required
        value={value}
        onValueChange={setValue}
        {...(error && value === undefined ? { error: 'Escolha o papel no grupo.' } : {})}
        options={[
          { value: 'member', label: 'Membro' },
          { value: 'guest', label: 'Convidado' },
          { value: 'admin', label: 'Organizador' },
        ]}
      />
    </div>
  )
}

function FieldControlsDemo({
  control,
  disabled = false,
}: {
  control: 'segmented' | 'switch' | 'stepper' | 'slider'
  disabled?: boolean
}) {
  const [side, setSide] = useState<'home' | 'away'>('home')
  const [on, setOn] = useState(true)
  const [count, setCount] = useState(5)
  const help = 'Vale para todas as partidas do dia; uma partida pode mudar.'
  switch (control) {
    case 'segmented':
      return (
        <div className="w-80">
          <Segmented
            label="Mando"
            showLabel
            required
            help={help}
            disabled={disabled}
            value={side}
            onValueChange={setSide}
            options={[
              { value: 'home', label: 'Em casa' },
              { value: 'away', label: 'Fora' },
            ]}
          />
        </div>
      )
    case 'switch':
      return (
        <div className="w-80">
          <Switch label="Limite de vagas" help={help} checked={on} onCheckedChange={setOn} />
        </div>
      )
    case 'stepper':
      return (
        <div className="w-80">
          <Stepper
            label="Jogadores por time"
            required
            help={help}
            decreaseLabel="Um a menos"
            increaseLabel="Um a mais"
            value={count}
            onValueChange={setCount}
            min={2}
            max={11}
          />
        </div>
      )
    case 'slider':
      return (
        <div className="w-80">
          <Slider
            label="Minutos"
            required
            help={help}
            value={count}
            onValueChange={setCount}
            min={1}
            max={90}
          />
        </div>
      )
  }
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

function StepperDemo({
  initial,
  disabled,
  help,
  warning,
  max = 9,
  step,
  label = 'Gols do Azul',
}: {
  initial: number | undefined
  disabled?: boolean
  help?: string
  warning?: string
  max?: number
  step?: number
  label?: string
}) {
  const [value, setValue] = useState<number | undefined>(initial)
  return (
    <div className="w-72">
      <Stepper
        label={label}
        {...(help === undefined ? {} : { help })}
        {...(warning === undefined ? {} : { warning })}
        decreaseLabel="Um a menos"
        increaseLabel="Um a mais"
        value={value}
        onValueChange={setValue}
        min={0}
        max={max}
        {...(step === undefined ? {} : { step })}
        {...(disabled === undefined ? {} : { disabled })}
      />
    </div>
  )
}

function NumberInputDemo({ initial, disabled }: { initial: number; disabled?: boolean }) {
  const [value, setValue] = useState(initial)
  return (
    <NumberInput
      label="Gols"
      value={value}
      onValueChange={setValue}
      min={0}
      max={99}
      className="w-20 font-display text-5xl leading-none"
      {...(disabled === undefined ? {} : { disabled })}
    />
  )
}

function NumberFieldDemo({ initial, disabled }: { initial?: number; disabled?: boolean }) {
  const [value, setValue] = useState(initial)
  return (
    <div className="w-64">
      <NumberField
        label="Altura (cm)"
        hint="Entre 120 e 230"
        value={value}
        onValueChange={(next) => {
          setValue(next ?? undefined)
        }}
        min={120}
        max={230}
        start={175}
        decreaseLabel="Um centimetro a menos"
        increaseLabel="Um centimetro a mais"
        {...(disabled === undefined ? {} : { disabled })}
      />
    </div>
  )
}

function RatingDemo({ initial, disabled }: { initial?: number; disabled?: boolean }) {
  const [value, setValue] = useState(initial)
  return (
    <Rating
      label="Pe fraco"
      value={value}
      onValueChange={setValue}
      onClear={() => {
        setValue(undefined)
      }}
      {...(disabled === undefined ? {} : { disabled })}
    />
  )
}

/** `info` in place of `help`: a "?" of the caller's own, here a plain one. */
function SliderInfoDemo() {
  const [value, setValue] = useState<number>(81)
  return (
    <div className="w-80">
      <Slider
        label="Ritmo"
        info={<FieldHelp label="Ritmo" help="Aceleração e velocidade na corrida." />}
        value={value}
        onValueChange={setValue}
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

/** A row of chips that scrolls sideways; narrow, so the arrows show from tablet width up. */
function StripDemo({ width }: { width: 'w-60' | 'w-full' }) {
  const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
  return (
    <div className={cn(width, 'scroll-strip flex gap-1.5 overflow-x-auto')}>
      {days.map((day) => (
        <Chip key={day} active={day === 'Quarta'} className="shrink-0">
          {day}
        </Chip>
      ))}
      <StripArrows />
    </div>
  )
}

/** A navigation of a chosen length; one under 150ms shows nothing. */
function NavigationProgressDemo({ initiallyActive = false }: { initiallyActive?: boolean }) {
  const [active, setActive] = useState(initiallyActive)
  function navigate(ms: number) {
    setActive(true)
    window.setTimeout(() => {
      setActive(false)
    }, ms)
  }
  return (
    <div className="relative flex w-full flex-wrap gap-2 overflow-hidden rounded-xl border border-border p-4 pt-5">
      <NavigationProgress active={active} fill="parent" />
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          navigate(100)
        }}
      >
        Fast (100ms)
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          navigate(1500)
        }}
      >
        Slow (1.5s)
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          setActive(!active)
        }}
      >
        {active ? 'Finish' : 'Start'}
      </Button>
    </div>
  )
}

function SidePanelDemo({
  initiallyOpen,
  stacked = false,
  loading = false,
}: {
  initiallyOpen: boolean
  /** Opens on a view stacked over the first one, with the way back. */
  stacked?: boolean
  /** Opened before what names it and fills it has arrived. */
  loading?: boolean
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
        title={loading ? undefined : 'Renan Albuquerque'}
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
        {loading ? (
          <Loading />
        ) : over ? (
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

/** Never arrives: shows what stands in while something loads. */
const never = new Promise<never>(() => undefined)

function Waits(): ReactNode {
  use(never)
  return null
}

function DrawerDemo({
  size = 'base',
  initiallyOpen = false,
  footer = true,
  help = false,
  waiting = false,
}: {
  size?: 'base' | 'wide'
  initiallyOpen?: boolean
  footer?: boolean
  help?: boolean
  /** The body reads what has not arrived: the drawer opens with its outline. */
  waiting?: boolean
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
        {...(help ? { help: 'Quem entra como convidado joga quando Ã© chamado.' } : {})}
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
        {waiting ? <Waits /> : null}
        <TextField label="Nome" />
        <ComboboxDemo options={players} initial="Rafael Gomes" label="Copiar de" />
      </Drawer>
    </>
  )
}

function SheetDemo({
  size = 'base',
  phone = 'sheet',
  variant = 'footer',
}: {
  size?: 'base' | 'wide' | 'full'
  phone?: 'sheet' | 'full'
  /**
   * `slot`: the actions come from inside the body, through `SheetFooter`.
   * `header`: a kicker above the title and a control beside the close button.
   * `help`: an explanation behind a "?" beside the title.
   * `read`: text to read before the first field, so a phone opens it without its keyboard.
   * `waiting`: the body reads what has not arrived; the sheet opens with its outline.
   * `unnamed`: what names it has not arrived either.
   */
  variant?:
    | 'footer'
    | 'none'
    | 'only'
    | 'long'
    | 'slot'
    | 'header'
    | 'help'
    | 'read'
    | 'waiting'
    | 'unnamed'
}) {
  const [open, setOpen] = useState(false)
  function close() {
    setOpen(false)
  }
  const action = (
    <Button fullWidth onClick={close}>
      Registrar
    </Button>
  )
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
      {variant === 'only' ? (
        <Sheet
          open={open}
          size={size}
          onOpenChange={setOpen}
          title="Cancelar a pelada?"
          description="Quem confirmou recebe um aviso."
          labels={{ close: 'Fechar' }}
          footer={
            <div className="flex flex-col gap-2">
              <Button variant="danger" fullWidth onClick={close}>
                Cancelar pelada
              </Button>
              <Button variant="ghost" onClick={close}>
                Manter
              </Button>
            </div>
          }
        />
      ) : (
        <Sheet
          open={open}
          size={size}
          phone={phone}
          onOpenChange={setOpen}
          title={variant === 'unnamed' ? undefined : 'Registrar pagamento'}
          {...(variant === 'unnamed' ? {} : { description: 'Pedro Henrique' })}
          labels={{ close: 'Fechar' }}
          {...(variant === 'footer' || variant === 'long' ? { footer: action } : {})}
          {...(variant === 'help'
            ? { help: 'Fica no caixa da pelada e entra no saldo de quem pagou.' }
            : {})}
          {...(variant === 'header'
            ? {
                kicker: 'Caixa',
                actions: (
                  <IconButton label="Abrir página">
                    <ExternalLink aria-hidden="true" className="size-4" />
                  </IconButton>
                ),
              }
            : {})}
        >
          {variant === 'waiting' || variant === 'unnamed' ? <Waits /> : null}
          <div className="flex flex-col gap-4">
            {variant === 'read' ? (
              <p className="text-sm text-text-muted">
                O valor entra no caixa da pelada e não pode ser apagado depois, só estornado.
              </p>
            ) : null}
            {variant === 'read' ? <TextField label="Valor" /> : null}
            <ComboboxDemo options={players} initial="Rafael Gomes" label="De" />
            {variant === 'long'
              ? players.map((option) => <TextField key={option.value} label={option.label} />)
              : null}
            {variant === 'slot' ? <SheetFooter>{action}</SheetFooter> : null}
          </div>
        </Sheet>
      )}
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
      { name: 'extra large', render: () => <Avatar initials="RG" size="xl" /> },
      { name: 'photo', render: () => <PhotoAvatarDemo /> },
      { name: 'photo, square', render: () => <PhotoAvatarDemo shape="square" /> },
      { name: 'photo, zoomable', render: () => <PhotoAvatarDemo zoom /> },
      { name: 'photo, square, zoomable', render: () => <PhotoAvatarDemo shape="square" zoom /> },
      {
        name: 'zoomable without a photo stays initials',
        render: () => <Avatar initials="SF" size="lg" zoom={zoomLabels} />,
      },
      {
        name: 'broken photo falls back to initials',
        render: () => <Avatar initials="FB" src="/missing-photo.webp" size="lg" />,
      },
    ],
  },
  {
    id: 'image-zoom',
    title: 'Image zoom',
    states: [
      { name: 'round avatar', render: () => <PhotoAvatarDemo zoom /> },
      { name: 'wide picture cropped to a card', render: () => <WideZoomDemo /> },
    ],
  },
  {
    id: 'image-cropper',
    title: 'Image cropper',
    states: [{ name: 'a wide picture, framed to a square', render: () => <CropperDemo /> }],
  },
  {
    id: 'camera',
    title: 'Camera',
    states: [
      {
        name: 'live (asks for the camera)',
        render: () => (
          <Camera
            onCapture={() => undefined}
            labels={{
              capture: 'Tirar foto',
              switchCamera: 'Trocar de câmera',
              starting: 'Abrindo a câmera…',
              denied: 'O navegador não deixou usar a câmera.',
              unavailable: 'Nenhuma câmera encontrada.',
            }}
          />
        ),
      },
    ],
  },
  {
    id: 'abbreviation-chip',
    title: 'AbbreviationChip',
    states: [
      {
        name: 'its own control (hover, focus or tap)',
        render: () => <AbbreviationChip short="MC" name="Meio-campista" />,
      },
      {
        name: 'small',
        render: () => <AbbreviationChip short="ZAG" name="Zagueiro" size="sm" />,
      },
      {
        name: 'plain, in the type around it',
        render: () => (
          <span className="font-display text-2xl uppercase">
            <AbbreviationChip short="CA" name="Centroavante" look="plain" />
          </span>
        ),
      },
      {
        name: 'inside a control (hover only)',
        render: () => (
          <Button variant="secondary">
            <AbbreviationChip short="VOL" name="Volante" look="plain" within="control" />
          </Button>
        ),
      },
      {
        name: 'explained beside',
        render: () => (
          <span className="flex items-center gap-2">
            <AbbreviationChip short="GOL" name="Goleiro" within="explained" />
            Goleiro
          </span>
        ),
      },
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
      { name: 'several, none chosen', render: () => <ComboboxMultiDemo initial={[]} /> },
      {
        name: 'several chosen',
        render: () => <ComboboxMultiDemo initial={['aterro-1', 'aterro-2']} />,
      },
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
      { name: 'closed, with trigger; opens on its first field', render: () => <DrawerDemo /> },
      { name: 'closed, wide', render: () => <DrawerDemo size="wide" /> },
      { name: 'closed, no footer', render: () => <DrawerDemo footer={false} /> },
      { name: 'help behind a "?" beside the title', render: () => <DrawerDemo help /> },
      {
        name: 'body still loading: opens at the press with its outline',
        render: () => <DrawerDemo waiting />,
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
        name: 'required',
        render: () => <TextField label="Nome da pelada" required />,
      },
      {
        name: 'a warning beside a label (FieldWarning)',
        render: () => (
          <span className="flex items-center gap-1 text-sm font-semibold">
            Jogadores por time
            <FieldWarning label="Jogadores por time" warning="O campo escolhido é de 7 por time." />
          </span>
        ),
      },
      {
        name: 'with help',
        render: () => (
          <TextField
            label="Custo do campo"
            help="Entra no caixa desta pelada. No fim do dia, dá para dividir entre quem foi."
            placeholder="R$ 0,00"
          />
        ),
      },
      {
        name: 'required with help and error',
        render: () => (
          <TextField
            label="Vagas"
            required
            help="Quantas pessoas cabem. Sem limite deixa a lista aberta."
            error="Escolha quantas vagas."
          />
        ),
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
    id: 'team-badge',
    title: 'Team badge',
    states: [
      ...teamPalette.map((entry) => ({
        name: entry.name,
        render: () => <TeamBadge colours={[entry.colour]} name={entry.name} />,
      })),
      { name: 'no colours', render: () => <TeamBadge name="Time" /> },
      {
        name: 'a picture of its own, and two-word abbreviations',
        render: () => (
          <div className="flex items-center gap-2">
            <TeamBadge
              colours={[wine]}
              name="Vinho"
              picture="/seed-photos/photo-macacos-0gavJOKbUVahbkjDPEhZ.webp"
              size="lg"
            />
            <TeamBadge colours={[navy]} name="Real Madrid" size="lg" />
            <TeamBadge colours={[sky]} name="Celeste" size="sm" />
          </div>
        ),
      },
      {
        name: 'a picture that opens enlarged, at every size (only outside another control)',
        render: () => (
          <div className="flex items-center gap-4">
            {(['sm', 'base', 'lg'] as const).map((size) => (
              <TeamBadge
                key={size}
                colours={[wine]}
                name="Vinho"
                picture="/seed-photos/photo-macacos-0gavJOKbUVahbkjDPEhZ.webp"
                size={size}
                zoom={{
                  open: 'Ampliar a imagem de Vinho',
                  title: 'Imagem de Vinho',
                  close: 'Fechar',
                }}
              />
            ))}
          </div>
        ),
      },
      {
        name: 'a broken picture falls back to the abbreviation, with no name or colour too',
        render: () => (
          <div className="flex items-center gap-2">
            <TeamBadge colours={[wine]} name="Vinho" picture="/missing-picture.webp" size="lg" />
            <TeamBadge name="Time 2" picture="/missing-picture.webp" size="lg" />
          </div>
        ),
      },
      {
        name: 'the shirt worn, whatever the alternatives, at every size',
        render: () => (
          <div className="flex flex-col gap-2">
            {(['sm', 'base', 'lg'] as const).map((size) => (
              <div key={size} className="flex items-center gap-2">
                <TeamBadge colours={[wine]} name="Vinho" size={size} />
                <TeamBadge colours={[navy, kitColour('white')]} name="Marinho" size={size} />
                <TeamBadge
                  colours={[kitColour('yellow'), kitColour('green'), kitColour('blue')]}
                  name="Canarinho"
                  size={size}
                />
                <TeamBadge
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
        name: 'every format: title, subtitle, strike, numbered list, quote, divider',
        render: () => <MarkdownText source={everyFormat} className="max-w-prose" />,
      },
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
        name: 'every format, full screen from the last tool',
        render: () => <MarkdownEditorDemo initial={everyFormat} />,
      },
      {
        name: 'narrow: the toolbar scrolls sideways',
        render: () => (
          <div className="w-72">
            <MarkdownEditorDemo initial={sampleMarkdown} />
          </div>
        ),
      },
      {
        name: 'error',
        render: () => (
          <MarkdownEditorDemo initial="" error="Diga quem foi ou escreva o que aconteceu." />
        ),
      },
    ],
  },
  {
    id: 'markdown-full-screen',
    title: 'Markdown full screen',
    states: [
      { name: 'empty', render: () => <MarkdownFullScreenDemo initial="" /> },
      { name: 'every format', render: () => <MarkdownFullScreenDemo initial={everyFormat} /> },
    ],
  },
  {
    id: 'menu',
    title: 'Menu',
    states: [
      {
        name: 'trigger, with items, a group, a link, disabled, a separator and danger',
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
            <MenuSeparator />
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
      {
        name: 'several on or off, staying open',
        render: () => <ColumnsMenuDemo />,
      },
      {
        name: 'nested menus',
        render: () => (
          <Menu trigger={<Button variant="secondary">Coluna</Button>}>
            <MenuSubmenu label="Ordenar">
              <MenuItem onSelect={() => undefined}>Nota</MenuItem>
              <MenuItem onSelect={() => undefined}>Nome</MenuItem>
            </MenuSubmenu>
            <MenuSubmenu label="Filtrar" detail="2">
              <MenuGroup heading="Setor">
                <MenuCheckboxItem checked onCheckedChange={() => undefined}>
                  Defesa
                </MenuCheckboxItem>
                <MenuCheckboxItem checked={false} onCheckedChange={() => undefined}>
                  Ataque
                </MenuCheckboxItem>
              </MenuGroup>
              <MenuSubmenu label="Posição">
                <MenuCheckboxItem checked onCheckedChange={() => undefined}>
                  Zagueiro
                </MenuCheckboxItem>
              </MenuSubmenu>
            </MenuSubmenu>
            <MenuItem tone="danger" onSelect={() => undefined}>
              Remover
            </MenuItem>
          </Menu>
        ),
      },
    ],
  },
  {
    id: 'colour-picker',
    title: 'Colour picker',
    states: [
      { name: 'a picked colour', render: () => <ColourPickerDemo /> },
      { name: 'typed as short hex, no #', render: () => <ColourPickerDemo text="abc" /> },
      { name: 'typed as rgb, any case', render: () => <ColourPickerDemo text="RGB(26, 43, 60)" /> },
      { name: 'typed as bare channels', render: () => <ColourPickerDemo text="26 43 60" /> },
      { name: 'typed as nothing it reads', render: () => <ColourPickerDemo text="azulzinho" /> },
    ],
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
    id: 'strip-arrows',
    title: 'Strip arrows',
    states: [
      {
        name: 'narrow, scrolls (arrows from tablet width up)',
        render: () => <StripDemo width="w-60" />,
      },
      { name: 'wide, fits: no arrows', render: () => <StripDemo width="w-full" /> },
    ],
  },
  {
    id: 'team-paint',
    title: 'Team paint',
    states: [
      {
        name: 'no colours, and painted from outside or by the badge',
        render: () => (
          <div className="flex gap-2">
            <TeamBadge name="Azul" />
            <TeamPaint colours={[wine]}>
              <TeamBadge name="Vinho" />
            </TeamPaint>
            <TeamBadge colours={[navy]} name="Marinho" />
          </div>
        ),
      },
    ],
  },
  {
    id: 'navigation-progress',
    title: 'NavigationProgress',
    states: [
      { name: 'idle (try a fast and a slow navigation)', render: () => <NavigationProgressDemo /> },
      { name: 'loading, trickling', render: () => <NavigationProgressDemo initiallyActive /> },
    ],
  },
  {
    id: 'number-field',
    title: 'NumberField',
    states: [
      { name: 'empty, placeholder is where stepping starts', render: () => <NumberFieldDemo /> },
      { name: 'set', render: () => <NumberFieldDemo initial={182} /> },
      { name: 'at maximum', render: () => <NumberFieldDemo initial={230} /> },
      { name: 'disabled', render: () => <NumberFieldDemo initial={182} disabled /> },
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
      {
        name: 'with a "?" beside the title',
        render: () => (
          <Popover
            title="Cartões"
            titleAside={<FieldHelp label="Cartões" help="Só para você, neste aparelho." />}
            trigger={<Button variant="secondary">Cartões</Button>}
          >
            <p className="text-sm">Posição, nota e foto.</p>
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
    id: 'rating',
    title: 'Rating',
    states: [
      { name: 'nothing chosen', render: () => <RatingDemo /> },
      { name: 'three stars', render: () => <RatingDemo initial={3} /> },
      { name: 'disabled', render: () => <RatingDemo initial={4} disabled /> },
    ],
  },
  {
    id: 'segmented',
    title: 'Segmented',
    states: [
      { name: 'two options', render: () => <SegmentedDemo /> },
      { name: 'with media', render: () => <SegmentedDemo media /> },
      {
        name: 'shown label, required, help',
        render: () => <FieldControlsDemo control="segmented" />,
      },
      {
        name: 'disabled, help still opens',
        render: () => <FieldControlsDemo control="segmented" disabled />,
      },
      { name: 'labels that do not fit, wrapped', render: () => <NarrowSegmentedDemo /> },
      { name: 'no default, nothing chosen', render: () => <UnchosenSegmentedDemo /> },
      { name: 'no default, error after a try', render: () => <UnchosenSegmentedDemo error /> },
    ],
  },
  {
    id: 'sheet',
    title: 'Sheet',
    states: [
      { name: 'closed, with trigger; opens on its first field', render: () => <SheetDemo /> },
      {
        name: 'text to read before the first field (a phone keeps its keyboard closed)',
        render: () => <SheetDemo variant="read" />,
      },
      { name: 'closed, wide', render: () => <SheetDemo size="wide" /> },
      { name: 'long body, footer pinned', render: () => <SheetDemo variant="long" /> },
      { name: 'footer from the body', render: () => <SheetDemo variant="slot" /> },
      { name: 'answers only, no body', render: () => <SheetDemo variant="only" /> },
      { name: 'no footer', render: () => <SheetDemo variant="none" /> },
      { name: 'kicker and header actions', render: () => <SheetDemo variant="header" /> },
      { name: 'help behind a "?" beside the title', render: () => <SheetDemo variant="help" /> },
      {
        name: 'full screen on a phone (filters)',
        render: () => <SheetDemo phone="full" variant="long" />,
      },
      {
        name: 'full screen at every width (a guide over a full-screen flow)',
        render: () => <SheetDemo size="full" variant="long" />,
      },
      {
        name: 'body still loading: opens at the press with its outline',
        render: () => <SheetDemo variant="waiting" />,
      },
      {
        name: 'title still loading too',
        render: () => <SheetDemo variant="unnamed" />,
      },
    ],
  },
  {
    id: 'side-panel',
    title: 'SidePanel',
    states: [
      { name: 'closed', render: () => <SidePanelDemo initiallyOpen={false} /> },
      { name: 'open beside a list', render: () => <SidePanelDemo initiallyOpen /> },
      { name: 'stacked, with back', render: () => <SidePanelDemo initiallyOpen stacked /> },
      {
        name: 'opened at the press, before its data (skeleton title and body)',
        render: () => <SidePanelDemo initiallyOpen loading />,
      },
    ],
  },
  {
    id: 'skeleton',
    title: 'Skeleton',
    states: [
      { name: 'a loading region, generic body', render: () => <Loading /> },
      {
        name: 'shaped: bars and blocks',
        render: () => (
          <Loading className="flex flex-col gap-3">
            <Bar className="h-4 w-40" />
            <div className="grid grid-cols-2 gap-3">
              <Block className="h-24" />
              <Block className="h-24" />
            </div>
            <Bar className="h-8" />
          </Loading>
        ),
      },
      {
        name: 'a heading whose text has not arrived',
        render: () => (
          <h2 className="text-lg font-semibold">
            <TitleLoading />
          </h2>
        ),
      },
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
      { name: 'required, with help', render: () => <FieldControlsDemo control="slider" /> },
      { name: 'with its own "?"', render: () => <SliderInfoDemo /> },
    ],
  },
  {
    id: 'stepper',
    title: 'Stepper',
    states: [
      { name: 'in range', render: () => <StepperDemo initial={3} /> },
      { name: 'at minimum', render: () => <StepperDemo initial={0} /> },
      { name: 'at maximum', render: () => <StepperDemo initial={9} /> },
      { name: 'empty (to be given)', render: () => <StepperDemo initial={undefined} /> },
      { name: 'disabled', render: () => <StepperDemo initial={3} disabled /> },
      {
        name: 'with help',
        render: () => <StepperDemo initial={3} help="Conta só os gols da partida em andamento." />,
      },
      { name: 'required, with help', render: () => <FieldControlsDemo control="stepper" /> },
      {
        name: 'with help and a warning',
        render: () => (
          <StepperDemo
            initial={6}
            label="Jogadores por time"
            help="O padrão das partidas do dia."
            warning="O campo escolhido é de 7 por time."
          />
        ),
      },
      {
        name: 'two digits (click the number, type, then leave it)',
        render: () => <StepperDemo initial={16} max={99} label="Vagas" />,
      },
      {
        name: 'steps of five, three digits',
        render: () => <StepperDemo initial={90} max={120} step={5} label="Minutos" />,
      },
    ],
  },
  {
    id: 'number-input',
    title: 'NumberInput',
    states: [
      { name: 'typed or stepped with the arrows', render: () => <NumberInputDemo initial={3} /> },
      { name: 'two digits', render: () => <NumberInputDemo initial={12} /> },
      { name: 'disabled', render: () => <NumberInputDemo initial={3} disabled /> },
    ],
  },
  {
    id: 'switch',
    title: 'Switch',
    states: [
      { name: 'off', render: () => <SwitchDemo initial={false} /> },
      { name: 'on', render: () => <SwitchDemo initial /> },
      { name: 'disabled', render: () => <SwitchDemo initial={false} disabled /> },
      { name: 'with help', render: () => <FieldControlsDemo control="switch" /> },
    ],
  },
  {
    id: 'toast',
    title: 'Toast',
    states: [
      {
        name: 'a failure',
        render: () => (
          <Toast
            tone="danger"
            duration={600_000}
            labels={{ dismiss: 'Fechar aviso' }}
            onDismiss={noop}
          >
            Sem conexão. Nada foi salvo; tente de novo.
          </Toast>
        ),
      },
      {
        name: 'a failure with long text',
        render: () => (
          <Toast
            tone="danger"
            duration={600_000}
            labels={{ dismiss: 'Fechar aviso' }}
            onDismiss={noop}
          >
            Isso mudou enquanto você olhava. Confira e tente de novo.
          </Toast>
        ),
      },
      {
        name: 'something removed, with Desfazer',
        render: () => (
          <Toast
            tone="removed"
            duration={600_000}
            action={{ label: 'Desfazer', onClick: noop }}
            labels={{ dismiss: 'Fechar aviso' }}
            onDismiss={noop}
          >
            Time Amarelo excluído
          </Toast>
        ),
      },
      {
        name: 'on a phone: the width it gets',
        render: () => (
          <div className="flex w-80 justify-center">
            <Toast
              tone="removed"
              duration={600_000}
              action={{ label: 'Desfazer', onClick: noop }}
              labels={{ dismiss: 'Fechar aviso' }}
              onDismiss={noop}
            >
              Lance apagado
            </Toast>
          </div>
        ),
      },
      {
        name: 'in a sheet: under its header, clear of the footer',
        render: () => (
          <div className="flex h-72 w-80 flex-col rounded-3xl border border-border bg-surface">
            <p className="px-5 pt-4 pb-2 text-xl font-semibold">Editar partida</p>
            <div className="relative h-0">
              <div className="absolute inset-x-3 top-3 flex justify-center">
                <Toast
                  tone="danger"
                  duration={600_000}
                  labels={{ dismiss: 'Fechar aviso' }}
                  onDismiss={noop}
                >
                  Confira os dados e tente de novo.
                </Toast>
              </div>
            </div>
            <div className="flex-1 px-5 pt-4 text-sm text-text-muted">
              Placar, gols e escalações
            </div>
            <div className="border-t border-border px-5 py-3">
              <Button fullWidth>Salvar</Button>
            </div>
          </div>
        ),
      },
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
