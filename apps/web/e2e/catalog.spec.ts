import { readdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { themeNames } from '@repo/design-tokens'

// Button.tsx → "button", ScoreBoard.tsx → "score-board"
const componentIds = readdirSync(new URL('../src/components', import.meta.url))
  .filter((file) => file.endsWith('.tsx'))
  .map((file) =>
    file
      .replace(/\.tsx$/, '')
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase(),
  )

test('every component in src/components is registered in the catalog', async ({ page }) => {
  expect(componentIds.length).toBeGreaterThanOrEqual(1)
  await page.goto('/catalog')
  for (const id of componentIds) {
    await expect(page.locator(`[data-catalog-entry="${id}"]`), `catalog entry "${id}"`).toHaveCount(1)
    expect(
      await page.locator(`[data-catalog-entry="${id}"] [data-catalog-state]`).count(),
      `states for "${id}"`,
    ).toBeGreaterThanOrEqual(1)
  }
})

for (const theme of themeNames) {
  test.describe(`catalog in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/catalog?theme=${theme}`)
      // A catalog that renders nothing would pass every check below.
      expect(await page.locator('[data-catalog-entry]').count()).toBeGreaterThanOrEqual(
        componentIds.length,
      )
    })

    test('has no accessibility violations', async ({ page }) => {
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations).toEqual([])
    })

    test('matches the visual baseline', async ({ page }) => {
      await expect(page).toHaveScreenshot(`catalog-${theme}.png`, { fullPage: true })
    })
  })
}
