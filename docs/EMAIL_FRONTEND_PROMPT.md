# Frontend prompt: transactional order emails (NestJS + Resend)

Integrate **order emails** around the existing NestJS e-commerce API. Sending already happens on the backend via Resend. Do **not** talk to Resend, Gmail SMTP, or any email provider from Next.js.

Copy this whole file into the frontend agent. Match existing admin/customer UI, auth, and API client. Follow `docs/EMAIL.md` and `docs/ORDER_MANAGEMENT.md` if available.

---

## Hard rules

- Never put these in Next.js env, client bundles, `NEXT_PUBLIC_*`, or browser code:
  - `RESEND_API_KEY`
  - `EMAIL_FROM`
  - `EMAIL_REPLY_TO`
- The frontend only calls this NestJS API.
- Base URL: `{API_HOST}/api`
- Auth: `Authorization: Bearer <access_token>`
- Response envelope:

```ts
{ success: boolean; message: string; data: T; errors: unknown; meta: unknown }
```

- Roles that can use Email admin endpoints: `ADMIN` or `MANAGER` **and** permission `NOTIFICATIONS`.
- Staff order updates: `ADMIN` | `MANAGER` | `SALES` + permission `ORDERS`.
- Do not invent endpoints. There is **no** public “send email” API and **no** customer “email opt-in for orders” API.
- Do not install `resend` in the Next.js app.

---

## What already happens automatically (storefront)

Do **not** call an email send API after checkout or status change. Backend flow:

1. Order is saved in a database transaction
2. HTTP success is returned
3. Backend emits `order.created` / `order.status.changed`
4. `EmailService` (Resend) and `WhatsAppService` (Meta) run independently

Storefront work is: collect a valid **email**, show the order success state, implement the customer order page the emails link to, and (admin) update order status as you already do for WhatsApp.

### Recipients

Email is skipped if no valid address exists.

Resolution order on the backend:

- Guest checkout → `guestEmail` (the `email` field on guest checkout)
- Logged-in customer → account `user.email`

Frontend should:

- Require email on guest checkout (already required).
- Keep the customer account email accurate (profile).
- Validate as a normal email address.
- Show helper text: “We’ll send your order confirmation to this email.”
- Do **not** block placing the order because email sending might fail. Order creation must still work.

On the order success page, show:

> We’ll email order updates to {maskedEmail}.

Mask like `a***@gmail.com`. Do not claim the email was delivered; sending is async and can fail independently of checkout.

WhatsApp still needs a phone. Collect **both** email and phone. They are separate channels.

---

## Customer / guest UI

### Checkout

Guest checkout already has `email` + `phone`. Keep both filled.

Logged-in checkout uses the account email. Do not add a separate “order email” field unless the profile email is missing.

Do not add a Resend SDK, a “compose email” screen, or a customer page to resend order emails.

### Order page the emails link to (required)

Every transactional email includes a **View Order** button:

```
${FRONTEND_URL}/orders/{orderId}
```

`FRONTEND_URL` is a **backend** env var. It must match this Next.js origin (no trailing slash), e.g. `https://nationaleshop.com` or `http://localhost:3001`.

Implement (or keep) a customer order detail route at:

```
/orders/{orderId}
```

Logged-in customers load:

```http
GET /api/customer/orders/{id}
Authorization: Bearer <customer_token>
```

Guests (not logged in) load the same page from the email **View Order** button with:

```http
GET /api/guest/orders/{id}
```

No `Authorization` header. `id` is the order UUID from the URL. Only **guest** orders (`userId` is null) are returned. Same order `data` shape as the customer endpoint.

Order-page load:

1. If the user has a customer JWT → `GET /api/customer/orders/{id}`
2. Else → `GET /api/guest/orders/{id}`
3. Guest `404` → this may be a logged-in customer’s order. Send them to login and return to `/orders/{orderId}`
4. Customer `404` after login → show not found

Do **not** require signup just to open a guest confirmation email.

Optional track-order form (order number from the success page + checkout email):

```http
POST /api/guest/orders/lookup
Content-Type: application/json
```

```json
{
  "orderNumber": "ORD-M5K2N1-A9X2",
  "email": "guest@example.com"
}
```

`404` for a wrong pair (do not tell the user whether the order number or email was wrong). Guest orders never appear in `GET /api/customer/orders`. Guests cannot cancel or download an invoice (those stay on `/api/customer/orders/{id}/…`).

