import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { screenGroups } from '../src/lib/screens'
import { collectErrors, startAs } from './support'

/*
 * Route walk: every screen listed in the screen index loads for its persona,
 * shows a heading, logs no error and has no accessibility violation. A screen
 * that is not in the index is not covered, so the index is the source of truth.
 */
for (const group of screenGroups) {
  test.describe(group.slice, () => {
    for (const screen of group.screens) {
      test(`${screen.title} (${screen.persona})`, async ({ page }) => {
        const errors = collectErrors(page)
        await startAs(page, screen.persona)
        await page.goto(screen.path)

        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        /* The not-found state has a heading too; a listed screen must not land on it. */
        await expect(page.getByText('Não achamos isso aqui')).toHaveCount(0)

        const results = await new AxeBuilder({ page }).analyze()
        expect(
          results.violations.map((violation) => ({
            id: violation.id,
            nodes: violation.nodes.map((node) => node.target.join(' ')),
          })),
        ).toEqual([])
        expect(errors).toEqual([])
      })
    }
  })
}
