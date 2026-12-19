import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

/**
 * Routes under test map to public fixtures that mirror signed-in chrome
 * (/dashboard, /dashboard/find, /dashboard/new) so axe can run without Clerk.
 */
const routes = [
  { name: '/dashboard', path: '/e2e/dashboard-shell?view=home' },
  { name: '/dashboard/find', path: '/e2e/dashboard-shell?view=find' },
  { name: '/dashboard/new', path: '/e2e/dashboard-shell?view=new' },
] as const

async function setTheme(page: import('@playwright/test').Page, theme: 'light' | 'dark') {
  await page.addInitScript((next) => {
    try {
      localStorage.setItem('theme', next)
    } catch {
      // ignore
    }
  }, theme)
  await page.emulateMedia({ colorScheme: theme })
}

async function applyThemeClass(page: import('@playwright/test').Page, theme: 'light' | 'dark') {
  await page.evaluate((next) => {
    const root = document.documentElement
    root.classList.remove('light', 'dark')
    root.classList.add(next)
    root.style.colorScheme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      // ignore
    }
  }, theme)
  await page.waitForTimeout(80)
}

async function assertNoSeriousContrast(
  page: import('@playwright/test').Page,
  path: string,
  theme: 'light' | 'dark'
) {
  await setTheme(page, theme)
  await page.goto(path, { waitUntil: 'networkidle' })
  await applyThemeClass(page, theme)
  await expect(page.locator('.hm-app-shell').first()).toBeVisible({ timeout: 20_000 })
  await applyThemeClass(page, theme)

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .include('.hm-app-shell')
    .disableRules(['landmark-one-main', 'region', 'page-has-heading-one'])
    .analyze()

  const contrast = results.violations.filter((v) => v.id === 'color-contrast')
  expect(
    contrast,
    `${path} (${theme}) color-contrast:\n${JSON.stringify(
      contrast.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({ html: n.html, target: n.target, failure: n.failureSummary })),
      })),
      null,
      2
    )}`
  ).toEqual([])
}

test.describe('dashboard shell contrast (axe)', () => {
  for (const route of routes) {
    test(`${route.name} light theme meets AA contrast`, async ({ page }) => {
      await assertNoSeriousContrast(page, route.path, 'light')
    })

    test(`${route.name} dark theme meets AA contrast`, async ({ page }) => {
      await assertNoSeriousContrast(page, route.path, 'dark')
    })
  }
})
