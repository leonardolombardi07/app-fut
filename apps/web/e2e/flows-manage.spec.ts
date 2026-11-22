import { expect, test } from '@playwright/test'
import { seedIds } from '@repo/mocks'
import { startAs } from './support'

const group = `/app/grupo/${seedIds.group}`
const nextSession = `/app/jogo/${seedIds.nextSession}`

test('the organizer adds one person to the roster by name', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${group}/elenco`)

  await page.getByTestId('roster-add').click()
  await page.getByTestId('person-submit').click()
  await expect(page.getByText('Digite um nome com pelo menos 2 letras.')).toBeVisible()
  await page.getByTestId('person-name').fill('Zezinho')
  await page.getByTestId('person-submit').click()

  await page.getByTestId('roster-search').fill('Zezinho')
  await expect(page.getByRole('link', { name: 'Zezinho' })).toBeVisible()
})

test('the organizer changes how a member pays and then removes them', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto('/app/jogador/player-igor')

  const editor = page.getByTestId('member-editor')
  await editor.getByText('Mensal', { exact: true }).click()
  await expect(editor.getByRole('radio', { name: 'Mensal' })).toBeChecked()
  await page.reload()
  await expect(
    page.getByTestId('member-editor').getByRole('radio', { name: 'Mensal' }),
  ).toBeChecked()

  await page.getByTestId('member-remove').click()
  await page.getByTestId('member-remove-confirm').click()
  await expect(page).toHaveURL(new RegExp(`${group}/elenco$`))
  await page.getByTestId('roster-search').fill('Igor')
  await expect(page.getByText('Ninguém com esse nome')).toBeVisible()
})

test('a member cannot edit other members', async ({ page }) => {
  await startAs(page, 'player')
  await page.goto('/app/jogador/player-igor')
  await expect(page.getByTestId('profile-stats')).toBeVisible()
  await expect(page.getByTestId('member-editor')).toHaveCount(0)
})

test('the organizer shrinks a game and the overflow moves to the wait list', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(nextSession)

  await expect(page.getByText('14 de 16 confirmados')).toBeVisible()
  await page.getByTestId('session-edit').click()
  await page.getByTestId('session-capacity').fill('12')
  await page.getByTestId('session-save').click()

  await expect(page.getByText('12 de 12 confirmados')).toBeVisible()
  await expect(page.getByText('2 na espera')).toBeVisible()
})

test('the organizer cancels a game and it leaves the home screen', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(nextSession)

  await page.getByTestId('session-cancel').click()
  await page.getByTestId('session-cancel-confirm').click()
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByText('Nenhum jogo marcado')).toBeVisible()
})

test('confirming someone the policy would refuse is allowed for an organizer, and logged', async ({
  page,
}) => {
  await startAs(page, 'organizer')
  await page.goto(nextSession)

  /* The guest owes a drop-in, so the group's debt rule would refuse him. */
  await page.getByTestId('confirm-player-vini').click()
  await expect(page.getByText('15 de 16 confirmados')).toBeVisible()

  await page.goto(`${group}/ajustes`)
  await expect(page.getByTestId('overrides-log')).toContainText('Léo liberou Vini')
})

test('someone in two groups switches between them', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto('/app')
  await expect(page.getByText('Pelada de Quinta').first()).toBeVisible()

  await page.getByTestId('group-switch').click()
  await page.getByTestId(`group-${seedIds.otherGroup}`).click()
  await expect(page.getByText('Fut de Domingo').first()).toBeVisible()
  /* In the other group he is a regular member: no organizer shortcuts. */
  await expect(page.getByTestId('shortcut-board')).toHaveCount(0)

  await page.reload()
  await expect(page.getByText('Fut de Domingo').first()).toBeVisible()
})

test('a refused action is reported, not silently dropped', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(nextSession)
  await expect(page.getByText('Você está confirmado')).toBeVisible()

  /* Someone else cancels the game while this screen is open: the screen is now stale. */
  const status = await page.evaluate(async (sessionId) => {
    const response = await fetch('/api/v1/commands/cancelSession', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-actor-id': 'player-leo' },
      body: JSON.stringify({ commandId: 'elsewhere-1', input: { sessionId } }),
    })
    return response.status
  }, seedIds.nextSession)
  expect(status).toBe(204)

  await page.getByTestId('answer-out').click()
  await expect(page.getByTestId('failure-notice')).toContainText('Isso mudou enquanto você olhava')
  /* The failed command also refreshed the data: the screen now shows the truth. */
  await expect(page.getByText('Cancelado')).toBeVisible()

  await page.getByRole('button', { name: 'Fechar aviso' }).click()
  await expect(page.getByTestId('failure-notice')).toHaveCount(0)
})