For guest checkout success:

- Show `orderNumber` prominently
- The View Order link in email is `/orders/{orderId}` and must call `GET /api/guest/orders/{id}` when there is no session

Display on order detail when present:

- status
- items, totals
- shipping address
- `courier`, `trackingNumber`, `trackingUrl`

### Preferences

Customer `emailNotifications` in preferences is for the **generic notifications module**, not Resend order emails. Order confirmation / shipped / delivered emails are sent whenever a valid address exists. Do not tell the customer that turning off “email notifications” stops order receipts.

---

## Admin: order fulfillment

No extra email call from the frontend when status changes. The existing status PATCH already triggers email + WhatsApp on the backend.

Order statuses (do not invent others):

`PENDING` → `CONFIRMED` → `SHIPPED` → `DELIVERED`  
also `CANCELLED` / `RETURNED` where allowed.

Same status saved again = no-op = **no** new email (except `SHIPPED` tracking update still does **not** resend if a shipped email already succeeded).

### Update status API (unchanged)

```http
PATCH /api/orders/{id}/status
Authorization: Bearer <staff_token>
Content-Type: application/json
```

```json
{
  "status": "CONFIRMED",
  "shippingAmount": 250
}
```

`shippingAmount` is required when confirming. When admin selects `SHIPPED`, collect courier / tracking **in the same request** (same UX as WhatsApp).

```json
{
  "status": "SHIPPED",
  "courier": "Leopards",
  "trackingNumber": "123456789",
  "trackingUrl": "https://track.example.com/123456789"
}
```

After success, toast something like:

> Order marked Shipped. Email and WhatsApp notifications will be sent if the customer has a valid address / number.

Do not wait for Resend. Do not show Resend message IDs to customers.

| Status | Email the backend sends |
|---|---|
| Order created (`PENDING`) | placed (“we will confirm your order”) |
| `CONFIRMED` | status update (“Confirmed”) with shipping + total |
| `SHIPPED` | shipped (courier + tracking if present) |
| `DELIVERED` | delivered |
| `CANCELLED` | cancelled (`notes` used as reason when set) |
| `RETURNED` | status update (“Returned”) |

Customer cancel remains:

```http
POST /api/customer/orders/{id}/cancel
```

No extra email call from the frontend.

If you have an admin cancel reason / notes field, send it as `notes` on the order where the API already supports it so the cancellation email can include the reason.

---

## Admin: Email tools page

Add an admin page, e.g. **Settings → Email** or **Notifications → Email**. Route suggestion: `/admin/email`.

Gate it with `role` in `ADMIN|MANAGER` and `permissions` including `NOTIFICATIONS`. Hide it from `SALES` and `CUSTOMER`.

Mirror the WhatsApp admin page: health strip, test form, history table.

Nav item (permission `NOTIFICATIONS`):

```ts
{ label: 'Email', href: '/admin/email', permission: 'NOTIFICATIONS' }
```

### 1. Health / configuration

```http
GET /api/admin/email/health
Authorization: Bearer <admin_token>
```

`data`:

```ts
{
  configured: boolean;             // Resend API key + EMAIL_FROM present
  fromConfigured: boolean;
  replyToConfigured: boolean;
  frontendUrlConfigured: boolean;
}
```

UI: four green/red indicators. Never display or request `RESEND_API_KEY`. If `configured` is false, show:

> Transactional email is not fully configured on the server. Order emails will be skipped. Ask a backend admin to set `RESEND_API_KEY` and `EMAIL_FROM` on the API host (Railway), not in Next.js.

If `frontendUrlConfigured` is false, warn that View Order links may point at the wrong site.

### 2. Send test email

```http
POST /api/admin/email/test
Authorization: Bearer <admin_token>
Content-Type: application/json
```

```json
{
  "to": "you@example.com",
  "type": "ORDER_CONFIRMATION"
}
```

| Field | Required | Notes |
|---|---|---|
| `to` | yes | Valid email |
| `type` | no | Default `ORDER_CONFIRMATION` |

`type` enum:

`ORDER_CONFIRMATION` | `ORDER_STATUS` | `ORDER_SHIPPED` | `ORDER_DELIVERED` | `ORDER_CANCELLED`

This sends a **sample** National Electronics order email. It does not attach to a real order.

