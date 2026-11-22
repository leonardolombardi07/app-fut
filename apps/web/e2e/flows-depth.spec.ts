import { expect, test } from '@playwright/test'
import { seedIds } from '@repo/mocks'
import { startAs } from './support'

const group = `/app/grupo/${seedIds.group}`
const nextSession = `/app/jogo/${seedIds.nextSession}`
/* An old session that was logged as score only: its goals have no scorers. */
const scoreOnlySession = '/app/jogo/session-past-6'

test('a player claims a goal and the organizer confirms it', async ({ page }) => {
  await startAs(page, 'player')
  await page.goto(`${scoreOnlySession}/resenha`)

  await page.getByTestId('claim-goal').first().click()
  const open = page.getByTestId('claims-open')
  await expect(open).toContainText('Pedro diz que fez um gol')
  await expect(open).toContainText('Aguardando')
  /* The claimant cannot confirm their own goal. */
  await expect(page.getByTestId('claim-confirm-player-pedro')).toHaveCount(0)

  /* Same browser, now as the organizer. */
  await page.evaluate(() => {
    window.localStorage.setItem('mock:persona', 'organizer')
  })
  await page.addInitScript(() => {
    window.localStorage.setItem('mock:persona', 'organizer')
  })
  await page.reload()
  await page.getByTestId('claim-confirm-player-pedro').click()
  await expect(page.getByTestId('claims-open')).toContainText('Confirmado')
})

test('the board logs a card and offers a match length', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${nextSession}/quadra`)
  await page.getByTestId('presence-next').click()
  await page.getByTestId('teams-save').click()

  await page.getByText('7 min', { exact: true }).click()
  await page.getByTestId('play-start').click()
  await expect(page.getByTestId('clock')).toHaveText('07:00')

  await page.getByTestId('play-card').click()
  await page.getByText('Vermelho', { exact: true }).click()
  await page.locator('[data-testid^="card-player-"]').first().click()
  await expect(page.getByTestId('play-notice')).toContainText('Vermelho para')
  /* A card is not a goal: the score is untouched, and undo takes the card back. */
  await expect(page.getByTestId('score')).toHaveText('0-0')
  await page.getByTestId('play-undo').click()
  await expect(page.getByTestId('play-notice')).toHaveText('Lance desfeito')
})

test('scoreboard mode mirrors the live match', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${nextSession}/quadra`)
  await page.getByTestId('presence-next').click()
  await page.getByTestId('teams-save').click()
  await page.getByTestId('play-start').click()
  await page.getByTestId('goal-orange').click()
  await expect(page.getByTestId('score')).toHaveText('0-1')

  await page.getByTestId('board-tv').click()
  await expect(page.getByTestId('tv-score')).toHaveText('0-1')
  await expect(page.getByTestId('tv')).toContainText('Laranja')
})

test('the court is split among those present at wrap-up', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${nextSession}/quadra`)
  await page.getByTestId('board-step-wrap').click()

  await expect(page.getByText(/R\$\s300,00 entre 14 presentes: R\$\s21,43 cada/)).toBeVisible()
  await page.getByTestId('wrap-split').click()
  await expect(page.getByTestId('wrap-split')).toHaveText('Rateio lançado')

  await page.goto(`${group}/caixa`)
  /* The 14 present owe their share; 3 others who were not there already owed. */
  await expect(page.getByTestId('ledger-owing').getByRole('listitem')).toHaveCount(17)
})

test('monthly fees are charged once, however often the button is used', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${group}/caixa`)

  const outstanding = page.getByTestId('ledger-summary')
  const before = await outstanding.textContent()
  await page.getByTestId('charge-monthly').click()
  await expect(page.getByTestId('charge-monthly')).toContainText('lançadas')
  await expect(outstanding).not.toHaveText(before ?? '')
  const after = await outstanding.textContent()

  await page.reload()
  await page.getByTestId('charge-monthly').click()
  await expect(page.getByTestId('charge-monthly')).toContainText('lançadas')
  await expect(page.getByTestId('ledger-summary')).toHaveText(after ?? '')
})
