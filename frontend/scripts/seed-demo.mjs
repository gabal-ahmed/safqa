/**
 * Fills a dedicated demo database with a believable, internally consistent marketplace:
 * users, wallets, live/scheduled/finished auctions, bid history and a matching ledger.
 *
 * It WIPES the target database first, so it only accepts names ending in "_demo".
 * Accounts are registered through the running API (which hashes the passwords), then
 * history is written in one SQL transaction because the API cannot create past events.
 *
 *   node scripts/seed-demo.mjs
 *
 * For a hosted database set DEMO_DATABASE_URL (needs a local psql) and DEMO_ADMIN_PASSWORD.
 *
 * Env: API_BASE, DEMO_DB (safqa_demo), DEMO_CONTAINER (safqa-postgres), DEMO_DB_USER (postgres)
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { devNull } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { extraActive, extraScheduled } from './demo-extra-listings.mjs'

const API_BASE = (process.env.API_BASE || 'http://127.0.0.1:8081/api/v1').replace(/\/+$/, '')
const DATABASE_URL = process.env.DEMO_DATABASE_URL
const DB = DATABASE_URL ? new URL(DATABASE_URL).pathname.slice(1) : process.env.DEMO_DB || 'safqa_demo'
const CONTAINER = process.env.DEMO_CONTAINER || 'safqa-postgres'
const DB_USER = process.env.DEMO_DB_USER || 'postgres'
const PASSWORD = 'Test1234'
const ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD || PASSWORD
const COMMISSION = 0.03

if (!/^[a-z0-9_]+_demo$/.test(DB)) {
  console.error(`Refusing to wipe "${DB}": the demo database name must end with "_demo".`)
  process.exit(1)
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const NOW = Math.floor(Date.now() / 1000) * 1000

/** Small seeded generator, so every run tells the same story. */
let randomState = 20261224
function random() {
  randomState = (randomState + 0x6d2b79f5) | 0
  let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (list) => list[Math.floor(random() * list.length)]

// ---------------------------------------------------------------- people (fictional)
const people = [
  { key: 'admin', name: 'مدير المنصة', email: 'admin@safqa.test', joined: 60, role: 'ADMIN' },
  { key: 'seller', name: 'معرض النيل', email: 'seller@safqa.test', joined: 55 },
  { key: 'bidder', name: 'كريم عادل', email: 'bidder@safqa.test', joined: 48 },
  { key: 'bidder2', name: 'سارة مجدي', email: 'bidder2@safqa.test', joined: 46 },
  { key: 'estate', name: 'دار العمران للعقارات', email: 'estate@safqa.test', joined: 52 },
  { key: 'motors', name: 'أوتو القاهرة', email: 'motors@safqa.test', joined: 50 },
  { key: 'antiques', name: 'بيت التحف', email: 'antiques@safqa.test', joined: 44 },
  { key: 'late', name: 'هاني فؤاد', email: 'late@safqa.test', joined: 20 },
  ...[
    'منى الشريف', 'يوسف حمدي', 'نورهان سعيد', 'طارق لطفي', 'هبة منصور', 'عمر الجندي',
    'ياسمين رأفت', 'مصطفى كامل', 'دينا فاروق', 'حسام البدري', 'ريم عبد الله', 'شريف نبيل',
  ].map((name, index) => ({
    key: `u${index}`,
    name,
    email: `user${index + 1}@safqa.test`,
    joined: [42, 39, 35, 33, 30, 26, 22, 18, 12, 9, 5, 2][index],
  })),
]
const crowd = people.filter((p) => /^(u\d+|bidder2?)$/.test(p.key))

// ---------------------------------------------------------------- listings
// [photo, title, category, seller, start price, increment, bids, hours until the end, description]
const active = [
  ['iphone-13-pro', 'iPhone 13 Pro أزرق 256 جيجا', 'Electronics', 'seller', 24000, 250, 14, 0.8, 'بحالة ممتازة وصحة البطارية 91%. معه العلبة الأصلية وكابل الشحن، وبدون أي خدوش على الشاشة.'],
  ['rolex-datejust', 'Rolex Datejust ستيل وذهب', 'Watches', 'antiques', 310000, 5000, 11, 2.2, 'ساعة أوتوماتيك مقاس 36 مم بمينا رمادي وسوار جوبيليه. تشمل العلبة وشهادة الضمان وفاتورة آخر صيانة.'],
  ['macbook-pro', 'MacBook Pro 14 رمادي فلكي', 'Electronics', 'seller', 62000, 500, 9, 5.5, 'شاشة 14 بوصة، ذاكرة 16 جيجا ومساحة 512 جيجا. استخدام مكتبي خفيف لمدة عام واحد.'],
  ['kawasaki', 'Kawasaki Z800 موديل 2016', 'Other', 'motors', 285000, 3000, 8, 9, 'محرك 806 سي سي، قطعت 21 ألف كيلومتر. رخصة سارية والإطارات بحالة جيدة جداً.'],
  ['leica-m3', 'كاميرا Leica M3 كلاسيكية', 'Photography', 'antiques', 78000, 1000, 10, 13, 'كاميرا أفلام 35 مم من الخمسينيات مع عدسة أصلية. الغالق يعمل على جميع السرعات.'],
  ['airpods-max', 'سماعة AirPods Max فضي', 'Electronics', 'seller', 14500, 200, 7, 19, 'عزل ضوضاء ممتاز وصوت محيطي. الوسائد نظيفة ومعها الحافظة الأصلية.'],
  ['eames', 'كرسي استرخاء جلد مع مسند قدم', 'Home & Decor', 'antiques', 26000, 500, 6, 23, 'كرسي بتصميم الخمسينيات الشهير، جلد أسود وخشب ورد. مريح ومناسب لركن القراءة.'],
  ['oud', 'عود شرقي مطعّم بالصدف', 'Other', 'antiques', 9500, 200, 8, 27, 'صناعة يدوية بوجه من خشب السبروس وزخارف صدف. صوت دافئ ومضبوط وجاهز للعزف.'],
  ['charger', 'Dodge Charger SXT أزرق', 'Other', 'motors', 1450000, 15000, 6, 31, 'محرك V6 ودفع خلفي، 48 ألف كيلومتر. فحص كامل متاح قبل الاستلام.'],
  ['ipad-mini', 'iPad Mini 64 جيجا ستارلايت', 'Electronics', 'seller', 16500, 200, 5, 36, 'الجيل السادس مع واي فاي. يأتي بجراب حماية وشاشة بدون خدوش.'],
  ['villa-pool', 'فيلا بمسبح خاص في الشيخ زايد', 'Real Estate', 'estate', 14500000, 100000, 7, 41, 'مساحة 420 متراً على ثلاثة طوابق: خمس غرف نوم، حديقة ومسبح، وجراج لسيارتين.'],
  ['rolex-submariner', 'Rolex Submariner مينا أسود', 'Watches', 'antiques', 520000, 5000, 5, 47, 'ساعة غوص 40 مم مقاومة للماء حتى 300 متر، بإطار سيراميك. العلبة والأوراق متوفرة.'],
  ['drone', 'درون تصوير بكاميرا 4K', 'Photography', 'seller', 21000, 300, 4, 50, 'مدة طيران 28 دقيقة مع بطاريتين إضافيتين وحقيبة ظهر. لم تتعرض لأي سقوط.'],
  ['sofa', 'كنبة ثلاث مقاعد خشب وقماش', 'Home & Decor', 'antiques', 18500, 300, 5, 55, 'هيكل خشب زان وقماش كتان أبيض قابل للفك والغسيل. الطول 230 سم.'],
  ['zenbook-duo', 'ASUS ZenBook Duo بشاشتين', 'Electronics', 'seller', 48000, 500, 3, 61, 'شاشة OLED أساسية وشاشة لمس ثانوية. معالج Core i7 وذاكرة 16 جيجا.'],
  ['apartment-bright', 'شقة 180 متراً بالتجمع الخامس', 'Real Estate', 'estate', 6200000, 50000, 6, 66, 'ثلاث غرف نوم وحمامان ومطبخ مجهز. واجهة بحرية وتشطيب كامل واستلام فوري.'],
  ['chrono-leather', 'ساعة كرونوغراف بسوار جلد بني', 'Watches', 'antiques', 42000, 500, 4, 70, 'مينا أبيض بعرض أطوار القمر والتقويم. السوار جلد طبيعي بحالة الجديد.'],
  ['gamepad', 'ذراع تحكم لاسلكية زرقاء', 'Electronics', 'seller', 1800, 50, 6, 74, 'اهتزاز مزدوج ولوحة لمس. تعمل مع الجهاز والكمبيوتر، ومعها كابل الشحن.'],
  ['rug', 'سجادة صوف منسوجة يدوياً', 'Home & Decor', 'antiques', 22000, 400, 4, 78, 'مقاس 200×300 سم بنقوش ذهبية وشراشيب قطنية. نُظفت تنظيفاً احترافياً.'],
  ['scooter', 'سكوتر 400 سي سي رمادي', 'Other', 'motors', 165000, 2000, 3, 84, 'اقتصادي في استهلاك الوقود ومساحة تخزين كبيرة أسفل المقعد. صيانة منتظمة.'],
  ['galaxy-tab-s8', 'Samsung Galaxy Tab S8 مع القلم', 'Electronics', 'seller', 19500, 250, 3, 90, 'شاشة 12.4 بوصة وذاكرة 128 جيجا. القلم الأصلي ولوحة المفاتيح ضمن العرض.'],
  ['chalet', 'شاليه على البحر بالساحل الشمالي', 'Real Estate', 'estate', 7800000, 75000, 4, 96, 'صف أول على البحر، غرفتا نوم وتراس واسع. مفروش بالكامل وجاهز للصيف.'],
  ['fuji-xpro', 'كاميرا Fujifilm X-Pro', 'Photography', 'seller', 39000, 500, 3, 101, 'تصميم كلاسيكي مع عدسة 35 مم. عدد مرات الغالق أقل من 12 ألفاً.'],
  ['red-chair', 'كرسي مكتب أحمر دوّار', 'Home & Decor', 'antiques', 5200, 100, 3, 106, 'قماش صوف أحمر وقاعدة ألومنيوم بعجلات. ارتفاع المقعد قابل للتعديل.'],
  ['longines', 'Longines كرونوغراف ستيل', 'Watches', 'antiques', 88000, 1000, 2, 112, 'مينا أسود بأرقام رومانية وسوار ستيل. حركة أوتوماتيك ظاهرة من الخلف.'],
  ['xps-13', 'Dell XPS 13 معدني', 'Electronics', 'seller', 33000, 400, 2, 118, 'وزن 1.2 كيلو فقط، شاشة بلا حواف ومعالج الجيل العاشر. بطارية تكفي يوم عمل.'],
  ['office', 'مكتب إداري بالعاصمة الإدارية', 'Real Estate', 'estate', 4100000, 40000, 2, 124, 'مساحة 140 متراً مقسمة بحوائط زجاجية، مع غرفة اجتماعات ومطبخ صغير.'],
  ['guitar', 'جيتار أكوستيك 12 وتراً', 'Other', 'antiques', 7400, 150, 2, 130, 'جيتار Yamaha من السبعينيات بصوت غني. أوتار جديدة وحقيبة صلبة.'],
  ['apple-watch', 'Apple Watch ذهبي بسوار رياضي', 'Watches', 'seller', 6800, 100, 0, 136, 'مقاس 40 مم مع قياس نبضات القلب. الشاحن المغناطيسي مرفق.'],
  ['table-lamp', 'أباجورة مكتب بقاعدة منحوتة', 'Home & Decor', 'antiques', 2400, 100, 0, 142, 'قاعدة بلون برونزي وغطاء قماش بلون عسلي. إضاءة دافئة لغرفة المعيشة.'],
  ['echo-plus', 'مكبر صوت ذكي Echo Plus', 'Electronics', 'seller', 3900, 100, 0, 150, 'تحكم صوتي في الإضاءة والموسيقى. بحالة الجديد مع الشاحن.'],
  ['camera-olympus', 'كاميرا Olympus بيضاء صغيرة', 'Photography', 'seller', 12500, 200, 0, 158, 'كاميرا بدون مرآة خفيفة ومناسبة للسفر، مع عدسة 14-42 مم.'],
]
// Same fields, but the last number is hours until the START (each runs for two days).
const scheduled = [
  ['villa-white', 'فيلا بيضاء بإطلالة على البحر الأحمر', 'Real Estate', 'estate', 18500000, 150000, 0, 5, 'أربع غرف نوم ومسبح لا نهائي وتراس علوي. خمس دقائق من المارينا.'],
  ['rolex-cellini', 'Rolex Cellini ذهب وردي', 'Watches', 'antiques', 415000, 5000, 0, 20, 'ساعة رسمية بمينا أسود وعقرب تاريخ مستقل، بسوار جلد تمساح.'],
  ['chrysler', 'Chrysler 300 عنابي', 'Other', 'motors', 1180000, 10000, 0, 30, 'فئة Touring بمقاعد جلد وفتحة سقف. المالك الأول.'],
  ['matebook', 'Huawei MateBook X Pro', 'Electronics', 'seller', 36500, 400, 0, 44, 'شاشة لمس 3K وهيكل معدني نحيف. ذاكرة 16 جيجا.'],
]
// Same fields, but the last number is DAYS since the end, plus the winner.
const completed = [
  ['iphone-x', 'iPhone X أسود 64 جيجا', 'Electronics', 'seller', 7500, 100, 8, 27, 'بحالة جيدة جداً مع بطارية جديدة.', 'u0'],
  ['iwc-ingenieur', 'IWC Ingenieur ستيل', 'Watches', 'antiques', 145000, 2000, 7, 4, 'مينا أسود وحركة أوتوماتيك، مع العلبة.', 'u3'],
  ['plant-stand', 'حامل نباتات معدني', 'Home & Decor', 'antiques', 900, 50, 5, 22, 'حامل حديد مطلي مع أصيص رمادي.', 'u4'],
  ['camera-black', 'كاميرا بدون مرآة مع عدسة 18-55', 'Photography', 'seller', 31000, 400, 9, 19, 'دقة 26 ميجابكسل وتصوير 4K.', 'bidder'],
  ['yoga', 'Lenovo Yoga 920 فضي', 'Electronics', 'seller', 21000, 300, 6, 17, 'لابتوب قابل للطي بشاشة لمس.', 'u5'],
  ['gold-watch', 'ساعة ذهبية بمينا أزرق', 'Watches', 'antiques', 18500, 250, 8, 14, 'طلاء ذهب وسوار ستيل نحيف.', 'bidder2'],
  ['bed', 'سرير مزدوج خشب كرز', 'Home & Decor', 'antiques', 24000, 400, 7, 12, 'مقاس 180×200 سم مع المرتبة.', 'u2'],
  ['galaxy-s10', 'Samsung Galaxy S10 بلس', 'Electronics', 'seller', 9800, 150, 9, 10, 'سعة 128 جيجا مع الشاحن السريع.', 'u6'],
  ['camera-zoom', 'كاميرا Olympus مع عدسة تقريب', 'Photography', 'seller', 44000, 500, 10, 8, 'هيكل مقاوم للأتربة ورذاذ الماء مع مقبض بطارية.', 'u1'],
  ['shop', 'محل تجاري مجهز بمدينة نصر', 'Real Estate', 'estate', 3200000, 30000, 8, 24, 'مساحة 65 متراً بواجهة زجاجية وديكور كامل.', 'u7'],
  ['airpods', 'AirPods الجيل الثالث', 'Electronics', 'seller', 4800, 100, 11, 5, 'علبة شحن لاسلكي وصوت محيطي.', 'u8'],
  ['sunglasses', 'نظارة شمس كلاسيكية', 'Other', 'antiques', 3100, 50, 9, 3, 'إطار بني وعدسات خضراء مستقطبة.', 'u4'],
  ['homepod-mini', 'HomePod Mini رمادي', 'Electronics', 'seller', 4200, 100, 12, 2, 'صوت محيطي 360 درجة.', 'u9'],
  ['apartment-studio', 'استوديو 75 متراً بالمعادي', 'Real Estate', 'estate', 2350000, 25000, 10, 16, 'أرضيات باركيه وإضاءة طبيعية، دور ثالث بمصعد.', 'u3'],
]
const others = [
  { status: 'PENDING_PAYMENT', row: ['oppo-f19', 'OPPO F19 Pro أسود', 'Electronics', 'seller', 8200, 100, 5, 1.5, 'سعة 128 جيجا وشحن سريع.', 'late'] },
  { status: 'ENDED', row: ['villa-garden', 'فيلا مودرن بحديقة في أكتوبر', 'Real Estate', 'estate', 21000000, 200000, 0, 7, 'تصميم زجاجي على قطعة أرض 700 متر.'] },
  { status: 'CANCELLED', row: ['guitar', 'جيتار للمبتدئين', 'Other', 'antiques', 3000, 100, 0, 4, 'ألغاه البائع قبل أول مزايدة.'] },
]

// ---------------------------------------------------------------- helpers
const photoDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'demo', 'products')
const photoFiles = readdirSync(photoDir)
function photos(slug) {
  const found = photoFiles.filter((file) => new RegExp(`^${slug}-\\d+\\.webp$`).test(file)).sort()
  if (found.length === 0) throw new Error(`No demo photo for ${slug}`)
  return found.map((file) => `/demo/products/${file}`)
}

