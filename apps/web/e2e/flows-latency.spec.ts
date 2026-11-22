import { expect, test } from '@playwright/test'
import { seedIds } from '@repo/mocks'
import { startAs } from './support'

type ScoreWindow = Window & { recordedScores?: string[] }

/*
 * The other board tests run against a mock that answers at once. On a real
 * network several commands are in flight together, which is where optimistic
 * writes go wrong: a refresh after the first can erase the rows of the rest.
 */
test('fast taps on a slow network never lose, repeat or reorder goals', async ({ page }) => {
  await startAs(page, 'organizer')
  await page.addInitScript(() => {
    window.localStorage.setItem('mock:latency', '400')
  })
  await page.goto(`/app/jogo/${seedIds.nextSession}/quadra`)
  await page.getByTestId('presence-next').click()
  await page.getByTestId('teams-save').click()
  await page.getByTestId('play-start').click()
  await expect(page.getByTestId('score')).toHaveText('0-0')

  /* Record every value the score ever shows; a retrying assertion would hide a flicker. */
  await page.evaluate(() => {
    const score = document.querySelector('[data-testid="score"]')
    if (!score) throw new Error('score not found')
    const seen = [score.textContent]
    ;(window as ScoreWindow).recordedScores = seen
    new MutationObserver(() => {
      if (seen.at(-1) !== score.textContent) seen.push(score.textContent)
    }).observe(score, { childList: true, characterData: true, subtree: true })
  })

  await page.getByTestId('goal-blue').click()
  await page.getByTestId('goal-blue').click()
  await page.getByTestId('goal-blue').click()
  await page.getByTestId('play-undo').click()
  await expect(page.getByTestId('score')).toHaveText('2-0')

  /* Let every command reach the server and settle. */
  await page.waitForTimeout(3000)
  const seen = await page.evaluate(() => (window as ScoreWindow).recordedScores)
  expect(seen).toEqual(['0-0', '1-0', '2-0', '3-0', '2-0'])
  await expect(page.getByTestId('failure-notice')).toHaveCount(0)

  /* The server agrees with what the screen showed. */
  await page.reload()
  await expect(page.getByTestId('score')).toHaveText('2-0')
})
