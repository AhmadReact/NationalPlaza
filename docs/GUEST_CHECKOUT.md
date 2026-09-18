# Guest Checkout — Frontend Guide

Customers can checkout **without signing up**. After add-to-cart they go straight to checkout, enter contact + shipping details, and place the order.

Base URL: `{HOST}/api`  
Envelope: `{ success, message, data, errors, meta }`

---

## Flow overview

```
Add to Cart (guest)
  → Cart page (optional edit qty)
  → Checkout page (no login)
       · email + phone
       · shipping address (inline form)
       · delivery method: A TO Z Cargo (pending quote, typically cheaper) or LCS (live tariff)
       · A TO Z: “Our representative will tell you the shipping charges.”
       · LCS: show quoted shipping on the preview
       · optional coupon / notes
  → Preview totals
  → Place order
  → Success (orderNumber) + clear guestToken
  → Email View Order → GET /api/guest/orders/{id}
```

**No account required.** Saved addresses (`/api/customer/addresses`) are only for logged-in users.

After checkout, guests can open the order from the confirmation email (`GET /api/guest/orders/{id}`) or look it up with order number + email (`POST /api/guest/orders/lookup`). When status is `DELIVERED`, they can review a line item with `POST /api/guest/orders/{id}/reviews`. See `docs/ORDER_MANAGEMENT.md`.

---

## Sequence diagram

```mermaid
sequenceDiagram
  actor User
  participant FE as Frontend
  participant API as Backend /api

  User->>FE: Add to Cart
  alt no guestToken
    FE->>API: POST /cart/guest
    API-->>FE: guestToken
    FE->>FE: localStorage.setItem(guestToken)
  end
  FE->>API: POST /cart/guest/{guestToken}/items
  API-->>FE: cart

  User->>FE: Proceed to checkout (no login)
  FE->>API: GET /cart/guest/{guestToken}
  FE->>API: GET /delivery-methods
  User->>FE: Enter email, address, delivery

  FE->>API: POST /checkout/guest/preview
  API-->>FE: totals
  User->>FE: Place order

  FE->>API: POST /checkout/guest/otp
  API-->>FE: phoneMasked + expiry
  FE->>User: OTP modal ("OTP sent to WhatsApp +92…")
  User->>FE: Enter 6-digit OTP

  FE->>API: POST /checkout/guest  (same body + otp)
  API-->>FE: order (PENDING)
  FE->>FE: remove guestToken
  FE->>User: Success page (orderNumber)
```

---

## Step-by-step APIs

### 1. Ensure guest cart + items

Same as add-to-cart flow:

| Step | API |
|------|-----|
| Create cart (once) | `POST /api/cart/guest` → save `data.guestToken` |
| Add items | `POST /api/cart/guest/{guestToken}/items` `{ productId, quantity? }` |
| View / edit | `GET` / `PATCH` / `DELETE` under `/api/cart/guest/{guestToken}/…` |

Store `guestToken` in `localStorage`.

---

### 2. Open checkout page (parallel loads)

```http
GET /api/cart/guest/{guestToken}
GET /api/delivery-methods
```

Pick **A TO Z Cargo** (`quotesLiveRates: false`, typically cheaper, pending quote) or **Leopards Courier (LCS)** (`quotesLiveRates: true`, live tariff). Do not show method `price` as the fee. Re-preview when city or courier changes.

Optional coupon preview:

```http
POST /api/coupons/validate
{ "code": "SAVE10", "subtotal": 299.97 }
```

Use `cart.subtotal` for `subtotal`. Block checkout if cart is empty.

**Do not** call `/api/customer/addresses` — guest has no saved addresses.

---

### 3. Preview totals

```http
POST /api/checkout/guest/preview
Content-Type: application/json

{
  "guestToken": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  "email": "guest@example.com",
  "phone": "+15551234567",
  "shippingAddress": {
    "fullName": "Jane Doe",
    "phone": "+15551234567",
    "line1": "123 Main St",
    "line2": "Apt 4B",
    "city": "New York",
    "state": "NY",
    "postalCode": "10001",
    "country": "US"
  },
  "billingSameAsShipping": true,
  "deliveryMethodId": "bbbbbbbb-cccc-dddd-eeee-ffffffffffff",
  "couponCode": "SAVE10",
  "notes": "Leave at the door"
}
```

| Field | Required | Notes |
|-------|----------|--------|
| `guestToken` | yes | UUID from guest cart |
| `email` | yes | Contact email (Resend order confirmation) |
| `phone` | no | Contact phone |
| `shippingAddress` | yes | Inline object (see below) |
| `billingSameAsShipping` | no | default `true` |
| `billingAddress` | if billing ≠ shipping | Same shape as shipping |
| `deliveryMethodId` | yes | From `GET /api/delivery-methods` |
| `couponCode` | no | Re-validated server-side |
| `notes` | no | max 1000 chars |

#### `shippingAddress` / `billingAddress`

| Field | Required | Rules |
|-------|----------|--------|
| `fullName` | yes | 2–120 |
| `line1` | yes | 2–200 |
| `city` | yes | 2–100 |
| `postalCode` | no | 2–20 when sent; omit or `""` stores empty |
| `phone` | no | max 30 |
| `line2` | no | max 200 |
| `state` | no | max 100 |
| `country` | no | 2-letter ISO, default `US` |

