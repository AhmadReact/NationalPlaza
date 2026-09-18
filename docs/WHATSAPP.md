# WhatsApp Cloud API (Meta)

Server-side order notifications via the official **Meta WhatsApp Cloud API**. Credentials stay on this NestJS backend and are never sent to the frontend.

There is no queue in this project (no Redis/BullMQ). Order events are emitted with NestJS `EventEmitter` after the database transaction commits, then handled asynchronously so checkout is not blocked on Meta.

---

## 1. Required environment variables

Add these to the **backend** `.env` only. Do not put them in Next.js or any browser bundle. `.env.example` has placeholders — never commit a real access token.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `WHATSAPP_ACCESS_TOKEN` | yes (to send) | — | Meta permanent or temporary access token |
| `WHATSAPP_PHONE_NUMBER_ID` | yes (to send) | — | Phone number ID from WhatsApp Manager |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | recommended | — | WhatsApp Business Account ID |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | yes (for webhooks) | — | Meta webhook subscribe verify token (not the access token) |
| `WHATSAPP_API_VERSION` | no | `v21.0` | Graph API version |
| `WHATSAPP_API_URL` | no | `https://graph.facebook.com` | Graph API host |
| `WHATSAPP_TEMPLATE_LANGUAGE` | no | `en_US` | Must match the approved template language |
| `WHATSAPP_REQUEST_TIMEOUT_MS` | no | `10000` | HTTP timeout |
| `WHATSAPP_MAX_RETRIES` | no | `3` | In-request retries for 429/5xx/timeouts |
| `WHATSAPP_ORDER_CONFIRMATION_TEMPLATE` | yes (for placed / PENDING) | — | Template name |
| `WHATSAPP_ORDER_CONFIRMED_TEMPLATE` | yes (for CONFIRMED) | — | Template name |
| `WHATSAPP_SHIPMENT_TEMPLATE` | yes (for SHIPPED) | — | Template name |
| `WHATSAPP_DELIVERED_TEMPLATE` | yes (for DELIVERED) | — | Template name |
| `WHATSAPP_CANCELLED_TEMPLATE` | yes (for CANCELLED) | — | Template name |
| `WHATSAPP_RETURNED_TEMPLATE` | yes (for RETURNED) | — | Template name |
| `WHATSAPP_CHECKOUT_OTP_TEMPLATE` | yes (for checkout OTP) | — | Authentication template name |
| `WHATSAPP_ADMIN_NEW_ORDER_TEMPLATE` | no (skip staff alerts if empty) | — | Staff new-order template name |

If the token or phone number ID is missing, order creation still succeeds and WhatsApp is skipped with a server warning.

Staff phones are **not** in env. Add them with `POST /api/admin/whatsapp/recipients`. If that list is empty, **customer** WhatsApp still sends and staff alerts are skipped.

---

## 2. Configure Meta WhatsApp Cloud API

1. Create a Meta app with the **WhatsApp** product.
2. In WhatsApp Manager, add a business phone number (or use the test number).
3. Copy:
   - Phone number ID → `WHATSAPP_PHONE_NUMBER_ID`
   - WhatsApp Business Account ID → `WHATSAPP_BUSINESS_ACCOUNT_ID`
   - Access token → `WHATSAPP_ACCESS_TOKEN`
4. For development, add recipient numbers to the allowed test list.
5. Messages are sent with:

```http
POST https://graph.facebook.com/{WHATSAPP_API_VERSION}/{WHATSAPP_PHONE_NUMBER_ID}/messages
Authorization: Bearer {WHATSAPP_ACCESS_TOKEN}
Content-Type: application/json
```

This backend talks to Meta directly. It does **not** use Twilio or any other WhatsApp provider.

---

## 3. Message templates to create in Meta

Business-initiated order alerts **must** use approved **UTILITY** templates. Template **names** must match the env vars **exactly**. WhatsApp Manager often **truncates** names in the table — open the template and copy the full name. Language must match `WHATSAPP_TEMPLATE_LANGUAGE` (`en` is not `en_US`).

Create **new** templates if an approved one still has the old wording or a different number of variables. Meta does not let you change approved body text in place.

