/**
 * Idempotent seed script: adds 40 products & ACTIVE auctions ending in 30 days:
 *  - 8 phones (Electronics) with active bids
 *  - 6 watches (Watches) with active bids
 *  - 6 real estate (Real Estate; falls back to Home & Decor if backend not yet redeployed) with active bids
 *  - 20 random products across Electronics, Photography, Home & Decor, and Other
 *
 * Every product includes an image served from frontend /demo/*.webp (always loads cleanly).
 *
 * Usage:
 *   node scripts/seed-40.mjs
 *   API_BASE=https://your-backend.up.railway.app/api/v1 node scripts/seed-40.mjs
 */

const API_BASE = (process.env.API_BASE || 'http://127.0.0.1:8081/api/v1').replace(/\/+$/, '')
const PASSWORD = process.env.SEED_PASSWORD || 'Test1234'

const SELLER = { fullName: 'Safqa Demo Seller', email: 'seller@safqa.test', phoneNumber: '0500000001' }
const BIDDER_1 = { fullName: 'Safqa Demo Bidder', email: 'bidder@safqa.test', phoneNumber: '0500000002' }
const BIDDER_2 = { fullName: 'Safqa Demo Bidder Two', email: 'bidder2@safqa.test', phoneNumber: '0500000003' }

// 40 products: 20 core (8 phones + 6 watches + 6 real estate) + 20 random
const ITEMS = [
  // ---- 8 Phones (active bids) ----
  { title: 'iPhone 16 Pro Max 256GB', category: 'Electronics', image: '/demo/phone.webp', start: 42000, inc: 500, bids: 3, desc: 'هاتف iPhone 16 Pro Max سعة 256 جيجابايت بحالة ممتازة مع الكرتونة الأصلية.' },
  { title: 'Samsung Galaxy S25 Ultra', category: 'Electronics', image: '/demo/phone.webp', start: 39000, inc: 500, bids: 2, desc: 'هاتف سامسونج S25 Ultra سعة 512 جيجابايت، شاشة AMOLED، ضمان ساري.' },
  { title: 'Google Pixel 9 Pro', category: 'Electronics', image: '/demo/phone.webp', start: 28000, inc: 400, bids: 2, desc: 'جوجل بيكسل 9 برو كاميرا احترافية، نسخة عالمية غير مقفولة.' },
  { title: 'Xiaomi 14 Ultra 512GB', category: 'Electronics', image: '/demo/phone.webp', start: 26000, inc: 400, bids: 2, desc: 'شاومي 14 ألترا بعدسات Leica، بطارية قوية وشاحن سريع أصلي.' },
  { title: 'OnePlus 13 256GB', category: 'Electronics', image: '/demo/phone.webp', start: 24000, inc: 350, bids: 1, desc: 'ون بلس 13 معالج Snapdragon حديث وذاكرة 16GB RAM.' },
  { title: 'iPhone 15 Pro Titanium', category: 'Electronics', image: '/demo/phone.webp', start: 31000, inc: 400, bids: 3, desc: 'آيفون 15 برو تيتانيوم طبيعي، صحة البطارية 95%، بدون خدوش.' },
  { title: 'Samsung Galaxy Z Fold 6', category: 'Electronics', image: '/demo/phone.webp', start: 52000, inc: 750, bids: 2, desc: 'هاتف قابل للطي بحالة الزيرو مع قلم S Pen الأصلي.' },
  { title: 'OPPO Find X8 Pro', category: 'Electronics', image: '/demo/phone.webp', start: 25000, inc: 350, bids: 1, desc: 'أوبو فايند X8 برو بشاشة 120Hz وتصوير ليلي مميز.' },

  // ---- 6 Watches (active bids) ----
  { title: 'Rolex Datejust 41mm', category: 'Watches', image: '/demo/watch.webp', start: 180000, inc: 2500, bids: 3, desc: 'ساعة رولكس ديت جست أصلية 41 مم بالعلبة والشهادات.' },
  { title: 'Omega Seamaster Diver 300M', category: 'Watches', image: '/demo/watch.webp', start: 95000, inc: 1500, bids: 2, desc: 'ساعة أوميجا سيماستر أوتوماتيك مقاومة للماء 300 متر.' },
  { title: 'Apple Watch Ultra 2', category: 'Watches', image: '/demo/watch.webp', start: 29000, inc: 400, bids: 3, desc: 'ساعة آبل ألترا 2 تيتانيوم مع سوار Ocean الأصلي.' },
  { title: 'TAG Heuer Carrera Chrono', category: 'Watches', image: '/demo/watch.webp', start: 85000, inc: 1200, bids: 2, desc: 'تاغ هوير كاريرا كرونوغراف سويسرية أصلية بحالة ممتازة.' },
  { title: 'Tissot PRX Powermatic 80', category: 'Watches', image: '/demo/watch.webp', start: 22000, inc: 350, bids: 2, desc: 'تيسو PRX أوتوماتيك احتياطي طاقة 80 ساعة، مينا أزرق.' },
  { title: 'Garmin Fenix 8 Solar', category: 'Watches', image: '/demo/watch.webp', start: 34000, inc: 500, bids: 1, desc: 'ساعة رياضية ذكية بشحن شمسي وGPS مزدوج التردد.' },

  // ---- 6 Real Estate (active bids) ----
  { title: 'شقة فاخرة بالتجمع الخامس 180م', category: 'Real Estate', image: '/demo/rug.webp', start: 4200000, inc: 50000, bids: 2, desc: 'شقة 3 غرف نوم، تشطيب سوبر لوكس، إطلالة على حديقة، جاهزة للاستلام.' },
  { title: 'فيلا مستقلة بالشيخ زايد 350م', category: 'Real Estate', image: '/demo/rug.webp', start: 9500000, inc: 100000, bids: 2, desc: 'فيلا بمسبح خاص وحديقة 200م، كمبوند متكامل الخدمات.' },
  { title: 'شاليه بالساحل الشمالي صف أول', category: 'Real Estate', image: '/demo/rug.webp', start: 5800000, inc: 75000, bids: 1, desc: 'شاليه 120م يرى البحر مباشرة، تسليم فوري مفروش بالكامل.' },
  { title: 'مكتب إداري بالعاصمة الإدارية 95م', category: 'Real Estate', image: '/demo/rug.webp', start: 3100000, inc: 40000, bids: 2, desc: 'مكتب إداري بمنطقة الأعمال المركزية، متشطب بالتكييفات.' },
  { title: 'دوبلكس بالمعادي 260م بحديقة', category: 'Real Estate', image: '/demo/rug.webp', start: 6400000, inc: 80000, bids: 1, desc: 'دوبلكس هادئ بدجلة المعادي، 4 غرف و3 حمامات وجراج خاص.' },
  { title: 'محل تجاري بأكتوبر 70م واجهة رئيسية', category: 'Real Estate', image: '/demo/rug.webp', start: 2900000, inc: 35000, bids: 2, desc: 'محل بموقع حيوي على محور رئيسي، مناسب لكافة الأنشطة التجارية.' },

  // ---- 20 Random Products ----
  { title: 'MacBook Pro M4 14-inch', category: 'Electronics', image: '/demo/laptop.webp', start: 68000, inc: 1000, bids: 1, desc: 'ماك بوك برو M4 ذاكرة 16GB ومساحة 1TB SSD.' },
  { title: 'Dell XPS 15 OLED', category: 'Electronics', image: '/demo/laptop.webp', start: 52000, inc: 750, bids: 0, desc: 'لابتوب Dell XPS بشاشة OLED 3.5K وكارت RTX 4060.' },
  { title: 'iPad Pro M4 13-inch', category: 'Electronics', image: '/demo/laptop.webp', start: 44000, inc: 600, bids: 1, desc: 'آيباد برو شاشة Ultra Retina XDR سعة 256GB.' },
  { title: 'Sony WH-1000XM5 Headphones', category: 'Electronics', image: '/demo/headphones.webp', start: 11500, inc: 200, bids: 0, desc: 'سماعة سوني عازلة للضوضاء مع الحقيبة الأصلية.' },
  { title: 'AirPods Max Midnight', category: 'Electronics', image: '/demo/headphones.webp', start: 19500, inc: 300, bids: 1, desc: 'سماعات آبل ماكس الأصلية بصوت مكاني عالي النقاء.' },
  { title: 'Bose QuietComfort Ultra', category: 'Electronics', image: '/demo/headphones.webp', start: 13000, inc: 250, bids: 0, desc: 'سماعة Bose بعزل ضوضاء رائد وراحة فائقة للسفر.' },
  { title: 'PlayStation 5 Pro 2TB', category: 'Electronics', image: '/demo/bid-a.webp', start: 33000, inc: 500, bids: 1, desc: 'جهاز PS5 Pro مع دراع DualSense إضافي.' },
  { title: 'Nintendo Switch OLED Edition', category: 'Electronics', image: '/demo/bid-b.webp', start: 12500, inc: 200, bids: 0, desc: 'نينتندو سويتش OLED أبيض بحالة جديدة مع لعبتين.' },
  { title: 'Canon EOS R6 Mark II', category: 'Photography', image: '/demo/camera.webp', start: 72000, inc: 1000, bids: 1, desc: 'كاميرا كانون Mirrorless احترافية مع عدسة 24-105mm.' },
  { title: 'Sony A7 IV Full Frame', category: 'Photography', image: '/demo/camera.webp', start: 76000, inc: 1000, bids: 0, desc: 'سوني A7 IV بدقة 33 ميجابيكسل وتصوير 4K 60fps.' },
  { title: 'Fujifilm X-T5 Silver', category: 'Photography', image: '/demo/camera.webp', start: 54000, inc: 800, bids: 0, desc: 'كاميرا فوجي فيلم كلاسيكية بدقة 40MP مع عدسة 18-55.' },
  { title: 'DJI Mini 4 Pro Fly More', category: 'Photography', image: '/demo/camera.webp', start: 36000, inc: 500, bids: 1, desc: 'درون DJI مع 3 بطاريات وحقيبة حمل أصلية.' },
  { title: 'سجادة فارسية يدوية فاخرة', category: 'Home & Decor', image: '/demo/rug.webp', start: 18000, inc: 300, bids: 0, desc: 'سجادة صوف طبيعي منسوجة يدوياً مقاس 200×300 سم.' },
  { title: 'طقم قهوة نحاسي تراثي', category: 'Home & Decor', image: '/demo/rug.webp', start: 3500, inc: 100, bids: 0, desc: 'طقم ضيافة نحاسي مشغول يدوياً مكون من 7 قطع.' },
  { title: 'مصباح أرضي مودرن إيطالي', category: 'Home & Decor', image: '/demo/rug.webp', start: 4800, inc: 150, bids: 0, desc: 'إضاءة دافئة بتصميم إيطالي عصري لغرفة المعيشة.' },
  { title: 'كرسي مكتبي مريح Herman Style', category: 'Home & Decor', image: '/demo/rug.webp', start: 9500, inc: 200, bids: 0, desc: 'كرسي إرجونوميك شبكي بمسند رأس وظهر قابل للتعديل.' },
  { title: 'ماكينة إسبريسو منزلية 15 بار', category: 'Home & Decor', image: '/demo/bid-a.webp', start: 11000, inc: 250, bids: 0, desc: 'ماكينة قهوة ستانلس مع عصا تبخير حليب احترافية.' },
  { title: 'دراجة هوائية رياضية Aluminium', category: 'Other', image: '/demo/bid-b.webp', start: 14000, inc: 300, bids: 0, desc: 'دراجة طرق سريعة 21 سرعة بوزن خفيف وفرامل ديسك.' },
  { title: 'جيتار أكوستيك Yamaha F310', category: 'Other', image: '/demo/bid-a.webp', start: 6500, inc: 150, bids: 0, desc: 'جيتار ياماها أصلي بصوت دافئ مع حقيبة مبطنة.' },
  { title: 'حقيبة سفر ذكية Samsonite', category: 'Other', image: '/demo/bid-b.webp', start: 7800, inc: 200, bids: 0, desc: 'حقيبة متينة بقفل TSA ومنفذ شحن مدمج، مقاس كابينة.' },
]

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  if (!res.ok) {
    const err = new Error(`${method} ${path} failed (${res.status}): ${typeof json === 'string' ? json : JSON.stringify(json)}`)
    err.status = res.status
    throw err
  }
  return json
}

