import { mkdirSync, writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const API = process.env.API_BASE ?? 'http://127.0.0.1:8081/api/v1'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')
const WIDTHS = [390, 768, 1280]

mkdirSync('screenshots', { recursive: true })

function hexToRgb(hex) {
  const value = hex.trim().replace('#', '')
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  }
}

function rgbString(hex) {
  const { r, g, b } = hexToRgb(hex)
  return `rgb(${r}, ${g}, ${b})`
}

function luminance(hex) {
  const channels = [hexToRgb(hex).r, hexToRgb(hex).g, hexToRgb(hex).b].map((value) => {
    const channel = value / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

function contrast(foreground, background) {
  const a = luminance(foreground)
  const b = luminance(background)
  return Number(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2))
}

function attachEvents(page, label, events) {
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      events.console.push({ label, type: message.type(), text: message.text() })
    }
  })
  page.on('pageerror', (error) => events.pageerror.push({ label, message: error.message }))
  page.on('requestfailed', (request) =>
    events.requestfailed.push({
      label,
      url: request.url(),
      failure: request.failure()?.errorText ?? null,
    }),
  )
  page.on('response', (response) => {
    if (response.status() >= 400) {
      events.http.push({ label, url: response.url(), status: response.status() })
    }
  })
}

function expectedHttp(entry) {
  const url = entry.url
  return (
    (entry.status === 404 && url.includes('/auctions/9999999')) ||
    (entry.status === 401 && url.includes('/auth/login')) ||
    (entry.status === 400 && url.includes('/auth/register'))
  )
}

function expectedConsoleError(entry) {
  const status = entry.text.match(/status of (\d{3})/)?.[1]
  if (status === '404') return entry.label.includes('not-found')
  if (status === '401') return entry.label === 'login-general-error'
  if (status === '400') return entry.label === 'register-field-errors'
  return false
}

const [active, loginResponse, sellerLoginResponse, adminLoginResponse] = await Promise.all([
  fetch(`${API}/auctions/active?page=0&size=1`).then((r) => r.json()),
  fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bidder@safqa.test', password: 'Test1234' }),
  }),
  fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'seller@safqa.test', password: 'Test1234' }),
  }),
  fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@safqa.test', password: 'Test1234' }),
  }),
])
if (!loginResponse.ok) throw new Error(`Auth fixture login failed: ${loginResponse.status}`)
if (!sellerLoginResponse.ok) throw new Error(`Seller fixture login failed: ${sellerLoginResponse.status}`)
if (!adminLoginResponse.ok) throw new Error(`Admin fixture login failed: ${adminLoginResponse.status}`)
const auth = await loginResponse.json()
const sellerAuth = await sellerLoginResponse.json()
const adminAuth = await adminLoginResponse.json()
const auctionId = active.content?.[0]?.id ?? 1

const routes = [
  { name: 'home', path: '/', auth: false, waitText: 'المزادات الجارية' },
  { name: 'auction', path: `/auctions/${auctionId}`, auth: false, waitText: 'السعر الحالي' },
  { name: 'login', path: '/login', auth: false, waitText: 'تسجيل الدخول' },
  { name: 'register', path: '/register', auth: false, waitText: 'إنشاء حساب جديد' },
  { name: 'account', path: '/account', auth: true, waitText: 'حسابي' },
  { name: 'wallet', path: '/wallet', auth: true, waitText: 'المحفظة' },
  { name: 'my-auctions', path: '/my-auctions', auth: true, seller: true, waitText: 'مزاداتي' },
  { name: 'new-auction', path: '/auctions/new', auth: true, seller: true, waitText: 'إنشاء مزاد جديد' },
  { name: 'admin-settle', path: '/admin/settle', auth: true, admin: true, waitText: 'لوحة التسوية' },
  { name: 'not-found', path: '/auctions/9999999', auth: false, waitText: '٤٠٤' },
  { name: 'not-found-page', path: '/does-not-exist', auth: false, waitText: '٤٠٤' },
]

const tokens = {
  bg: '#0b0d12',
  surface: '#12151c',
  text: '#e8eaf0',
  textMuted: '#8a91a5',
  textFaint: '#6b7390',
  accent: '#7d9bf0',
  textOnAccent: '#0b0d12',
  urgent: '#e8a0a0',
  danger: '#f08a8a',
  success: '#35d07f',
}

const report = {
  generatedAt: new Date().toISOString(),
  base: BASE,
  api: API,
  auctionId,
  checks: [],
  measurements: [],
  contrast: {},
  events: { console: [], pageerror: [], requestfailed: [], http: [] },
  screenshots: [],
}

