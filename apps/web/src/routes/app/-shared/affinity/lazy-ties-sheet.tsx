import { type ComponentProps } from 'react'
import { lazySheet } from '@/components/ui/sheet'
import { type TiesSheet as Loaded } from './ties-sheet'

type Props = ComponentProps<typeof Loaded>

/* The ties editor loads with the first sheet opened, not with the screen it is on. */
const ties = lazySheet(() =>
  import('./ties-sheet').then(
    (module) =>
      function Open(props: Props & { open: boolean }) {
        return <module.TiesSheet {...props} />
      },
  ),
)

/** `TiesSheet`, its code loaded on demand: open while it is about someone. */
export function TiesSheet(props: Props) {
  return <ties.Sheet {...props} open={props.playerId !== undefined} />
}
