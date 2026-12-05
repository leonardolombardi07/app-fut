import { type ReactNode } from 'react'

/** A discreet way on from a section's header, like "Ver tudo". */
export const headerLinkClass =
  'inline-flex min-h-11 items-center text-sm font-semibold whitespace-nowrap underline underline-offset-4 md:min-h-0'

/** The links of a section's header: they wrap under each other before they squeeze its title. */
export function HeaderLinks({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-x-4">{children}</div>
}