const cairo = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'medium',
})
/** The backend stores LocalDateTime values in Cairo wall-clock time. */
const at = (ms) => `'${cairo.format(ms)}'`
const text = (value) => `'${String(value).replaceAll("'", "''")}'`
const money = (value) => (Math.round(value * 10_000) / 10_000).toFixed(4)

function psql(args, input) {
  const options = ['-v', 'ON_ERROR_STOP=1', '-q']
  const env = { ...process.env, PGCLIENTENCODING: 'UTF8' }
  // Remote: the URL already names the database, so the "-d name" pair is dropped.
  const result = DATABASE_URL
    ? spawnSync('psql', ['-d', DATABASE_URL, ...options, ...args.slice(2).map((arg) => (arg === '/dev/null' ? devNull : arg))], { input, encoding: 'utf8', env })
    : spawnSync('docker', ['exec', '-i', CONTAINER, 'psql', '-U', DB_USER, ...options, ...args], { input, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'psql failed')
  return result.stdout.trim()
}

async function registerEveryone() {
  for (const [index, person] of people.entries()) {
    const response = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: person.name,
        email: person.email,
        password: person.role === 'ADMIN' ? ADMIN_PASSWORD : PASSWORD,
        phoneNumber: `0100000${String(index + 1).padStart(4, '0')}`,
        address: 'القاهرة، مصر',
      }),
    })
    if (!response.ok) throw new Error(`Register ${person.email}: ${response.status} ${await response.text()}`)
    person.id = (await response.json()).userId
    if (index === 0 && psql(['-d', DB, '-tA', '-c', 'SELECT COUNT(*) FROM users']) !== '1') {
      throw new Error(`The backend at ${API_BASE} is not using database "${DB}". Run dev-down.ps1, then dev-up.ps1 -Demo.`)
    }
  }
}

