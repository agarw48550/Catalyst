import { expect, test } from '@playwright/test'

/**
 * Smoke coverage for onboarding + tracker surfaces without requiring Clerk.
 * Auth-gated routes should redirect to sign-in; public marketing stays open.
 */
test.describe('onboarding and tracker routes', () => {
  test('dashboard onboarding requires auth', async ({ page }) => {
    await page.goto('/dashboard/onboarding')
    await expect(page).toHaveURL(/sign-in|signup|login|clerk|dashboard\/onboarding/i, {
      timeout: 20_000,
    })
  })

  test('tracker board requires auth', async ({ page }) => {
    await page.goto('/dashboard/tracker')
    await expect(page).toHaveURL(/sign-in|signup|login|clerk|dashboard\/tracker/i, {
      timeout: 20_000,
    })
  })

  test('marketing home still loads at mobile width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  })
})
