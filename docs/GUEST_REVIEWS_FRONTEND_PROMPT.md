# Frontend prompt: reviews after delivery (guest + logged-in)

Copy this whole file into the frontend agent. Match existing storefront UI, auth, and API client. Related: `docs/ORDER_MANAGEMENT.md`, `docs/GUEST_CHECKOUT.md`, `docs/WHATSAPP.md`.

---

## Goal

**Nobody can review a product unless they received it.** They may review **once per delivered order** that contains the product.

Example: they buy and receive the same phone three times (three delivered orders) → **three** reviews. Qty `3` on a **single** order still counts as **one** review for that product on that order.

- Guest: each delivered **guest** order containing the product.
- Logged-in: each delivered **customer** order (`userId` = this account) containing the product.

Show **Write a review** on the **order detail page** after `status === "DELIVERED"`. Do **not** put a write-review form on the product page for people who have not received that product.

WhatsApp **Give a Review** opens `/orders/{orderId}`. Next.js does not talk to WhatsApp.

---

## Hard rules

- Base URL: `{API_HOST}/api`
- Envelope: `{ success, message, data, errors, meta }`
- Do **not** invent endpoints. Do **not** call Meta / WhatsApp / Resend from Next.js.
- Guests: **no** `Authorization` on guest order/review APIs.
- Logged-in: `POST /api/products/{productId}/reviews` + Bearer token. Body **must** include `orderId` (this delivered order). **No** `email` field. Guests must **not** use this route.
- Purchase required: `400` `You can review after the order is delivered` if that order is not delivered.
- **One review per product per delivered order** (not once for life). A later delivered order of the same product can be reviewed again.
- After success, hide the button **for this order’s item**. Other delivered orders of the same product still get a button.

---

## Where the button goes

**Primary place:** storefront order page `/orders/{orderId}`

`{orderId}` is the order **UUID** (email View Order and WhatsApp Give a Review).

They reach it from:

1. Email **View Order**
2. Track-order lookup (order number + email)
3. WhatsApp delivered → **Give a Review**
4. Logged-in **My orders** → order detail

**When to show Write a review**

| Condition | Show button? |
|-----------|----------------|
| `data.status === "DELIVERED"` | Yes |
| Line `productId` is a real UUID (not `""`) | Yes — **one per item** |
| Pending / confirmed / shipped / cancelled / returned | No |
| Product page, logged out | **No write form** |
| Product page, logged in, no delivered purchase of this product | **No write form** |
| Already reviewed **this order** (`400` … for this order) | Hide / “Reviewed” on this order only |

Put the control on **each product row**, not only in the header.

Optional: `#review` in the URL → scroll to items.

---

## Load `/orders/{orderId}`

1. Customer JWT → `GET /api/customer/orders/{id}`
2. Else → `GET /api/guest/orders/{id}` (public)
3. Guest `404` → maybe a customer order; send to login, return to `/orders/{orderId}`
4. After login, customer `404` → not found

Hide cancel and invoice on the guest page.

Lookup:

```http
POST /api/guest/orders/lookup
{ "orderNumber": "ORD-M5K2N1-A9X2", "email": "guest@example.com" }
```

---

## Guest submit

```http
POST /api/guest/orders/{orderId}/reviews
Content-Type: application/json
```

`{orderId}` = UUID (`data.id`), not `orderNumber`. Use `data.guestEmail` (do not re-type unless they came from lookup).

```json
{
  "email": "guest@example.com",
  "productId": "44444444-4444-4444-4444-444444444444",
  "rating": 5,
  "title": "Great",
  "body": "Arrived as described"
}
```

| Field | Required |
|--------|----------|
| `email` | yes — checkout email |
| `productId` | yes — that line |
| `rating` | yes — 1–5 |
| `title` | no — max 120 |
| `body` | no — max 5000 |

| HTTP | Meaning | UI |
|------|---------|-----|
| `201` | Created (`isVerifiedPurchase: true`, `author.role: "GUEST"`, `userId: null`) | Hide button |
| `404` | Missing order or email mismatch | Generic not found (do not say “wrong email”) |
| `400` | You can review after the order is delivered | Hide review UI |
| `400` | This product is not on the order | Hide that row’s button |
| `400` | You have already reviewed this product for this order | “Reviewed” on this order |

Do **not** call `POST /api/products/{productId}/reviews` without a JWT.

---

## Logged-in submit (one review per delivered order)

On `/orders/{id}` **with JWT**, if `status === "DELIVERED"`:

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

`orderId` is **required** (`data.id` of this order). No `email`. Do **not** use the guest endpoint while logged in.

