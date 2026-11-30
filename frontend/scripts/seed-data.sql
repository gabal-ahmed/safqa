-- Idempotent demo data for browsable auctions.
-- Variables are supplied by seed.ps1 as psql -v values (wall-clock local time).

-- Dedicated demo administrator (registered through the API, promoted here).
UPDATE users SET role = 'ADMIN' WHERE email = :'admin_email';

-- Products (all owned by the seeded seller).
INSERT INTO products (seller_id, title, description, category)
SELECT u.id, v.title, v.description, v.category
FROM users u
CROSS JOIN (VALUES
  ('Safqa Seed - Sony WH-1000XM5', 'Noise-cancelling wireless headphones in excellent condition, original box included.', 'Electronics'),
  ('Safqa Seed - Canon EOS R6', 'Mirrorless camera with 24-105mm lens, low shutter count.', 'Photography'),
  ('Safqa Seed - Vintage Persian Rug', 'Hand-knotted wool rug, 200x300 cm, restored recently.', 'Home & Decor'),
  ('Safqa Seed - MacBook Air M3', '13-inch MacBook Air, 16GB RAM, 512GB SSD, barely used.', 'Electronics'),
  ('Safqa Seed - Rolex Datejust', 'Automatic wristwatch with box and papers, serviced in 2025.', 'Watches'),
  ('Safqa Seed - iPhone 15 Pro', '256GB natural titanium, unlocked, battery health 96%.', 'Electronics'),
  ('Safqa Bid Test - Long A', 'Long-running auction for bidding and live update tests.', 'Test'),
  ('Safqa Bid Test - Long B', 'Second long-running auction for bidding tests.', 'Test'),
  ('Safqa Bid Test - Anti Sniping', 'Short auction for anti-sniping extension tests.', 'Test')
) AS v(title, description, category)
WHERE u.email = :'seller_email'
  AND NOT EXISTS (SELECT 1 FROM products existing WHERE existing.title = v.title);

-- Local generated artwork replaces any older placeholder URLs from previous seed runs.
DELETE FROM product_images pi
USING products p
WHERE pi.product_id = p.id
  AND (p.title LIKE 'Safqa Seed - %' OR p.title LIKE 'Safqa Bid Test - %')
  AND pi.image_url LIKE 'https://placehold.co/%';

INSERT INTO product_images (product_id, image_url)
SELECT p.id, v.image_url
FROM products p
JOIN (VALUES
  ('Safqa Seed - Sony WH-1000XM5', '/demo/headphones.webp'),
  ('Safqa Seed - Canon EOS R6', '/demo/camera.webp'),
  ('Safqa Seed - Vintage Persian Rug', '/demo/rug.webp'),
  ('Safqa Seed - MacBook Air M3', '/demo/laptop.webp'),
  ('Safqa Seed - Rolex Datejust', '/demo/watch.webp'),
  ('Safqa Seed - iPhone 15 Pro', '/demo/phone.webp'),
  ('Safqa Bid Test - Long A', '/demo/bid-a.webp'),
  ('Safqa Bid Test - Long B', '/demo/bid-b.webp'),
  ('Safqa Bid Test - Anti Sniping', '/demo/bid-a.webp')
) AS v(title, image_url) ON p.title = v.title
WHERE NOT EXISTS (
  SELECT 1 FROM product_images pi WHERE pi.product_id = p.id AND pi.image_url = v.image_url
);

-- Browse auctions plus three fresh ACTIVE auctions reserved for bidding tests.
INSERT INTO auctions (
  product_id, seller_id, starting_price, current_price,
  min_bid_increment, deposit_amount, status, start_time, end_time
)
SELECT p.id, u.id, v.starting_price, v.current_price,
       v.min_increment, v.deposit, v.status, v.start_time::timestamp, v.end_time::timestamp
FROM users u
CROSS JOIN (VALUES
  ('Safqa Seed - Sony WH-1000XM5', 1000::numeric, 1000::numeric, 50::numeric, 200::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_30m'::timestamp),
  ('Safqa Seed - Canon EOS R6', 4500::numeric, 4500::numeric, 100::numeric, 900::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_3h'::timestamp),
  ('Safqa Seed - Vintage Persian Rug', 2200::numeric, 2200::numeric, 100::numeric, 440::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_1d'::timestamp),
  ('Safqa Seed - MacBook Air M3', 3800::numeric, 3800::numeric, 150::numeric, 760::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_2d'::timestamp),
  ('Safqa Seed - Rolex Datejust', 12000::numeric, 12000::numeric, 500::numeric, 2400::numeric, 'SCHEDULED', :'t_scheduled_start'::timestamp, :'t_scheduled_end'::timestamp),
  ('Safqa Seed - iPhone 15 Pro', 3000::numeric, 3350::numeric, 100::numeric, 600::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_6h'::timestamp),
  ('Safqa Bid Test - Long A', 5000::numeric, 5000::numeric, 100::numeric, 500::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_bidtest_3d'::timestamp),
  ('Safqa Bid Test - Long B', 7500::numeric, 7500::numeric, 200::numeric, 750::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_bidtest_3d'::timestamp),
  ('Safqa Bid Test - Anti Sniping', 4000::numeric, 4000::numeric, 100::numeric, 400::numeric, 'ACTIVE', :'t_start'::timestamp, :'t_end_bidtest_3m'::timestamp)
) AS v(title, starting_price, current_price, min_increment, deposit, status, start_time, end_time)
JOIN products p ON p.title = v.title
WHERE u.email = :'seller_email'
  AND NOT EXISTS (SELECT 1 FROM auctions a WHERE a.product_id = p.id);

-- Bid history on the iPhone auction; all bids come from the seeded bidder.
INSERT INTO bids (auction_id, bidder_id, amount, created_at)
SELECT a.id, u.id, v.amount, v.created_at::timestamp
FROM auctions a
JOIN products p ON p.id = a.product_id
JOIN users u ON u.email = :'bidder_email'
CROSS JOIN (VALUES
  (3100::numeric, :'t_bid_1'::timestamp),
  (3200::numeric, :'t_bid_2'::timestamp),
  (3350::numeric, :'t_bid_3'::timestamp)
) AS v(amount, created_at)
WHERE p.title = 'Safqa Seed - iPhone 15 Pro'
  AND NOT EXISTS (SELECT 1 FROM bids b WHERE b.auction_id = a.id AND b.amount = v.amount);

UPDATE auctions a
SET current_price = 3350
FROM products p
WHERE a.product_id = p.id
  AND p.title = 'Safqa Seed - iPhone 15 Pro'
  AND a.current_price <> 3350;

-- The three bidding-test auctions are reusable fixtures: each seed run clears
-- their bid history and deposit holds, then gives them fresh end times without
-- creating duplicates.
DELETE FROM deposit_holds dh
USING auctions a
JOIN products p ON p.id = a.product_id
WHERE dh.auction_id = a.id
  AND p.title LIKE 'Safqa Bid Test - %';

DELETE FROM bids b
USING auctions a
JOIN products p ON p.id = a.product_id
WHERE b.auction_id = a.id
  AND p.title LIKE 'Safqa Bid Test - %';

UPDATE auctions a
SET status = 'ACTIVE',
    current_price = a.starting_price,
    winner_id = NULL,
    end_time = CASE
      WHEN p.title = 'Safqa Bid Test - Anti Sniping' THEN :'t_end_bidtest_3m'::timestamp
      ELSE :'t_end_bidtest_3d'::timestamp
    END
FROM products p
WHERE a.product_id = p.id
  AND p.title LIKE 'Safqa Bid Test - %';
