/**
 * Adds the listings of demo-extra-listings.mjs to a hosted demo database that is in use.
 * Unlike seed-demo.mjs it deletes nothing: it only inserts, and tops up the demo bidders'
 * wallets so they can cover their deposits and pay for what they are winning.
 *
 *   DEMO_DATABASE_URL=... node scripts/add-demo-listings.mjs
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { extraActive, extraScheduled } from './demo-extra-listings.mjs'

const url = process.env.DEMO_DATABASE_URL
if (!url || !/_demo$/.test(new URL(url).pathname)) {
  console.error('Set DEMO_DATABASE_URL to a database whose name ends with "_demo".')
  process.exit(1)
}

const HOUR = 3_600_000
const NOW = Math.floor(Date.now() / 1000) * 1000
const cairo = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'medium' })
const at = (ms) => `'${cairo.format(ms)}'`
const text = (value) => `'${value.replaceAll("'", "''")}'`
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const files = readdirSync(new URL('../public/demo/products/', import.meta.url))

function sql(input) {
  const result = spawnSync('psql', ['-d', url, '-v', 'ON_ERROR_STOP=1', '-qtA', '-f', '-'], {
    input, encoding: 'utf8', env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
  })
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message)
  return result.stdout.trim()
}

const rows = [...extraActive.map((row) => ['ACTIVE', row]), ...extraScheduled.map((row) => ['SCHEDULED', row])]
const existing = sql(`SELECT COUNT(*) FROM products WHERE title IN (${rows.map(([, row]) => text(row[1])).join(',')});`)
if (existing !== '0') {
  console.error(`${existing} of these listings are already there; nothing was added.`)
  process.exit(1)
}

const users = sql("SELECT split_part(email, '@', 1), id, (EXTRACT(EPOCH FROM (now() AT TIME ZONE 'Africa/Cairo') - created_at) * 1000)::bigint FROM users WHERE email LIKE '%@safqa.test';")
  .split('\n').map((line) => line.split('|')).map(([key, id, age]) => ({ key, id: Number(id), age: Number(age) }))
const idOf = (key) => users.find((user) => user.key === key).id
// The two accounts used for presenting stay out, so they can bid on every new auction.
const crowd = users.filter((user) => /^user\d+$/.test(user.key))

const out = ['BEGIN;']
for (const [status, [slug, title, category, seller, startingPrice, increment, bidCount, hours, description]] of rows) {
  const images = files.filter((file) => new RegExp(`^${slug}-\\d+\\.webp$`).test(file)).sort()
  if (!images.length) throw new Error(`No photo for ${slug}`)
  const active = status === 'ACTIVE'
  const start = active ? NOW - (20 + Math.random() * 70) * HOUR : NOW + hours * HOUR
  const end = active ? NOW + (hours + Math.random()) * HOUR : start + 120 * HOUR
  const created = Math.min(start, NOW) - 3 * HOUR
  const deposit = Math.max(50, Math.round((startingPrice * (category === 'Real Estate' ? 0.02 : 0.1)) / 50) * 50)

  const people = crowd.filter((user) => NOW - user.age < start).sort(() => Math.random() - 0.5).slice(0, 2 + Math.ceil(bidCount / 3))
  const times = Array.from({ length: bidCount }, () => start + (NOW - 10 * 60_000 - start) * Math.random() ** 0.7).sort((a, b) => a - b)
  let price = startingPrice
  let leader = null
  const joined = new Map()
  const bids = times.map((time, index) => {
    leader = pick(people.filter((user) => user !== leader))
    if (index > 0) price += increment * pick([1, 1, 2, 2, 3])
    if (!joined.has(leader)) joined.set(leader, time - 1000)
    return `INSERT INTO bids (auction_id, bidder_id, amount, created_at) VALUES (currval('auctions_id_seq'), ${leader.id}, ${price}, ${at(time)});`
  })

  out.push(
    `INSERT INTO products (seller_id, title, description, category, created_at) VALUES (${idOf(seller)}, ${text(title)}, ${text(description)}, ${text(category)}, ${at(created - HOUR)});`,
    ...images.map((file) => `INSERT INTO product_images VALUES (currval('products_id_seq'), '/demo/products/${file}');`),
    `INSERT INTO auctions (product_id, seller_id, starting_price, current_price, min_bid_increment, deposit_amount, status, start_time, end_time, winner_id, created_at) VALUES (currval('products_id_seq'), ${idOf(seller)}, ${startingPrice}, ${price}, ${increment}, ${deposit}, '${status}', ${at(start)}, ${at(end)}, ${leader?.id ?? 'NULL'}, ${at(created)});`,
    ...bids,
  )
  for (const [user, time] of joined) {
    out.push(
      `INSERT INTO deposit_holds (user_id, auction_id, amount, status, created_at) VALUES (${user.id}, currval('auctions_id_seq'), ${deposit}, 'HELD', ${at(time)});`,
      `INSERT INTO wallet_transactions (wallet_id, type, amount, reference_id, description, created_at) SELECT id, 'HOLD', ${deposit}, currval('auctions_id_seq'), 'حجز مبلغ التأمين للمزاد رقم ' || currval('auctions_id_seq'), ${at(time)} FROM wallets WHERE user_id = ${user.id};`,
      `UPDATE wallets SET available_balance = available_balance - ${deposit}, held_balance = held_balance + ${deposit} WHERE user_id = ${user.id};`,
    )
  }
}
// Top-up = what each demo bidder still owes on auctions they lead, plus spending money.
out.push(`
CREATE TEMP TABLE topup ON COMMIT DROP AS
SELECT w.id AS wallet_id, CEIL(GREATEST(0, COALESCE(owed.total, 0) + 2000000 - w.available_balance) / 100000) * 100000 AS amount
FROM wallets w JOIN users u ON u.id = w.user_id
LEFT JOIN (SELECT winner_id, SUM(current_price - deposit_amount) AS total FROM auctions WHERE status = 'ACTIVE' GROUP BY winner_id) owed ON owed.winner_id = u.id
WHERE u.email ~ '^(user[0-9]+|bidder2?)@safqa\\.test$';
UPDATE wallets w SET available_balance = w.available_balance + t.amount FROM topup t WHERE t.wallet_id = w.id;
INSERT INTO wallet_transactions (wallet_id, type, amount, description, created_at)
SELECT wallet_id, 'TOPUP', amount, 'شحن رصيد المحفظة', ${at(NOW - 95 * HOUR)} FROM topup WHERE amount > 0;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM wallets WHERE available_balance < 0 OR held_balance < 0) THEN RAISE 'negative wallet'; END IF; END $$;
COMMIT;`)
sql(out.join('\n'))
console.log(`Added ${extraActive.length} active and ${extraScheduled.length} scheduled auctions.`)
