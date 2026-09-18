# Frontend prompt: WhatsApp order notifications (NestJS backend)

Integrate WhatsApp **around the existing NestJS e-commerce API**. WhatsApp sending already happens on the backend. Do **not** talk to Meta, Twilio, or any WhatsApp provider from Next.js.

## Hard rules

- Never put these in Next.js env, client bundles, or browser code:
  - `WHATSAPP_ACCESS_TOKEN`
  - `WHATSAPP_PHONE_NUMBER_ID`
  - `WHATSAPP_BUSINESS_ACCOUNT_ID`
- The frontend only calls this NestJS API.
- Base URL: `{API_HOST}/api`
- Auth: `Authorization: Bearer <access_token>`
- Response envelope:

```ts
{ success: boolean; message: string; data: T; errors: unknown; meta: unknown }
```

- Roles that can use WhatsApp admin endpoints: `ADMIN` or `MANAGER` **and** permission `NOTIFICATIONS`.
- Staff order updates: `ADMIN` | `MANAGER` | `SALES` + permission `ORDERS`.
- Do not invent endpoints. There is **no** customer “WhatsApp opt-in” API.

---

## What already happens automatically (storefront)

Do **not** call a WhatsApp send API after checkout or status change. Backend flow:

1. Order is saved
2. HTTP success is returned
3. Backend sends WhatsApp asynchronously

So storefront work is: collect a valid phone, show the order success state, and (admin) send status/shipping updates that trigger WhatsApp.

### Phone numbers

WhatsApp is skipped if no valid phone exists.

Resolution order on the backend: shipping phone → guest phone → billing phone → user profile phone.

Pakistani numbers are normalized server-side:

- `03001234567`
- `+923001234567`
- `923001234567`  
→ `923001234567`

Frontend should:

- Require phone on guest checkout (`phone` + `shippingAddress.phone`).
- Require phone on saved customer addresses used at checkout.
- Validate roughly: Pakistani mobile or E.164. Allow `03XXXXXXXXX`, `+92…`, `92…`.
- Show helper text: “Order updates will be sent on WhatsApp to this number.”
- Do **not** block placing the order solely because WhatsApp might fail. Order creation must still work.

On the order success page, show:

> We’ll send order updates to WhatsApp at {maskedPhone}.

Mask like `0300***4567`. Do not claim the message was delivered; sending is async and can fail independently.

---

## Customer / guest UI (minimal)

No new customer WhatsApp settings page.

Checkout / address forms:

- Label phone as “WhatsApp / mobile number”
- Guest checkout already has `email` + `phone` plus `shippingAddress.phone` — keep both filled when possible.

Do not add Meta SDK, WhatsApp Business JS, or deep links that send messages as the business. A customer “Chat with us on WhatsApp” link to a public wa.me number is optional and unrelated to Cloud API credentials.

---

## Admin: order fulfillment (this is the main integration)

Order statuses (do not invent others):

`PENDING` → `CONFIRMED` → `SHIPPED` → `DELIVERED`  
also `CANCELLED` / `RETURNED` where allowed.

Same status saved again = no-op = **no** WhatsApp message.

### Show shipping fields on order detail

Order `data` now includes:

```ts
{
  courier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  shippingAddress: { phone: string | null; fullName: string; /* ... */ };
  guestPhone?: string | null;
}
```

Display courier / tracking / tracking link on admin and customer order detail when present.

### Update status API

```http
PATCH /api/orders/{id}/status
Authorization: Bearer <staff_token>
Content-Type: application/json
```

Body:

```json
{
  "status": "SHIPPED",
  "courier": "Leopards",
  "trackingNumber": "123456789",
  "trackingUrl": "https://track.example.com/123456789"
}
```

| Field | Required | Notes |
|---|---|---|
| `status` | yes | `PENDING \| CONFIRMED \| SHIPPED \| DELIVERED \| CANCELLED \| RETURNED` |
| `shippingAmount` | **yes when confirming** | Required for `PENDING` → `CONFIRMED` |
| `courier` | no | Shipping provider |
| `trackingNumber` | no | Tracking id |
| `trackingUrl` | no | Public https URL |

