import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const API = process.env.API_BASE ?? 'http://127.0.0.1:8081/api/v1'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')
const nf = new Intl.NumberFormat('ar-EG')

mkdirSync('screenshots', { recursive: true })

const active = await fetch(`${API}/auctions/active?page=0&size=12`).then((r) => r.json())
if (!active.content?.length) throw new Error('No active auctions returned by the API')

const withBids =
  active.content.find((auction) => auction.productTitle.includes('iPhone')) ?? active.content[0]
const bidPage = await fetch(`${API}/bids/auction/${withBids.id}?page=0&size=1`).then((r) => r.json())
const detailPath = `/auctions/${withBids.id}`
const missingPath = '/auctions/9999999'

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

async function check(path, expectedTexts, { allow404 = false, screenshot = '' } = {}) {
  const page = await browser.newPage()
  const events = { console: [], pageerror: [], requestfailed: [], httpError: [] }

  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      events.console.push({ type: message.type(), text: message.text() })
    }
  })
  page.on('pageerror', (error) => events.pageerror.push(error.message))
  page.on('requestfailed', (request) => {
    events.requestfailed.push({ url: request.url(), failure: request.failure()?.errorText })
  })
  page.on('response', (response) => {
    if (response.status() >= 400) {
      events.httpError.push({ url: response.url(), status: response.status() })
    }
  })

  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(
    (texts) => texts.every((text) => (document.body.innerText || '').includes(text)),
    { timeout: 20_000 },
    expectedTexts,
  )

  const dom = await page.evaluate(() => ({
    path: location.pathname,
    direction: document.documentElement.dir,
    bodyDirection: getComputedStyle(document.body).direction,
    rootChildren: document.getElementById('root')?.childElementCount ?? 0,
    text: (document.body.innerText || '').trim().slice(0, 700),
  }))

  if (screenshot) await page.screenshot({ path: `screenshots/${screenshot}.png`, fullPage: true })

  const unexpectedHttpErrors = allow404
    ? events.httpError.filter((event) => event.status !== 404)
    : events.httpError

  const ok =
    dom.rootChildren > 0 &&
    dom.direction === 'rtl' &&
    dom.bodyDirection === 'rtl' &&
    events.pageerror.length === 0 &&
    events.requestfailed.length === 0 &&
    unexpectedHttpErrors.length === 0

  const result = { path, ok, dom, events }
  await page.close()
  return result
}

const results = []
results.push(
  await check(
    '/',
    ['المزادات الجارية', `${nf.format(active.totalElements)} مزاد متاح`, withBids.productTitle],
    { screenshot: 'auctions-home' },
  ),
)
results.push(
  await check(
    detailPath,
    [
      withBids.productTitle,
      'سجل المزايدات',
      'سجّل الدخول للمزايدة',
      `${nf.format(bidPage.totalElements)} مزايدة`,
    ],
    { screenshot: 'auction-detail' },
  ),
)
results.push(await check(missingPath, ['المزاد غير موجود'], { allow404: true, screenshot: 'auction-404' }))

console.log(JSON.stringify({ detailPath, results }, null, 2))
await browser.close()

if (results.some((result) => !result.ok)) process.exitCode = 1
