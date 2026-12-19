import { expect, test } from '@playwright/test'

test.describe('text interview start', () => {
  test('posts /api/interview/text-turn and shows the first question', async ({ page }) => {
    const requests: string[] = []
    await page.route('**/api/interview/text-turn', async (route) => {
      requests.push(route.request().url())
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: 'Hello — tell me about a marketing project you enjoyed.',
        }),
      })
    })

    await page.goto('/e2e/text-interview', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: /start text practice/i }).click()

    await expect(page.getByText(/tell me about a marketing project/i)).toBeVisible({ timeout: 8_000 })
    expect(requests.length).toBeGreaterThanOrEqual(1)
    await expect(page.getByText(/signal timed out/i)).toHaveCount(0)
  })

  test('shows a Retry button instead of raw signal timed out', async ({ page }) => {
    await page.route('**/api/interview/text-turn', async (route) => {
      await route.abort('timedout')
    })

    await page.goto('/e2e/text-interview', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: /start text practice/i }).click()

    const alert = page.locator('[role="alert"]').filter({ has: page.getByRole('button', { name: /retry/i }) })
    await expect(alert).toBeVisible({ timeout: 10_000 })
    await expect(alert).not.toHaveText(/signal timed out/i)
    await expect(page.getByRole('button', { name: /retry/i })).toBeVisible()
  })
})
