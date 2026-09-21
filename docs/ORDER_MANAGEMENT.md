# Order Management — Frontend Guide

Orders are created by checkout (customer or guest). This guide covers **viewing**, **cancelling**, **invoices**, and **admin status updates** after an order exists.

Base URL: `{HOST}/api`  
Envelope: `{ success, message, data, errors, meta }`  
Swagger: `{HOST}/docs` (tag: **Orders**)

Auth: `Authorization: Bearer <access_token>` on staff and customer endpoints. Guest order lookup is public.

---

## Who uses what

| Audience | Routes | Roles |
|----------|--------|--------|
| Guest (no account) | `/api/guest/orders…` | Public — guest orders only |
| Logged-in customer | `/api/customer/orders…` | Any authenticated user (own orders only) |
| Staff / admin | `/api/orders…` | `ADMIN` \| `MANAGER` \| `SALES` + `ORDERS` permission |

Guest checkout orders have `userId` null and `guestEmail` / `guestPhone` set. They appear in the **admin** list and can be opened from the confirmation email via `GET /api/guest/orders/{id}`. They never appear in `GET /api/customer/orders`.

Related: `docs/GUEST_CHECKOUT.md`, `docs/CART_ADD_TO_CART_FLOW.md` (place order).

---

## Order status lifecycle

```
PENDING → CONFIRMED → SHIPPED → DELIVERED
   │          │           │
   └─ CANCELLED           └─ RETURNED
              └─ CANCELLED      (also DELIVERED → RETURNED)
```

| Status | Meaning | Terminal? |
|--------|---------|-----------|
| `PENDING` | Placed. A TO Z still needs a staff shipping quote; LCS already has a live tariff | no |
| `CONFIRMED` | Staff confirmed; shipping amount stored | no |
| `SHIPPED` | In transit | no |
| `DELIVERED` | Completed | no (can still → `RETURNED`) |
| `CANCELLED` | Cancelled | yes |
| `RETURNED` | Returned | yes |

**Allowed transitions** (also from `GET /api/orders/statuses`):

| From | To |
|------|-----|
| `PENDING` | `CONFIRMED`, `CANCELLED` |
| `CONFIRMED` | `SHIPPED`, `CANCELLED` |
| `SHIPPED` | `DELIVERED`, `RETURNED` |
| `DELIVERED` | `RETURNED` |
| `CANCELLED` / `RETURNED` | _(none)_ |

Same status → same status is allowed (no-op).

**Stock:** moving to `CANCELLED` or `RETURNED` restores inventory.

**Customer cancel:** only when status is `PENDING` or `CONFIRMED`.

**Shipping:** A TO Z Cargo checkouts store `shippingAmount: 0` (`shippingPending: true`). Staff must send `shippingAmount` when confirming those orders. LCS checkouts already store the live tariff; staff can confirm without sending `shippingAmount`. Sending a new amount still overwrites and recalculates `total`.

---

## Order shape (`data`)

Same object for list items and detail:

```ts
{
  id: string;                    // UUID
  orderNumber: string;           // display id, e.g. search key
  status: OrderStatus;

  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;

  subtotal: number;
  couponCode: string | null;
  discountAmount: number;
  deliveryMethodName: string;
  shippingAmount: number;
  shippingPending: boolean;      // true while PENDING and shippingAmount is 0 (A TO Z)
  shippingMessage: string | null; // pending copy when shippingPending; otherwise null
  taxRate: number;
  taxAmount: number;
  total: number;

  shippingAddress: AddressSnapshot;
  billingAddress: AddressSnapshot;
  billingSameAsShipping: boolean;
  notes: string | null;

  guestEmail?: string | null;    // guest orders only
  guestPhone?: string | null;    // guest orders only
  courier?: string | null;       // optional shipping provider
  trackingNumber?: string | null;
  trackingUrl?: string | null;

  createdAt: string;             // ISO
  updatedAt: string;
}
```

`AddressSnapshot`:

```ts
{
  fullName: string;
  phone: string | null;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
}
```

**List responses** are paginated — `data` is an array; `meta` has `page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPreviousPage`.

---

## Customer flows

### 1. My orders list