// ---------------------------------------------------------------- simulation
const byKey = () => Object.fromEntries(people.map((person) => [person.key, person]))

function simulate() {
  const person = byKey()
  const auctions = []
  const bids = []
  const holds = []
  /** Wallet events: `available` and `held` are the balance changes of one ledger row. */
  const ledger = []
  const post = (owner, time, type, amount, available, held, auctionId, description) =>
    ledger.push({ owner, time, type, amount, available, held, auctionId, description })

  function addAuction(row, status, start, end, winnerKey) {
    const [slug, title, category, sellerKey, startingPrice, increment, bidCount, , description] = row
    const id = auctions.length + 1
    const seller = person[sellerKey]
    const deposit = Math.max(50, Math.round((startingPrice * (category === 'Real Estate' ? 0.02 : 0.1)) / 50) * 50)

    const lastBidLimit = Math.min(end - 20 * MINUTE, NOW - 4 * MINUTE)
    const eligible = crowd.filter((p) => p.key !== sellerKey && NOW - p.joined * DAY < start)
    const participants = [...eligible].sort(() => random() - 0.5).slice(0, 2 + Math.ceil(bidCount / 3))
    if (winnerKey && !participants.includes(person[winnerKey])) participants[0] = person[winnerKey]

    // Bids cluster toward the end of the window, as real auctions do.
    const times = Array.from({ length: bidCount }, () => start + (lastBidLimit - start) * random() ** 0.6)
      .sort((a, b) => a - b)
    const order = []
    for (let i = bidCount - 1; i >= 0; i--) {
      const next = order[0]
      const choices = participants.filter((p) => p !== next)
      order.unshift(i === bidCount - 1 && winnerKey ? person[winnerKey] : pick(choices))
    }

    let price = startingPrice
    const joined = new Set()
    order.forEach((bidder, index) => {
      if (index > 0) price += increment * pick([1, 1, 1, 2, 2, 3])
      const time = times[index]
      if (!joined.has(bidder)) {
        joined.add(bidder)
        post(bidder, time - 1000, 'HOLD', deposit, -deposit, deposit, id, `حجز مبلغ التأمين للمزاد رقم ${id}`)
      }
      bids.push({ auctionId: id, bidder, amount: price, time })
    })
    const leader = order.at(-1) ?? null

    for (const bidder of joined) {
      const settled = status === 'COMPLETED'
      let hold = 'HELD'
      if (settled && bidder === leader) {
        hold = 'APPLIED'
        const remaining = price - deposit
        post(bidder, end + 4000, 'SETTLEMENT', price, -remaining, -deposit, id,
          `تسوية قيمة الفوز بالمزاد رقم ${id} (تأمين: ${deposit} + مدفوع: ${remaining})`)
      } else if (settled) {
        hold = 'RELEASED'
        post(bidder, end + 5000, 'UNHOLD', deposit, deposit, -deposit, id, `فك حجز مبلغ التأمين للمزاد رقم ${id}`)
      }
      holds.push({ auctionId: id, bidder, amount: deposit, status: hold, time: bids.find((b) => b.auctionId === id && b.bidder === bidder).time })
    }
    if (status === 'COMPLETED') {
      const fee = price * COMMISSION
      post(seller, end + 4000, 'PAYOUT', price - fee, price - fee, 0, id, `مستحقات بيع المزاد رقم ${id} بعد خصم عمولة المنصة`)
      post(seller, end + 4000, 'COMMISSION', fee, 0, 0, id, `عمولة المنصة من المزاد رقم ${id} (3.00%)`)
    }

    auctions.push({
      id, slug, title, category, description, seller, startingPrice, increment, deposit, status,
      price, start, end, winner: leader, created: start - 3 * HOUR,
    })
  }

  for (const row of completed) {
    const end = NOW - row[7] * DAY - Math.floor(random() * 6) * HOUR
    addAuction(row, 'COMPLETED', end - 3 * DAY, end, row[9])
  }
  for (const { status, row } of others) {
    const end = NOW - row[7] * DAY
    addAuction(row, status, end - 2 * DAY, end, row[9])
  }
  for (const row of [...active, ...extraActive]) {
    const end = NOW + row[7] * HOUR
    addAuction(row, 'ACTIVE', Math.max(NOW - 5 * DAY, Math.min(end - 7 * DAY, NOW - 36 * HOUR)), end)
  }
  for (const row of [...scheduled, ...extraScheduled]) {
    const start = NOW + row[7] * HOUR
    addAuction(row, 'SCHEDULED', start, start + 2 * DAY)
    auctions.at(-1).created = NOW - 6 * HOUR
  }

  // Opening top-ups are sized so that no balance ever goes negative.
  const wallets = people.map((owner) => {
    const events = ledger.filter((entry) => entry.owner === owner).sort((a, b) => a.time - b.time)
    let running = 0
    let lowest = 0
    for (const entry of events) {
      running += entry.available
      lowest = Math.min(lowest, running)
    }
    let opening = 0
    if (owner.key === 'late') {
      opening = -lowest + 500 // Enough for the deposit only, so the payment stays pending.
    } else if (crowd.includes(owner)) {
      // Enough to also pay for the running auctions this bidder leads.
      const owed = auctions.filter((a) => a.status === 'ACTIVE' && a.winner === owner)
        .reduce((sum, a) => sum + a.price - a.deposit, 0)
      opening = Math.ceil((-lowest + owed + 60_000) / 10_000) * 10_000
    }
    if (opening > 0) {
      const time = NOW - owner.joined * DAY + 2 * HOUR
      post(owner, time, 'TOPUP', opening, opening, 0, null, 'شحن رصيد المحفظة')
    }
    return {
      owner,
      available: opening + running,
      held: events.reduce((sum, entry) => sum + entry.held, 0),
    }
  })
  ledger.sort((a, b) => a.time - b.time)
  bids.sort((a, b) => a.time - b.time)

  for (const wallet of wallets) {
    if (wallet.available < 0 || wallet.held < 0) throw new Error(`Negative wallet for ${wallet.owner.email}`)
  }
  return { auctions, bids, holds, ledger, wallets }
}

