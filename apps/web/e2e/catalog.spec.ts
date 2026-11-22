import { readdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { themeNames } from '@repo/design-tokens'

/** Catalog ids are the kebab-case file names: `score-board.tsx` is entry "score-board". */
const componentIds = readdirSync(new URL('../src/components/ui', import.meta.url))
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => file.replace(/\.tsx$/, ''))
  .sort()

test('every component in src/components/ui is registered in the catalog', async ({ page }) => {
  expect(componentIds.length).toBeGreaterThanOrEqual(1)
  await page.goto('/catalog')
  for (const id of componentIds) {
    const entry = page.locator(`[data-catalog-entry="${id}"]`)
    await expect(entry, `catalog entry "${id}"`).toHaveCount(1)
    expect(
      await entry.locator('[data-catalog-state]').count(),
      `states for "${id}"`,
    ).toBeGreaterThanOrEqual(1)
  }
})

for (const theme of themeNames) {
  test.describe(`catalog in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/catalog?theme=${theme}`)
      // A catalog that renders nothing would pass every check below.
      await expect(page.locator('[data-catalog-entry]')).toHaveCount(componentIds.length)
    })

    test('has no accessibility violations', async ({ page }) => {
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations).toEqual([])
    })

    for (const id of componentIds) {
      test(`${id} matches the visual baseline`, async ({ page }) => {
        await expect(page.locator(`[data-catalog-entry="${id}"]`)).toHaveScreenshot(
          `${id}-${theme}.png`,
        )
      })
    }
  })
}
