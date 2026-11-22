import { type Page } from '@playwright/test'
import { fixedNow, type Persona } from '@repo/mocks'

/**
 * Start a test from a known state: a fixed "now", so the seed is identical on
 * every run, and the chosen persona. Each test has its own browser storage.
 */
export async function startAs(page: Page, persona: Persona): Promise<void> {
  await page.clock.setFixedTime(new Date(fixedNow))
  await page.addInitScript((value) => {
    window.localStorage.setItem('mock:persona', value)
  }, persona)
}

/** Collect console errors and uncaught exceptions for the life of the page. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => {
    errors.push(error.message)
  })
  return errors
}
