import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const API = process.env.API_BASE ?? 'http://127.0.0.1:8081/api/v1'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')
const PASSWORD = 'Test1234'
const money = new Intl.NumberFormat('ar-EG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const int = new Intl.NumberFormat('ar-EG')

mkdirSync('screenshots', { recursive: true })

const results = []
const allEvents = []

function record(name, ok, evidence) {
  results.push({ name, ok, evidence })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
}

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, options)
  const raw = await response.text()
  let data = null
  if (raw) {
    try {
      data = JSON.parse(raw)
    } catch {
      data = raw
    }
  }
  return { status: response.status, data }
}

async function wait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

function refreshSeed() {
  return execFileSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '.\\scripts\\seed.ps1'],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 180_000 },
  )
}

const maskToken = (payload) => payload.replace(/Authorization:Bearer \S+/, 'Authorization:Bearer <redacted>')

function expectedHttpError({ url, status }) {
  return (
    (status === 404 && url.includes('/wallet/auctions/')) ||
    (status === 400 && url.endsWith('/bids'))
  )
}

function makeEvents(page, label) {
  const events = {
    label,
    console: [],
    pageerror: [],
    requestfailed: [],
    httpError: [],
  }
  const entry = { page, events }
  allEvents.push(entry)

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
  return entry
}

async function goto(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' })
}

async function waitForText(page, text, timeout = 20_000) {
  await page.waitForFunction(
    (needle) => (document.body.innerText || '').includes(needle),
    { timeout },
    text,
  )
}

async function text(page, selector) {
  return page.$eval(selector, (element) => element.textContent?.trim() ?? '')
}

async function value(page, selector) {
  return page.$eval(selector, (element) => element.value)
}

async function waitForValue(page, selector, expected, timeout = 15_000) {
  await page.waitForFunction(
    ({ sel, val }) => document.querySelector(sel)?.value === val,
    { timeout },
    { sel: selector, val: expected },
  )
}

async function setValue(page, selector, nextValue) {
  await page.evaluate(
    ({ sel, val }) => {
      const input = document.querySelector(sel)
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
      setter?.call(input, val)
      input?.dispatchEvent(new Event('input', { bubbles: true }))
    },
    { sel: selector, val: nextValue },
  )
}

async function waitForConnected(page) {
  await page.waitForFunction(
    () => {
      const badge = document.querySelector('[data-testid="connection-badge"]')
      const dot = badge?.querySelector('span[aria-hidden="true"]')
      return (
        dot?.classList.contains('bg-success') === true &&
        (badge?.textContent ?? '').trim() === 'متصل'
      )
    },
    { timeout: 15_000 },
  )
}

async function loginFromAuction(context, email, auctionPath) {
  const { page, events } = makeEvents(await context.newPage(), `login-${email}`)
  await goto(page, auctionPath)
  await waitForText(page, 'سجّل الدخول للمزايدة')

  await page.evaluate(() => {
    const link = [...document.querySelectorAll('a')].find(
      (anchor) =>
        anchor.getAttribute('href') === '/login' &&
        (anchor.textContent ?? '').includes('تسجيل الدخول'),
    )
    link?.click()
  })
  await page.waitForSelector('input[type="email"]')
  await page.type('input[type="email"]', email)
  await page.type('input[type="password"]', PASSWORD)
  await Promise.all([
    page.waitForFunction((path) => location.pathname === path, { timeout: 15_000 }, auctionPath),
    page.click('button[type="submit"]'),
  ])
  await waitForConnected(page)
  return { page, events }
}