| HTTP | Meaning | UI |
|------|---------|-----|
| `201` | Created (`isVerifiedPurchase: true`, `orderId` set) | Hide button on **this** order |
| `404` | Order not found or not theirs | Not found |
| `400` | You can review after the order is delivered | Hide review UI |
| `400` | This product is not on the order | Hide that row |
| `400` | You have already reviewed this product for this order | “Reviewed” on this order |
| `401` | Missing/expired JWT | Login |

Optional after create (logged-in only):

```http
POST /api/reviews/{reviewId}/images
```

`multipart` field `images`, max 5.

My reviews: `GET /api/customer/reviews`. Update/delete: `PATCH` / `DELETE /api/reviews/{id}`.

Guest checkout orders **never** appear in `GET /api/customer/orders`.

If a guest later signs up / logs in with the **same email**, the backend attaches those guest reviews. No extra FE call.

---

## Product page

List stays public:

```http
GET /api/products/{productId}/reviews
GET /api/products/{productId}/reviews/summary
```

**Write a review on the PDP**

- Logged out: no form (or “Review this after your order is delivered”).
- Logged in: **only show Write a review on the delivered order page** (recommended). If you add it on the PDP, you must send `orderId` of a delivered order that contains this product and is not already reviewed (`GET /api/customer/orders?status=DELIVERED` + `GET /api/customer/reviews`).

Author types (`id` / `userId` nullable):

```ts
type ReviewAuthor = {
  id: string | null;
  firstName: string;
  lastName: string;
  avatar: string | null;
  role: string; // "GUEST" | "CUSTOMER" | staff
};

type Review = {
  id: string;
  productId: string;
  userId: string | null;
  orderId: string | null;
  rating: number;
  title: string | null;
  body: string | null;
  status: "PENDING" | "APPROVED" | "HIDDEN" | "REJECTED";
  isVerifiedPurchase: boolean;
  helpfulCount: number;
  viewerHasVotedHelpful: boolean;
  author: ReviewAuthor;
  images: Array<{ id: string; url: string; sortOrder: number; createdAt: string }>;
  replies: unknown[];
  createdAt: string;
  updatedAt: string;
};
```

Show verified-purchase badge when `isVerifiedPurchase`. Do not crash on `author.id` / `userId` null. Do not show guest email.

---

## WhatsApp

Backend sends delivered template with **Give a Review** → `{FRONTEND_URL}/orders/{orderId}`.

- Guest, no session: `GET /api/guest/orders/{id}` then guest review POST.
- Logged in: `GET /api/customer/orders/{id}` then `POST /api/products/{productId}/reviews`.
- Do not add a WhatsApp button in Next.js. Do not change `PATCH /api/orders/{id}/status`.

---

## Derive canReview (no API field)

```ts
const canReview =
  order.status === "DELIVERED" &&
  Boolean(item.productId);
```

Then pick the POST from `isLoggedIn`. After `201` or already-reviewed-for-this-order, mark that **orderId + productId** reviewed in component state (not productId alone — they may review the same product on a later order).

---

## Suggested UX

1. Open `/orders/{uuid}` from WhatsApp / email / My orders.
2. If delivered: “Your order was delivered. Rate the products below.”
3. Each item: stars + optional title/body, or a modal.
4. Guest POST guest endpoint; logged-in POST product reviews with JWT.
5. Success → “Thanks for your review” on that row.
6. Review appears on the product page.

Keep the form short. Do not require signup for guests.

---

## Out of scope

- Admin moderation (`REVIEWS` + `/api/reviews`)
- Guest image upload, replies, helpful votes
- Sending WhatsApp/email from the frontend
- Reviewing before `DELIVERED`
- Open write-review on the PDP for anyone who did not receive the product

---

## Quick API reference

| Action | Method | Path | Auth |
|--------|--------|------|------|
| Guest order | `GET` | `/api/guest/orders/:id` | Public |
| Guest lookup | `POST` | `/api/guest/orders/lookup` | Public |
| Guest review | `POST` | `/api/guest/orders/:id/reviews` | Public |
| My order | `GET` | `/api/customer/orders/:id` | Customer JWT |
| Logged-in review | `POST` | `/api/products/:productId/reviews` | Customer JWT — **`orderId` required; one review per product per delivered order** |
| List product reviews | `GET` | `/api/products/:productId/reviews` | Public |

That is the full frontend job: `/orders/{orderId}` shows **Write a review** only when `DELIVERED`; guests POST the guest endpoint; logged-in customers POST `/api/products/{id}/reviews` with `{ orderId, rating, ... }`; they can review the same product again on a later delivered order.
