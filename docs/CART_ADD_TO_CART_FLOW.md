# Add to Cart — Frontend API Flow

Guide for frontend when the user clicks **Add to Cart**.

Base URL: `{HOST}/api`  
Response envelope (all endpoints):

```json
{
  "success": true,
  "message": "…",
  "data": { },
  "errors": null,
  "meta": null
}
```

---

## Quick decision

```
User clicks "Add to Cart"
        │
        ├─ Has access token? ──YES──► POST /api/customer/cart/items
        │                              Authorization: Bearer <token>
        │
        └─ Guest ──► has guestToken in localStorage?
                          │
                          ├─ NO ──► POST /api/cart/guest
                          │         save data.guestToken
                          │              │
                          │              ▼
                          └─ YES ─► POST /api/cart/guest/{guestToken}/items
```

Guest identity is a **UUID `guestToken` in the URL path** (store in `localStorage`).  
There is **no** guest cookie or `x-guest` header.

---

## Cart response shape (`data`)

Returned by create / get / add / update / remove / merge / clear:

```ts
{
  id: string;
  userId: string | null;
  guestToken: string | null;
  items: Array<{
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number;      // salePrice ?? price
    lineTotal: number;      // unitPrice * quantity
    product: {
      id: string;
      name: string;
      slug: string;
      sku: string;
      price: number;
      salePrice: number | null;
      stock: number;
      status: "ACTIVE" | "INACTIVE";
    };
    createdAt: string;
    updatedAt: string;
  }>;
  itemCount: number;        // sum of quantities
  subtotal: number;         // sum of lineTotals
  createdAt: string;
  updatedAt: string;
}
```

Use this payload to refresh the cart drawer / badge — **no extra GET is required after add**.

---

## Sequence A — Logged-in customer

### 1. Click Add to Cart

```http
POST /api/customer/cart/items
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "productId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  "quantity": 1
}
```

| Field | Required | Rules |
|-------|----------|--------|
| `productId` | yes | UUID of product |
| `quantity` | no | int 1–999, default `1` |

### 2. Backend behavior

1. Resolve user from JWT  
2. Get or create that user’s cart  
3. Validate product (exists, `ACTIVE`, in stock)  
4. If line exists → **add** quantities; else create line  
5. Total qty for that product must be ≤ stock  
6. Return full cart in `data`

### 3. Frontend after success

1. Update cart UI from `data` (`itemCount`, `subtotal`, `items`)  
2. Show success toast / animation  

### Optional later calls

| When | API |
|------|-----|
| Open cart page / drawer refresh | `GET /api/customer/cart` |
| Change qty | `PATCH /api/customer/cart/items/:productId` `{ "quantity": 2 }` |
| Remove line | `DELETE /api/customer/cart/items/:productId` |
| Clear cart | `DELETE /api/customer/cart` |

`quantity: 0` on PATCH also removes the line.

---

## Sequence B — Guest (not logged in)

### 1. Ensure `guestToken`

If `localStorage.guestToken` is missing:

```http
POST /api/cart/guest
```

**Response `data` includes `guestToken`** — save it:

```ts
localStorage.setItem("guestToken", data.guestToken);
```

### 2. Add item

```http
POST /api/cart/guest/{guestToken}/items
Content-Type: application/json

{
  "productId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  "quantity": 1
}
```

Same body rules as customer add.

### 3. Frontend after success

Same as logged-in: update UI from returned `data`.

### If guest cart was lost (`404 Guest cart not found`)

1. `POST /api/cart/guest` → new token  
2. Save token  
3. Retry add  

### Optional guest APIs

| When | API |
|------|-----|
| Load cart | `GET /api/cart/guest/:guestToken` |
| Change qty | `PATCH /api/cart/guest/:guestToken/items/:productId` |
| Remove line | `DELETE /api/cart/guest/:guestToken/items/:productId` |
| Clear cart | `DELETE /api/cart/guest/:guestToken` |