Call preview whenever the user changes address, delivery, or coupon.

#### Preview `data`

Same totals shape as logged-in checkout, plus:

```ts
{
  items: [/* … */],
  subtotal, discountAmount, shippingAmount, shippingPending, shippingMessage,
  shippingBreakdown, quotesLiveRates, deliveryMethodCode,
  taxRate, taxAmount, taxableAmount, total,
  deliveryMethodName,
  shippingAddress: { /* snapshot */ },
  billingAddress: { /* snapshot */ },
  billingSameAsShipping: boolean,
  guestEmail: string,
  guestPhone: string | null,
  couponCode: string | null
}
```

---

### 4. Send WhatsApp OTP

Same body as preview. A valid WhatsApp number is required (`phone` or `shippingAddress.phone`).

```http
POST /api/checkout/guest/otp
Content-Type: application/json
```

Success `data`:

```ts
{
  phoneMasked: "+923***4567";
  expiresInSeconds: 300;
  resendAvailableInSeconds: 60;
}
```

Show a modal: `OTP sent to WhatsApp ${data.phoneMasked}`. Call this endpoint again to resend (60s cooldown, max 8/hour).

### 5. Place order

Same body as preview, plus the 6-digit `otp`:

```http
POST /api/checkout/guest
Content-Type: application/json
```

```json
{
  "guestToken": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  "email": "guest@example.com",
  "phone": "+923001234567",
  "otp": "123456",
  "shippingAddress": { },
  "billingSameAsShipping": true,
  "deliveryMethodId": "bbbbbbbb-cccc-dddd-eeee-ffffffffffff"
}
```

Wrong code → `400` `"Invalid OTP"`. Expired → request a new OTP. Do not create the order until OTP succeeds.

#### Success `data`

```ts
{
  id: string;
  orderNumber: string;       // show on success page
  status: "PENDING";
  items: [/* … */];
  subtotal, discountAmount, shippingAmount, shippingPending, shippingMessage,
  taxRate, taxAmount, total,
  deliveryMethodName,
  shippingAddress, billingAddress,
  billingSameAsShipping,
  notes,
  guestEmail,
  guestPhone,
  createdAt, updatedAt
}
```

#### Frontend after success

1. Show **order number** + **total**  
2. `localStorage.removeItem("guestToken")` — guest cart is deleted server-side  
3. Set cart badge to `0`  

---

## Logged-in vs guest checkout

| | Guest | Logged-in customer |
|--|-------|---------------------|
| Cart | `/api/cart/guest/…` | `/api/customer/cart` |
| Preview | `POST /api/checkout/guest/preview` | `POST /api/customer/checkout/preview` |
| Send OTP | `POST /api/checkout/guest/otp` | `POST /api/customer/checkout/otp` |
| Place | `POST /api/checkout/guest` `{ …, otp }` | `POST /api/customer/checkout` `{ …, otp }` |
| Address | **Inline** in body | Saved `shippingAddressId` |
| Auth | Public (no JWT) | Bearer JWT |
| Contact | `email` (+ optional `phone`) | From user account |

---

## Recommended UI path

1. Cart drawer → **Checkout** (always allowed for guests)  
2. Optional: “Have an account? Sign in” (login with `guestToken` merges cart, then use customer checkout)  
3. Guest form: email, phone, shipping, delivery, coupon  
4. Live preview → Place order → Success  

Do **not** force signup before checkout.

---

## Errors

| Status | Message | Action |
|--------|---------|--------|
| `400` | `Cart is empty` | Back to shop |
| `404` | `Guest cart not found` | Create new guest cart / restart |
| `400` | Product unavailable / stock | Refresh cart |
| `404` | `Delivery method not found` | Reload delivery list |
| `400`/`404` | Coupon errors | Clear coupon, show message |
| `400` | `billingAddress is required when…` | Show billing form |
| `400` | `A valid WhatsApp phone number is required…` | Collect phone |
| `400` | `Invalid OTP` | Stay on OTP modal, show error |
| `400` | `OTP expired. Please request a new code` | Resend OTP |
| `429` | Wait / too many OTP requests | Disable resend until cooldown |

---

## Quick reference

| Action | Method | Path | Auth |
|--------|--------|------|------|
| Preview guest order | `POST` | `/api/checkout/guest/preview` | Public |
| Send checkout OTP | `POST` | `/api/checkout/guest/otp` | Public |
| Place guest order | `POST` | `/api/checkout/guest` | Public |
| View guest order | `GET` | `/api/guest/orders/:id` | Public |
| Look up guest order | `POST` | `/api/guest/orders/lookup` | Public |
| Guest review (delivered order) | `POST` | `/api/guest/orders/:id/reviews` | Public |
| Delivery methods | `GET` | `/api/delivery-methods` | Public |
| Validate coupon | `POST` | `/api/coupons/validate` | Public |
| Guest cart | | `/api/cart/guest/…` | Public |

Related docs:

- `docs/CART_ADD_TO_CART_FLOW.md` — add to cart + logged-in checkout  
- `docs/PRODUCT_API.md` — product catalog  
