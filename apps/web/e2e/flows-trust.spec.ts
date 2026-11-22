import { expect, test } from '@playwright/test'
import { seedIds } from '@repo/mocks'
import { startAs } from './support'

const group = `/app/grupo/${seedIds.group}`

test('a guest who owes is asked to settle, pays by Pix and then confirms', async ({ page }) => {
  await startAs(page, 'guest')
  await page.goto('/app')

  /* Vouched for, so the only rule in the way is the debt. */
  const blocked = page.getByTestId('answer-blocked')
  await expect(blocked).toContainText('Acertar o que está em aberto')
  await expect(blocked.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByTestId('my-debt')).toContainText(/R\$\s30,00/)

  await page.goto(`${group}/caixa`)
  await page.getByTestId('pay-pix').click()
  await expect(page.getByText('Aguardando pagamento')).toBeVisible()
  await page.getByTestId('pix-simulate').click()
  await expect(page.getByText('Pagamento confirmado')).toBeVisible()

  await page.goto('/app')
  await expect(page.getByTestId('answer-blocked')).toHaveCount(0)
  await expect(page.getByTestId('my-debt')).toHaveCount(0)
  const card = page.getByTestId('next-session')
  await card.getByTestId('answer-in').click()
  await expect(card).toContainText('Você está confirmado')
})

test('a group invite that asks for a phone shows the code step before the name', async ({
  page,
}) => {
  await startAs(page, 'guest')
  await page.goto(`/i/${seedIds.groupInvite}`)

  await expect(page.getByText('Este grupo pede seu celular')).toBeVisible()
  await expect(page.getByTestId('invite-name')).toHaveCount(0)

  await page.getByLabel('Celular').fill('21 90000-0000')
  await page.getByRole('button', { name: 'Receber código' }).click()
  await page.getByRole('button', { name: 'Confirmar código' }).click()
  await expect(page.getByText('Digite os 4 dígitos do código.')).toBeVisible()
  await page.getByLabel('Código').fill('1234')
  await page.getByRole('button', { name: 'Confirmar código' }).click()

  await page.getByTestId('invite-name').fill('Bira')
  await page.getByTestId('invite-submit').click()
  await expect(page.getByTestId('invite-done')).toContainText('Tá confirmado, Bira!')
  /* The phone was confirmed on the way in, so there is nothing left to claim. */
  await expect(page.getByTestId('invite-claim')).toHaveCount(0)
})

test('a player rates a teammate and can change the rating', async ({ page }) => {
  await startAs(page, 'player')
  await page.goto('/app/jogador/player-rafa')

  const rating = page.getByTestId('peer-rating')
  await rating.getByText('4', { exact: true }).click()
  await expect(rating.getByRole('radio', { name: '4' })).toBeChecked()
  await rating.getByText('2', { exact: true }).click()
  await expect(rating.getByRole('radio', { name: '2' })).toBeChecked()

  await page.reload()
  await expect(page.getByTestId('peer-rating').getByRole('radio', { name: '2' })).toBeChecked()
})

test('the organizer schedules another game from the home screen', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto('/app')

  await page.getByTestId('schedule-another').click()
  await page.getByTestId('schedule-capacity').fill('1')
  await page.getByTestId('schedule-submit').click()
  await expect(page.getByText('Escolha uma data e hora no futuro.')).toBeVisible()

  await page.getByTestId('schedule-capacity').fill('14')
  await page.getByTestId('schedule-submit').click()
  await expect(page.getByTestId('schedule-submit')).toHaveCount(0)
})

test('the board cannot reopen a finished session', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`/app/jogo/${seedIds.lastSession}/quadra`)

  await page.getByTestId('board-step-play').click()
  await page.getByTestId('board-exit').click()
  await expect(page.getByText('Encerrado')).toBeVisible()
})
