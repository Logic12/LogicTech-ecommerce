# LogicTech ReSale — Next.js 15 · Sanity · Paystack

Premium storefront for LogicTech ReSale: curated laptops, desktops, monitors, components and accessories, delivered across Ghana.

## Upgrading from an earlier version

**Extract each new version into a fresh folder** — don't unzip over the old one. Old page files left behind
(e.g. `app/page.jsx`) override the new pages and render old markup against the new stylesheet.

1. Extract the zip to a new folder.
2. Copy your `.env.local` across from the old folder.
3. `npm install` → `npm run dev`

If you've already extracted over an old folder, `npm run dev` will stop and list the leftover files.
Run `npm run clean:legacy` to remove them (it only deletes the exact v2.0 files it lists), then `npm run dev` again.

## Run locally

1. Node.js 20.9+ → `npm install`
2. `cp .env.example .env.local` and fill it in (see below)
3. `npm run dev` → http://localhost:3000

**In development only**, when Sanity isn't configured or your dataset has no products yet, the storefront shows the **demo catalogue** (`data/products.js`) and logs a warning. In production demo products are never shown or sold: an empty dataset shows an "arriving soon" state, a missing Sanity project ID shows an empty store, and checkout refuses to start without Sanity.

Testing on your phone: open `http://<your-computer's-IP>:3000` on the same Wi-Fi. If your IP isn't `192.168.100.11`, update `allowedDevOrigins` in `next.config.mjs`.

Brand name, tagline and description live in `lib/brand.js`. Icons: `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`, `public/icon-192.png`, `public/icon-512.png`.

## Environment

| Variable | Needed for | Notes |
|---|---|---|
| `NEXT_PUBLIC_SANITY_PROJECT_ID` / `_DATASET` | Catalogue + `/studio` | Public. Add your domains to Sanity CORS. |
| `SANITY_API_READ_WRITE_TOKEN` | Orders, stock, tracking | **Server-only** Editor token. Create a new one (rotate the old one). |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ORDER_ALERT_EMAIL` | Order emails | See *Order alerts* below. |
| `CALLMEBOT_RECIPIENTS` | WhatsApp alerts | `number:key,number:key` — see *Order alerts*. |
| `PAYSTACK_SECRET_KEY` | Checkout + webhook | Use `sk_test_…` until you've tested end-to-end. Also used to verify webhook signatures. |
| `NEXT_PUBLIC_SITE_URL` | Paystack callback, sitemap, OG URLs | Locally `http://localhost:3000`. **On Vercel: your live `https://` address, or leave it out** — never the localhost value (it's ignored there, with a warning in the logs). Changing it needs a redeploy. |

> ⚠️ **Never commit or zip `.env.local`.** If a real token has ever been shared in a zip or chat, rotate it in Sanity → API → Tokens.

Paystack webhook URL: `https://YOUR_DOMAIN/api/paystack/webhook`

## Project structure

```
app/
  layout.jsx                 Root: fonts (next/font), theme boot script, global styles
  icon.svg favicon.ico apple-icon.png manifest.js   Browser/app icons
  globals.scss               @use entry for /styles
  not-found.jsx  robots.js  sitemap.js
  (store)/                   Route group with store chrome (header, drawer, footer)
    track/page.jsx           Order tracking (reference + email)
    layout.jsx  template.jsx  loading.jsx  error.jsx
    page.jsx                 Home: hero carousel, collection, ticker, editorial, bento
    shop/page.jsx            Search, category filter, sort
    product/[id]/page.jsx    Gallery, buy box, specs, related, JSON-LD, metadata
    cart/  checkout/  payment/verify/
  studio/[[...tool]]/        Sanity Studio (outside the store chrome)
  api/
    quote/                   Server-priced cart preview (no writes)
    track/                   Order lookup for /track (rate-limited)
    paystack/initialize|verify|webhook
components/
  layout/   Header (sticky, mobile menu), Footer, StoreShell
  cart/     CartProvider, CartDrawer, CartView
  product/  ProductCard, Catalog, ProductGallery, ProductActions
  home/     HeroCarousel
  shop/     ShopToolbar
  checkout/ CheckoutView, PaymentStatus
  ui/       Logo, Img, Reveal, QtyStepper, ThemeToggle, Toaster, useLockBody
lib/
  brand.js       Brand name + copy (single source of truth)
  catalog.js     Sanity fetch, normalisation, caching, search/sort
  categories.js  Single source of truth for categories
  pricing.js     Shipping options + priceCart() (pesewas)
  validate.js    Customer + reference validation
  orders.js      References, Paystack metadata, confirmPayment(), recording, tracking lookup
  order-status.js  Order statuses + tracking steps (shared by Studio and the site)
  sanity-server.js Server-only Sanity client with the write token
  rate-limit.js  Simple limiter for the tracking endpoint
  notify.js      Paid-order alerts (Resend email, CallMeBot WhatsApp) + customer receipt
  settings.js    Site settings from Sanity (cached for pages, fresh for pricing)
  site-defaults.js  Default settings (numbers, warranty, returns, delivery)
  policies.js    Policy page wording
  contact.js     Phone formatting + WhatsApp links
  paystack.js  format.js
scripts/
  check-structure.mjs   Pre-dev/build guard against leftover v2.0 files
  doctor.mjs     `npm run doctor` — checks keys/config against the real services
styles/          _tokens, _mixins, _base, _type, _buttons, _header, _hero,
                 _home, _product, _shop, _cart, _checkout, _footer, _motion
```

