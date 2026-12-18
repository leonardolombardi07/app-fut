import { ArrowLeft, ArrowRight, Ellipsis } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'

/** A column's moves among the others: what dragging its header does, by tap and keyboard. */
export type ColumnMoves = {
  /** Absent at the start. */
  left: (() => void) | undefined
  /** Absent at the end. */
  right: (() => void) | undefined
}

export function ColumnMoveItems({ moves, testId }: { moves: ColumnMoves; testId: string }) {
  return (
    <>
      <MenuItem
        icon={<ArrowLeft />}
        testId={`${testId}-left`}
        disabled={moves.left === undefined}
        onSelect={() => {
          moves.left?.()
        }}
      >
        <FormattedMessage id="board.team.left" />
      </MenuItem>
      <MenuItem
        icon={<ArrowRight />}
        testId={`${testId}-right`}
        disabled={moves.right === undefined}
        onSelect={() => {
          moves.right?.()
        }}
      >
        <FormattedMessage id="board.team.right" />
      </MenuItem>
    </>
  )
}

/** The shared goalkeepers' menu: their column has nothing else to sort or filter. */
export function KeepersMenu({ moves }: { moves: ColumnMoves }) {
  const intl = useIntl()
  return (
    <Menu
      trigger={
        <IconButton
          label={intl.formatMessage({ id: 'board.keepers.menu' })}
          data-testid="keepers-menu"
          className="size-9 shrink-0"
        >
          <Ellipsis aria-hidden="true" className="size-5" />
        </IconButton>
      }
    >
      <ColumnMoveItems moves={moves} testId="keepers" />
    </Menu>
  )
}