---

## Sequence C — Guest later logs in / registers (merge)

Guest cart must be attached to the user **before checkout**.

### Preferred — quiet merge on auth

Include `guestToken` on login or register:

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "…",
  "guestToken": "<uuid-from-localStorage>"
}
```

Same optional field on `POST /api/auth/register`.

- Merge runs in the background  
- **Auth never fails** if guest cart is missing/invalid  
- After success: `localStorage.removeItem("guestToken")`  
- Load user cart: `GET /api/customer/cart`

### Alternative — explicit merge after login

```http
POST /api/customer/cart/merge
Authorization: Bearer <access_token>
Content-Type: application/json

{ "guestToken": "<uuid>" }
```

Returns `404` if guest cart does not exist. Clear local `guestToken` on success.

### Merge rules

- Same `productId` → quantities **summed**, then **capped at stock**  
- Inactive / deleted products skipped  
- Guest cart deleted after merge  

---

## End-to-end diagrams

### Guest adds to cart

```mermaid
sequenceDiagram
  actor User
  participant FE as Frontend
  participant API as Backend /api

  User->>FE: Add to Cart
  alt no guestToken
    FE->>API: POST /cart/guest
    API-->>FE: cart + guestToken
    FE->>FE: localStorage.setItem(guestToken)
  end
  FE->>API: POST /cart/guest/{guestToken}/items
  Note right of FE: { productId, quantity }
  API-->>FE: full cart
  FE->>User: update badge / drawer
```

### Logged-in adds to cart

```mermaid
sequenceDiagram
  actor User
  participant FE as Frontend
  participant API as Backend /api

  User->>FE: Add to Cart
  FE->>API: POST /customer/cart/items
  Note right of FE: Bearer token + { productId, quantity }
  API-->>FE: full cart
  FE->>User: update badge / drawer
```

### Guest → login → checkout

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as Backend /api

  FE->>API: POST /auth/login { email, password, guestToken }
  API-->>FE: tokens (+ quiet cart merge)
  FE->>FE: remove guestToken from localStorage
  FE->>API: GET /customer/cart
  FE->>API: POST /customer/checkout/preview
  FE->>API: POST /customer/checkout
  Note over API: order placed, user cart cleared
```

---

## Errors to handle on Add to Cart

| Status | Typical message | Frontend action |
|--------|-----------------|-----------------|
| `400` | `Product is not available for purchase` | Toast; disable buy if inactive |
| `400` | `Product is out of stock` | Toast; show out of stock |
| `400` | `Only {n} unit(s) available in stock` | Toast; clamp qty UI to `n` |
| `404` | `Product not found` | Toast; refresh product |
| `404` | `Guest cart not found` | Recreate guest cart + retry |
| `401` | Unauthorized | Redirect login / use guest flow |
| `400` | Validation failed | Show field errors from `errors[]` |

Add is **cumulative**: if cart already has 2 and user adds 3, backend checks `5 ≤ stock`.

---

## Next steps after Add to Cart

After a successful add, guide the user through this path:

```
Add to Cart (done)
    → Cart page / drawer (view · edit qty · remove)
    → Checkout
         · Guest (no signup)  → see docs/GUEST_CHECKOUT.md
         · Or login/register (+ merge cart) → customer checkout below
    → Preview totals
    → Place order
    → Order success (orderNumber)
```

**Preferred for guests:** go straight to checkout without forcing signup.  
APIs: `POST /api/checkout/guest/preview` and `POST /api/checkout/guest`  
Full guide: **[`docs/GUEST_CHECKOUT.md`](./GUEST_CHECKOUT.md)**

---

### Step 1 — Open cart (view / edit)

**Logged in**

```http
GET /api/customer/cart
Authorization: Bearer <token>
```

**Guest**

```http
GET /api/cart/guest/{guestToken}
```

Use `data.items`, `data.itemCount`, `data.subtotal` to render the cart.