Success `data`:

```ts
{
  to: string;
  type: EmailNotificationType;
  subject: string;
  provider: "resend";
  providerMessageId: string | null;
  status: "SENT";
}
```

Toast: email **sent** via Resend, not a guarantee the inbox received it (spam, unverified domain, etc.). Show `data.to` and `data.subject`. On 400, show the API `message` (e.g. Resend not configured, invalid email).

UI copy: “Until the sending domain is verified in Resend, test mail may only deliver to the account that owns the API key.”

### 3. Notification history

```http
GET /api/admin/email/notifications?page=1&limit=20&status=FAILED&type=ORDER_SHIPPED&search=NE-
Authorization: Bearer <admin_token>
```

| Query | Default | Notes |
|---|---|---|
| `page` | `1` | ≥ 1 |
| `limit` | `20` | 1–100 |
| `status` | — | `PENDING` \| `SENT` \| `FAILED` |
| `type` | — | `ORDER_CONFIRMATION` \| `ORDER_STATUS` \| `ORDER_SHIPPED` \| `ORDER_DELIVERED` \| `ORDER_CANCELLED` |
| `orderId` | — | Order UUID |
| `search` | — | Order number or recipient email |

Paginated: `data` is an array; `meta` has `page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPreviousPage`.

Row shape:

```ts
{
  id: string;
  orderId: string | null;
  orderNumber: string | null;
  customerId: string | null;
  recipient: string;
  type:
    | "ORDER_CONFIRMATION"
    | "ORDER_STATUS"
    | "ORDER_SHIPPED"
    | "ORDER_DELIVERED"
    | "ORDER_CANCELLED";
  subject: string;
  provider: string;
  providerMessageId: string | null;
  status: "PENDING" | "SENT" | "FAILED";
  errorMessage: string | null;
  attempts: number;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

UI: table with order number, type, status badge, recipient, subject, attempts, time. Filter chips for `FAILED` / `SENT`. Link `orderId` to admin order detail when not null. Show Retry only when `status !== "SENT"` **and** `orderId` is present (test emails cannot be retried from this endpoint).

```http
GET /api/admin/email/notifications/{id}
POST /api/admin/email/notifications/{id}/retry
```

After retry, replace the row with `data` from the response. Do not invent other endpoints.

---

## Types to add

```ts
type EmailNotificationType =
  | "ORDER_CONFIRMATION"
  | "ORDER_STATUS"
  | "ORDER_SHIPPED"
  | "ORDER_DELIVERED"
  | "ORDER_CANCELLED";

type EmailNotificationStatus = "PENDING" | "SENT" | "FAILED";

type EmailHealth = {
  configured: boolean;
  fromConfigured: boolean;
  replyToConfigured: boolean;
  frontendUrlConfigured: boolean;
};

type EmailTestRequest = {
  to: string;
  type?: EmailNotificationType;
};

type EmailTestResult = {
  to: string;
  type: EmailNotificationType;
  subject: string;
  provider: "resend";
  providerMessageId: string | null;
  status: "SENT";
};

type EmailNotification = {
  id: string;
  orderId: string | null;
  orderNumber: string | null;
  customerId: string | null;
  recipient: string;
  type: EmailNotificationType;
  subject: string;
  provider: string;
  providerMessageId: string | null;
  status: EmailNotificationStatus;
  errorMessage: string | null;
  attempts: number;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
};
```

Reuse existing Order type (`guestEmail`, `courier`, `trackingNumber`, `trackingUrl`). Do not add a `paymentMethod` field unless the order API already returns one.

---

## Out of scope

- Resend / SMTP from the browser
- Storing `RESEND_API_KEY` in Next.js `.env`
- New order statuses
- Blocking checkout on email failure
- Welcome, password reset, invoices, promo, or admin-alert emails (backend supports only customer order emails for now)
- A public unauthenticated send or “resend confirmation” customer button
- Changing WhatsApp behavior

Password reset / verify-email already go through the existing auth + `MailModule` flow. Do not route those through `/api/admin/email/test`.

---

That is the full frontend job: collect emails at checkout, implement `/orders/{orderId}` for logged-in customers **and** guests (View Order in the email; guests use `GET /api/guest/orders/{id}`), toast that notifications are async after status changes, and add an admin Email health / test / history screen. The backend sends the actual emails.
