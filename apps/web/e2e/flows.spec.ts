import { expect, test } from '@playwright/test'
import { seedIds } from '@repo/mocks'
import { startAs } from './support'

const group = `/app/grupo/${seedIds.group}`
const nextSession = `/app/jogo/${seedIds.nextSession}`

test('a guest confirms from an invite link with only a name', async ({ page }) => {
  await startAs(page, 'guest')
  await page.goto(`/i/${seedIds.invite}`)

  await expect(page.getByText('14 de 16 confirmados')).toBeVisible()
  await page.getByTestId('invite-submit').click()
  await expect(page.getByText('Digite seu nome para confirmar.')).toBeVisible()

  await page.getByTestId('invite-name').fill('Zeca')
  await page.getByTestId('invite-submit').click()

  await expect(page.getByTestId('invite-done')).toContainText('Tá confirmado, Zeca!')
  await expect(page.getByText('15 de 16 confirmados')).toBeVisible()

  /* The answer survives a reload, and can be changed from the same link. */
  await page.reload()
  await expect(page.getByTestId('invite-done')).toContainText('Zeca')
  await page.getByTestId('invite-change').click()
  await expect(page.getByText('14 de 16 confirmados')).toBeVisible()
})

test('an expired invite cannot be used', async ({ page }) => {
  await startAs(page, 'guest')
  await page.goto(`/i/${seedIds.expiredInvite}`)
  await expect(page.getByText('Este convite venceu')).toBeVisible()
  await expect(page.getByTestId('invite-submit')).toHaveCount(0)
})

test('a player drops out and comes back at the end of the line', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto('/app')
  const card = page.getByTestId('next-session')
  await expect(card).toContainText('Você está confirmado')

  await card.getByTestId('answer-out').click()
  await expect(card).toContainText('13 de 16 confirmados')
  await card.getByTestId('answer-in').click()
  await expect(card).toContainText('14 de 16 confirmados')
  await expect(card).toContainText('Você está confirmado')
})

test('the organizer pastes a list and adds only the new people', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${group}/importar`)

  await page.getByTestId('import-example').click()
  await page.getByTestId('import-read').click()

  const rows = page.getByTestId('import-rows')
  await expect(rows.getByRole('listitem')).toHaveCount(7)
  /* Léo and Pedro Henrique are already in the group; five are new. */
  await expect(page.getByTestId('import-confirm')).toHaveText('Adicionar 5 pessoas')
  await page.getByTestId('import-confirm').click()
  await expect(page.getByTestId('import-done')).toContainText('5 pessoas adicionadas')

  await page.goto(`${group}/elenco`)
  await page.getByTestId('roster-search').fill('Thiaguinho')
  await expect(page.getByRole('link', { name: 'Thiaguinho' })).toBeVisible()
})

test('the organizer runs a session day from presence to recap', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${nextSession}/quadra`)

  /* 1. Presence: everyone confirmed is present; mark one absence. */
  await expect(page.getByTestId('presence-count')).toHaveText('14 de 14 presentes')
  await page.getByTestId('presence-player-edu').click()
  await expect(page.getByTestId('presence-count')).toHaveText('13 de 14 presentes')
  await page.getByTestId('presence-next').click()

  /* 2. Teams: balanced, one goalkeeper each. */
  await expect(page.getByTestId('team-blue')).toBeVisible()
  await expect(page.getByTestId('team-orange')).toBeVisible()
  await expect(page.getByTestId('teams-balance')).toContainText('Bem equilibrado')
  await page.getByTestId('teams-save').click()

  /* 3. Play: one tap per goal, undo, end. */
  await page.getByTestId('play-start').click()
  await expect(page.getByTestId('score')).toHaveText('0-0')
  await page.getByTestId('goal-blue').click()
  await page.getByTestId('goal-blue').click()
  await page.getByTestId('goal-orange').click()
  await expect(page.getByTestId('score')).toHaveText('2-1')
  await page.getByTestId('play-undo').click()
  await expect(page.getByTestId('score')).toHaveText('2-0')

  /* Optional detail: say who scored the next goal. */
  await page.getByTestId('goal-orange').click()
  await page.getByTestId('scorer-picker').getByRole('button').nth(1).click()
  await expect(page.getByTestId('score')).toHaveText('2-1')

  await page.getByTestId('play-end').click()
  await expect(page.getByTestId('last-result')).toContainText('Azul 2 x 1 Laranja')

  /* 4. Wrap-up and recap. */
  await page.getByTestId('play-wrap').click()
  await expect(page.getByTestId('wrap-matches')).toContainText('2-1')
  await page.getByTestId('wrap-finish').click()

  await expect(page).toHaveURL(new RegExp(`${nextSession}/resenha$`))
  await expect(page.getByTestId('recap')).toContainText('Azul passeou.')
  await expect(page.getByTestId('poll')).toBeVisible()
})

test('the organizer registers a payment and the balance updates', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${group}/caixa`)

  const owing = page.getByTestId('ledger-owing')
  await expect(owing.getByRole('listitem')).toHaveCount(4)
  await page.getByTestId('pay-player-nando').click()
  await page.getByTestId('payment-submit').click()
  await expect(owing.getByRole('listitem')).toHaveCount(3)
  await expect(owing).not.toContainText('Nando')
})

test('a player votes for the best player of the last session', async ({ page }) => {
  await startAs(page, 'player')
  await page.goto(`/app/jogo/${seedIds.lastSession}/resenha`)

  const choice = page.getByTestId('vote-player-marcos')
  await expect(choice).toHaveAttribute('aria-pressed', 'false')
  await choice.click()
  await expect(choice).toHaveAttribute('aria-pressed', 'true')
  await expect(choice).toContainText('2 votos')
})

test('the organizer enters a championship result and the table updates', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`/app/campeonatos/${seedIds.competition}`)
  await expect(page.getByTestId('standings').getByRole('row')).toHaveCount(5)

  /* The radio itself is visually hidden; its label is the control people tap. */
  await page.getByText('Jogos', { exact: true }).click()
  await page.getByTestId('match-cup-match-3-1').click()
  await page.getByTestId('sheet-start').click()
  await page.getByRole('button', { name: /^Gol / }).first().click()
  await expect(page.getByTestId('sheet-score')).toHaveText('1-0')
  await page.getByTestId('sheet-finish').click()
  await expect(page.getByText('Jogo encerrado. O placar já está na tabela.')).toBeVisible()
})

test('settings: the entry policy is edited with switches', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.goto(`${group}/ajustes`)

  await expect(page.getByText('Hoje: 2 exigências para entrar.')).toBeVisible()
  await page.getByRole('switch', { name: /Pelo menos 10 jogos/ }).click()
  await expect(page.getByText('Hoje: 3 exigências para entrar.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Hoje: 3 exigências para entrar.')).toBeVisible()
})