function check(name, ok, evidence) {
  report.checks.push({ name, ok, evidence })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
}

for (const [name, [foreground, background]] of Object.entries({
  'text/bg': [tokens.text, tokens.bg],
  'text-muted/surface': [tokens.textMuted, tokens.surface],
  'accent/surface': [tokens.accent, tokens.surface],
  'text-on-accent/accent': [tokens.textOnAccent, tokens.accent],
  'urgent/surface': [tokens.urgent, tokens.surface],
  'danger/surface': [tokens.danger, tokens.surface],
  'success/surface': [tokens.success, tokens.surface],
})) {
  const ratio = contrast(foreground, background)
  report.contrast[name] = { foreground, background, ratio, aaNormal: ratio >= 4.5, aaLarge: ratio >= 3 }
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

async function openPage(route, width, label) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  await page.setViewport({ width, height: 900, deviceScaleFactor: 1 })
  attachEvents(page, label, report.events)
  if (route.auth) {
    const session = route.admin ? adminAuth : route.seller ? sellerAuth : auth
    await page.evaluateOnNewDocument(
      (token, user) => {
        localStorage.setItem('safqa.token', token)
        localStorage.setItem('safqa.user', JSON.stringify(user))
      },
      session.token,
      { userId: session.userId, email: session.email, fullName: session.fullName, role: session.role },
    )
  }
  const response = await page.goto(`${BASE}${route.path}`, {
    waitUntil: 'domcontentloaded',
    timeout: 30_000,
  })
  await page.waitForFunction(
    (needle) => (document.body?.innerText ?? '').includes(needle),
    { timeout: 15_000 },
    route.waitText,
  )
  await new Promise((resolve) => setTimeout(resolve, 500))
  return { context, page, status: response?.status() ?? null }
}

