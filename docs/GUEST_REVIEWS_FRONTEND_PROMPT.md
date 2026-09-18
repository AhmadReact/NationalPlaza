# Frontend prompt: guest reviews after delivery

Copy this whole file into the frontend agent. Match existing storefront UI, auth, and API client. Related backend docs: `docs/ORDER_MANAGEMENT.md`, `docs/GUEST_CHECKOUT.md`, `docs/WHATSAPP.md`.

---

## Goal

A **guest who received their order** can rate the products they bought — **without signing up**.

Show **Write a review** on the **order detail page** after status is `DELIVERED`. Do **not** put a write-review form on the product page for logged-out visitors.

WhatsApp (Meta) already sends a **Give a Review** button on the delivered message. That button opens the same order URL. The Next.js app does not talk to WhatsApp.

---

## Hard rules

- Base URL: `{API_HOST}/api`
- Envelope: `{ success, message, data, errors, meta }`
- Do **not** invent endpoints.
- Do **not** call Meta / WhatsApp / Resend from Next.js.
- Do **not** put WhatsApp or email secrets in `NEXT_PUBLIC_*`.
- Guests: **no** `Authorization` header on guest order/review APIs.
- Logged-in customers keep `POST /api/products/{productId}/reviews` (JWT). Guests must **not** use that route.
- Guests cannot upload review images, reply, or mark helpful. Those stay logged-in.
- One review per product per guest email. After success, hide the button for that item.

---

## Where the button goes (this is the whole UI job)

**Only here:** storefront order page

```
/orders/{orderId}
```

`{orderId}` is the order **UUID** (same as email View Order and WhatsApp Give a Review).

Customers reach this page from:

1. Email **View Order**
2. Track-order lookup (order number + checkout email)
3. WhatsApp delivered message → **Give a Review** (opens `/orders/{orderId}`)

**When to show Write a review**

| Condition | Show button? |
|-----------|----------------|
| No customer JWT (guest) | Required path |
| `GET /api/guest/orders/{id}` succeeded | Yes |
| `data.status === "DELIVERED"` | Yes |
| Line item `productId` is a real UUID (not empty) | Yes — **one button per item** |
| Pending / confirmed / shipped / cancelled / returned | No |
| Product page while logged out | **No write form** |
| Guest already reviewed that product (`400` already reviewed) | Hide / show “Reviewed” |

Put the control **on each product row** of the order (next to name / qty / price), not in the page header only.

Optional: if the URL has `#review`, scroll to the items list.

---

## Load the order page (already required for email)

```
/orders/{orderId}
```

1. If customer JWT exists → `GET /api/customer/orders/{id}`
2. Else → `GET /api/guest/orders/{id}` (public)
3. Guest `404` → this may be a logged-in customer’s order. Send them to login and return to `/orders/{orderId}`
4. After login, customer `404` → not found

```http
GET /api/guest/orders/{id}
```

No auth. Use `data.guestEmail` as the email you will POST with the review (do not make them re-type it unless lookup did not load the order).

Hide cancel and invoice on the guest page (those need a customer JWT).

Lookup (if you already have it):

```http
POST /api/guest/orders/lookup
Content-Type: application/json

{ "orderNumber": "ORD-M5K2N1-A9X2", "email": "guest@example.com" }
```

Same `data` shape. After lookup, if `status === "DELIVERED"`, show review on items. Use the lookup `email` (or `data.guestEmail`) on submit.

---

## Guest submit review

```http
POST /api/guest/orders/{orderId}/reviews
Content-Type: application/json
```

`{orderId}` = the UUID in the URL (`data.id`), **not** `orderNumber`.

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
| `email` | yes | Checkout email. Use `data.guestEmail`. Backend lowercases it |
| `productId` | yes | That line’s `productId` |
| `rating` | yes | Integer 1–5 |
| `title` | no | Max 120 |
| `body` | no | Max 5000 |

**UI:** star rating required; title/body optional. Disable submit while in flight. On success, toast and mark that line as reviewed (local state is enough).

| HTTP | `message` / meaning | UI |
|------|---------------------|----|
| `201` | Review created | Hide button for that `productId`. `data.isVerifiedPurchase === true`, `data.author.role === "GUEST"`, `data.userId === null` |
| `404` | Order not found **or** email does not match | Generic not found / cannot review. Do not say “wrong email” |
| `400` | You can review after the order is delivered | Hide review UI; order is not delivered |
| `400` | This product is not on the order | Hide button on that row |
| `400` | You have already reviewed this product | Show “Reviewed” |
| `404` | Product not found | Hide button (catalog product gone) |
| `400` | `{id}` not a UUID | Invalid link |

