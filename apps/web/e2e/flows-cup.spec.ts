import { expect, test } from '@playwright/test'
import { startAs } from './support'

test('the organizer runs a four-team knockout to a champion', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto('/app/campeonatos')

  await page.getByTestId('competition-new').click()
  await page.getByTestId('competition-name').fill('Copa Relampago')
  await page.getByText('Mata-mata', { exact: true }).click()
  await page.getByTestId('competition-submit').click()

  const bracket = page.getByTestId('bracket')
  await expect(bracket).toContainText('Semifinal')
  await expect(bracket).toContainText('Final')
  /* The final has no teams yet. */
  await expect(bracket.getByText('A definir')).toHaveCount(2)

  /* First semi-final: a clear win. */
  await page.getByTestId('tie-1-0').click()
  await page.getByTestId('sheet-start').click()
  await page.getByRole('button', { name: /^Gol / }).first().click()
  await expect(page.getByTestId('sheet-score')).toHaveText('1-0')
  await page.getByTestId('sheet-finish').click()
  await page.keyboard.press('Escape')

  /* Second semi-final: level, so it cannot finish until someone goes through. */
  await page.getByTestId('tie-1-1').click()
  await page.getByTestId('sheet-start').click()
  await expect(page.getByTestId('sheet-finish')).toBeDisabled()
  await page.locator('[data-testid^="decider-"]').last().click()
  await expect(page.getByTestId('sheet-finish')).toBeEnabled()
  await page.getByTestId('sheet-finish').click()
  await page.keyboard.press('Escape')

  /* The final now exists, between the two winners. */
  await expect(bracket.getByText('A definir')).toHaveCount(0)
  await page.getByTestId('tie-2-0').click()
  await page.getByTestId('sheet-start').click()
  await page.getByRole('button', { name: /^Gol / }).last().click()
  await page.getByTestId('sheet-finish').click()
  await page.keyboard.press('Escape')

  await expect(page.getByTestId('champion')).toContainText('Campeão:')
  await expect(page.getByText('Encerrado').first()).toBeVisible()
})

test('a venue page shows its courts and who plays there, and nothing else', async ({ page }) => {
  await startAs(page, 'player')
  await page.goto('/app/quadra/venue-aterro')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quadra do Aterro')
  await expect(page.getByTestId('venue-courts').getByRole('listitem')).toHaveCount(2)
  await expect(page.getByTestId('venue-groups')).toContainText('Pelada de Quinta')
  await expect(page.getByTestId('venue-groups')).toContainText('Quinta, 21:00')
})