Cart has **no shipping amount**. Shipping is chosen at checkout (LCS live rate or A TO Z pending quote). Do not calculate a fee on this page.

| User action | API |
|-------------|-----|
| Change quantity | `PATCH …/items/:productId` body `{ "quantity": 2 }` |
| Remove one line | `DELETE …/items/:productId` |
| Clear all | `DELETE` cart endpoint (customer or guest) |

- `quantity: 0` on PATCH also removes the line  
- Each call returns the **full updated cart** — refresh UI from `data`  
- CTA: **Proceed to checkout**

---

### Step 2 — Must be logged in before checkout

Checkout is **JWT-only**. Guests cannot place orders.

| If | Then |
|----|------|
| Already logged in | Go to Step 3 |
| Guest | Login or register **with** `guestToken` in the body (quiet merge), then clear local `guestToken` |

```http
POST /api/auth/login
{
  "email": "user@example.com",
  "password": "…",
  "guestToken": "<from-localStorage>"
}
```

Or after login without `guestToken`:

```http
POST /api/customer/cart/merge
Authorization: Bearer <token>
{ "guestToken": "<uuid>" }
```

Then confirm cart:

```http
GET /api/customer/cart
```

If cart is empty → block checkout and send user back to shop.

---

### Step 3 — Load checkout prerequisites (parallel)

On the checkout page, load:

```http
GET /api/customer/addresses          # JWT
GET /api/delivery-methods            # Public
GET /api/customer/cart               # JWT — confirm still non-empty
```

Optional coupon check (before or while filling form):

```http
POST /api/coupons/validate
{
  "code": "SAVE10",
  "subtotal": 299.97
}
```

Use `cart.subtotal` for `subtotal`. Checkout **re-validates** the coupon server-side; this is only for UI feedback.

#### If user has no address

```http
POST /api/customer/addresses
Authorization: Bearer <token>
Content-Type: application/json

{
  "fullName": "Jane Doe",
  "line1": "123 Main St",
  "city": "New York",
  "postalCode": "10001",
  "phone": "+15551234567",
  "country": "US",
  "isDefault": true
}
```

Required: `fullName`, `line1`, `city`, `postalCode`.  
Optional: `label`, `phone`, `line2`, `state`, `country` (2-letter ISO, default `US`), `isDefault`.

Save returned `id` as `shippingAddressId`.

#### Delivery methods

`GET /api/delivery-methods` returns active methods. Send `deliveryMethodId` at checkout. **Do not show `price` as a shipping fee** — it is not the live rate.

| `code` | Name | `quotesLiveRates` | Checkout behaviour |
|--------|------|-------------------|--------------------|
| `A_TO_Z` | A TO Z Cargo | `false` | No live fee. Show: “Our representative will tell you the shipping charges.” Typically cheaper than LCS. |
| `LCS` | Leopards Courier (LCS) | `true` | Call preview whenever city or method changes. Show `shippingAmount` and optional `shippingBreakdown` immediately. |

If LCS cannot quote (unknown city or API down), preview returns `400`/`503` with a message to choose A TO Z Cargo.

---

### Step 4 — Checkout form → preview totals

Whenever the user changes address, delivery, billing, or coupon, call preview:

```http
POST /api/customer/checkout/preview
Authorization: Bearer <token>
Content-Type: application/json

{
  "shippingAddressId": "<uuid>",
  "billingSameAsShipping": true,
  "deliveryMethodId": "<uuid>",
  "couponCode": "SAVE10",
  "notes": "Leave at the door"
}
```

| Field | Required | Notes |
|-------|----------|--------|
| `shippingAddressId` | yes | UUID from addresses API |
| `deliveryMethodId` | yes | UUID from delivery methods |
| `billingSameAsShipping` | no | default `true` |
| `billingAddressId` | if billing ≠ shipping | required when `billingSameAsShipping` is `false` |
| `couponCode` | no | trimmed/uppercased server-side |
| `notes` | no | max 1000 chars |