Category: **Utility**. Add a **Visit website** URL button on every **customer** order template (except checkout OTP). The staff `admin_new_order` template has **no** URL button.

Button labels:

| Template | Button text |
|---|---|
| Placed, confirmed, shipped, cancelled, returned | `View Order` |
| Delivered | `Give a Review` |

Meta body-variable rules (this is why submit fails if ignored):

- Do **not** start the body with `{{1}}`. Put text first, e.g. `Hello {{1}},`
- Do **not** end the body with a variable. Put a full stop and a closing line after the last `{{n}}`.
- Do **not** put two variables next to each other (`{{1}}{{2}}`).

| Order step | Env var | Suggested name | Variables |
|---|---|---|---|
| Customer places order (`PENDING`) | `WHATSAPP_ORDER_CONFIRMATION_TEMPLATE` | `order_placed` | 2 |
| Staff phones: customer placed an order | `WHATSAPP_ADMIN_NEW_ORDER_TEMPLATE` | `admin_new_order` | 4 |
| Staff confirms + shipping (`CONFIRMED`) | `WHATSAPP_ORDER_CONFIRMED_TEMPLATE` | `order_confirmed` | 4 |
| Shipped | `WHATSAPP_SHIPMENT_TEMPLATE` | `order_shipped` | 4 |
| Delivered | `WHATSAPP_DELIVERED_TEMPLATE` | `order_delivered` | 2 |
| Cancelled | `WHATSAPP_CANCELLED_TEMPLATE` | `order_cancelled_v2` | 2 |
| Returned | `WHATSAPP_RETURNED_TEMPLATE` | `order_returned` | 2 |

Every **customer** order template except checkout OTP must also include a **Visit website** button:

- Button text: `View Order` on all templates except delivered. Delivered uses **`Give a Review`**.
- URL type: **Dynamic**
- Website URL (type this only): `https://nationaleshop.com/orders/`
- Leave Meta’s own `{{1}}` suffix in place — **do not type `{{1}}` yourself**

WhatsApp Manager already appends `{{1}}` when the URL is Dynamic. If you also type `{{1}}`, the live link becomes:

`https://nationaleshop.com/orders/{{1}}<order-uuid>`

That is not a valid UUID, so the site shows **Validation failed (uuid is expected)**.

After a correct template, a click must open:

`https://nationaleshop.com/orders/<order-uuid>`

The backend sends only the order UUID as the button suffix. That button `{{1}}` is separate from body `{{1}}` (customer name). Meta requires **https**. Guest and logged-in customers both open `/orders/{id}` (same as the email View Order link). On a **delivered** order that page is where they write a review.

You cannot edit an approved URL or button label. Create new templates, then point the env names at the new templates.

### `order_placed` — `WHATSAPP_ORDER_CONFIRMATION_TEMPLATE`

Sent on checkout (`order.created`). Status is still **PENDING**.

| Var | Value |
|---|---|
| `{{1}}` | Customer name |
| `{{2}}` | Order number |

```
Hello {{1}},

Your order #{{2}} has been placed and we will confirm your order.

A representative will call you with the shipping charges.
```

### `admin_new_order` — `WHATSAPP_ADMIN_NEW_ORDER_TEMPLATE`

Sent on checkout (`order.created`) to every **active** row in `whatsapp_admin_recipients`. This is **not** the customer `order_placed` template.

Body only. Do **not** add a Visit website / View Order button (the storefront order URL is for customers).

| Var | Value |
|---|---|
| `{{1}}` | Order number |
| `{{2}}` | Customer name |
| `{{3}}` | Order total (formatted, e.g. `15,000`) |
| `{{4}}` | Delivery method name (`LCS`, `A TO Z Cargo`, …) |

Paste this body into WhatsApp Manager. Meta rejects short copy with 4 variables, and it rejects a body that starts or ends on a variable (`Delivery: {{4}}.` still counts as ending on `{{4}}`).

```
A new order has been placed on National Electronics.

Order number: {{1}}
Customer: {{2}}
Total amount: {{3}}
Delivery method: {{4}}

Please confirm this order in the admin panel.
```

Staff numbers are managed in admin:

