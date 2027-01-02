# Cửa hàng của Thy: a neighborhood grocery storefront

A demo ecommerce site for a small Vietnamese grocery that sells fresh coconuts, lemon soda and flowers,
built with Next.js 16, React 19, TypeScript, Tailwind CSS v4 and shadcn/ui, and deployed to Vercel. The whole interface is in Vietnamese, prices are in đồng,
and orders are paid on delivery.
The catalog, stock, carts and orders are kept in Postgres (Neon in production), read and written only by the server.

![Home page](screenshots/home-desktop.png)

| Product page | Category on mobile |
| --- | --- |
| ![Product page](screenshots/product-desktop.png) | ![Category on mobile](screenshots/category-mobile.png) |

## Run it

```bash
pnpm install
docker compose up -d            # local Postgres on port 5433, with a dev and a test database
cp .env.example .env.local      # points pnpm dev at the local dev database; set ADMIN_PASSWORD there for /admin
pnpm db:migrate                 # creates the tables and the catalog
pnpm dev        # http://localhost:5173
pnpm db:reset   # rebuild the local database from empty
pnpm build      # type-check and production build
pnpm start      # serve the production build
pnpm lint
pnpm test       # unit and component tests (Vitest)
pnpm exec playwright install chromium   # once, before the first browser test run
pnpm test:e2e   # browser tests (Playwright, builds and starts the store itself)
pnpm check      # all of the above in one go
```

## What's in it

| Route | Page |
| --- | --- |
| `/` | Home: the 2-hour delivery promise and free-delivery rule, the categories, and every product |
| `/c/:slug` | Category (`nuoc-uong`, `trai-cay`, `lam-vuon-nong-trai`): subcategory filter, sort, in-stock only, all kept in the URL |
| `/deals` | Every product with a pack on a deal |
| `/search?q=` | Search that ignores accents and case, name matches first |
| `/p/:slug` | Product page: pack choice, price and unit price, stock, quantity, similar products |
| `/cart` | Full cart with the free-delivery progress bar (a cart drawer also opens from the header) |
| `/checkout` | Name, phone, two-level Vietnamese address and an optional note; cash on delivery only |
| `/order/:code` | Order confirmation, opened by its link on any device, with the order's status |
| `/admin` | Admin pages, behind one password: orders and their status, products, packs, prices and stock, categories, and closing the store while it's updated |

Product tiles add a product's first pack straight from the grid and turn into a quantity control.

```
src/
  data/catalog.ts         the catalog's types, category colors and icons, and lookups
  store/cart.tsx          cart context over the server's cart (one pack per line, up to the stock)
  lib/db.ts               the Postgres client and the catalog read
  lib/carts.ts            the shopper's cart on the server
  lib/orders.ts           placing orders in one transaction, and reading them by link
  lib/actions.ts          the server actions the store calls
  lib/admin-actions.ts    the server actions the admin pages call, each checking the sign-in
  lib/products.ts, categories.ts   the admin pages' reads and writes
  lib/store.ts            price and unit-price formatting, discounts, delivery fee and promise, stock levels
  lib/search.ts           accent- and case-insensitive product search
  components/ProductImage photo, or a placeholder in the category color with the subcategory icon
  components/ui/          shadcn/ui components
  app/                    Next.js routes and layouts, a few lines each
  views/                  one page component per route
db/
  migrations/             the tables and the catalog, in plain SQL
  db.mjs                  applies the migrations, or resets a local database
```

## Admin pages

The admin pages at `/admin` sign in with the password in `ADMIN_PASSWORD`. Without one set, no one can sign in. A sign-in lasts 7 days, and changing the password signs every browser out.

- **Locally:** set `ADMIN_PASSWORD` in `.env.local`, then restart `pnpm dev`. The tests use their own password and don't need it.
- **On Vercel:** set `ADMIN_PASSWORD` to a long password under the project's Settings → Environment Variables, for Production and Preview, then deploy again. Keep it out of the repository and out of `.env.local`.

Five wrong passwords from one IP within 10 minutes block sign-in from that IP until the 10 minutes end. The `sign_in_tries` table has a row for each IP that tried, with its latest try in UTC. To see it on Vercel's database, open the table in Neon's console. To unblock an IP at once, delete its row there.

Nothing in the store links to `/admin`, and search engines are told not to index it.

## Design

Calm and quiet, like still water. A pale blue-green page `#EEF3F1` with near-white surfaces `#FAFCFB` and deep teal ink
`#1F3A3D`. One action color, sea green `#2F7A6B`, is used for buttons, links, focus and the free-delivery bar, and one warm
color, apricot `#F2B880`, marks deals and nothing else. Each category has its own soft tint for tiles and placeholders.
One typeface, Be Vietnam Pro, with full Vietnamese glyphs. No drop shadows and no load animations. Tokens are in `src/index.css`.

## Claude Code tooling

`.mcp.json` configures two MCP servers for Claude Code sessions in this folder:

- **shadcn**: browse and install real shadcn/ui components (`pnpm dlx shadcn@latest add <name>` also works).
- **playwright**: lets Claude open the site, take screenshots and read console errors.

## Next steps for a real store

- Product photos in object storage (set a product's `image_url` to a host in `TRUSTED_IMAGE_HOSTS`; the placeholder steps aside on its own).
- Shopper accounts, and a way to delete a shopper's personal data.