Do **not** call `POST /api/products/{productId}/reviews` without a JWT.

---

## Product page (read only for guests)

Keep listing reviews as you already do:

```http
GET /api/products/{productId}/reviews
GET /api/products/{productId}/reviews/summary
```

Public. Guest-written reviews appear here after create.

Author shape (update your type — `id` and `userId` are now nullable):

```ts
type ReviewAuthor = {
  id: string | null; // null for unclaimed guest reviews
  firstName: string;
  lastName: string;
  avatar: string | null;
  role: string; // "GUEST" | "CUSTOMER" | staff slugs
};

type Review = {
  id: string;
  productId: string;
  userId: string | null;
  rating: number;
  title: string | null;
  body: string | null;
  status: "PENDING" | "APPROVED" | "HIDDEN" | "REJECTED";
  isVerifiedPurchase: boolean; // true for these guest reviews
  helpfulCount: number;
  viewerHasVotedHelpful: boolean;
  author: ReviewAuthor;
  images: Array<{ id: string; url: string; sortOrder: number; createdAt: string }>;
  replies: unknown[];
  createdAt: string;
  updatedAt: string;
};
```

Display `author.firstName` + `author.lastName`. If `author.role === "GUEST"` and no last name, first name alone is fine. Show verified-purchase badge when `isVerifiedPurchase`. Do **not** crash if `author.id` or `userId` is `null`. Do **not** show the guest email.

On the PDP, logged-out users: **no** “Write a review” CTA (or the CTA goes to login / “review from your delivered order”). Logged-in users may still write via `POST /api/products/{productId}/reviews`.

---

## Logged-in customers (do not break)

- Order page with JWT: `GET /api/customer/orders/{id}`
- Optional extra: if `status === "DELIVERED"`, you may show Write a review per item and submit `POST /api/products/{productId}/reviews` with `{ rating, title?, body? }` and the Bearer token (no `email` field).
- Guest checkout orders **never** appear in `GET /api/customer/orders`.

If a guest later signs up / logs in with the **same email**, the backend attaches their guest reviews to the account. No extra frontend call.

---

## WhatsApp — frontend does nothing to send

When staff marks an order `DELIVERED`, the backend sends the delivered WhatsApp template. Meta shows a button labeled **Give a Review**. The URL is:

```
{FRONTEND_URL}/orders/{orderId}
```

Storefront work:

- `/orders/{orderId}` must work **without login** for guest orders (you already did this for email).
- If `status === "DELIVERED"`, show Write a review on each item.
- Do not add a WhatsApp button in the Next.js UI for this.
- Do not change admin status APIs. `PATCH /api/orders/{id}/status` with `"status": "DELIVERED"` is unchanged.

---

## Order line item

`data.items[]` already includes:

```ts
{
  productId: string; // may be "" if the catalog product was deleted
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}
```

There is **no** `canReview` field. Derive it:

```ts
const canReviewGuest =
  !isLoggedIn &&
  order.status === "DELIVERED" &&
  Boolean(item.productId);
```

After a `201` or `400` already-reviewed, treat that `productId` as reviewed in component state.

---

## Suggested UX

1. Guest opens `/orders/{uuid}` from WhatsApp **Give a Review** or email.
2. Page loads guest order.
3. Banner if delivered: “Your order was delivered. Rate the products below.”
4. Each item: stars + optional title/body, or a “Write a review” that opens a small modal/drawer.
5. Submit → success → “Thanks for your review” on that row.
6. Reviews show on the product page for everyone.

Keep the form short. Do not require signup.

---

## Out of scope

- Admin review moderation UI (already `REVIEWS` permission + `/api/reviews`)
- Guest image upload, replies, helpful votes
- Sending WhatsApp or email from the frontend
- Reviewing before `DELIVERED`
- Writing a review from the PDP while logged out

---

## Quick API reference

| Action | Method | Path | Auth |
|--------|--------|------|------|
| Guest order (email / WhatsApp link) | `GET` | `/api/guest/orders/:id` | Public |
| Guest lookup | `POST` | `/api/guest/orders/lookup` | Public |
| Guest review | `POST` | `/api/guest/orders/:id/reviews` | Public |
| List product reviews | `GET` | `/api/products/:productId/reviews` | Public |
| Logged-in write review | `POST` | `/api/products/:productId/reviews` | Customer JWT |

That is the full frontend job: `/orders/{orderId}` works logged out, shows **Write a review** only when `DELIVERED`, posts the guest review endpoint with `guestEmail` + line `productId`, and product-page review cards tolerate `userId` / `author.id` null and `author.role === "GUEST"`.
