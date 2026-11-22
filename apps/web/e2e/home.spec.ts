import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { messages } from '@repo/i18n'

const text = messages['pt-BR']

test('home page renders in pt-BR with a computed split', async ({ page }) => {
  await page.goto('/')

  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(text['home.title'])
  // R$ 300,00 split by 14 players, computed by @repo/domain.
  await expect(page.getByText(/21,43/)).toBeVisible()
})

test('home page has no accessibility violations', async ({ page }) => {
  await page.goto('/')
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])
})
