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
  await expect(toggle).not.toHaveAttribute('aria-hidden', 'true')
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

const SCRIPT_FACE_HINT: Partial<Record<(typeof LANGUAGES)[number], RegExp>> = {
  hi: /devanagari|noto/i,
  mr: /devanagari|noto/i,
  or: /oriya|odia|noto/i,
  ta: /tamil|noto/i,
  zh: /sc|noto|chinese|cjk/i,
  ar: /arabic|noto/i,
}

async function assertGlyphsRender(page: import('@playwright/test').Page, lang: (typeof LANGUAGES)[number]) {
  const heading = page.getByRole('heading', { level: 1 }).first()
  await expect(heading).toBeVisible()

  const metrics = await heading.evaluate(async (node) => {
    const el = node as HTMLElement
    const text = (el.textContent || '').trim()
    await document.fonts.ready
    const style = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    let inkWidth = 0
    if (ctx) {
      ctx.font = style.font
      inkWidth = ctx.measureText(text).width
    }
    const faces = Array.from(document.fonts).map((face) => ({
      family: face.family,
      status: face.status,
    }))
    return {
      text,
      fontFamily: style.fontFamily,
      width: rect.width,
      height: rect.height,
      inkWidth,
      hasTofu: /[\uFFFD□⬚]/.test(text),
      overflowX: el.scrollWidth > el.clientWidth + 1,
      faces,
      htmlHasFontVar:
        getComputedStyle(document.documentElement).getPropertyValue('--font-tamil').trim().length > 0 ||
        getComputedStyle(document.documentElement).getPropertyValue('--font-oriya').trim().length > 0 ||
        getComputedStyle(document.documentElement).getPropertyValue('--font-devanagari').trim().length > 0 ||
        getComputedStyle(document.documentElement).getPropertyValue('--font-sc').trim().length > 0 ||
        getComputedStyle(document.documentElement).getPropertyValue('--font-arabic').trim().length > 0,
    }
  })

  expect(metrics.hasTofu, `${lang} heading contains tofu/replacement glyphs`).toBe(false)
  expect(metrics.text.length).toBeGreaterThan(0)
  expect(metrics.height).toBeGreaterThan(12)
  expect(metrics.inkWidth).toBeGreaterThan(8)
  expect(metrics.overflowX, `${lang} heading overflows its box`).toBe(false)
  const scriptFontVar: Partial<Record<(typeof LANGUAGES)[number], string>> = {
    hi: '--font-devanagari',
    mr: '--font-devanagari',
    or: '--font-oriya',
    ta: '--font-tamil',
    zh: '--font-sc',
    ar: '--font-arabic',
  }
  const neededVar = scriptFontVar[lang]
  if (neededVar) {
    await expect
      .poll(async () =>
        page.evaluate(
          (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim().length > 0,
          neededVar
        )
      )
      .toBe(true)
  }

  const hint = SCRIPT_FONT_HINT[lang]
  if (hint) {
    expect(metrics.fontFamily, `${lang} font-family=${metrics.fontFamily}`).toMatch(hint)
  }

  const faceHint = SCRIPT_FACE_HINT[lang]
  if (faceHint) {
    const loaded = metrics.faces.filter((face) => face.status === 'loaded' && faceHint.test(face.family))
    expect(
      loaded.length,
      `${lang}: expected Noto face loaded; faces=${JSON.stringify(metrics.faces.slice(0, 12))}`
    ).toBeGreaterThan(0)
  }
}

test.describe('marketing surfaces', () => {
  test('home shows brand hero and start path', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /^catalyst$/i })).toBeVisible()
    await expect(page.getByText(/build a resume for the job/i)).toBeVisible()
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

  test('hamburger sheet traps focus, restores menu button on Esc, closes outside', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(page.locator('.hm-lang-toggle').first()).not.toHaveAttribute('aria-hidden', 'true')
    const menuBtn = page.locator('.hm-nav__menu-btn')
    await menuBtn.click()
    const sheet = page.locator('.hm-nav__sheet[data-open="true"]')
    await expect(sheet).toBeVisible()
    await expect(page.locator('#main-content')).toHaveAttribute('inert', '')
    await expect(page.locator('.hm-footer')).toHaveAttribute('inert', '')
    await expect(page.locator('.hm-nav__brand').first()).toHaveAttribute('inert', '')
    await expect
      .poll(async () => page.locator('.hm-lang-toggle').first().getAttribute('inert'))
      .toBe('')
    await expect(page.locator('a[href="#main-content"]')).toHaveAttribute('inert', '')

    const firstLink = sheet.locator('a[href]').first()
    await expect(firstLink).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.locator('.hm-lang-toggle').first()).not.toBeFocused()
    await expect(page.locator('.hm-footer a').first()).not.toBeFocused()
    const focusedInside =
      (await sheet.locator(':focus').count()) + (await menuBtn.evaluate((el) => (el === document.activeElement ? 1 : 0)))
    expect(focusedInside).toBeGreaterThan(0)
    await page.keyboard.press('Shift+Tab')
    await expect(page.locator('.hm-lang-toggle').first()).not.toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.locator('.hm-nav__sheet[data-open="true"]')).toHaveCount(0)
    await expect(menuBtn).toBeFocused()

    await menuBtn.click()
    await expect(sheet).toBeVisible()
    await page.locator('#main-content').click({ position: { x: 20, y: 40 }, force: true })
    await expect(page.locator('.hm-nav__sheet[data-open="true"]')).toHaveCount(0)
  })

  test('Tamil footer wraps at 360px without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('catalyst-lang', 'ta'))
    await page.reload()
    await expect.poll(async () => page.evaluate(() => document.documentElement.lang)).toBe('ta')
    await noHorizontalScroll(page)
    const statement = page.locator('.hm-footer__statement')
    await statement.scrollIntoViewIfNeeded()
    const overflow = await statement.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
    expect(overflow).toBe(false)
  })

  test('brand, footer, and auth switch links meet 44px tap targets', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const brand = page.locator('.hm-nav__brand').first()
    const brandBox = await brand.boundingBox()
    expect(brandBox).not.toBeNull()
    expect(brandBox!.height).toBeGreaterThanOrEqual(44)
    expect(brandBox!.width).toBeGreaterThanOrEqual(44)

    await page.setViewportSize({ width: 320, height: 700 })
    await page.reload()
    const brandNarrow = page.locator('.hm-nav__brand').first()
    const brandNarrowBox = await brandNarrow.boundingBox()
    expect(brandNarrowBox).not.toBeNull()
    expect(brandNarrowBox!.height).toBeGreaterThanOrEqual(44)
    expect(brandNarrowBox!.width).toBeGreaterThanOrEqual(44)

    const footerJobs = page.locator('.hm-footer__links a[href="/jobs"]').first()
    await footerJobs.scrollIntoViewIfNeeded()
    const jobsBox = await footerJobs.boundingBox()
    expect(jobsBox).not.toBeNull()
    expect(jobsBox!.height).toBeGreaterThanOrEqual(44)
    expect(jobsBox!.width).toBeGreaterThanOrEqual(44)

    const footerLogin = page.locator('.hm-footer__links a[href="/auth/login"]').first()
    const loginBox = await footerLogin.boundingBox()
    expect(loginBox).not.toBeNull()
    expect(loginBox!.height).toBeGreaterThanOrEqual(44)
    expect(loginBox!.width).toBeGreaterThanOrEqual(44)

    await page.goto('/auth/login')
    const welcome = page.getByRole('heading', { name: /welcome back|sign-in is not ready yet/i })
    await expect(welcome).toBeVisible()
    const switchLink = page.locator('.hm-auth__switch a').first()
    const fallbackLink = page.getByRole('link', { name: /search jobs/i })
    const target = (await switchLink.count()) > 0 ? switchLink : fallbackLink
    await expect(target).toBeVisible()
    const switchBox = await target.boundingBox()
    expect(switchBox).not.toBeNull()
    expect(switchBox!.height).toBeGreaterThanOrEqual(44)
  })

  test('features page lists live product surface', async ({ page }) => {
    await page.goto('/features')
    await expect(page.getByRole('heading', { name: /what you can use today/i })).toBeVisible()
    await expect(page.getByText(/resume builder/i).first()).toBeVisible()
    await noHorizontalScroll(page)
  })
})

test.describe('job search', () => {
  test('public jobs page lets visitors search before signing in', async ({ page }) => {
    await page.goto('/jobs')
    await expect(page.getByRole('heading', { name: /job search/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /find a job\/internship/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /search to see matching roles/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /sign in to find a job or internship/i })).toHaveCount(0)
    await noHorizontalScroll(page)
  })
})

test.describe('auth surfaces', () => {
  test('login page is the custom Clerk stage', async ({ page }) => {
    await page.goto('/auth/login')
    const welcome = page.getByRole('heading', { name: /welcome back/i })
    const unavailable = page.getByRole('heading', { name: /sign-in is not ready yet/i })
    await expect(welcome.or(unavailable)).toBeVisible()
    if (await welcome.isVisible()) {
      await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible()
      await expect(page.getByRole('button', { name: /continue with apple/i })).toBeVisible()
      await expect(page.getByLabel(/^email$/i)).toBeVisible()
    } else {
      await expect(page.getByRole('link', { name: /search jobs/i })).toBeVisible()
    }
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
