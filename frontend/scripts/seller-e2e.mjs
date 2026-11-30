import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const API = process.env.API_BASE ?? 'http://127.0.0.1:8081/api/v1'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')
const PASSWORD = 'Test1234'
const IMAGE_PATH = path.resolve('public/demo/camera.webp')

mkdirSync('screenshots', { recursive: true })

const results = []
const report = {
  generatedAt: new Date().toISOString(),
  base: BASE,
  api: API,
  productTitle: '',
  auctionId: null,
  events: [],
}

function record(name, ok, evidence) {
  results.push({ name, ok, evidence })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
}

async function api(requestPath, options = {}) {
  const response = await fetch(`${API}${requestPath}`, options)
  const text = await response.text()
  return { status: response.status, data: text ? JSON.parse(text) : null }
}

async function login(email) {
  const result = await api('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  if (result.status !== 200) throw new Error(`Login ${email} failed: ${result.status}`)
  return result.data
}

function attachEvents(page, label) {
  const events = { label, console: [], pageerror: [], requestfailed: [], httpError: [] }
  report.events.push(events)

  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      events.console.push({ type: message.type(), text: message.text() })
    }
  })
  page.on('pageerror', (error) => events.pageerror.push(error.message))
  page.on('requestfailed', (request) =>
    events.requestfailed.push({ url: request.url(), failure: request.failure()?.errorText }),
  )
  page.on('response', (response) => {
    if (response.status() >= 400) {
      events.httpError.push({ url: response.url(), status: response.status() })
    }
  })
  return events
}

async function openSession(browser, session, label, route) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  attachEvents(page, label)
  await page.evaluateOnNewDocument(
    (token, user) => {
      localStorage.setItem('safqa.token', token)
      localStorage.setItem('safqa.user', JSON.stringify(user))
    },
    session.token,
    {
      userId: session.userId,
      email: session.email,
      fullName: session.fullName,
      role: session.role,
    },
  )
  await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' })
  return { context, page }
}

