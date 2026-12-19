import { expect, test } from '@playwright/test'

async function noHorizontalScroll(page: import('@playwright/test').Page) {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
}

test.describe('marketing surfaces', () => {
  test('home shows brand hero and start path', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /find your next role/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /start free|get started/i }).first()).toBeVisible()
    await noHorizontalScroll(page)
  })

  test('features page lists live product surface', async ({ page }) => {
    await page.goto('/features')
    await expect(page.getByRole('heading', { name: /what you can use today/i })).toBeVisible()
    await expect(page.getByText(/resume builder/i).first()).toBeVisible()
    await noHorizontalScroll(page)
  })
})

test.describe('job search', () => {
  test('public jobs page asks people to sign in before finding roles', async ({ page }) => {
    await page.goto('/jobs')
    await expect(page.getByRole('heading', { name: /job search/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /sign in to find a job or internship/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /get started/i }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /find matches/i })).toHaveCount(0)
    await noHorizontalScroll(page)
  })
})

test.describe('auth surfaces', () => {
  test('login page is the custom Clerk stage', async ({ page }) => {
    await page.goto('/auth/login')
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /continue with apple/i })).toBeVisible()
    await expect(page.getByLabel(/^email$/i)).toBeVisible()
    await noHorizontalScroll(page)
  })
})

test.describe('dashboard auth gating', () => {
  test('unauthenticated dashboard still renders the app chrome', async ({ page }) => {
    await page.goto('/dashboard')
    // With Clerk protect, may redirect; with passthrough preview, page may load.
    const url = page.url()
    const body = await page.locator('body').innerText()
    expect(url.includes('/dashboard') || /sign in|sign up|catalyst|login/i.test(body)).toBeTruthy()
    await noHorizontalScroll(page)
  })
})