```http
GET /api/customer/orders?page=1&limit=20&status=PENDING&search=ORD
Authorization: Bearer <token>
```

| Query | Default | Notes |
|-------|---------|--------|
| `page` | `1` | ≥ 1 |
| `limit` | `20` | 1–100 |
| `status` | — | Optional filter (case-insensitive) |
| `search` | — | Matches **order number** |

Only orders for the current user (`userId`). Guest orders never appear here.

**UI:** table/cards with `orderNumber`, `status`, `total`, `createdAt`; link to detail by `id`.

---

### 2. Order detail

```http
GET /api/customer/orders/{id}
Authorization: Bearer <token>
```

`404` if missing or not owned by the user.

**UI:** line items, totals breakdown, shipping/billing snapshots, status badge, cancel + invoice actions when allowed.

---

### 3. Cancel order

```http
POST /api/customer/orders/{id}/cancel
Authorization: Bearer <token>
```

No body. Returns updated order (`status: CANCELLED`).

| Condition | Result |
|-----------|--------|
| Status `PENDING` or `CONFIRMED` | Success |
| Any other status | `400` — only PENDING/CONFIRMED can be cancelled |
| Wrong / missing order | `404` |

**UI:** show Cancel only when `status === "PENDING" || status === "CONFIRMED"`. Confirm dialog → call → refresh detail/list.

---

### 4. Download invoice (PDF)

```http
GET /api/customer/orders/{id}/invoice
Authorization: Bearer <token>
Accept: application/pdf
```

**Not** JSON envelope — raw PDF bytes.

- `Content-Type: application/pdf`
- `Content-Disposition: attachment; filename="invoice-{orderNumber}.pdf"`

```ts
const res = await fetch(`${HOST}/api/customer/orders/${id}/invoice`, {
  headers: { Authorization: `Bearer ${token}` },
});
const blob = await res.blob();
const url = URL.createObjectURL(blob);
// trigger <a download> or window.open(url)
```

---

## Guest flows

Email **View Order** goes to `/orders/{orderId}` with no session. Use the public guest endpoints. Same order `data` shape as customer detail.

### 1. Order detail (email link)

```http
GET /api/guest/orders/{id}
```

No auth. `{id}` is the order UUID. Only guest orders are returned (`userId` is null).

| Result | Meaning |
|--------|---------|
| `200` | Render the order page |
| `404` | Missing, or this is a customer order — send the user to login with return to `/orders/{id}` |
| `400` | `{id}` is not a UUID |

**UI:** status, items, totals, shipping address, `courier` / `trackingNumber` / `trackingUrl` when present. Hide cancel and invoice (those require a customer JWT).

### 2. Look up by order number + email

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

| Field | Required | Notes |
|-------|----------|--------|
| `orderNumber` | yes | From the success page / email |
| `email` | yes | The email used at guest checkout |

`404` if the pair does not match a guest order (same message whether the number or email is wrong).

### 3. Review a delivered item

Guests can rate a product **once per delivered guest order** that contains it. No account. Proof is the order id + checkout email. A later delivered order of the same product can be reviewed again.

They reach this page from:

- Email **View Order**
- Order lookup (order number + email)
- WhatsApp delivered message button **Give a Review** (same `/orders/{orderId}` URL)

On `/orders/{orderId}` with no JWT: if `data.status === 'DELIVERED'`, show **Write a review** on each item that still has a `productId`.

```http
POST /api/guest/orders/{orderId}/reviews
Content-Type: application/json
```

```json
{
  "email": "guest@example.com",
  "productId": "44444444-4444-4444-4444-444444444444",
  "rating": 5,
  "title": "Great",
  "body": "Arrived as described"
}
```

| Field | Required | Notes |
|--------|----------|--------|
| `email` | yes | Checkout email (`guestEmail`). Trimmed / lowercased |
| `productId` | yes | Must be a line on this order |
| `rating` | yes | Integer 1–5 |
| `title` | no | Max 120 |
| `body` | no | Max 5000 |

