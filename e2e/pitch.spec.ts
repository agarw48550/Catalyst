import { expect, test } from '@playwright/test'

test.describe('investor pitch', () => {
  test('is public, labelled as a demo, and keyboard navigable', async ({ page }) => {
    const apiCalls: string[] = []
    page.on('request', (request) => {
      const url = request.url()
      if (url.includes('/api/')) apiCalls.push(url)
    })

    await page.goto('/pitch')
    await expect(page.getByRole('heading', { name: /^catalyst$/i })).toBeVisible()
    await expect(page.getByText(/demo/i).first()).toBeVisible()

    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('heading', { name: /first role is hard to prepare for/i })).toBeVisible()

    await page.getByRole('button', { name: /next slide/i }).click()
    await expect(page.getByRole('heading', { name: /one calm workspace/i })).toBeVisible()

    await page.getByRole('button', { name: /next slide/i }).click()
    await expect(page.getByRole('heading', { name: /how a student uses catalyst/i })).toBeVisible()

    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('heading', { name: /job search demo/i })).toBeVisible()
    await page.getByLabel(/role or keywords/i).fill('frontend')
    await page.getByRole('button', { name: /search sample roles/i }).click()
    await expect(page.getByText(/frontend intern/i).first()).toBeVisible()
    await expect(page.getByText(/kite labs/i).first()).toBeVisible()

    expect(apiCalls, `pitch must not call APIs: ${apiCalls.join(', ')}`).toEqual([])
  })

  test('fits a phone viewport without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/pitch')
    const metrics = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }))
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  })
})
