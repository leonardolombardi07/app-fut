import { createContext, use } from 'react'
import { type SettingsTab } from './settings-tab'

export type SettingsOpener = {
  open: (tab: SettingsTab) => void
  /** Fetches the sheet's code on intent, before the tap. */
  preload: () => void
}

/**
 * Given by the hub to those who run the championship: its header, its facts
 * line and the Regras page open the one settings sheet on the tab they are
 * about. Absent, there is nothing to edit.
 */
export const OpenSettings = createContext<SettingsOpener | undefined>(undefined)

export function useOpenSettings(): SettingsOpener | undefined {
  return use(OpenSettings)
}