| Result | Meaning |
|--------|---------|
| `201` | Review created (`isVerifiedPurchase: true`, `author.role: "GUEST"`) |
| `404` | Missing guest order, or email does not match (same message as lookup) |
| `400` | Order is not `DELIVERED` — `You can review after the order is delivered` |
| `400` | Product is not on the order |
| `400` | Already reviewed this product **for this order** |
| `404` | Product no longer exists |

Do **not** call `POST /api/products/{productId}/reviews` without a JWT. Replies, images, and helpful votes stay logged-in.

`author.id` / `userId` are `null` until the guest later signs up or logs in with the same email (reviews are then attached to the account).

### 4. Logged-in customer review (one per delivered order)

Same rule as guests: they can review a product **once per delivered order** that contains it. Buy and receive it again → they can review again. Quantity on a single order still counts as **one** review for that product on that order.

On `/orders/{orderId}` **with** a customer JWT: load `GET /api/customer/orders/{id}`. If `status === 'DELIVERED'`, show **Write a review** per item and submit:

```http
POST /api/products/{productId}/reviews
Authorization: Bearer <customer_token>
Content-Type: application/json
```

```json
{
  "orderId": "11111111-1111-1111-1111-111111111111",
  "rating": 5,
  "title": "Great",
  "body": "Arrived as described"
}
```

`orderId` is required (`data.id` of this order). No `email` field. Do **not** use the guest review endpoint while logged in.

| Result | Meaning |
|--------|---------|
| `201` | Review created (`isVerifiedPurchase: true`, `orderId` set) |
| `404` | Order not found or not this customer’s |
| `400` | `You can review after the order is delivered` |
| `400` | `This product is not on the order` |
| `400` | `You have already reviewed this product for this order` |

Prefer showing the CTA **only on that delivered order page**. Hide it for a line after this `orderId` was reviewed. A later delivered order of the same product gets a new button.

---

## Admin / staff flows

Roles: `ADMIN` | `MANAGER` | `SALES` with `ORDERS` permission.

### 1. Status catalog (build status UI)

```http
GET /api/orders/statuses
Authorization: Bearer <token>
```

```ts
// data
[
  { status: "PENDING", next: ["CONFIRMED", "CANCELLED"] },
  { status: "CONFIRMED", next: ["SHIPPED", "CANCELLED"] },
  // …
]
```

**UI:** for current order status, enable only buttons/select options in `next` (plus current for no-op). Prefer this over hardcoding transitions.

---

### 2. All orders list

```http
GET /api/orders?page=1&limit=20&status=SHIPPED&search=ORD-2026
Authorization: Bearer <token>
```

Same query params as customer list. Includes **guest and customer** orders.

**UI tips:**

- Filter chips by status
- Search by order number
- Guest row: show `guestEmail` / `guestPhone` when `guestEmail` is present
- Customer row: shipping `fullName` is enough if no guest fields

---

### 3. Order detail

```http
GET /api/orders/{id}
Authorization: Bearer <token>
```

Same order shape. Use for fulfillment screens and status updates.

---

### 4. Update status

```http
PATCH /api/orders/{id}/status
Authorization: Bearer <token>
Content-Type: application/json

{ "status": "CONFIRMED", "shippingAmount": 250 }
```

When marking `SHIPPED`, you may also set tracking fields (optional):

```json
{
  "status": "SHIPPED",
  "courier": "Leopards",
  "trackingNumber": "123456789",
  "trackingUrl": "https://track.example.com/123456789"
}
```

| Field | Required | Notes |
|-------|----------|--------|
| `status` | yes | Enum; case-insensitive input accepted |
| `shippingAmount` | **yes when confirming A TO Z** (`shippingAmount` is still 0). Optional when LCS already quoted | `>= 0`, 2 decimal places. Recalculates `total`. |
| `courier` | no | Shipping provider name |
| `trackingNumber` | no | Courier tracking id |
| `trackingUrl` | no | Public tracking link |

Same status with no shipping-field / amount changes is a no-op (no WhatsApp or email message). Status changes emit `order.status.changed` after the database update succeeds. `EmailOrderListener` and `WhatsAppOrderListener` handle that event independently — see `docs/EMAIL.md` and `docs/WHATSAPP.md`.

Success → updated order + message like `Order status updated to CONFIRMED`.