## How checkout and orders work (no database)

1. **Quote** — `POST /api/quote` prices the bag from a fresh catalogue read, in pesewas, and flags any changes.
2. **Initialise** — `POST /api/paystack/initialize` validates the customer, re-prices, refuses (409) if the bag changed,
   creates a reference like **`LTR-7KQ2M9XA`** and starts the Paystack payment. The priced order travels with the
   transaction as **metadata** (also shown as custom fields in your Paystack dashboard). Nothing is stored yet.
3. **Confirm** — `/payment/verify`, the webhook and the tracking page all call `confirmPayment()`: it verifies with
   Paystack (status, currency, amount = metadata total) and then, in **one Sanity transaction**, creates the order and
   deducts stock. The order's ID is `order.<reference>`, so a repeat (refresh, webhook retry) fails harmlessly and stock
   is never deducted twice. A mismatched amount is recorded as `needs_review` and never marked paid.
4. **Fulfil** — open **Studio → Orders**, change the status (Preparing → Out for delivery / Ready for pickup →
   Delivered / Collected) and optionally add a note for the customer.
5. **Track** — customers use **`/track`** with their reference + the email they paid with. The confirmation page links
   straight to it and the details are remembered on that device.

**Why orders are private even though your dataset is public:** Sanity never serves documents whose ID contains a dot
(`order.LTR-…`) to unauthenticated requests. Products stay public; orders need the server token. Don't duplicate or
re-create orders by hand in Studio (the Duplicate action is disabled for orders) — a copy would get a public ID.

If `SANITY_API_READ_WRITE_TOKEN` isn't set, payments still work and Paystack remains the record of every order;
tracking then shows "Order confirmed" only, and stock isn't deducted automatically.

## Order alerts

Every paid order sends **once** (never again on refresh or webhook retries):

- **WhatsApp to you** — order, total, items, customer phone and address. Via [CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/) (free, unofficial).
  For **each** number (0558793259 and 0243735752):
  1. Check CallMeBot's site for its current WhatsApp number and save it as a contact.
  2. From that phone, send it: `I allow callmebot to send me messages`
  3. It replies with an API key.
  Then set `CALLMEBOT_RECIPIENTS=0558793259:KEY1,0243735752:KEY2`.
- **Email to you** — sign up at resend.com with **earhin155@gmail.com**, create an API key, set `RESEND_API_KEY` and
  `ORDER_ALERT_EMAIL=earhin155@gmail.com`. Works straight away from Resend's test sender.
- **Receipt to the customer** (with a "Track your order" button) — needs a domain verified in Resend. Once verified,
  set `EMAIL_FROM="LogicTech ReSale <orders@yourdomain.com>"`. Until then customer receipts are skipped automatically.
- A payment whose amount doesn't match the order sends you a **"needs review"** alert instead (no customer email).

Alerts run after the response is sent and never block or fail a payment. Studio and the Paystack dashboard remain
the record of every order even if an alert doesn't arrive.

