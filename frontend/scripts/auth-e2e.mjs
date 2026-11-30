import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')
const email = `e2e-ui-${Date.now()}@example.com`
const password = 'Passw0rd!'

mkdirSync('screenshots', { recursive: true })

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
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

const snapshot = async (label) => ({
  label,
  path: await page.evaluate(() => location.pathname),
  text: (await page.evaluate(() => document.body.innerText)).trim().slice(0, 300),
  tokenInStorage: await page.evaluate(() => Boolean(localStorage.getItem('safqa.token'))),
  historyState: await page.evaluate(() => history.state),
})

const results = []

// 1. Register through the UI.
await page.goto(`${BASE}/register`, { waitUntil: 'networkidle0' })
const registerInputs = await page.$$('input')
const registerValues = ['E2E UI Tester', '0551234567', email, 'Riyadh', password]
for (let i = 0; i < registerInputs.length; i++) {
  await registerInputs[i].type(registerValues[i] ?? '')
}
await page.click('button[type="submit"]')
await page.waitForFunction(() => location.pathname === '/', { timeout: 20000 })
results.push(await snapshot('after register'))

// 2. Log out.
await page.evaluate(() => {
  const menuToggle = document.querySelector('button[aria-haspopup="menu"]')
  if (!menuToggle) throw new Error('user menu toggle not found')
  menuToggle.click()
})
await page.evaluate(() => {
  const button = [...document.querySelectorAll('button[role="menuitem"]')].find((b) =>
    (b.textContent ?? '').includes('تسجيل الخروج'),
  )
  if (!button) throw new Error('logout button not found')
  button.click()
})
await page.waitForFunction(() => location.pathname === '/login', { timeout: 10000 })
results.push(await snapshot('after logout'))

// 3. Protected route redirects.
await page.goto(`${BASE}/account`, { waitUntil: 'networkidle0' })
await page.waitForFunction(() => location.pathname === '/login', { timeout: 10000 })
results.push(await snapshot('after /account while logged out'))
results.push({
  ...(await snapshot('login page state')),
  loginLocationState: await page.evaluate(() => window.__reactRouterState ?? null),
})

// 4. Log back in; should return to /account via router state.
const loginInputs = await page.$$('input')
await loginInputs[0].type(email)
await loginInputs[1].type(password)
await page.click('button[type="submit"]')
try {
  await page.waitForFunction(() => location.pathname === '/account', { timeout: 15000 })
} catch (error) {
  results.push(await snapshot('after login (did not reach /account)'))
  console.log(JSON.stringify({ email, results, events, note: error.message }, null, 2))
  await page.screenshot({ path: 'screenshots/e2e-account-timeout.png', fullPage: true })
  await browser.close()
  process.exit(0)
}
results.push(await snapshot('after login'))

await page.screenshot({ path: 'screenshots/e2e-account.png', fullPage: true })

console.log(JSON.stringify({ email, results, events }, null, 2))
await browser.close()
