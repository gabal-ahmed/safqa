import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const API = process.env.API_BASE ?? 'http://127.0.0.1:8081/api/v1'
const CHROME = process.env.SAFQA_CHROME_PATH
if (!CHROME) throw new Error('Set SAFQA_CHROME_PATH to a Chrome/Chromium executable.')
const PASSWORD = 'Test1234'
const PAGE_SIZE = 20
const money = new Intl.NumberFormat('ar-EG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const int = new Intl.NumberFormat('ar-EG')

mkdirSync('screenshots', { recursive: true })

const results = []
const contextEvents = []
const report = {
  generatedAt: new Date().toISOString(),
  base: BASE,
  api: API,
  setup: {},
  live: {},
  scheduler: {},
  selfUpdate: {},
  wallets: {},
  errors: {},
}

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

function authHeaders(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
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

function maskToken(payload) {
  return payload.replace(/Authorization:Bearer \S+/, 'Authorization:Bearer <redacted>')
}

function parseStompBody(payload) {
  let body = payload.split('\n\n')[1] ?? ''
  const terminator = String.fromCharCode(0)
  if (body.endsWith(terminator)) body = body.slice(0, -1)
  try {
    return JSON.parse(body)
  } catch {
    return null
  }
}

function expectDeposit404({ url, status }) {
  return status === 404 && url.includes('/wallet/auctions/')
}

async function registerAndFund(email, fullName, phoneNumber) {
  const register = await api('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName, email, password: PASSWORD, phoneNumber, address: 'Safqa settlement E2E' }),
  })
  if (![201, 409].includes(register.status)) {
    throw new Error(`Register ${email} failed: ${register.status} ${JSON.stringify(register.data)}`)
  }

  const login = await api('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  if (login.status !== 200) throw new Error(`Login ${email} failed: ${login.status}`)

  const topup = await api('/wallet/topup', {
    method: 'POST',
    headers: authHeaders(login.data.token),
    body: JSON.stringify({ amount: 20000 }),
  })
  if (topup.status !== 200) throw new Error(`Top-up ${email} failed: ${topup.status}`)

  const wallet = await api('/wallet', { headers: authHeaders(login.data.token) })
  return { email, fullName, login: login.data, initialWallet: wallet.data }
}

function makeEvents(page, label, auctionId) {
  const events = {
    label,
    console: [],
    pageerror: [],
    requestfailed: [],
    httpError: [],
    detailGets: [],
  }
  contextEvents.push({ page, events })

  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      events.console.push({ type: message.type(), text: message.text(), at: Date.now() })
    }
  })
  page.on('pageerror', (error) => events.pageerror.push({ message: error.message, at: Date.now() }))
  page.on('requestfailed', (request) => {
    events.requestfailed.push({ url: request.url(), failure: request.failure()?.errorText, at: Date.now() })
  })
  page.on('response', (response) => {
    const url = response.url()
    const at = Date.now()
    if (response.status() >= 400) {
      events.httpError.push({ url, status: response.status(), at })
    }
    if (response.request().method() === 'GET' && new URL(url).pathname === `/api/v1/auctions/${auctionId}`) {
      events.detailGets.push({ url, status: response.status(), at })
    }
  })
  return events
}