## Site settings (Studio → Site settings)

WhatsApp numbers shown to customers, optional public email, **warranty months (3)**, **return window (7 days)**
and **delivery options** (label, timing, fee, on/off). Fees apply to the next checkout immediately; pages update
within a minute. Until the document is created the site uses the same defaults from `lib/site-defaults.js`.

Policy pages (`/delivery`, `/warranty`, `/returns`, `/privacy`, `/terms`) are generated from these settings plus the
wording in `lib/policies.js`. **Review that wording before launch** — beyond the 3-month warranty and 7-day returns
it's a sensible default drafted for you, not your confirmed terms.

## Troubleshooting

Run **`npm run doctor`** — it checks your keys against Paystack, Sanity and Resend (sending nothing, changing nothing)
and says exactly what to fix. Add a reference to trace one payment: **`npm run doctor -- LTR-XXXXXXXX`**.

| Symptom | Usual cause |
|---|---|
| "We couldn’t verify this" after paying | `PAYSTACK_SECRET_KEY` wrong, or test/live mix-up. In development the page shows a **Developer detail** line with the reason. |
| Paid, but no order in Studio / stock unchanged | `SANITY_API_READ_WRITE_TOKEN` revoked or read-only. The customer still sees "Payment confirmed"; the terminal prints `✖ … is PAID but could not be saved`. Fix the token, then open the order’s confirmation or tracking page once to save it. |
| Phone can’t open the confirmation page (local testing) | `NEXT_PUBLIC_SITE_URL` is `localhost` — use your computer’s IP while testing on the phone. |
| Live site: Paystack returns to `localhost` after paying | `NEXT_PUBLIC_SITE_URL` in Vercel was copied from `.env.local`. v2.5.1+ ignores it; still, set it to your live address (or delete it) and redeploy. |
| No alert email | Check Spam once; `ORDER_ALERT_EMAIL` must be the address your Resend account uses until a domain is verified. |

## Go-live checklist

1. **Repo** — push to a new GitHub repo (no `.env.local`).
2. **Vercel** — import the repo; add every variable from `.env.example`, with
   `NEXT_PUBLIC_SITE_URL=https://your-domain` (your `*.vercel.app` address until a domain is connected).
   Don't paste your `.env.local` as-is: its `localhost` site URL is for your computer only.
3. **Sanity** — sanity.io/manage → API: add `https://your-domain` (and the `*.vercel.app` URL) to **CORS origins**
   with credentials; create a fresh **Editor** token for `SANITY_API_READ_WRITE_TOKEN`; revoke the old one.
4. **Studio** — open `/studio` → **Site settings**, check the numbers/fees, and **Publish** it once.
5. **Paystack** — Settings → API Keys & Webhooks: webhook URL `https://your-domain/api/paystack/webhook`.
6. **Alerts** — activate CallMeBot on both numbers, sign up to Resend, set the variables, redeploy.
7. **Test order (test keys)** — buy something cheap: confirmation page → order in Studio → stock reduced →
   WhatsApp + email alert → `/track` works → change status in Studio → tracking updates.
8. **Go live** — swap in `sk_live_…`, redeploy, connect your domain, do one small real purchase and refund it.
9. **Content** — real products and photos in Studio; review `lib/policies.js`.

## Sanity

Visit `/studio`. Products are identified by their slug. Specs are now a free-form **list of label/value pairs** (any spec — GPU, PSU, Panel…). Older documents that used the fixed `specs` object still render on the storefront, but Studio will flag them; re-enter those specs as list items when convenient.

## Before going live

- Set your real delivery timings and fees in **Studio → Site settings**.
- Create a fresh Sanity Editor token and set `SANITY_API_READ_WRITE_TOKEN` (and rotate the one from the old zip).
- Stock is deducted on payment, not reserved at checkout: two people can pay for the last unit at the same moment. Rare at this scale; the order is still recorded so you can refund or restock.
- Cancelled or refunded orders don't put stock back automatically — add the quantity back on the product in Studio.
- Order status changes save instantly (no Publish step).
- Customer accounts are intentionally out of scope — they'll come with LogicTech OS.
- Swap demo/Unsplash imagery for your own product photography (white or light backgrounds blend best).
- Test the full Paystack flow in test mode, including the webhook.