try {
  for (const width of WIDTHS) {
    for (const route of routes) {
      const label = `${width}-${route.name}`
      const { context, page, status } = await openPage(route, width, label)
      const measured = await page.evaluate(() => {
        const rootStyle = getComputedStyle(document.documentElement)
        const bodyStyle = getComputedStyle(document.body)
        const main = document.querySelector('main')
        const mainStyle = main ? getComputedStyle(main) : null
        const card = document.querySelector('main .bg-surface')
        const cardRect = card?.getBoundingClientRect()
        const form = document.querySelector('main form')
        const gridColumns = form
          ? getComputedStyle(form).gridTemplateColumns.split(' ').filter(Boolean).length
          : 0
        const avatar = document.querySelector('main span.h-14.w-14')
        const avatarRect = avatar?.getBoundingClientRect()
        const number = document.querySelector('main p[aria-hidden="true"]')
        const numberStyle = number ? getComputedStyle(number) : null

        return {
          path: location.pathname,
          dir: document.documentElement.dir,
          bodyDir: document.body.dir,
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          overflow:
            document.documentElement.scrollWidth > window.innerWidth + 1 ||
            document.body.scrollWidth > window.innerWidth + 1,
          heading: document.querySelector('main h1, main h2')?.textContent?.trim() ?? null,
          card: cardRect
            ? {
                width: Math.round(cardRect.width),
                left: Math.round(cardRect.left),
                right: Math.round(window.innerWidth - cardRect.right),
                background: getComputedStyle(card).backgroundColor,
              }
            : null,
          formColumns: gridColumns,
          avatar: avatarRect
            ? {
                width: Math.round(avatarRect.width),
                height: Math.round(avatarRect.height),
                background: getComputedStyle(avatar).backgroundColor,
                color: getComputedStyle(avatar).color,
              }
            : null,
          number: number
            ? {
                text: number.textContent?.trim() ?? '',
                fontSize: numberStyle?.fontSize ?? '',
                fontWeight: numberStyle?.fontWeight ?? '',
                color: numberStyle?.color ?? '',
              }
            : null,
          toggles: [...document.querySelectorAll('main button[aria-label*="كلمة المرور"]')].map(
            (button) => button.getAttribute('aria-label'),
          ),
          autocompletes: [...document.querySelectorAll('main input')].map(
            (input) => input.getAttribute('autocomplete'),
          ),
          images: [...document.querySelectorAll('main img')].map((image) => ({
            src: image.getAttribute('src'),
            width: image.naturalWidth,
          })),
          colors: {
            bodyBackground: bodyStyle.backgroundColor,
            bodyColor: bodyStyle.color,
            mainBackground: mainStyle?.backgroundColor ?? null,
            mainColor: mainStyle?.color ?? null,
            tokens: {
              bg: rootStyle.getPropertyValue('--color-bg').trim(),
              surface: rootStyle.getPropertyValue('--color-surface').trim(),
              text: rootStyle.getPropertyValue('--color-text').trim(),
              textFaint: rootStyle.getPropertyValue('--color-text-faint').trim(),
              accent: rootStyle.getPropertyValue('--color-accent').trim(),
              danger: rootStyle.getPropertyValue('--color-danger').trim(),
            },
          },
        }
      })
      const screenshot = `screenshots/step3-visual-${label}.png`
      await page.screenshot({ path: screenshot, fullPage: true })
      report.screenshots.push(screenshot)
      report.measurements.push({ label, status, ...measured })

      const colors = measured.colors
      check(`${label} route renders`, status === 200 && measured.dir === 'rtl', {
        status,
        dir: measured.dir,
        bodyDir: measured.bodyDir,
      })
      check(`${label} has no horizontal overflow`, !measured.overflow, {
        innerWidth: measured.innerWidth,
        scrollWidth: measured.scrollWidth,
        bodyScrollWidth: measured.bodyScrollWidth,
      })
      check(
        `${label} body/main colors match dark tokens`,
        colors.bodyBackground === rgbString(colors.tokens.bg) &&
          colors.bodyColor === rgbString(colors.tokens.text) &&
          colors.mainColor === rgbString(colors.tokens.text),
        colors,
      )

      if (['my-auctions', 'new-auction', 'admin-settle'].includes(route.name)) {
        check(
          `${label} renders a real local image`,
          measured.images.some(
            (image) =>
              image.width > 0 &&
              (image.src?.includes('/demo/') || image.src?.includes('/uploads/')),
          ),
          measured.images,
        )
      }

      if (route.name === 'login') {
        check(
          `${label} login card stays within 440px and is centered`,
          measured.card !== null &&
            measured.card.width <= 440 &&
            Math.abs(measured.card.left - measured.card.right) <= 2,
          measured.card,
        )
        check(
          `${label} login heading, password toggle, and autocomplete are present`,
          measured.heading === 'تسجيل الدخول' &&
            measured.toggles.length === 1 &&
            measured.autocompletes.includes('username') &&
            measured.autocompletes.includes('current-password'),
          { heading: measured.heading, toggles: measured.toggles, autocompletes: measured.autocompletes },
        )
      }

      if (route.name === 'register') {
        check(
          `${label} register card stays within 600px and is centered`,
          measured.card !== null &&
            measured.card.width <= 600 &&
            Math.abs(measured.card.left - measured.card.right) <= 2,
          measured.card,
        )
        check(
          `${label} register grid uses the expected column count`,
          measured.formColumns === (width >= 640 ? 2 : 1),
          { width, formColumns: measured.formColumns },
        )
        check(
          `${label} register password toggle and autocomplete are present`,
          measured.toggles.length === 1 &&
            ['name', 'tel', 'email', 'street-address', 'new-password'].every((value) =>
              measured.autocompletes.includes(value),
            ),
          { toggles: measured.toggles, autocompletes: measured.autocompletes },
        )
      }

      if (route.name === 'account') {
        check(`${label} account heading is حسابي`, measured.heading === 'حسابي', {
          heading: measured.heading,
        })
        check(
          `${label} account avatar is a 56px token-based circle`,
          measured.avatar?.width === 56 &&
            measured.avatar.height === 56 &&
            measured.avatar.background === 'rgba(125, 155, 240, 0.12)' &&
            measured.avatar.color === rgbString(colors.tokens.accent),
          measured.avatar,
        )
      }

      if (route.name === 'not-found' || route.name === 'not-found-page') {
        const expectedHeading =
          route.name === 'not-found' ? 'المزاد غير موجود' : 'الصفحة غير موجودة'
        check(
          `${label} 404 numeral is 96px/800 in text-faint`,
          measured.number?.text === '٤٠٤' &&
            measured.number.fontSize === '96px' &&
            measured.number.fontWeight === '800' &&
            measured.number.color === rgbString(colors.tokens.textFaint),
          measured.number,
        )
        check(
          `${label} 404 has a heading and home button`,
          measured.heading === expectedHeading &&
            (await page.evaluate(() =>
              [...document.querySelectorAll('main a')].some((a) =>
                (a.textContent ?? '').includes('العودة إلى الرئيسية'),
              ),
            )),
          { heading: measured.heading, expectedHeading },
        )
      }

      await context.close()
    }
  }

  // General server error presentation on login.
  {
    const label = 'login-general-error'
    const route = { name: 'login', path: '/login', auth: false, waitText: 'تسجيل الدخول' }
    const { context, page } = await openPage(route, 1280, label)
    await page.type('input[autocomplete="username"]', 'nobody@safqa.test')
    await page.type('input[autocomplete="current-password"]', 'WrongPass123')
    await page.click('button[type="submit"]')
    await page.waitForFunction(
      () => Boolean(document.querySelector('main .bg-danger-soft')?.textContent?.trim()),
      { timeout: 15_000 },
    )
    const box = await page.$eval('main .bg-danger-soft', (element) => ({
      text: element.textContent?.trim() ?? '',
      background: getComputedStyle(element).backgroundColor,
      border: getComputedStyle(element).borderTopColor,
      color: getComputedStyle(element).color,
    }))
    await page.screenshot({ path: 'screenshots/step3-visual-login-error.png', fullPage: true })
    report.screenshots.push('screenshots/step3-visual-login-error.png')
    check(
      'Login general error renders in a danger-colored box',
      box.text.length > 0 &&
        box.background === 'rgba(240, 138, 138, 0.12)' &&
        box.color === rgbString(tokens.danger),
      box,
    )
    await context.close()
  }

  // Field-level validation presentation on register.
  {
    const label = 'register-field-errors'
    const route = { name: 'register', path: '/register', auth: false, waitText: 'إنشاء حساب جديد' }
    const { context, page } = await openPage(route, 1280, label)
    await page.type('input[autocomplete="name"]', 'x')
    await page.type('input[autocomplete="tel"]', '123')
    await page.type('input[autocomplete="email"]', 'not-an-email')
    await page.type('input[autocomplete="new-password"]', 'abc')
    await page.evaluate(() => {
      const form = document.querySelector('main form')
      if (form) form.noValidate = true
    })
    await page.click('button[type="submit"]')
    await page.waitForFunction(
      () => document.querySelectorAll('main p[role="alert"]').length >= 4,
      { timeout: 15_000 },
    )
    const fieldErrors = await page.$$eval('main p[role="alert"]', (nodes) =>
      nodes.map((node) => node.textContent?.trim() ?? ''),
    )
    const boxText = await page.$eval('main .bg-danger-soft', (element) =>
      element.textContent?.trim() ?? '',
    )
    await page.screenshot({ path: 'screenshots/step3-visual-register-errors.png', fullPage: true })
    report.screenshots.push('screenshots/step3-visual-register-errors.png')
    const expectedMessages = [
      'الاسم يجب أن يكون بين 3 و 50 حرفاً',
      'صيغة البريد الإلكتروني غير صحيحة',
      'رقم الهاتف غير صحيح',
      'كلمة المرور يجب ألا تقل عن 6 أحرف',
    ]
    check(
      'Register shows each server validation error under its field',
      expectedMessages.every((message) => fieldErrors.includes(message)),
      fieldErrors,
    )
    check(
      'Register shows the Arabic validation helper in the danger box',
      boxText === 'يرجى تصحيح الحقول المشار إليها.',
      { boxText },
    )
    await context.close()
  }
} finally {
  await browser.close()
}