**Do not send cart line items** — server reads the customer cart.

#### Preview `data` (show on UI)

```ts
{
  items: [{ productId, productName, sku, quantity, unitPrice, lineTotal }],
  subtotal: number;
  couponCode: string | null;
  discountAmount: number;
  deliveryMethodName: string;
  deliveryMethodCode: string;
  quotesLiveRates: boolean;
  shippingAmount: number;   // live LCS tariff, or 0 for A TO Z
  shippingPending: boolean; // true only for A TO Z (no live quote)
  shippingMessage: string | null; // pending copy for A TO Z; null for LCS
  shippingBreakdown?: {     // LCS only
    shipmentCharges: number;
    cashHandling: number;
    insuranceCharges: number;
    gstAmount: number;
    fuelSurchargeAmount: number;
    total: number;
  };
  taxRate: number;          // e.g. 0.08
  taxAmount: number;
  taxableAmount: number;    // max(subtotal - discount, 0)
  total: number;            // taxable + tax + shippingAmount
  shippingAddress: { fullName, phone, line1, line2, city, state, postalCode, country };
  billingAddress: { /* same shape */ };
  billingSameAsShipping: boolean;
}
```

Formula: `total = taxableAmount + taxAmount + shippingAmount`. Tax is not applied to shipping. Re-preview when the customer changes city or courier so LCS rates update on the go.

---

### Step 5 — Send WhatsApp OTP, then place order

Same body as preview:

```http
POST /api/customer/checkout/otp
Authorization: Bearer <token>
Content-Type: application/json
```

Show a modal with `OTP sent to WhatsApp ${data.phoneMasked}`. Then place the order with the same body plus `otp`:

```http
POST /api/customer/checkout
Authorization: Bearer <token>
Content-Type: application/json

{
  "shippingAddressId": "<uuid>",
  "billingSameAsShipping": true,
  "deliveryMethodId": "<uuid>",
  "couponCode": "SAVE10",
  "notes": "Leave at the door",
  "otp": "123456"
}
```

Wrong code → `400` `"Invalid OTP"`. The order is created only after OTP verification.

#### What the backend does

1. Same validation as preview (stock, address, delivery, coupon)  
2. Creates order with status **`PENDING`**  
3. Decrements stock  
4. Increments coupon usage if used  
5. **Clears the customer cart**  
6. Returns the order  

#### Order `data` (success page)

```ts
{
  id: string;
  orderNumber: string;      // e.g. "ORD-…"
  status: "PENDING";
  items: [/* same as preview lines */];
  subtotal: number;
  couponCode: string | null;
  discountAmount: number;
  deliveryMethodName: string;
  shippingAmount: number;       // live LCS tariff, or 0 for A TO Z
  shippingPending: boolean;
  shippingMessage: string | null;
  taxRate: number;
  taxAmount: number;
  total: number;
  shippingAddress: { /* snapshot */ };
  billingAddress: { /* snapshot */ };
  billingSameAsShipping: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}
```

Frontend:

1. Show **order number**, **total**, **status**  
2. Set cart badge to `0` (cart cleared server-side)  
3. Optional: link to order detail / download invoice  

---

### Step 6 — After success (optional)

| Action | API |
|--------|-----|
| Order detail | `GET /api/customer/orders/:id` |
| List orders | `GET /api/customer/orders?page=1&limit=20` |
| Download PDF invoice | `GET /api/customer/orders/:id/invoice` → `application/pdf` |
| Cancel (if still `PENDING` or `CONFIRMED`) | `POST /api/customer/orders/:id/cancel` |

Invoice is **not** embedded in the place-order response — download separately.

Order statuses: `PENDING` → `CONFIRMED` → `SHIPPED` → `DELIVERED` (+ `CANCELLED` / `RETURNED`).

---

### Full sequence (cart → order)