```http
GET    /api/admin/whatsapp/recipients
POST   /api/admin/whatsapp/recipients
GET    /api/admin/whatsapp/recipients/{id}
PATCH  /api/admin/whatsapp/recipients/{id}
DELETE /api/admin/whatsapp/recipients/{id}
```

Create body:

```json
{ "phoneNumber": "03001111111", "label": "Store manager" }
```

Pakistani local numbers are normalized the same way as customer phones (`0300…` → `92…`). Duplicate numbers return 409. Set `"isActive": false` to pause a number without deleting it. Inactive rows are not messaged. In Meta **Dev** mode, each staff number must be on the allowed recipients list.

### `order_confirmed` — `WHATSAPP_ORDER_CONFIRMED_TEMPLATE`

Sent when staff `PATCH` status to `CONFIRMED` with `shippingAmount`.

| Var | Value |
|---|---|
| `{{1}}` | Customer name |
| `{{2}}` | Order number |
| `{{3}}` | Shipping amount (formatted, e.g. `250`) |
| `{{4}}` | Order total including shipping (formatted, e.g. `15,250`) |

```
Hello {{1}},

Your order #{{2}} has been confirmed.

Shipping charges: {{3}}
Order total: {{4}}.

Thank you for shopping with National Electronics.
```

### `order_shipped` — `WHATSAPP_SHIPMENT_TEMPLATE`

| Var | Value |
|---|---|
| `{{1}}` | Customer name |
| `{{2}}` | Order number |
| `{{3}}` | Courier (`courier` field, otherwise delivery method name) |
| `{{4}}` | Tracking number, plus tracking URL if one was stored (`123456 \| https://…`). If there is no URL, only the tracking number is sent. If there is no tracking number yet, `Not available`. |

Example:

```
Hello {{1}},

Your order #{{2}} has been shipped.

Courier: {{3}}
Tracking number: {{4}}.

Thank you for shopping with National Electronics.
```

Do not add tracking as a fifth **body** variable. The **View Order** URL button is separate (see above). If you also want a courier tracking link, add a second URL button in Meta; this API currently fills only the first URL button with the storefront order id.

### `order_delivered` — `WHATSAPP_DELIVERED_TEMPLATE`

Must include a **Visit website** button. Label it **`Give a Review`**. Same dynamic URL as View Order (`https://nationaleshop.com/orders/` + order UUID). The storefront order page already shows **Write a review** when status is `DELIVERED`.

The backend sends the order UUID as the button suffix, same as View Order on the other templates.

| Var | Value |
|---|---|
| `{{1}}` | Customer name |
| `{{2}}` | Order number |

Example:

```
Hello {{1}},

Your order #{{2}} has been delivered successfully.

Thank you for shopping with National Electronics.
```

### `order_cancelled_v2` — `WHATSAPP_CANCELLED_TEMPLATE`

| Var | Value |
|---|---|
| `{{1}}` | Customer name |
| `{{2}}` | Order number |

```
Hello {{1}},

Your order #{{2}} has been cancelled.
```

### `order_returned` — `WHATSAPP_RETURNED_TEMPLATE`

| Var | Value |
|---|---|
| `{{1}}` | Customer name |
| `{{2}}` | Order number |

```
Hello {{1}},

Your return for order #{{2}} has been recorded.
```

### `checkout_otp` — `WHATSAPP_CHECKOUT_OTP_TEMPLATE`

Used **before** an order is created. Category must be **AUTHENTICATION** with a **copy code** button. Do not use a utility/marketing template for OTPs.

Create in WhatsApp Manager (or Graph API) with:

- Body: preset authentication text (`{{1}}` is your verification code)
- Optional: “For your security, do not share this code.”
- Optional footer: code expires in 5 minutes
- Button: OTP / copy code

The backend sends the 6-digit code twice: body `{{1}}` and the copy-code button.

```
POST /{phone-number-id}/messages
{
  "messaging_product": "whatsapp",
  "recipient_type": "individual",
  "to": "923001234567",
  "type": "template",
  "template": {
    "name": "checkout_otp",
    "language": { "code": "en_US" },
    "components": [
      { "type": "body", "parameters": [{ "type": "text", "text": "482913" }] },
      { "type": "button", "sub_type": "url", "index": "0", "parameters": [{ "type": "text", "text": "482913" }] }
    ]
  }
}
```