async function ensureUser(user) {
  try {
    await req('/auth/register', {
      method: 'POST',
      body: { ...user, password: PASSWORD, address: 'القاهرة، مصر' },
    })
    console.log(`Registered ${user.email}`)
  } catch (err) {
    if (err.status === 409) {
      console.log(`Already exists: ${user.email}`)
    } else {
      throw err
    }
  }
  const login = await req('/auth/login', {
    method: 'POST',
    body: { email: user.email, password: PASSWORD },
  })
  return login.token
}

async function ensureBalance(token, label, target) {
  const wallet = await req('/wallet', { token })
  const current = Number(wallet.availableBalance || 0)
  if (current < target) {
    await req('/wallet/topup', { method: 'POST', token, body: { amount: target - current } })
    console.log(`Topped up ${label} to ${target} EGP`)
  }
}

function toLocalIso(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

async function main() {
  console.log(`Connecting to ${API_BASE} ...`)
  const categories = await req('/products/categories')
  const hasRealEstate = categories.includes('Real Estate')
  if (!hasRealEstate) {
    console.warn('WARNING: Backend does not yet list "Real Estate". Using "Home & Decor" as fallback until backend is redeployed.')
  }

  const sellerToken = await ensureUser(SELLER)
  const bidder1Token = await ensureUser(BIDDER_1)
  const bidder2Token = await ensureUser(BIDDER_2)

  // Ensure enough wallet balance for deposits including Real Estate listings
  await ensureBalance(bidder1Token, 'bidder1', 50_000_000)
  await ensureBalance(bidder2Token, 'bidder2', 50_000_000)

  const existingActive = await req('/auctions/active?page=0&size=200')
  const existingMy = await req('/auctions/my?page=0&size=200', { token: sellerToken })
  const existingMap = new Map()
  for (const a of [...(existingActive.content || []), ...(existingMy.content || [])]) {
    existingMap.set(a.productTitle, a)
  }

  const now = new Date()
  // Backend validation requires startTime in the future; scheduler activates every 5s.
  const start = new Date(now.getTime() + 45 * 1000)
  const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) // 1 month from now

  let created = 0
  let skipped = 0
  const pendingBids = []

  for (const item of ITEMS) {
    const existingAuction = existingMap.get(item.title)
    if (existingAuction) {
      if (item.bids > 0 && (existingAuction.bidCount ?? 0) === 0) {
        pendingBids.push({ auction: existingAuction, item })
      }
      skipped++
      continue
    }

    const category = item.category === 'Real Estate' && !hasRealEstate ? 'Home & Decor' : item.category
    const product = await req('/products', {
      method: 'POST',
      token: sellerToken,
      body: {
        title: item.title,
        description: item.desc,
        category,
        images: [item.image],
      },
    })

    const deposit = Math.round(item.start * 0.1)
    const auction = await req('/auctions', {
      method: 'POST',
      token: sellerToken,
      body: {
        productId: product.id,
        startingPrice: item.start,
        minBidIncrement: item.inc,
        depositAmount: deposit,
        startTime: toLocalIso(start),
        endTime: toLocalIso(end),
      },
    })

    if (item.bids > 0) {
      pendingBids.push({ auction, item })
    }

    created++
    console.log(`[${created}/${ITEMS.length}] Created: ${item.title} (${category})`)
  }

  // Wait until startTime has passed + scheduler has activated the auctions
  const waitMs = Math.max(0, start.getTime() - Date.now()) + 8000
  if (pendingBids.length > 0 && waitMs > 0) {
    console.log(`\nWaiting ${Math.ceil(waitMs / 1000)}s for scheduler to activate auctions ...`)
    await new Promise((r) => setTimeout(r, waitMs))
  }

  // Place real bids with real deposit holds alternating between bidder1 and bidder2
  let bidsPlaced = 0
  for (const { auction, item } of pendingBids) {
    let price = item.start
    for (let i = 0; i < item.bids; i++) {
      const token = i % 2 === 0 ? bidder1Token : bidder2Token
      const amount = i === 0 ? price : price + item.inc
      await req('/bids', {
        method: 'POST',
        token,
        body: { auctionId: auction.id, amount },
      })
      price = amount
      bidsPlaced++
    }
    console.log(`  Bids placed on #${auction.id} ${item.title} — bids=${item.bids}, current=${price}`)
  }

  console.log(`\nDone! Created: ${created}, Skipped: ${skipped}, Bids placed: ${bidsPlaced}. End date: ${toLocalIso(end)}`)
}

main().catch((err) => {
  console.error('Seed failed:', err.message)
  process.exit(1)
})