function toSql({ auctions, bids, holds, ledger, wallets }) {
  const insert = (table, columns, rows) =>
    rows.length ? `INSERT INTO ${table} (${columns}) VALUES\n${rows.map((r) => `(${r.join(', ')})`).join(',\n')};` : ''
  const walletOf = (owner) => `(SELECT id FROM wallets WHERE user_id = ${owner.id})`

  return [
    'BEGIN;',
    ...people.map((p) =>
      `UPDATE users SET role = '${p.role ?? 'USER'}', created_at = ${at(NOW - p.joined * DAY)} WHERE id = ${p.id};`),
    ...wallets.map((w) =>
      `UPDATE wallets SET available_balance = ${money(w.available)}, held_balance = ${money(w.held)} WHERE user_id = ${w.owner.id};`),
    insert('products', 'id, seller_id, title, description, category, created_at', auctions.map((a) =>
      [a.id, a.seller.id, text(a.title), text(a.description), text(a.category), at(a.created - HOUR)])),
    insert('product_images', 'product_id, image_url', auctions.flatMap((a) =>
      photos(a.slug).map((url) => [a.id, text(url)]))),
    insert('auctions', 'id, product_id, seller_id, starting_price, current_price, min_bid_increment, deposit_amount, status, start_time, end_time, winner_id, created_at', auctions.map((a) =>
      [a.id, a.id, a.seller.id, money(a.startingPrice), money(a.price), money(a.increment), money(a.deposit), text(a.status), at(a.start), at(a.end), a.winner?.id ?? 'NULL', at(a.created)])),
    insert('bids', 'auction_id, bidder_id, amount, created_at', bids.map((b) =>
      [b.auctionId, b.bidder.id, money(b.amount), at(b.time)])),
    insert('deposit_holds', 'user_id, auction_id, amount, status, created_at', holds.map((h) =>
      [h.bidder.id, h.auctionId, money(h.amount), text(h.status), at(h.time)])),
    insert('wallet_transactions', 'wallet_id, type, amount, reference_id, description, created_at', ledger.map((l) =>
      [walletOf(l.owner), text(l.type), money(l.amount), l.auctionId ?? 'NULL', text(l.description), at(l.time)])),
    "SELECT setval('products_id_seq', (SELECT MAX(id) FROM products));",
    "SELECT setval('auctions_id_seq', (SELECT MAX(id) FROM auctions));",
    'COMMIT;',
  ].join('\n')
}