Language must match `WHATSAPP_TEMPLATE_LANGUAGE`. Point `WHATSAPP_CHECKOUT_OTP_TEMPLATE` at the **exact** approved template name.

Submit each template in WhatsApp Manager and wait until status is **Approved**.

---

## 4. Test endpoint

Protected: JWT + `ADMIN` or `MANAGER` + `NOTIFICATIONS` permission.

**Important:** Meta returning a `messageId` means the message was **accepted**, not that WhatsApp delivered it.

Free-form `type: text` is only delivered if the recipient messaged your business number in the last **24 hours**. For a real connectivity test, send Meta’s `hello_world` template (the default).

Recommended:

```http
POST /api/admin/whatsapp/test
Authorization: Bearer <admin_access_token>
Content-Type: application/json

{
  "phoneNumber": "03114559538",
  "type": "template"
}
```

Optional `templateName` overrides `WHATSAPP_TEST_TEMPLATE` (default `hello_world`). Language is `WHATSAPP_TEMPLATE_LANGUAGE` (default `en_US`).

Session text (often accepted but not delivered):

```json
{
  "phoneNumber": "03114559538",
  "type": "text",
  "message": "Test message from National Electronics"
}
```

Success `data`:

```ts
{
  messageId: string | null;
  waId: string | null;
  to: string;                 // normalized, e.g. 923114559538
  type: "template" | "text";
  templateName: string | null;
  status: "ACCEPTED";
  warning: string | null;
}
```

If nothing arrives:

1. In Meta App → WhatsApp → API Setup, add the recipient under **To** (required in Development mode).
2. Confirm the number is on WhatsApp and matches `data.to`.
3. Use `type: "template"` (`hello_world` must exist on the WABA).
4. Open the chat with the **business/test number**, not a personal phone.

Health check (same auth):

```http
GET /api/admin/whatsapp/health
```

Response `data`:

```json
{
  "configured": true,
  "phoneNumberIdConfigured": true,
  "businessAccountIdConfigured": true,
  "webhookVerifyTokenConfigured": true
}
```

`configured` means an access token is present. The token itself is never returned.

---

## 5b. Webhooks (inbound + delivery receipts)