```mermaid
sequenceDiagram
  actor User
  participant FE as Frontend
  participant API as Backend /api

  User->>FE: Open cart
  FE->>API: GET /customer/cart (or guest cart)
  API-->>FE: cart items

  alt Guest
    FE->>API: POST /auth/login { guestToken }
    API-->>FE: tokens + quiet merge
    FE->>FE: clear guestToken
  end

  FE->>API: GET /customer/addresses
  FE->>API: GET /delivery-methods
  User->>FE: Select address, delivery, optional coupon

  FE->>API: POST /customer/checkout/preview
  API-->>FE: totals
  User->>FE: Confirm pay / place order

  FE->>API: POST /customer/checkout/otp
  API-->>FE: phoneMasked + expiry
  FE->>User: OTP modal
  User->>FE: Enter 6-digit OTP

  FE->>API: POST /customer/checkout  (same body + otp)
  API-->>FE: order (PENDING) + cart cleared
  FE->>User: Success page (orderNumber, total)
  opt Invoice
    FE->>API: GET /customer/orders/{id}/invoice
  end
```

---

### Checkout / cart errors to handle

| Status | Message | UI action |
|--------|---------|-----------|
| `400` | `Cart is empty` | Redirect to shop |
| `400` | `Product "…" is not available` | Remove/refresh cart |
| `400` | `Only {n} unit(s) available for "…"` | Clamp qty / toast |
| `400` | `One or more items no longer have enough stock` | Refresh cart, retry |
| `404` | `Address not found` | Re-pick / create address |
| `400` | `billingAddressId is required when billingSameAsShipping is false` | Collect billing address |
| `404` | `Delivery method not found` | Re-load delivery list |
| `404` / `400` | Coupon errors (inactive, expired, min subtotal, usage limit) | Clear coupon, show message |
| `401` | Unauthorized | Redirect to login |

---

## Frontend checklist

1. **Guest token** — create once via `POST /api/cart/guest`, persist in `localStorage`  
2. **Add click** — customer route if JWT present, else guest route  
3. **Use returned cart** — update badge/`itemCount` from add response  
4. **Cart page** — GET cart; PATCH/DELETE for qty/remove  
5. **Login/register** — always send `guestToken` when present, then delete it locally  
6. **Checkout page** — load addresses + delivery (+ optional coupon validate)  
7. **Preview** — `POST /api/customer/checkout/preview` whenever selections change  
8. **Place order** — `POST /api/customer/checkout/otp`, show OTP modal, then `POST /api/customer/checkout` with `otp`; show `orderNumber`; clear cart badge  
9. **Invoice** — optional `GET /api/customer/orders/:id/invoice`  
10. **Stock / coupon errors** — show `message` from error envelope  

---

## API quick reference

| Action | Guest | Customer (JWT) |
|--------|-------|----------------|
| Create cart | `POST /api/cart/guest` | auto on first get/add |
| Get cart | `GET /api/cart/guest/:guestToken` | `GET /api/customer/cart` |
| Add item | `POST /api/cart/guest/:guestToken/items` | `POST /api/customer/cart/items` |
| Update qty | `PATCH …/items/:productId` | `PATCH /api/customer/cart/items/:productId` |
| Remove item | `DELETE …/items/:productId` | `DELETE /api/customer/cart/items/:productId` |
| Clear | `DELETE /api/cart/guest/:guestToken` | `DELETE /api/customer/cart` |
| Merge | — | `POST /api/customer/cart/merge` or auth `guestToken` |
| Addresses | — | `GET/POST /api/customer/addresses` |
| Delivery methods | `GET /api/delivery-methods` | same (public) |
| Validate coupon | `POST /api/coupons/validate` | same (public) |
| Checkout preview | — | `POST /api/customer/checkout/preview` |
| Send checkout OTP | — | `POST /api/customer/checkout/otp` |
| Place order | — | `POST /api/customer/checkout` |
| Order detail | — | `GET /api/customer/orders/:id` |
| Invoice PDF | — | `GET /api/customer/orders/:id/invoice` |
