import puppeteer from 'puppeteer-core'

const API = 'http://127.0.0.1:8081/api/v1'
const BASE = 'http://127.0.0.1:5173'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')

const login = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'bidder@safqa.test', password: 'Test1234' }),
}).then((response) => response.json())

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
const page = await browser.newPage()
const cdp = await page.createCDPSession()
await cdp.send('Network.enable')

const sockets = []
const byRequestId = new Map()
cdp.on('Network.webSocketCreated', (event) => {
  const record = { url: event.url, sent: [], received: [] }
  sockets.push(record)
  byRequestId.set(event.requestId, record)
})
cdp.on('Network.webSocketFrameSent', (event) => {
  const record = byRequestId.get(event.requestId)
  if (record && record.sent.length < 3) {
    record.sent.push({ payload: event.response.payloadData.slice(0, 300) })
  }
})
cdp.on('Network.webSocketFrameReceived', (event) => {
  const record = byRequestId.get(event.requestId)
  if (record && record.received.length < 3) {
    record.received.push({ payload: event.response.payloadData.slice(0, 300) })
  }
})

await page.evaluateOnNewDocument((session) => {
  localStorage.setItem('safqa.token', session.token)
  localStorage.setItem(
    'safqa.user',
    JSON.stringify({
      userId: session.userId,
      email: session.email,
      fullName: session.fullName,
      role: session.role,
    }),
  )
}, login)

await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(
  () => (document.querySelector('[data-testid="connection-badge"]')?.textContent ?? '').trim() === 'متصل',
  { timeout: 15_000 },
)
await new Promise((resolve) => setTimeout(resolve, 1500))

console.log(JSON.stringify({ sockets }, null, 2))
await browser.close()
