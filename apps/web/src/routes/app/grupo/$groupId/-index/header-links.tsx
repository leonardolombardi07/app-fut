import { type ReactNode } from 'react'

export const headerLinkClass =
  'inline-flex min-h-11 items-center text-sm font-semibold whitespace-nowrap underline underline-offset-4 md:min-h-0'

/** They wrap under each other before they squeeze the section's title. */
export function HeaderLinks({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-x-4">{children}</div>
}