function localInput(offsetMinutes) {
  const date = new Date(Date.now() + offsetMinutes * 60_000)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

async function setInputValue(page, selector, value) {
  await page.$eval(
    selector,
    (element, next) => {
      element.value = next
      element.dispatchEvent(new Event('input', { bubbles: true }))
      element.dispatchEvent(new Event('change', { bubbles: true }))
    },
    value,
  )
}

let browser
try {
  const [seller, admin] = await Promise.all([
    login('seller@safqa.test'),
    login('admin@safqa.test'),
  ])
  record('Seller and admin fixtures authenticate', seller.role === 'USER' || seller.role === 'SELLER', {
    sellerRole: seller.role,
    adminRole: admin.role,
  })
  if (admin.role !== 'ADMIN') throw new Error('admin@safqa.test is not ADMIN')

  browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })

  const productTitle = `Safqa UI Seller ${Date.now()}`
  report.productTitle = productTitle
  const { context: sellerContext, page } = await openSession(
    browser,
    seller,
    'seller-new-auction',
    '/auctions/new',
  )

  await page.waitForSelector('[data-testid="new-auction-form"]', { timeout: 20_000 })
  await page.click('[data-testid="open-product-dialog"]')
  await page.waitForSelector('[data-testid="product-dialog"]', { timeout: 10_000 })
  await page.type('[data-testid="product-title"]', productTitle)
  await page.select('[data-testid="product-category"]', 'Photography')
  await page.type('[data-testid="product-description"]', 'UI-created product with an uploaded photo.')
  const fileInput = await page.$('[data-testid="product-image"]')
  await fileInput.uploadFile(IMAGE_PATH)
  await page.click('[data-testid="submit-product"]')
  await page.waitForFunction(() => !document.querySelector('[data-testid="product-dialog"]'), {
    timeout: 30_000,
  })
  await page.waitForFunction(
    (title) => {
      const select = document.querySelector('[data-testid="product-select"]')
      const selected = [...(select?.options ?? [])].find((option) => option.value === select.value)
      return Boolean(selected?.textContent?.includes(title))
    },
    { timeout: 20_000 },
    productTitle,
  )
  record('Seller creates a product with a real uploaded image', true, { productTitle })

  await setInputValue(page, '[data-testid="starting-price"]', '1250')
  await setInputValue(page, '[data-testid="min-increment"]', '75')
  await setInputValue(page, '[data-testid="start-time"]', localInput(5))
  await setInputValue(page, '[data-testid="end-time"]', localInput(35))
  await page.click('[data-testid="submit-auction"]')
  await page.waitForFunction(() => /^\/auctions\/\d+$/.test(location.pathname), { timeout: 30_000 })
  const auctionId = Number(new URL(page.url()).pathname.split('/').pop())
  report.auctionId = auctionId

  await page.waitForFunction(
    (title) => (document.body.innerText || '').includes(title),
    { timeout: 20_000 },
    productTitle,
  )
  await page.waitForFunction(
    () => [...document.querySelectorAll('main img')].some((image) => image.naturalWidth > 0),
    { timeout: 20_000 },
  )
  const detailImage = await page.evaluate(() =>
    [...document.querySelectorAll('main img')].map((image) => ({
      src: image.getAttribute('src'),
      width: image.naturalWidth,
    })),
  )
  record('Created auction detail renders the uploaded image', detailImage.some((image) => image.width > 0), {
    auctionId,
    detailImage,
  })
  await page.screenshot({ path: 'screenshots/seller-created-auction.png', fullPage: true })

  await page.goto(`${BASE}/my-auctions`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(
    (title) =>
      [...document.querySelectorAll('[data-testid="my-auction-row"]')].some((row) =>
        (row.textContent ?? '').includes(title),
      ),
    { timeout: 20_000 },
    productTitle,
  )
  await page.waitForFunction(
    (title) =>
      [...document.querySelectorAll('[data-testid="my-auction-row"]')].some(
        (row) =>
          (row.textContent ?? '').includes(title) &&
          (row.querySelector('img')?.naturalWidth ?? 0) > 0,
      ),
    { timeout: 20_000 },
    productTitle,
  )
  const myRow = await page.evaluate((title) => {
    const row = [...document.querySelectorAll('[data-testid="my-auction-row"]')].find((item) =>
      (item.textContent ?? '').includes(title),
    )
    if (!row) return null
    const image = row.querySelector('img')
    return {
      text: row.textContent?.trim() ?? '',
      imageSrc: image?.getAttribute('src') ?? null,
      imageWidth: image?.naturalWidth ?? 0,
      cancelDisabled: row.querySelector('[data-testid="cancel-auction"]')?.disabled ?? null,
    }
  }, productTitle)
  record('My auctions lists the new auction with a loaded image', Boolean(myRow?.imageWidth), myRow)
  await page.screenshot({ path: 'screenshots/seller-my-auctions.png', fullPage: true })

  const clickedCancel = await page.evaluate((title) => {
    const row = [...document.querySelectorAll('[data-testid="my-auction-row"]')].find((item) =>
      (item.textContent ?? '').includes(title),
    )
    const button = row?.querySelector('[data-testid="cancel-auction"]')
    if (!button || button.disabled) return false
    button.click()
    return true
  }, productTitle)
  if (!clickedCancel) throw new Error('Cancel button was not available for the new auction')
  await page.waitForFunction(
    (title) =>
      [...document.querySelectorAll('[data-testid="my-auction-row"]')].some(
        (row) =>
          (row.textContent ?? '').includes(title) && (row.textContent ?? '').includes('ملغي'),
      ),
    { timeout: 20_000 },
    productTitle,
  )
  record('Seller can cancel an auction with no bids', true, { auctionId, productTitle })
  await sellerContext.close()

  const { context: adminContext, page: adminPage } = await openSession(
    browser,
    admin,
    'admin-settle',
    '/admin/settle',
  )
  await adminPage.waitForSelector('[data-testid="admin-status-filter"]', { timeout: 20_000 })
  await adminPage.select('[data-testid="admin-status-filter"]', 'CANCELLED')
  await adminPage.waitForFunction(
    (title) =>
      [...document.querySelectorAll('[data-testid="admin-auction-row"]')].some((row) =>
        (row.textContent ?? '').includes(title),
      ),
    { timeout: 20_000 },
    productTitle,
  )
  await adminPage.waitForFunction(
    (title) =>
      [...document.querySelectorAll('[data-testid="admin-auction-row"]')].some(
        (row) =>
          (row.textContent ?? '').includes(title) &&
          (row.querySelector('img')?.naturalWidth ?? 0) > 0,
      ),
    { timeout: 20_000 },
    productTitle,
  )
  const adminRow = await adminPage.evaluate((title) => {
    const row = [...document.querySelectorAll('[data-testid="admin-auction-row"]')].find((item) =>
      (item.textContent ?? '').includes(title),
    )
    const image = row?.querySelector('img')
    return {
      text: row?.textContent?.trim() ?? '',
      imageSrc: image?.getAttribute('src') ?? null,
      imageWidth: image?.naturalWidth ?? 0,
      settleDisabled: row?.querySelector('[data-testid="settle-auction"]')?.disabled ?? null,
    }
  }, productTitle)
  record(
    'Admin settlement screen shows the auction and disables settle when cancelled',
    Boolean(adminRow.imageWidth) && adminRow.settleDisabled === true,
    adminRow,
  )
  await adminPage.screenshot({ path: 'screenshots/admin-settlement-screen.png', fullPage: true })
  await adminContext.close()

  const unexpected = report.events.flatMap((events) => [
    ...events.console
      .filter(
        (event) =>
          event.type === 'error' && !event.text.startsWith('Failed to load resource'),
      )
      .map((event) => ({ label: events.label, event })),
    ...events.pageerror.map((message) => ({ label: events.label, message })),
    ...events.requestfailed,
    ...events.httpError.filter(
      (error) => !(error.status === 404 && error.url.includes('/wallet/auctions/')),
    ),
  ])
  record('No unexpected browser errors or failed requests', unexpected.length === 0, unexpected)
} catch (error) {
  const failure = {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : null,
  }
  console.error(JSON.stringify(failure, null, 2))
  record('Seller E2E script completed without throwing', false, failure)
} finally {
  await browser?.close()
  writeFileSync('screenshots/seller-e2e-report.json', JSON.stringify({ ...report, results }, null, 2))
}

if (results.some((result) => !result.ok)) process.exitCode = 1