Load allowed next statuses from:

```http
GET /api/orders/statuses
```

### UX for CONFIRMED

When admin selects `CONFIRMED`, show a shipping amount input **before** submit, then:

```json
{
  "status": "CONFIRMED",
  "shippingAmount": 250
}
```

### UX for SHIPPED

When admin selects `SHIPPED`, show a small form **before** submit:

- Courier (text, e.g. Leopards, TCS, Call Courier)
- Tracking number
- Tracking URL (optional)

Prefer sending courier + tracking in the **same** request as `status: "SHIPPED"`. If tracking is added later while status is already `SHIPPED`, you may PATCH again with `status: "SHIPPED"` plus the new fields. A second WhatsApp shipment message is **not** sent if one already succeeded.

After success, toast something like:

> Order marked Shipped. WhatsApp notification will be sent to the customer if a valid number is on file.

Do not wait for Meta. Do not show Meta message IDs to customers.

### Other status changes

- `CONFIRMED` → backend sends `order_confirmed` (shipping + total)
- `RETURNED` → backend sends `order_returned`
- `DELIVERED` → delivered template with a **Give a Review** URL button (`/orders/{id}`)
- `CANCELLED` → cancelled template (not if already `CANCELLED`)

Customer cancel remains:

```http
POST /api/customer/orders/{id}/cancel
```

No extra WhatsApp call from the frontend.

---

## Admin: WhatsApp tools page

Add an admin page, e.g. **Settings → WhatsApp** or **Notifications → WhatsApp**. Gate it with `role` in `ADMIN|MANAGER` and `permissions` including `NOTIFICATIONS`. Hide it from `SALES` and `CUSTOMER`.

### 1. Health / configuration

```http
GET /api/admin/whatsapp/health
Authorization: Bearer <admin_token>
```

`data`:

```ts
{
  configured: boolean;                  // access token present
  phoneNumberIdConfigured: boolean;
  businessAccountIdConfigured: boolean;
}
```

UI: three green/red indicators. Never display or request the access token. If any is false, show:

> WhatsApp is not fully configured on the server. Order WhatsApp messages will be skipped. Ask a backend admin to set environment variables.

### 2. Send test message

