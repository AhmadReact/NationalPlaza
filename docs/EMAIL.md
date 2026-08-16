# Transactional email (Resend)

Server-side order emails via the official **Resend Node.js SDK**. Credentials stay on this NestJS backend and are never sent to Next.js, the browser, or API responses.

There is no Redis/BullMQ queue in this project. Order events are emitted with NestJS `EventEmitter` **after** the checkout/status database transaction commits. `EmailOrderListener` and `WhatsAppOrderListener` handle those events independently so checkout is not blocked on Resend or Meta.

Recommended later: a BullMQ/Redis worker for retries and backoff. Do not add Redis only for email until volume requires it.

---

## 1. Create a Resend account

1. Sign up at [https://resend.com](https://resend.com).
2. Open **API Keys** and create a key with sending permission.
3. Copy the key once. It starts with `re_`. Store it only in backend environment variables.

Never put `RESEND_API_KEY` in Next.js, `NEXT_PUBLIC_*` variables, git, logs, or Swagger examples with a real value.

---

## 2. Add and verify `nationalshop.com` (or your store domain)

In Resend: **Domains → Add Domain**. Use the domain you will send from, for example `nationalshop.com`.

Until the domain is verified, Resend only allows the onboarding/test sender. Production should send as:

- `orders@nationalshop.com`
- `support@nationalshop.com`
- `no-reply@nationalshop.com`

The exact address is configured with `EMAIL_FROM`. Do not hardcode the domain in code.

---

## 3. DNS records Resend requires

Resend shows the exact records in the dashboard after you add the domain. Typical sending records:

| Type | Name (host) | Purpose |
|---|---|---|
| **TXT** (DKIM) | `resend._domainkey` (or the host Resend shows) | DomainKeys signature |
| **TXT** (SPF) | `@` or the host Resend shows | Authorize Resend to send |
| **MX** (optional) | as shown by Resend | Only needed if you receive mail on that domain through Resend |

After DNS propagation, click **Verify** in Resend. Keep TTL moderate (300–3600s) while testing.

Enable **DMARC** on the root domain when ready (`v=DMARC1; p=none; ...` first, then tighten).

---

## 4. Create an API key

1. Resend dashboard → **API Keys** → **Create API Key**.
2. Name it e.g. `national-electronics-production`.
3. Paste it into backend env as `RESEND_API_KEY`.
4. Restart the API.

If `RESEND_API_KEY` is missing in **production**, the NestJS app fails at startup with a clear configuration error. In development/test, sends are skipped and a warning is logged.

---

## 5. Backend environment variables

Add these to the **backend** `.env` only. `.env.example` has placeholders.

| Variable | Required | Purpose |
|---|---|---|
| `RESEND_API_KEY` | yes in production | Resend secret |
| `EMAIL_FROM` | yes in production | `Name <orders@yourdomain.com>` |
| `EMAIL_REPLY_TO` | recommended | Customer reply address |
| `FRONTEND_URL` | yes for links | Storefront origin, no trailing slash |

Example (not real credentials):

```
RESEND_API_KEY=re_xxxxxxxxx
EMAIL_FROM="National Electronics <orders@nationalshop.com>"
EMAIL_REPLY_TO=support@nationalshop.com
FRONTEND_URL=https://nationalshop.com
```

Optional brand colors (inline email HTML; do not rely on external CSS):

`EMAIL_BRAND_PRIMARY`, `EMAIL_BRAND_ACCENT`, `EMAIL_BRAND_BACKGROUND`, `EMAIL_BRAND_SURFACE`, `EMAIL_BRAND_TEXT`, `EMAIL_BRAND_MUTED`, `EMAIL_BRAND_BORDER`.

`MailModule` (`MAIL_HOST` / `MAIL_FROM`) is unchanged and still used for auth verification and password reset. Order emails do **not** use Gmail SMTP.

---

## 6. Railway production variables

In Railway → your backend service → **Variables**, set the same keys:

- `RESEND_API_KEY`
- `EMAIL_FROM`
- `EMAIL_REPLY_TO`
- `FRONTEND_URL` (production storefront, e.g. `https://nationaleshop.com` or `https://nationalshop.com`)

Do not add them to a frontend Railway/Vercel service. Redeploy/restart the API after changing variables.

---

## 7. How to test

Requires an admin/manager JWT with permission `NOTIFICATIONS`.

```http
GET /api/admin/email/health
Authorization: Bearer <access_token>
```

Returns whether Resend is configured. It never returns the API key.

```http
POST /api/admin/email/test
Authorization: Bearer <access_token>
Content-Type: application/json

{ "to": "you@example.com", "type": "ORDER_CONFIRMATION" }
```

`type` is optional (`ORDER_CONFIRMATION`, `ORDER_STATUS`, `ORDER_SHIPPED`, `ORDER_DELIVERED`, `ORDER_CANCELLED`). This is **not** a public endpoint.

History:

```http
GET /api/admin/email/notifications?page=1&limit=20
POST /api/admin/email/notifications/{id}/retry
```

There is no unauthenticated send API.

---

## 8. How order confirmation works

1. Checkout `persistOrder` writes the order in a Prisma transaction (`createOrderWithItems`).
2. The cart is cleared.
3. Only after that succeeds, the API emits `order.created` and returns the order response.
4. `EmailOrderListener` calls `EmailService.sendOrderConfirmation`.
5. `WhatsAppOrderListener` sends WhatsApp on the same event.
6. Email is sent to `guestEmail` (guest checkout) or the account `user.email`.
7. A row is stored in `email_notifications` (`PENDING` → `SENT` or `FAILED`).

If Resend is down, the order **stays created**. The failure is logged and stored. It is not returned as a checkout error.

Subject:

`Order Placed - National Electronics - #{orderNumber}`

View Order button:

`${FRONTEND_URL}/orders/{orderId}`

- Logged-in customer: `GET /api/customer/orders/{orderId}`
- Guest (no session): `GET /api/guest/orders/{orderId}` (public; guest orders only)

---

## 9. Status emails

Existing order statuses: `PENDING`, `CONFIRMED`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `RETURNED`.

Customer-facing labels in email:

| Status | Email |
|---|---|
| `PENDING` | placed (on create): “Your order has been placed and we will confirm your order.” |
| `CONFIRMED` | status update (“Confirmed”) including shipping amount and new total |
| `SHIPPED` | shipped (courier, tracking number, tracking URL when present) |
| `DELIVERED` | delivered |
| `CANCELLED` | cancelled (includes `notes` as reason when set) |
| `RETURNED` | status update (“Returned”) |

---

## 10. Failures and retries

On Resend error:

1. Log a sanitized error (API key stripped).
2. Mark `email_notifications.status = FAILED`.
3. Store a short error message.
4. Do not expose Resend internals to the customer or checkout API.

Permanent errors (validation, invalid API key, 4xx except 408/429) are not retried automatically. There is no queue yet; use `POST /api/admin/email/notifications/:id/retry` for a manual retry of an order email.

---

## 11. Duplicate prevention

Each logical email uses a **deterministic** idempotency key:

| Email | Key |
|---|---|
| Confirmation | `order-confirmation-{orderId}` |
| Status | `order-status-{orderId}-{STATUS}` |
| Shipped | `order-shipped-{orderId}` |
| Delivered | `order-delivered-{orderId}` |
| Cancelled | `order-cancelled-{orderId}` |

The same key is stored uniquely on `email_notifications.idempotency_key` and sent to Resend as `idempotencyKey`. Retries reuse that key. Random keys are not used for order emails.

---

## 12. Email and WhatsApp together

```
Order created / status changed
        ↓
Domain event (after DB commit)
        ├── EmailService  → Resend
        └── WhatsAppService → Meta Cloud API
```

The two channels do not call each other. Either can fail without affecting the order or the other channel.

---

## 13. Architecture notes

- Only `EmailService` talks to Resend.
- HTML lives in `src/modules/email/templates/`, not in the service.
- `EmailNotification` is separate from in-app `Notification` rows and from `WhatsAppNotification`.
- Future types (welcome, password reset, invoices, admin new-order, low stock, promo) can be added as new `EmailNotificationType` values and `sendX()` methods on the same service. They are not implemented yet.
- Customer transactional order emails are implemented now. Admin emails are not.

Auth verification / password reset still go through `MailService` (nodemailer). Migrate those to Resend later if desired.