async function watchSockets(page, auctionId) {
  const frames = {
    connectWithAuth: false,
    connectSample: null,
    settlement: [],
    topicPayloads: [],
  }
  const cdp = await page.createCDPSession()
  await cdp.send('Network.enable')
  const sockets = new Map()

  cdp.on('Network.webSocketCreated', (event) => {
    if (event.url.includes('8081/ws')) sockets.set(event.requestId, event.url)
  })
  cdp.on('Network.webSocketFrameSent', (event) => {
    if (!sockets.has(event.requestId)) return
    const payload = event.response?.payloadData ?? ''
    if (payload.startsWith('CONNECT') && payload.includes('Authorization:Bearer ')) {
      frames.connectWithAuth = true
      frames.connectSample = maskToken(payload).slice(0, 240)
    }
  })
  cdp.on('Network.webSocketFrameReceived', (event) => {
    if (!sockets.has(event.requestId)) return
    const payload = event.response?.payloadData ?? ''
    if (payload.includes(`/topic/auctions/${auctionId}`)) {
      frames.topicPayloads.push(payload.slice(0, 300))
      if (payload.includes('"status"') || payload.includes('"finalPrice"')) {
        frames.settlement.push({ at: Date.now(), payload: payload.slice(0, 1600) })
      }
    }
  })
  return frames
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

async function waitForValue(page, selector, expected, timeout = 15_000) {
  await page.waitForFunction(
    ({ sel, val }) => document.querySelector(sel)?.value === val,
    { timeout },
    { sel: selector, val: expected },
  )
}

async function waitForSelectorSafe(page, selector, timeout = 20_000) {
  try {
    await page.waitForSelector(selector, { timeout })
    return true
  } catch {
    return false
  }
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

async function waitForNoHeldDeposit(page) {
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector('[data-testid="required-deposit"]')) &&
      !document.querySelector('[data-testid="held-deposit"]'),
    { timeout: 20_000 },
  )
}

async function injectSession(page, login) {
  await page.evaluateOnNewDocument(
    (token, user) => {
      localStorage.setItem('safqa.token', token)
      localStorage.setItem('safqa.user', JSON.stringify(user))
    },
    login.token,
    {
      userId: login.userId,
      email: login.email,
      fullName: login.fullName,
      role: login.role,
    },
  )
}

async function openDetail(browser, account, auctionId, label) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const events = makeEvents(page, label, auctionId)
  const frames = await watchSockets(page, auctionId)
  await injectSession(page, account.login)
  await goto(page, `/auctions/${auctionId}`)
  await waitForConnected(page)
  return { context, page, events, frames }
}

async function openWallet(browser, account, label) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  await injectSession(page, account.login)
  await goto(page, '/wallet')
  await waitForText(page, 'المحفظة')
  return { context, page, label }
}

function summarizeTransactions(page) {
  return (page?.data?.content ?? []).map((transaction) => ({
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount,
    referenceId: transaction.referenceId,
    description: transaction.description,
  }))
}