Public endpoints (no JWT):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/webhooks/whatsapp` | Meta subscription verification |
| `POST` | `/api/webhooks/whatsapp` | Incoming messages + status updates |

Set `WHATSAPP_WEBHOOK_VERIFY_TOKEN` to a random secret (not the access token). In Meta App → WhatsApp → Configuration → Webhook, use:

- Callback URL: `https://<your-api-host>/api/webhooks/whatsapp`
- Verify token: same value as `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- Subscribe to the `messages` field

Behaviour:

1. **GET** verifies `hub.mode=subscribe` and the verify token, then returns `hub.challenge` as plain text.
2. **POST** stores inbound customer messages in `whatsapp_conversations` / `whatsapp_messages` (idempotent on Meta `wamid`), updates outbound `whatsapp_notifications` statuses (`SENT` → `DELIVERED` → `READ` / `FAILED`), emits `whatsapp.message.inbound` for the future AI Sales Bot, and returns HTTP 200 quickly.
3. Access tokens are never exposed on these routes.

---

## 5. Order confirmation

1. Customer or guest checkout creates the order in a database transaction.
2. Cart is cleared.
3. HTTP response returns the created order immediately.
4. `order.created` is emitted **after** the order exists.
5. `WhatsAppOrderListener` and `EmailOrderListener` handle the same event independently.
6. WhatsApp sends **two** independent templates:
   - `order_placed` to the customer phone
   - `admin_new_order` to each **active** `whatsapp_admin_recipients` row (skipped if none)
7. WhatsApp result is stored in `whatsapp_notifications` (`PENDING` → `SENT` or `FAILED`). Email result is stored in `email_notifications`. See `docs/EMAIL.md`.

A Meta outage does **not** roll back the order. A failed customer send does **not** skip the admin send, and the reverse is also true.

Phone resolution order (customer messages only): shipping phone → guest phone → billing phone → user profile phone. Pakistani numbers (`0300…`, `+92…`, `92…`) are normalized to `923001234567`. Other-country numbers are not rewritten to `92`. Staff alerts use the admin recipient table only.

---

## 6. Order status notifications

Existing statuses: `PENDING`, `CONFIRMED`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `RETURNED`.

| Transition | Template |
|---|---|
| Order created (`PENDING`) | `order_placed` (customer) **and** `admin_new_order` (staff phones) |
| → `CONFIRMED` | `order_confirmed` (includes shipping + total) |
| → `SHIPPED` | `order_shipped` |
| → `DELIVERED` | `order_delivered` (`Give a Review` button) |
| → `CANCELLED` | `order_cancelled_v2` |
| → `RETURNED` | `order_returned` |

Admin `PATCH /api/orders/:id/status` may also send:

```json
{
  "status": "CONFIRMED",
  "shippingAmount": 250
}
```

`shippingAmount` is **required** when confirming. For `SHIPPED`:

```json
{
  "status": "SHIPPED",
  "courier": "Leopards",
  "trackingNumber": "123456789",
  "trackingUrl": "https://track.example.com/123456789"
}
```

`courier`, `trackingNumber`, and `trackingUrl` are optional columns on `orders` (they did not exist before). Prefer setting them in the same request that marks the order `SHIPPED`.

No WhatsApp message is sent when the status is saved as the same value again (including a second `CANCELLED`). Duplicate successful sends for the same `orderId + eventType + phoneNumber` are skipped.

---

## 7. Notification history and retries

List send history (same admin auth):

```http
GET /api/admin/whatsapp/notifications?page=1&limit=20&status=FAILED&eventType=ORDER_SHIPPED&orderId=<uuid>&search=ORD
Authorization: Bearer <admin_access_token>
```

| Query | Default | Notes |
|---|---|---|
| `page` | `1` | ≥ 1 |
| `limit` | `20` | 1–100 |
| `status` | — | `PENDING` \| `SENT` \| `FAILED` |
| `eventType` | — | `ORDER_CONFIRMATION` \| `ORDER_CONFIRMED` \| `ORDER_SHIPPED` \| `ORDER_DELIVERED` \| `ORDER_CANCELLED` \| `ORDER_RETURNED` \| `ADMIN_NEW_ORDER` |
| `orderId` | — | Filter by order UUID |
| `search` | — | Matches **order number** or phone digits (min 3 digits) |

`data` is an array. `meta` has `page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPreviousPage`.

Each item:

```ts
{
  id: string;
  orderId: string;
  orderNumber: string | null;
  customerId: string | null;
  phoneNumber: string;          // normalized, e.g. 923001234567
  eventType: WhatsAppEventType;
  templateName: string;
  status: "PENDING" | "SENT" | "FAILED";
  messageId: string | null;     // Meta wamid when SENT
  errorMessage: string | null;  // sanitized; never contains the access token
  attempts: number;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

Get one row:

```http
GET /api/admin/whatsapp/notifications/{id}
```

Retry a failed (or stale pending) row:

```http
POST /api/admin/whatsapp/notifications/{id}/retry
Authorization: Bearer <admin_access_token>
```

Already-`SENT` rows are not sent again. Retries are capped so they cannot loop forever. There is no Redis queue.

---

## 8. Moving from Meta test credentials to production

1. Complete WhatsApp Business verification if Meta requires it.
2. Register a production phone number and copy its **phone number ID**.
3. Generate a **permanent** system-user token with `whatsapp_business_messaging`.
4. Recreate/approve the same templates on the production WABA (names can stay the same).
5. Update backend env:
   - `WHATSAPP_ACCESS_TOKEN`
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `WHATSAPP_BUSINESS_ACCOUNT_ID`
6. Confirm `WHATSAPP_TEMPLATE_LANGUAGE` still matches.
7. Restart the API.
8. Call `GET /api/admin/whatsapp/health`, then `POST /api/admin/whatsapp/test` to a real opted-in number if a session is open, or place a test order to exercise templates.

Never put production tokens in `.env.example`, git, or the Next.js app.

---

## Phone numbers

Accepted Pakistani forms: `03001234567`, `+923001234567`, `923001234567` → stored/sent as `923001234567`.