```http
POST /api/admin/whatsapp/test
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**Default to a template.** Free-form text is often accepted by Meta (`messageId`) but never delivered unless the customer messaged the business in the last 24 hours.

```json
{
  "phoneNumber": "03114559538",
  "type": "template"
}
```

Optional: `"templateName": "hello_world"`.

Session text (only if you explicitly need it):

```json
{
  "phoneNumber": "03114559538",
  "type": "text",
  "message": "Test message from National Electronics"
}
```

- `phoneNumber` max 20 chars
- `type` optional, default `template`
- `message` required only when `type` is `text`

Success `data`:

```ts
{
  messageId: string | null;
  waId: string | null;
  to: string;
  type: "template" | "text";
  templateName: string | null;
  status: "ACCEPTED";
  warning: string | null;
}
```

Toast: Meta **accepted** the message, not that the phone received it. Show `data.warning` when present. Show `data.to` so the admin can confirm the normalized number. On 400, show the API `message` (e.g. template missing, recipient not allowed).

UI copy: “Development-mode numbers must be added in Meta → WhatsApp → API Setup → To.”

### 3. Staff recipients (new-order alerts)

On the same WhatsApp settings page, add a small table of **staff numbers** that get `admin_new_order` when a customer places an order. Gate with `NOTIFICATIONS`. Do **not** read numbers from env.

```http
GET /api/admin/whatsapp/recipients
Authorization: Bearer <admin_token>
```

`data` is an array (not paginated):

```ts
{
  id: string;
  phoneNumber: string;   // stored normalized, e.g. 923001234567
  label: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
```

```http
POST /api/admin/whatsapp/recipients
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "phoneNumber": "03001111111", "label": "Store manager" }
```

Optional: `"isActive": true` (default true). Invalid phone → 400. Duplicate after normalize → 409.

```http
GET /api/admin/whatsapp/recipients/{id}
PATCH /api/admin/whatsapp/recipients/{id}
DELETE /api/admin/whatsapp/recipients/{id}
```

PATCH body can include `phoneNumber`, `label`, `isActive`. Use `isActive: false` to pause without deleting. Inactive rows are not messaged.

UI: phone input, optional label, active toggle, delete. After create, show the normalized `data.phoneNumber`.

### 4. Notification history

```http
GET /api/admin/whatsapp/notifications?page=1&limit=20&status=FAILED&eventType=ORDER_SHIPPED&search=ORD
Authorization: Bearer <admin_token>
```

| Query | Default | Notes |
|---|---|---|
| `page` | `1` | ≥ 1 |
| `limit` | `20` | 1–100 |
| `status` | — | `PENDING` \| `SENT` \| `FAILED` |
| `eventType` | — | `ORDER_CONFIRMATION` \| `ORDER_CONFIRMED` \| `ORDER_SHIPPED` \| `ORDER_DELIVERED` \| `ORDER_CANCELLED` \| `ORDER_RETURNED` \| `ADMIN_NEW_ORDER` |
| `orderId` | — | Order UUID |
| `search` | — | Order number or phone digits |

Paginated: `data` is an array; `meta` has `page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPreviousPage`.

Row shape:

```ts
{
  id: string;
  orderId: string;
  orderNumber: string | null;
  customerId: string | null;
  phoneNumber: string;
  eventType: string;
  templateName: string;
  status: "PENDING" | "SENT" | "FAILED";
  messageId: string | null;
  errorMessage: string | null;
  attempts: number;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

UI: table with order number, event, status badge, phone, attempts, time. Filter chips for `FAILED` / `SENT`. Link `orderId` to admin order detail. Show Retry only when `status !== "SENT"`.

```http
GET /api/admin/whatsapp/notifications/{id}
POST /api/admin/whatsapp/notifications/{id}/retry
```

After retry, replace the row with `data` from the response. Do not invent a notifications table or other endpoints.

---

## Types to add

```ts
type WhatsAppHealth = {
  configured: boolean;
  phoneNumberIdConfigured: boolean;
  businessAccountIdConfigured: boolean;
};

type WhatsAppTestRequest = {
  phoneNumber: string;
  message: string;
};

type WhatsAppTestResult = {
  messageId: string | null;
  status: "SENT";
};

type WhatsAppNotification = {
  id: string;
  orderId: string;
  orderNumber: string | null;
  customerId: string | null;
  phoneNumber: string;
  eventType:
    | "ORDER_CONFIRMATION"
    | "ORDER_CONFIRMED"
    | "ORDER_SHIPPED"
    | "ORDER_DELIVERED"
    | "ORDER_CANCELLED"
    | "ORDER_RETURNED"
    | "ADMIN_NEW_ORDER";
  templateName: string;
  status: "PENDING" | "SENT" | "FAILED";
  messageId: string | null;
  errorMessage: string | null;
  attempts: number;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type UpdateOrderStatusRequest = {
  status:
    | "PENDING"
    | "CONFIRMED"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED"
    | "RETURNED";
  courier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  shippingAmount?: number;
};
```

Extend existing Order type with `courier`, `trackingNumber`, `trackingUrl`.

---

## Out of scope

- Meta Graph API from the browser
- Storing WhatsApp tokens in Next.js `.env`
- New order statuses
- Blocking checkout on WhatsApp failure
- Assuming the test text endpoint sends order templates

Match existing admin/customer UI patterns, auth, and API client. Follow `docs/ORDER_MANAGEMENT.md` and `docs/WHATSAPP.md` on the backend repo if available.

---

That is the full frontend job: collect phones, show tracking on orders, send shipping fields with `SHIPPED`, and add an admin WhatsApp health/test/history screen. The backend sends the actual WhatsApp messages.
