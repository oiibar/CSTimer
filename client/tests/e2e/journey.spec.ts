import AxeBuilder from '@axe-core/playwright'
import { type Page, expect, test } from '@playwright/test'

/** Holds space past the 300 ms threshold, releases to start, waits, then stops. */
async function timeSolve(page: Page, solveMs = 1200) {
  await page.keyboard.down(' ')
  await page.waitForTimeout(450)
  await page.keyboard.up(' ')
  await page.waitForTimeout(solveMs)
  await page.keyboard.down(' ')
  await page.keyboard.up(' ')
}

/** Times one solve and waits until the API has stored it. */
async function timeSolveAndWait(page: Page, expectedCount: number) {
  const saved = page.waitForResponse(
    (r) => r.url().includes('/api/v1/solves') && r.request().method() === 'POST',
  )
  await timeSolve(page)
  expect((await saved).status()).toBe(201)
  await expect(page.getByTestId('recent-solves').locator('li')).toHaveCount(expectedCount)
}

async function expectNoSeriousA11y(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const serious = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
  expect(serious, `${label}: ${JSON.stringify(serious.map((v) => v.id))}`).toEqual([])
}

/**
 * The core journey with a fresh account: sign up -> time solves -> apply a
 * penalty -> review history and progress -> delete a solve -> delete the account.
 */
test('new user can time solves, review them and delete the account', async ({ page }) => {
  const id = `${Date.now()}`
  const email = `e2e.${id}@example.com`
  const password = 'E2e-password-1'

  await page.goto('/signup')
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email)
  await page.getByRole('textbox', { name: 'Username' }).fill(`e2e${id.slice(-8)}`)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/timer/)
  await expect(page.getByText(/No 3x3 solves yet/)).toBeVisible()
  await expectNoSeriousA11y(page, '/timer')

  // Three solves; each one is saved and gets a fresh scramble.
  const firstScramble = await page.getByTestId('scramble').innerText()
  for (let i = 1; i <= 3; i++) await timeSolveAndWait(page, i)
  await expect(page.getByTestId('scramble')).not.toHaveText(firstScramble)
  await expect(page.getByText(/^3 solves/)).toBeVisible()

  // +2 on the last solve updates the recent list.
  await page
    .getByRole('group', { name: 'Penalty for last solve' })
    .getByRole('button', { name: '+2' })
    .click()
  await expect(page.getByTestId('recent-solves').locator('li').first()).toContainText('+')

  // History lists all three; deleting one from the details dialog works.
  await page.getByRole('link', { name: 'Solves', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Solves', level: 1 })).toBeVisible()
  await expect(page.getByRole('row')).toHaveCount(4)
  await expectNoSeriousA11y(page, '/solves')
  await page
    .getByRole('button', { name: /^Details/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Scramble')).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete solve' }).click()
  await expect(page.getByRole('row')).toHaveCount(3)

  // Progress charts the two remaining solves.
  await page.getByRole('link', { name: 'Progress', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Progress', level: 1 })).toBeVisible()
  await expect(page.getByTestId('progress-chart')).toBeVisible()

  // Delete the account; afterwards the credentials no longer work.
  await page.goto('/account')
  await page.getByRole('button', { name: 'Delete account…' }).click()
  await page.getByRole('dialog').getByLabel('Confirm with your password').fill(password)
  await page.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/login')
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in' }).last().click()
  await expect(page.getByText(/incorrect/i)).toBeVisible()
})