async function main() {
  const reachable = await fetch(`${API_BASE}/auctions/active?page=0&size=1`).then((r) => r.ok, () => false)
  if (!reachable) throw new Error(`Backend is not answering at ${API_BASE}.`)

  console.log(`Resetting ${DB} ...`)
  psql(['-d', DB, '-c', 'TRUNCATE wallet_transactions, deposit_holds, bids, auctions, product_images, products, wallets, users RESTART IDENTITY CASCADE'])
  await registerEveryone()

  const world = simulate()
  psql(['-d', DB, '-o', '/dev/null', '-f', '-'], toSql(world))

  const count = (status) => world.auctions.filter((a) => a.status === status).length
  console.log(`Users: ${people.length}, bids: ${world.bids.length}, ledger rows: ${world.ledger.length}`)
  console.log(`Auctions: ${count('ACTIVE')} active, ${count('SCHEDULED')} scheduled, ${count('COMPLETED')} completed, ${others.length} other`)
  console.log(`Log in with seller@safqa.test, bidder@safqa.test or bidder2@safqa.test (password ${PASSWORD}).`)
  console.log(`Admin: admin@safqa.test (${ADMIN_PASSWORD === PASSWORD ? `password ${PASSWORD}` : 'password from DEMO_ADMIN_PASSWORD'}).`)
}

main().catch((error) => {
  console.error(`Demo seed failed: ${error.message}`)
  process.exit(1)
})