Invalid transition → `400` with allowed list, e.g.  
`Cannot transition order from PENDING to SHIPPED. Allowed: CONFIRMED, CANCELLED`

Confirm A TO Z without shipping → `400` — `shippingAmount is required when confirming an order`

**UI:**

1. Load `GET /orders/statuses` once (cache)
2. On detail, options = `statuses.find(s => s.status === order.status).next`
3. When moving to `CONFIRMED`, if `order.shippingAmount` is 0, show a shipping amount input, then `PATCH` with `{ status: "CONFIRMED", shippingAmount }`. If LCS already quoted (`shippingAmount > 0`), confirm without that field.
4. On change → `PATCH` → replace local order with `data`
5. Disable control while request in flight

Suggested primary path for ops:

`PENDING` → `CONFIRMED` (enter shipping only if still 0) → `SHIPPED` → `DELIVERED`  
Separate actions for `CANCELLED` / `RETURNED` with confirm (stock restores).

---

### 5. Admin invoice PDF

```http
GET /api/orders/{id}/invoice
Authorization: Bearer <token>
```

Same binary PDF behavior as customer invoice.

---

## Recommended screens

### Customer app

```
Account → Orders
  → list (filter/search optional)
  → detail
       · status timeline (visual only; customer cannot advance status)
       · Cancel (if PENDING/CONFIRMED)
       · Download invoice
```

### Admin app

```
Orders
  → list (status filter + order# search)
  → detail
       · guest contact if present
       · status dropdown from /orders/statuses
       · Download invoice
```

---

## Sequence (admin fulfill)

```mermaid
sequenceDiagram
  actor Staff
  participant FE as Admin UI
  participant API as Backend /api

  Staff->>FE: Open Orders
  FE->>API: GET /orders?page=1
  API-->>FE: paginated orders

  Staff->>FE: Open order
  FE->>API: GET /orders/{id}
  FE->>API: GET /orders/statuses
  API-->>FE: order + transitions

  Staff->>FE: Confirm order + shipping amount
  FE->>API: PATCH /orders/{id}/status { status: CONFIRMED, shippingAmount: 250 }
  API-->>FE: updated order

  Staff->>FE: Download invoice
  FE->>API: GET /orders/{id}/invoice
  API-->>FE: application/pdf
```

---

## Errors

| Status | When | Frontend action |
|--------|------|-----------------|
| `401` | Missing/invalid token | Login |
| `403` | Staff route without role/permission | Hide admin UI |
| `404` | Order not found / not owned | Back to list |
| `400` | Invalid status transition | Show message; refresh allowed `next` |
| `400` | Customer cancel not PENDING/CONFIRMED | Hide cancel; refresh order |
| `400` | Validation (bad enum, page, etc.) | Fix query/body |

---

## Quick reference

| Action | Method | Path | Auth |
|--------|--------|------|------|
| Guest order (email) | `GET` | `/api/guest/orders/:id` | Public |
| Guest lookup | `POST` | `/api/guest/orders/lookup` | Public |
| Guest review (delivered) | `POST` | `/api/guest/orders/:id/reviews` | Public |
| My orders | `GET` | `/api/customer/orders` | Customer JWT |
| My order | `GET` | `/api/customer/orders/:id` | Customer JWT |
| Logged-in review (one per delivered order) | `POST` | `/api/products/:productId/reviews` | Customer JWT |
| Cancel mine | `POST` | `/api/customer/orders/:id/cancel` | Customer JWT |
| My invoice | `GET` | `/api/customer/orders/:id/invoice` | Customer JWT (PDF) |
| Status map | `GET` | `/api/orders/statuses` | Staff |
| All orders | `GET` | `/api/orders` | Staff |
| Order detail | `GET` | `/api/orders/:id` | Staff |
| Update status | `PATCH` | `/api/orders/:id/status` | Staff |
| Admin invoice | `GET` | `/api/orders/:id/invoice` | Staff (PDF) |

Place order (creates the order):

| Action | Method | Path |
|--------|--------|------|
| Customer checkout | `POST` | `/api/customer/checkout` |
| Guest checkout | `POST` | `/api/checkout/guest` |