const unexpectedHttp = report.events.http.filter((entry) => !expectedHttp(entry))
const allConsoleErrors = report.events.console.filter((entry) => entry.type === 'error')
const expectedConsoleErrors = allConsoleErrors.filter(expectedConsoleError)
const consoleErrors = allConsoleErrors.filter((entry) => !expectedConsoleError(entry))
const consoleWarnings = report.events.console.filter((entry) => entry.type === 'warning')

check('No unexpected console errors', consoleErrors.length === 0, consoleErrors)
check('No failed requests', report.events.requestfailed.length === 0, report.events.requestfailed)
check('No unexpected HTTP errors beyond known 404/400 fixtures', unexpectedHttp.length === 0, {
  unexpectedHttp,
  expectedHttp: report.events.http.filter(expectedHttp),
})

writeFileSync('screenshots/step3-visual-report.json', `${JSON.stringify(report, null, 2)}\n`)
const passed = report.checks.filter((item) => item.ok).length
console.log(`\n${report.checks.length} checks, ${passed} passed.`)
console.log(JSON.stringify(report.contrast, null, 2))
console.log(
  JSON.stringify(
    {
      consoleErrors,
      expectedConsoleErrors,
      consoleWarnings,
      failedRequests: report.events.requestfailed,
      unexpectedHttp,
    },
    null,
    2,
  ),
)
if (passed !== report.checks.length) process.exitCode = 1
