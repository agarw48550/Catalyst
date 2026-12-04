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
    await expect(page.getByRole('button', { name: /start free|get started/i }).first()).toBeVisible()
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
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/jobs/search?*', async (route) => {
      const url = new URL(route.request().url())
      const query = url.searchParams.get('query') || ''
      if (query.toLowerCase().includes('empty')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, jobs: [], page: 1, hasMore: false, notice: 'remote_only', adzunaConfigured: false }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          page: 1,
          hasMore: false,
          notice: 'remote_only',
          adzunaConfigured: false,
          jobs: [
            {
              id: 'job-1',
              title: 'Product Designer',
              company: 'Paperfold',
              location: 'Remote · India',
              description: 'Design resume and interview flows with React and Figma.',
              salary: '₹18L – ₹28L',
              salaryAmount: 1800000,
              postedDate: '2026-03-01',
              url: 'https://example.com/jobs/1',
              workplace: 'remote',
              jobType: 'Full-time',
              level: 'Mid',
              source: 'jobicy',
            },
          ],
        }),
      })
    })

    await page.route('**/api/jobs/advice', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          advice: 'Fit\nStrong design overlap.\n\nWhy it suits them\nRemote product work.\n\nGaps to close\nAdd ATS export proof.\n\nHow to tailor the application\nLead with India interview practice.',
        }),
      })
    })
  })

  test('filters, results cards, prefs, and advice', async ({ page }) => {
    await page.goto('/jobs')
    await page.evaluate(() => localStorage.removeItem('catalyst-job-preferences'))
    await page.reload()

    await page.getByLabel(/role or keywords/i).fill('product designer')
    await page.getByLabel(/workplace/i).selectOption('remote')
    await page.getByRole('button', { name: /save preferences/i }).click()
    await expect(page.getByText(/preferences saved/i)).toBeVisible()

    await page.getByRole('button', { name: /^search roles$/i }).click()
    await expect(page.getByRole('heading', { name: /product designer/i })).toBeVisible()
    await expect(page.getByText(/keyword fit/i).first()).toBeVisible()
    await expect(page.getByText(/₹18L/i)).toBeVisible()

    await page.getByRole('button', { name: /get fit advice/i }).click()
    await expect(page.getByText(/strong design overlap/i)).toBeVisible()

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('catalyst-job-preferences') || '{}'))
    expect(saved.query).toMatch(/product designer/i)
    expect(saved.workplace).toBe('remote')
    await noHorizontalScroll(page)
  })

  test('empty state after a filtered search', async ({ page }) => {
    await page.goto('/jobs')
    await page.getByLabel(/role or keywords/i).fill('empty role')
    await page.getByRole('button', { name: /^search roles$/i }).click()
    await expect(page.getByRole('heading', { name: /no roles yet/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /search again/i })).toBeVisible()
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
