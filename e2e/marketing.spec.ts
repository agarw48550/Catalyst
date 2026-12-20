import { expect, test } from '@playwright/test'
import { LANGUAGES, LANGUAGE_LABELS, languageDir } from '../lib/i18n/languages'

async function noHorizontalScroll(page: import('@playwright/test').Page) {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
}

async function openLanguageMenu(page: import('@playwright/test').Page) {
  const toggle = page.locator('.hm-lang-toggle').first()
  await expect(toggle).toBeVisible()
  await toggle.click()
  await expect(page.locator('.hm-lang-menu, [role="menu"]').first()).toBeVisible()
}

const SCRIPT_FONT_HINT: Partial<Record<(typeof LANGUAGES)[number], RegExp>> = {
  hi: /devanagari|noto/i,
  mr: /devanagari|noto/i,
  or: /oriya|odia|noto/i,
  ta: /tamil|noto/i,
  zh: /sc|noto|chinese/i,
  ar: /arabic|noto/i,
}

async function assertGlyphsRender(page: import('@playwright/test').Page, lang: (typeof LANGUAGES)[number]) {
  const heading = page.getByRole('heading', { level: 1 }).first()
  await expect(heading).toBeVisible()

  const metrics = await heading.evaluate((node) => {
    const el = node as HTMLElement
    const text = (el.textContent || '').trim()
    const style = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    let inkWidth = 0
    if (ctx) {
      ctx.font = style.font
      inkWidth = ctx.measureText(text).width
    }
    return {
      text,
      fontFamily: style.fontFamily,
      width: rect.width,
      height: rect.height,
      inkWidth,
      hasTofu: /[\uFFFD□⬚]/.test(text),
      overflowX: el.scrollWidth > el.clientWidth + 1,
    }
  })

  expect(metrics.hasTofu, `${lang} heading contains tofu/replacement glyphs`).toBe(false)
  expect(metrics.text.length).toBeGreaterThan(0)
  expect(metrics.height).toBeGreaterThan(12)
  expect(metrics.inkWidth).toBeGreaterThan(8)
  expect(metrics.overflowX, `${lang} heading overflows its box`).toBe(false)

  const hint = SCRIPT_FONT_HINT[lang]
  if (hint) {
    expect(metrics.fontFamily, `${lang} font-family=${metrics.fontFamily}`).toMatch(hint)
  }
}

test.describe('marketing surfaces', () => {
  test('home shows brand hero and start path', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /find your next role/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /start free|get started/i }).first()).toBeVisible()
    await noHorizontalScroll(page)
  })

  test('homepage switches every locale without errors or overflow', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('pageerror', (error) => {
      consoleErrors.push(error.message)
    })
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })

    await page.goto('/')
    await page.evaluate(() => localStorage.removeItem('catalyst-lang'))
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.lang))
      .toBe('en')

    for (const code of LANGUAGES) {
      await openLanguageMenu(page)
      await page.getByRole('menuitem', { name: LANGUAGE_LABELS[code] }).click()
      await expect
        .poll(async () =>
          page.evaluate(() => ({
            lang: document.documentElement.lang,
            dir: document.documentElement.dir,
          }))
        )
        .toEqual({ lang: code, dir: languageDir(code) })
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await noHorizontalScroll(page)
    }

    await page.goto('/about')
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.lang))
      .toBe('sw')
    await page.goto('/')
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.lang))
      .toBe('sw')
    await page.reload()
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.lang))
      .toBe('sw')
    await noHorizontalScroll(page)

    const hydration = consoleErrors.filter((message) =>
      /hydrat|did not match|Minified React error/i.test(message)
    )
    expect(hydration, hydration.join('\n')).toEqual([])
  })

  for (const width of [390, 1440] as const) {
    test(`every locale on / at ${width}px has glyphs and no overflow`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.goto('/')
      await page.evaluate(() => localStorage.removeItem('catalyst-lang'))
      await page.reload()

      for (const code of LANGUAGES) {
        await page.evaluate((lang) => {
          localStorage.setItem('catalyst-lang', lang)
        }, code)
        await page.reload()
        await expect
          .poll(async () => page.evaluate(() => document.documentElement.lang))
          .toBe(code)
        await assertGlyphsRender(page, code)
        await noHorizontalScroll(page)

        const heroOverflow = await page.locator('.hm-hero h1, h1').first().evaluate((el) => {
          const rect = el.getBoundingClientRect()
          return rect.right > window.innerWidth + 1 || rect.left < -1
        })
        expect(heroOverflow, `${code} hero overflows viewport at ${width}`).toBe(false)
      }
    })
  }

  test('sticky header stays compact under 1024px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const header = page.locator('header.hm-nav').first()
    await expect(header).toBeVisible()
    const box = await header.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.height).toBeLessThanOrEqual(72)

    await page.setViewportSize({ width: 1023, height: 700 })
    const boxWide = await header.boundingBox()
    expect(boxWide).not.toBeNull()
    expect(boxWide!.height).toBeLessThanOrEqual(72)

    await expect(page.locator('.hm-nav__menu-btn')).toBeVisible()
    await expect(page.locator('.hm-nav__sheet[data-open="true"]')).toHaveCount(0)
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
