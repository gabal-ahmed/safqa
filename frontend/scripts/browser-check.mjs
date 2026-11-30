import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')
const PATHS = ['/', '/login', '/register']

mkdirSync('screenshots', { recursive: true })

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

for (const path of PATHS) {
  const page = await browser.newPage()
  const events = { console: [], pageerror: [], requestfailed: [], httpError: [] }

  page.on('console', (message) => {
    events.console.push({ type: message.type(), text: message.text() })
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
  await new Promise((resolve) => setTimeout(resolve, 1800))

  const dom = await page.evaluate(() => ({
    rootChildren: document.getElementById('root')?.childElementCount ?? 0,
    text: (document.body.innerText || '').trim().slice(0, 500),
    title: document.title,
  }))

  await page.screenshot({ path: `screenshots/${path === '/' ? 'home' : path.slice(1)}.png`, fullPage: true })
  console.log(JSON.stringify({ path, dom, ...events }, null, 2))
  await page.close()
}

await browser.close()