let browser
try {
  const startupSeed = refreshSeed()
  console.log(
    `[seed startup] ${startupSeed
      .split('\n')
      .filter((line) => line.includes('Anti Sniping') || line.includes('Wallet already sufficient'))
      .map((line) => line.trim())
      .join(' | ')}`,
  )
  const seeded = await api('/auctions/active?page=0&size=50')
  if (seeded.status !== 200 || !seeded.data.content?.length) {
    throw new Error('No active auctions returned by the API')
  }

  const auctionA = seeded.data.content.find((a) => a.productTitle.includes('Long A'))
  const auctionB = seeded.data.content.find((a) => a.productTitle.includes('Long B'))
  const auctionAnti = seeded.data.content.find((a) => a.productTitle.includes('Anti Sniping'))
  if (!auctionA || !auctionB || !auctionAnti) throw new Error('Bidding-test auctions are missing')

  const pathA = `/auctions/${auctionA.id}`
  const pathB = `/auctions/${auctionB.id}`

  browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })

  const guestContext = await browser.createBrowserContext()
  const bidder1Context = await browser.createBrowserContext()
  const bidder2Context = await browser.createBrowserContext()
  const poorContext = await browser.createBrowserContext()
  const topupContext = await browser.createBrowserContext()

  // 1. Guest sees a login prompt with a return link.
  const guest = makeEvents(await guestContext.newPage(), 'guest')
  await goto(guest.page, pathA)
  await waitForText(guest.page, 'سجّل الدخول للمزايدة')
  const guestLoginHref = await guest.page.$eval(
    'a[href="/login"]',
    (anchor) => anchor.getAttribute('href'),
  )
  const guestBidForm = await guest.page.$('[data-testid="bid-amount"]')
  await guest.page.screenshot({ path: 'screenshots/guest-bid-prompt.png', fullPage: true })
  record(
    'Guest sees login prompt instead of bid form',
    guestLoginHref === '/login' && guestBidForm === null,
    { loginHref: guestLoginHref, bidFormPresent: guestBidForm !== null },
  )
  await guest.page.close()

  // 2. Two bidders log in from the auction page and connect over native WebSocket.
  const bidder1 = await loginFromAuction(bidder1Context, 'bidder@safqa.test', pathA)
  await waitForValue(bidder1.page, '[data-testid="bid-amount"]', auctionA.startingPrice.toFixed(2))
  const bidder1InitialPrice = await text(bidder1.page, '[data-testid="current-price"]')
  record(
    'Bidder 1 form is prefilled with starting price',
    (await value(bidder1.page, '[data-testid="bid-amount"]')) === auctionA.startingPrice.toFixed(2),
    {
      auctionId: auctionA.id,
      startingPrice: auctionA.startingPrice,
      currentPriceText: bidder1InitialPrice,
      availableBalance: await text(bidder1.page, '[data-testid="available-balance"]'),
    },
  )

  const bidder2 = await loginFromAuction(bidder2Context, 'bidder2@safqa.test', pathA)
  record(
    'Two browser contexts show connected badges',
    true,
    {
      bidder1Badge: await text(bidder1.page, '[data-testid="connection-badge"]'),
      bidder2Badge: await text(bidder2.page, '[data-testid="connection-badge"]'),
    },
  )

  // 3. Bidder 1 bids the minimum; bidder 2 sees it live without reloading.
  const firstBid = auctionA.startingPrice
  await bidder1.page.click('[data-testid="bid-submit"]')
  await bidder1.page.waitForFunction(
    (needle) =>
      (document.querySelector('[data-testid="current-price"]')?.textContent ?? '').includes(needle),
    { timeout: 15_000 },
    `${money.format(firstBid)} EGP`,
  )
  await bidder2.page.waitForFunction(
    (needle) =>
      (document.querySelector('[data-testid="current-price"]')?.textContent ?? '').includes(needle),
    { timeout: 15_000 },
    `${money.format(firstBid)} EGP`,
  )
  await waitForValue(
    bidder2.page,
    '[data-testid="bid-amount"]',
    (firstBid + auctionA.minBidIncrement).toFixed(2),
  )
  const liveBidderName = await text(bidder2.page, '[data-testid="highest-bidder"]')
  await bidder1.page.screenshot({ path: 'screenshots/bidder1-after-bid.png', fullPage: true })
  await bidder2.page.screenshot({ path: 'screenshots/bidder2-live-update.png', fullPage: true })
  record(
    'Bidder 1 bids minimum; bidder 2 sees live price/highest bidder',
    liveBidderName.includes('Safqa Demo Bidder'),
    {
      bidAmount: firstBid,
      bidder1Price: await text(bidder1.page, '[data-testid="current-price"]'),
      bidder2Price: await text(bidder2.page, '[data-testid="current-price"]'),
      highestBidderOnBidder2: liveBidderName,
      bidder2PrefilledNextBid: await value(bidder2.page, '[data-testid="bid-amount"]'),
    },
  )

  // 4. Bidder 2 outbids; bidder 1 receives the Arabic outbid toast.
  const secondBid = firstBid + auctionA.minBidIncrement
  await bidder2.page.click('[data-testid="bid-submit"]')
  await bidder2.page.waitForFunction(
    (needle) =>
      (document.querySelector('[data-testid="current-price"]')?.textContent ?? '').includes(needle),
    { timeout: 15_000 },
    `${money.format(secondBid)} EGP`,
  )
  await bidder1.page.waitForFunction(
    (needle) => (document.body.innerText || '').includes(needle),
    { timeout: 15_000 },
    'تم تجاوز مزايدتك',
  )
  const toastText = await text(bidder1.page, '[data-testid="toast"]')
  await bidder1.page.screenshot({ path: 'screenshots/outbid-toast.png', fullPage: true })
  record(
    'Outbid toast reaches bidder 1 with title and amount',
    toastText.includes('تم تجاوز مزايدتك') &&
      toastText.includes(auctionA.productTitle) &&
      toastText.includes(money.format(secondBid)),
    { toastText },
  )

  // 5. A bid below the minimum surfaces the backend Arabic error.
  const lowBid = auctionA.startingPrice
  await setValue(bidder1.page, '[data-testid="bid-amount"]', lowBid.toFixed(2))
  await bidder1.page.click('[data-testid="bid-submit"]')
  await bidder1.page.waitForFunction(
    () => (document.querySelector('[data-testid="bid-message"]')?.textContent ?? '').includes('أقل من الحد الأدنى المطلوب'),
    { timeout: 15_000 },
  )
  const lowBidMessage = await text(bidder1.page, '[data-testid="bid-message"]')
  record('Bid below minimum shows backend Arabic error', lowBidMessage.includes('أقل من الحد الأدنى المطلوب'), {
    submitted: lowBid,
    minimum: secondBid + auctionA.minBidIncrement,
    message: lowBidMessage,
  })

  // 6. Zero-balance user sees the top-up requirement and a disabled submit button.
  const poor = await loginFromAuction(poorContext, 'poor@safqa.test', pathB)
  await poor.page.waitForSelector('[data-testid="topup-required"]')
  const topupMessage = await text(poor.page, '[data-testid="topup-required"]')
  const submitDisabled = await poor.page.$eval(
    '[data-testid="bid-submit"]',
    (button) => button.disabled,
  )
  const poorBalance = await text(poor.page, '[data-testid="available-balance"]')
  await poor.page.screenshot({ path: 'screenshots/insufficient-balance.png', fullPage: true })
  record(
    'Insufficient balance shows top-up message and disables submit',
    topupMessage.includes('اشحن رصيدك أولاً') &&
      submitDisabled &&
      poorBalance.includes(money.format(0)),
    { topupMessage, submitDisabled, poorBalance },
  )
  await poor.page.close()

  // 7. Inline top-up works through POST /wallet/topup in a separate fresh user.
  const topupEmail = `topup-e2e-${Date.now()}@safqa.test`
  const registration = await api('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Safqa Topup E2E',
      email: topupEmail,
      password: PASSWORD,
      phoneNumber: '0500000005',
      address: 'Safqa demo address',
    }),
  })
  if (![201, 409].includes(registration.status)) {
    throw new Error(`Could not prepare top-up user: ${registration.status}`)
  }
  const topupUser = await loginFromAuction(topupContext, topupEmail, pathB)
  await topupUser.page.waitForSelector('[data-testid="topup-required"]')
  await setValue(topupUser.page, '[data-testid="topup-amount"]', (auctionB.depositAmount + 100).toFixed(2))
  await topupUser.page.click('button[type="submit"]')
  await topupUser.page.waitForFunction(
    () =>
      (document.querySelector('[data-testid="bid-submit"]')?.disabled ?? true) === false,
    { timeout: 15_000 },
  )
  const toppedBalance = await text(topupUser.page, '[data-testid="available-balance"]')
  await topupUser.page.screenshot({ path: 'screenshots/inline-topup.png', fullPage: true })
  record(
    'Inline top-up updates wallet and re-enables bid submit',
    toppedBalance !== `المتاح: ${money.format(0)} EGP`,
    { toppedBalance, submitDisabled: false },
  )
  await topupUser.page.close()

  // 8. Anti-sniping: refresh the short auction, watch its STOMP frames, bid in the last 10s.
  const seedOutput = refreshSeed()
  const fresh = await api('/auctions/active?page=0&size=50')
  const freshAnti = fresh.data.content.find((a) => a.productTitle.includes('Anti Sniping'))
  if (!freshAnti) throw new Error('Anti-sniping auction disappeared after seed refresh')
  const antiPath = `/auctions/${freshAnti.id}`

  const frames = {
    connectWithAuth: false,
    connectFrameSample: null,
    extensionPayloads: [],
    allTopicPayloads: [],
  }
  const antiEvents = makeEvents(await bidder1Context.newPage(), 'anti-sniping')
  // Puppeteer's page.on('websocket') does not expose these frames reliably in
  // this Chrome build; CDP's Network domain does.
  const cdp = await antiEvents.page.createCDPSession()
  await cdp.send('Network.enable')
  const backendSockets = new Map()
  cdp.on('Network.webSocketCreated', (event) => {
    if (event.url.includes('8081/ws')) backendSockets.set(event.requestId, event.url)
  })
  cdp.on('Network.webSocketFrameSent', (event) => {
    if (!backendSockets.has(event.requestId)) return
    const payload = event.response?.payloadData ?? ''
    if (payload.startsWith('CONNECT') && payload.includes('Authorization:Bearer ')) {
      frames.connectWithAuth = true
      frames.connectFrameSample = maskToken(payload).slice(0, 240)
    }
  })
  cdp.on('Network.webSocketFrameReceived', (event) => {
    if (!backendSockets.has(event.requestId)) return
    const payload = event.response?.payloadData ?? ''
    if (payload.includes('/topic/auctions/')) frames.allTopicPayloads.push(payload.slice(0, 240))
    if (payload.includes('"extended":true')) frames.extensionPayloads.push(payload.slice(0, 500))
  })

  await goto(antiEvents.page, antiPath)
  await waitForConnected(antiEvents.page)
  const endMs = new Date(freshAnti.endTime).getTime()
  if (!Number.isFinite(endMs)) throw new Error(`Unparseable end time: ${freshAnti.endTime}`)
  const waitMs = Math.max(0, endMs - Date.now() - 8_000)
  console.log(`Waiting ${Math.round(waitMs / 1000)}s for the anti-sniping window...`)
  await wait(waitMs)

  const countdownBefore = await text(antiEvents.page, '[data-testid="countdown"]')
  await antiEvents.page.click('[data-testid="bid-submit"]')
  await antiEvents.page.waitForSelector('[data-testid="extension-notice"]', { timeout: 15_000 })
  const extensionNotice = await text(antiEvents.page, '[data-testid="extension-notice"]')
  const countdownAfter = await text(antiEvents.page, '[data-testid="countdown"]')

  let extendedAuction = null
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await api(`/auctions/${freshAnti.id}`)
    extendedAuction = response.data
    if (new Date(extendedAuction.endTime).getTime() - endMs >= 59_000) break
    await wait(500)
  }
  const extensionMs = new Date(extendedAuction.endTime).getTime() - endMs
  await antiEvents.page.screenshot({ path: 'screenshots/anti-sniping-extension.png', fullPage: true })
  record(
    'Anti-sniping bid extends auction and shows countdown notice',
    extensionNotice.includes('تم تمديد المزاد') &&
      extensionMs >= 59_000 &&
      countdownAfter.includes('دقيقة') &&
      frames.extensionPayloads.length > 0,
    {
      auctionId: freshAnti.id,
      countdownBefore,
      countdownAfter,
      extensionNotice,
      originalEnd: freshAnti.endTime,
      extendedEnd: extendedAuction.endTime,
      extensionMs,
      stompConnectHadAuthorizationBearer: frames.connectWithAuth,
      connectFrameSample: frames.connectFrameSample,
      extensionFrameCount: frames.extensionPayloads.length,
      extensionFrameSample: frames.extensionPayloads[0] ?? null,
      seedRefreshNote: seedOutput
        .split('\n')
        .filter((line) => line.includes('Anti Sniping') || line.includes('Seed complete'))
        .map((line) => line.trim())
        .slice(0, 4),
    },
  )
  record(
    'Native STOMP CONNECT includes Authorization header',
    frames.connectWithAuth,
    {
      connectWithAuthorization: frames.connectWithAuth,
      frameSample: frames.connectFrameSample,
    },
  )
  await antiEvents.page.close()
  await bidder1.page.close()
  await bidder2.page.close()

  // 9. No unexpected browser errors across every context.
  const issues = []
  const explainedGenericConsoleErrors = []
  const isGenericResourceError = (event) =>
    event.type === 'error' && event.text.startsWith('Failed to load resource')
  for (const { events } of allEvents) {
    const unexpectedHttp = events.httpError.filter((event) => !expectedHttpError(event))
    const expectedHttpHere = events.httpError.filter(expectedHttpError)
    const consoleErrors = events.console.filter(
      (event) => event.type === 'error' && !isGenericResourceError(event),
    )
    const genericErrors = events.console.filter(isGenericResourceError)
    const unexplainedGeneric = genericErrors.slice(expectedHttpHere.length)
    explainedGenericConsoleErrors.push(
      ...genericErrors.slice(0, expectedHttpHere.length).map((event) => ({
        context: events.label,
        text: event.text,
      })),
    )
    if (
      consoleErrors.length ||
      unexplainedGeneric.length ||
      events.pageerror.length ||
      events.requestfailed.length ||
      unexpectedHttp.length
    ) {
      issues.push({
        context: events.label,
        consoleErrors: [...consoleErrors, ...unexplainedGeneric],
        pageErrors: events.pageerror,
        failedRequests: events.requestfailed,
        unexpectedHttp,
      })
    }
  }
  const expectedHttp = allEvents.flatMap(({ events }) => events.httpError.filter(expectedHttpError))
  const consoleWarnings = allEvents.flatMap(({ events }) =>
    events.console.filter((event) => event.type === 'warning'),
  )
  record('No unexpected console errors, page errors, or failed requests', issues.length === 0, {
    issues,
    expectedHttpErrors: expectedHttp,
    explainedGenericConsoleErrors,
    consoleWarnings,
  })

  console.log(`\n${int.format(results.length)} checks, ${results.filter((r) => r.ok).length} passed.`)
} catch (error) {
  const failure = {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : null,
  }
  console.error(JSON.stringify(failure, null, 2))
  record('E2E script completed without throwing', false, failure)
} finally {
  await browser?.close()
  writeFileSync(
    'screenshots/bidding-e2e-report.json',
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        base: BASE,
        api: API,
        results,
      },
      null,
      2,
    ),
  )
}

if (results.some((result) => !result.ok)) process.exitCode = 1