let browser
try {
  const seedOutput = refreshSeed()
  const seeded = await api('/auctions/active?page=0&size=50')
  const auction = seeded.data.content?.find((item) => item.productTitle.includes('Anti Sniping'))
  if (!auction) throw new Error('Anti Sniping auction missing after seed refresh')

  report.setup.seed = seedOutput
    .split('\n')
    .filter((line) => line.includes('Anti Sniping') || line.includes('Seed complete'))
    .map((line) => line.trim())
  report.setup.auction = auction
  record('Seed refreshed short auction for natural settlement', Boolean(auction), {
    auctionId: auction.id,
    status: auction.status,
    endTime: auction.endTime,
    depositAmount: auction.depositAmount,
    seedLines: report.setup.seed,
  })

  const stamp = Date.now()
  const account1 = await registerAndFund(
    `settle-a-${stamp}@safqa.test`,
    `Settlement Bidder A ${stamp}`,
    '0500000101',
  )
  const account2 = await registerAndFund(
    `settle-b-${stamp}@safqa.test`,
    `Settlement Bidder B ${stamp}`,
    '0500000102',
  )
  report.setup.bidders = {
    bidder1: { email: account1.email, fullName: account1.fullName, wallet: account1.initialWallet },
    bidder2: { email: account2.email, fullName: account2.fullName, wallet: account2.initialWallet },
  }
  record('Two fresh bidders registered and funded through the real API', true, report.setup.bidders)

  browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })

  const homeContext = await browser.createBrowserContext()
  const homePage = await homeContext.newPage()
  makeEvents(homePage, 'home-list', auction.id)
  await goto(homePage, '/')
  await homePage.waitForFunction(
    (id) => Boolean(document.querySelector(`[data-auction-id="${id}"] [data-testid="card-current-price"]`)),
    { timeout: 20_000 },
    auction.id,
  )
  const cardSelector = `[data-auction-id="${auction.id}"] [data-testid="card-current-price"]`
  const cardBefore = await text(homePage, cardSelector)

  const bidder1 = await openDetail(browser, account1, auction.id, 'bidder1-detail')
  const bidder2 = await openDetail(browser, account2, auction.id, 'bidder2-detail')

  await Promise.all([
    waitForNoHeldDeposit(bidder1.page),
    waitForNoHeldDeposit(bidder2.page),
  ])

  const firstBid = auction.startingPrice
  const secondBid = firstBid + auction.minBidIncrement

  await bidder1.page.click('[data-testid="bid-submit"]')
  await bidder1.page.waitForFunction(
    (needle) =>
      (document.querySelector('[data-testid="current-price"]')?.textContent ?? '').includes(needle),
    { timeout: 15_000 },
    `${money.format(firstBid)} EGP`,
  )
  await waitForValue(bidder2.page, '[data-testid="bid-amount"]', secondBid.toFixed(2))
  await bidder1.page.waitForSelector('[data-testid="held-deposit"]', { timeout: 15_000 })
  const heldDeposit1 = await text(bidder1.page, '[data-testid="held-deposit"]')

  await bidder2.page.click('[data-testid="bid-submit"]')
  await bidder2.page.waitForFunction(
    (needle) =>
      (document.querySelector('[data-testid="current-price"]')?.textContent ?? '').includes(needle),
    { timeout: 15_000 },
    `${money.format(secondBid)} EGP`,
  )
  await bidder2.page.waitForSelector('[data-testid="held-deposit"]', { timeout: 15_000 })
  const heldDeposit2 = await text(bidder2.page, '[data-testid="held-deposit"]')
  await waitForText(bidder1.page, 'تم تجاوز مزايدتك')
  await homePage.waitForFunction(
    ({ sel, needle }) => (document.querySelector(sel)?.textContent ?? '').includes(needle),
    { timeout: 20_000 },
    { sel: cardSelector, needle: `${money.format(secondBid)} EGP` },
  )
  const cardAfter = await text(homePage, cardSelector)
  const toast = await text(bidder1.page, '[data-testid="toast"]')

  report.live = {
    firstBid,
    secondBid,
    cardBefore,
    cardAfter,
    heldDeposit1,
    heldDeposit2,
    toast,
    detailPrices: {
      bidder1: await text(bidder1.page, '[data-testid="current-price"]'),
      bidder2: await text(bidder2.page, '[data-testid="current-price"]'),
    },
  }
  await bidder1.page.screenshot({ path: 'screenshots/settlement-bidder1-before.png', fullPage: true })
  await bidder2.page.screenshot({ path: 'screenshots/settlement-bidder2-before.png', fullPage: true })
  await homePage.screenshot({ path: 'screenshots/settlement-home-live.png', fullPage: true })

  record(
    'Both bidders see HELD deposit state and amount after bidding',
    heldDeposit1.includes(money.format(auction.depositAmount)) &&
      heldDeposit2.includes(money.format(auction.depositAmount)),
    { depositAmount: auction.depositAmount, heldDeposit1, heldDeposit2 },
  )
  record(
    'Home auction list updates live when a bid is placed',
    cardBefore.includes(money.format(auction.startingPrice)) &&
      cardAfter.includes(money.format(secondBid)),
    { cardBefore, cardAfter, bidAmount: secondBid },
  )
  record('Outbid toast reaches the previous leader', toast.includes('تم تجاوز مزايدتك'), { toast })

  // Let the auction end naturally; no manual settlement endpoint is called.
  const endMs = new Date(auction.endTime).getTime()
  const waitMs = Math.max(0, endMs - Date.now() - 8_000)
  console.log(`Waiting ${Math.round(waitMs / 1000)}s for natural scheduler settlement...`)
  await wait(waitMs)

  const statusTimeline = []
  let lastStatus = 'ACTIVE'
  const pollDeadline = Date.now() + 120_000
  let finalAuction = null
  while (Date.now() < pollDeadline) {
    const response = await api(`/auctions/${auction.id}`)
    finalAuction = response.data
    if (response.status !== 200) throw new Error(`Auction poll failed: ${response.status}`)
    if (finalAuction.status !== lastStatus) {
      statusTimeline.push({
        at: Date.now(),
        iso: new Date().toISOString(),
        status: finalAuction.status,
        currentPrice: finalAuction.currentPrice,
        winnerName: finalAuction.winnerName,
      })
      lastStatus = finalAuction.status
    }
    if (['ENDED', 'PENDING_PAYMENT', 'COMPLETED', 'CANCELLED'].includes(finalAuction.status)) break
    await wait(1_000)
  }
  if (!finalAuction || finalAuction.status === 'ACTIVE') throw new Error('Auction did not settle naturally')

  const firstTerminalAt = statusTimeline[0]?.at ?? Date.now()
  report.scheduler = {
    auctionEndTime: auction.endTime,
    statusTimeline,
    finalStatus: finalAuction.status,
    finalPrice: finalAuction.currentPrice,
    winnerName: finalAuction.winnerName,
    noManualSettlementCall: true,
  }
  record(
    'Scheduler settled the expired auction naturally',
    finalAuction.status === 'COMPLETED' && Boolean(finalAuction.winnerName),
    report.scheduler,
  )

  const banner1Present = await waitForSelectorSafe(bidder1.page, '[data-testid="auction-result-banner"]', 30_000)
  const banner2Present = await waitForSelectorSafe(bidder2.page, '[data-testid="auction-result-banner"]', 30_000)
  const banner1 = banner1Present ? await text(bidder1.page, '[data-testid="auction-result-banner"]') : null
  const banner2 = banner2Present ? await text(bidder2.page, '[data-testid="auction-result-banner"]') : null
  const bidForm1 = await bidder1.page.$('[data-testid="bid-amount"]')
  const bidForm2 = await bidder2.page.$('[data-testid="bid-amount"]')
  const winner1 = banner1Present ? await text(bidder1.page, '[data-testid="result-winner"]') : null
  const winner2 = banner2Present ? await text(bidder2.page, '[data-testid="result-winner"]') : null
  const price1 = banner1Present ? await text(bidder1.page, '[data-testid="result-price"]') : null
  const price2 = banner2Present ? await text(bidder2.page, '[data-testid="result-price"]') : null

  const selfUpdateEvidence = (entry) => {
    const gets = entry.events.detailGets
    return {
      settlementFrameCount: entry.frames.settlement.length,
      settlementFrameSample: entry.frames.settlement[0]?.payload ?? null,
      topicPayloadCount: entry.frames.topicPayloads.length,
      topicPayloadSample: entry.frames.topicPayloads[0] ?? null,
      connectWithAuth: entry.frames.connectWithAuth,
      connectSample: entry.frames.connectSample,
      detailGetCount: gets.length,
      detailGetsAfterCountdown: gets
        .filter((get) => get.at >= endMs - 1_000)
        .map((get) => ({ offsetMs: get.at - endMs, status: get.status })),
      detailGetsAroundSettlement: gets
        .filter((get) => get.at >= firstTerminalAt - 3_000)
        .map((get) => ({ offsetMs: get.at - firstTerminalAt, status: get.status })),
    }
  }
  report.selfUpdate = {
    bidder1: { bannerPresent: banner1Present, banner1, winner: winner1, price: price1, bidFormPresent: Boolean(bidForm1), ...selfUpdateEvidence(bidder1) },
    bidder2: { bannerPresent: banner2Present, banner2, winner: winner2, price: price2, bidFormPresent: Boolean(bidForm2), ...selfUpdateEvidence(bidder2) },
  }
  await bidder1.page.screenshot({ path: 'screenshots/settlement-bidder1-result.png', fullPage: true })
  await bidder2.page.screenshot({ path: 'screenshots/settlement-bidder2-result.png', fullPage: true })

  const bothBanners =
    banner1Present &&
    banner2Present &&
    banner1?.includes('تمت تسوية المزاد بنجاح') &&
    banner2?.includes('تمت تسوية المزاد بنجاح') &&
    winner1 === finalAuction.winnerName &&
    winner2 === finalAuction.winnerName &&
    price1?.includes(money.format(finalAuction.currentPrice)) &&
    price2?.includes(money.format(finalAuction.currentPrice))
  record('Both open bidder pages self-update to the same winner banner', bothBanners, report.selfUpdate)
  record(
    'Countdown reaching zero triggers REST refetch on both pages',
    report.selfUpdate.bidder1.detailGetsAfterCountdown.length > 0 &&
      report.selfUpdate.bidder2.detailGetsAfterCountdown.length > 0,
    {
      bidder1: report.selfUpdate.bidder1.detailGetsAfterCountdown,
      bidder2: report.selfUpdate.bidder2.detailGetsAfterCountdown,
    },
  )

  const settlementBodies = (entry) =>
    entry.frames.settlement
      .map((frame) => parseStompBody(frame.payload))
      .filter(
        (body) =>
          body &&
          body.auctionId === auction.id &&
          ['ENDED', 'PENDING_PAYMENT', 'COMPLETED'].includes(body.status) &&
          body.winnerId === finalAuction.winnerId &&
          Number(body.finalPrice) === Number(finalAuction.currentPrice),
      )

  const bidder1SettlementBodies = settlementBodies(bidder1)
  const bidder2SettlementBodies = settlementBodies(bidder2)
  const settlementFramesVerified =
    bidder1SettlementBodies.length > 0 && bidder2SettlementBodies.length > 0

  report.selfUpdate.settlementEventVerdict = settlementFramesVerified
    ? 'VERIFIED: both pages received a matching settlement frame on /topic/auctions/{id}'
    : 'FAILED: a page did not receive a settlement frame with the expected auction, winner and price'
  report.selfUpdate.settlementBodies = {
    bidder1: bidder1SettlementBodies,
    bidder2: bidder2SettlementBodies,
  }
  record(
    'Both pages receive a matching WebSocket settlement frame',
    settlementFramesVerified,
    {
      observed: settlementFramesVerified,
      verdict: report.selfUpdate.settlementEventVerdict,
      bidder1Frames: report.selfUpdate.bidder1.settlementFrameCount,
      bidder2Frames: report.selfUpdate.bidder2.settlementFrameCount,
      bidder1MatchingBodies: bidder1SettlementBodies,
      bidder2MatchingBodies: bidder2SettlementBodies,
      detailGetsAroundSettlement: {
        bidder1: report.selfUpdate.bidder1.detailGetsAroundSettlement,
        bidder2: report.selfUpdate.bidder2.detailGetsAroundSettlement,
      },
    },
  )
  record('No bid form remains on either ended auction page', !bidForm1 && !bidForm2, {
    bidder1BidFormPresent: Boolean(bidForm1),
    bidder2BidFormPresent: Boolean(bidForm2),
  })

  const winnerAccount =
    account1.fullName === finalAuction.winnerName ? account1 : account2
  const loserAccount = winnerAccount === account1 ? account2 : account1

  async function fetchWalletState(account) {
    const headers = authHeaders(account.login.token)
    const [wallet, transactions] = await Promise.all([
      api('/wallet', { headers }),
      api(`/wallet/transactions?page=0&size=${PAGE_SIZE}`, { headers }),
    ])
    return {
      email: account.email,
      fullName: account.fullName,
      wallet: wallet.data,
      transactions: summarizeTransactions(transactions),
    }
  }

  const winnerState = await fetchWalletState(winnerAccount)
  const loserState = await fetchWalletState(loserAccount)
  report.wallets = { winner: winnerState, loser: loserState }

  const expectedWinnerAvailable = 20000 - finalAuction.currentPrice
  const winnerTypes = winnerState.transactions.map((item) => item.type)
  const loserTypes = loserState.transactions.map((item) => item.type)
  record(
    'Winner and loser wallets/transactions match backend settlement effects',
    Number(winnerState.wallet.availableBalance) === expectedWinnerAvailable &&
      Number(winnerState.wallet.heldBalance) === 0 &&
      Number(loserState.wallet.availableBalance) === 20000 &&
      Number(loserState.wallet.heldBalance) === 0 &&
      winnerTypes.includes('HOLD') &&
      winnerTypes.includes('SETTLEMENT') &&
      loserTypes.includes('HOLD') &&
      loserTypes.includes('UNHOLD'),
    { expectedWinnerAvailable, winner: winnerState, loser: loserState },
  )

  const winnerWalletPage = await openWallet(browser, winnerAccount, 'winner-wallet')
  await winnerWalletPage.page.waitForSelector('[data-testid="wallet-available"]')
  const winnerWalletUi = {
    available: await text(winnerWalletPage.page, '[data-testid="wallet-available"]'),
    held: await text(winnerWalletPage.page, '[data-testid="wallet-held"]'),
    header: await text(winnerWalletPage.page, '[data-testid="header-wallet-balance"]'),
    rows: await winnerWalletPage.page.$$eval('[data-testid="wallet-transaction-row"]', (rows) =>
      rows.map((row) => row.textContent?.trim() ?? ''),
    ),
  }
  const loserWalletPage = await openWallet(browser, loserAccount, 'loser-wallet')
  await loserWalletPage.page.waitForSelector('[data-testid="wallet-available"]')
  const loserWalletUi = {
    available: await text(loserWalletPage.page, '[data-testid="wallet-available"]'),
    held: await text(loserWalletPage.page, '[data-testid="wallet-held"]'),
    header: await text(loserWalletPage.page, '[data-testid="header-wallet-balance"]'),
    rows: await loserWalletPage.page.$$eval('[data-testid="wallet-transaction-row"]', (rows) =>
      rows.map((row) => row.textContent?.trim() ?? ''),
    ),
  }
  report.wallets.ui = { winner: winnerWalletUi, loser: loserWalletUi }
  await winnerWalletPage.page.screenshot({ path: 'screenshots/settlement-winner-wallet.png', fullPage: true })
  await loserWalletPage.page.screenshot({ path: 'screenshots/settlement-loser-wallet.png', fullPage: true })

  record(
    'Wallet UI shows Arabic labels, balances, and header link',
    winnerWalletUi.available.includes(money.format(expectedWinnerAvailable)) &&
      winnerWalletUi.held.includes(money.format(0)) &&
      winnerWalletUi.header.includes(money.format(expectedWinnerAvailable)) &&
      winnerWalletUi.rows.some((row) => row.includes('تسوية مزاد')) &&
      loserWalletUi.available.includes(money.format(20000)) &&
      loserWalletUi.rows.some((row) => row.includes('استرداد تأمين')),
    report.wallets.ui,
  )

  const unexpected = []
  const expectedHttp = []
  const explainedConsole = []
  for (const { events } of contextEvents) {
    const expected = events.httpError.filter(expectDeposit404)
    expectedHttp.push(...expected.map((error) => ({ context: events.label, ...error })))
    const unexpectedHttp = events.httpError.filter((error) => !expectDeposit404(error))
    const consoleErrors = events.console.filter(
      (event) => event.type === 'error' && !event.text.startsWith('Failed to load resource'),
    )
    const genericErrors = events.console.filter(
      (event) => event.type === 'error' && event.text.startsWith('Failed to load resource'),
    )
    const unexplainedGeneric = genericErrors.slice(expected.length)
    explainedConsole.push(...genericErrors.slice(0, expected.length))
    if (
      consoleErrors.length ||
      unexplainedGeneric.length ||
      events.pageerror.length ||
      events.requestfailed.length ||
      unexpectedHttp.length
    ) {
      unexpected.push({
        context: events.label,
        consoleErrors: [...consoleErrors, ...unexplainedGeneric],
        pageErrors: events.pageerror,
        failedRequests: events.requestfailed,
        unexpectedHttp,
      })
    }
  }
  report.errors = {
    unexpected,
    expectedHttp,
    explainedConsole,
    warnings: contextEvents.flatMap(({ events }) =>
      events.console.filter((event) => event.type === 'warning'),
    ),
  }
  record('No unexpected console errors, page errors, or failed requests', unexpected.length === 0, report.errors)

  console.log(`\n${int.format(results.length)} checks, ${results.filter((result) => result.ok).length} passed.`)
} catch (error) {
  const failure = {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : null,
  }
  console.error(JSON.stringify(failure, null, 2))
  record('Settlement E2E script completed without throwing', false, failure)
} finally {
  await browser?.close()
  writeFileSync(
    'screenshots/settlement-e2e-report.json',
    JSON.stringify({ ...report, results }, null, 2),
  )
}

if (results.some((result) => !result.ok)) process.exitCode = 1
