# Frontend guide: banners

Promo banners are managed in admin and rendered on the storefront. Each banner has a **placement** (where it appears) and a **link** (where a click goes).

- Base URL: `{API_HOST}/api`
- Storefront list is **public** (no auth)
- Admin endpoints require `Authorization: Bearer <access_token>` and permission **`PRODUCTS`**
- Envelope (all endpoints):

```ts
{
  success: boolean;
  message: string;
  data: T | null;
  errors: Array<{ field?: string; message: string; code?: string }> | null;
  meta: null
}
```

Images are stored in Supabase Storage (same as product images). Use the returned public `imageUrl` / `mobileImageUrl` as-is.

---

## 1. Concepts

### Placement (where it shows)

| `placement` | Page | Extra query |
| --- | --- | --- |
| `HOME_HERO` | Home hero slider | none |
| `HOME_PROMO` | Home mid-page tiles / strips | none |
| `CATEGORY` | Category listing header | `categoryId` (required) |
| `PRODUCT` | Product detail promo strip | `productId` (required) |

### Link type (where the click goes)

| `linkType` | Click target | Fields used |
| --- | --- | --- |
| `PRODUCT` | Product page | `productId` |
| `CATEGORY` | Category page | `categoryId` |
| `URL` | Custom path or absolute URL | `url` |
| `NONE` | Not clickable | — |

`productId` and `categoryId` are also used as **display filters** when `placement` is `PRODUCT` or `CATEGORY`.

**Useful combo:** banner on the Air Conditioners category that opens a specific SKU:

- `placement = CATEGORY`
- `categoryId` = Air Conditioners
- `linkType = PRODUCT`
- `productId` = that product

Homepage hero that opens Refrigerators:

- `placement = HOME_HERO`
- `linkType = CATEGORY`
- `categoryId` = Refrigerators

Do not reuse `Category.image` or product gallery images for these slots. Those are catalog thumbnails, not promo banners.

---

## 2. Types

```ts
type BannerPlacement = 'HOME_HERO' | 'HOME_PROMO' | 'CATEGORY' | 'PRODUCT';

type BannerLinkType = 'PRODUCT' | 'CATEGORY' | 'URL' | 'NONE';

type BannerLinkTarget = {
  id: string;
  name: string;
  slug: string;
};

type Banner = {
  id: string;
  title: string;
  subtitle: string | null;
  alt: string | null;
  placement: BannerPlacement;
  linkType: BannerLinkType;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  productId: string | null;
  categoryId: string | null;
  url: string | null;
  /** Ready-to-use path or URL. Null = render as a static image. */
  href: string | null;
  product: BannerLinkTarget | null;
  category: BannerLinkTarget | null;
  isActive: boolean;
  sortOrder: number;
  startsAt: string | null; // ISO
  endsAt: string | null;   // ISO
  createdAt: string;
  updatedAt: string;
};
```

`href` mapping from the API:

| `linkType` | `href` |
| --- | --- |
| `PRODUCT` | `/products/{slug}` |
| `CATEGORY` | `/categories/{slug}` |
| `URL` | stored `url` (absolute `https://…` or site path `/installments`) |
| `NONE` | `null` |

If your app uses different routes (for example `/shop/[slug]`), ignore `href` and build the path from `product.slug` / `category.slug`.

On the **storefront** list, inactive or missing click targets are already stripped: `href` will be `null` and `product` / `category` may be `null`.

---

## 3. Storefront

Public. No token. Only **active**, **in-schedule** banners with a desktop `imageUrl` are returned, ordered by `sortOrder` ascending.

### Home

```http
GET /api/banners?placement=HOME_HERO
GET /api/banners?placement=HOME_PROMO
```

### Category page

After you have loaded the category (so you have its `id`):

```http
GET /api/banners?placement=CATEGORY&categoryId={categoryId}
```

### Product page

```http
GET /api/banners?placement=PRODUCT&productId={productId}
```

400 if `placement=CATEGORY` without `categoryId`, or `placement=PRODUCT` without `productId`.

### Render rules

1. Sort is already applied. Do not re-sort unless the UI needs a reverse carousel.
2. Image: `window.matchMedia('(max-width: 768px)')` → `mobileImageUrl ?? imageUrl`.
3. `alt` → `banner.alt ?? banner.title`.
4. If `href` is set, wrap in `<Link href={banner.href}>`. If `href` is `null`, render a non-clickable `<img>`.
5. For `linkType === 'URL'` and `href` starting with `http`, use `<a href={href} target="_blank" rel="noopener noreferrer">`.
6. Hide the slot when `data` is `[]`.

Example (home hero):

```ts
const { data: banners } = await api.get('/banners', {
  params: { placement: 'HOME_HERO' },
});

return (
  <Slider>
    {banners.map((banner) => {
      const src =
        isMobile && banner.mobileImageUrl
          ? banner.mobileImageUrl
          : banner.imageUrl!;
      const img = (
        <img src={src} alt={banner.alt ?? banner.title} />
      );
      if (!banner.href) return <div key={banner.id}>{img}</div>;
      const external = /^https?:\/\//.test(banner.href);
      return external ? (
        <a key={banner.id} href={banner.href} target="_blank" rel="noopener noreferrer">
          {img}
        </a>
      ) : (
        <Link key={banner.id} href={banner.href}>
          {img}
        </Link>
      );
    })}
  </Slider>
);
```

Suggested fetch points:

| Page | Calls |
| --- | --- |
| Home | `HOME_HERO` + `HOME_PROMO` (parallel) |
| Category | `CATEGORY` + `categoryId` |
| Product | `PRODUCT` + `productId` |

Cache with a short TTL (30–60s) or revalidate on focus. Admins expect new banners to show without a full redeploy.

---

## 4. Admin CMS

Gate the **Banners** nav item and routes on `user.permissions.includes('PRODUCTS')` (same as products / categories / brands). Handle 403 on the page as well.

Product and category pickers: reuse `GET /api/products` and `GET /api/categories`.

### Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/banners/admin` | All banners (`?placement=&isActive=`) |
| `GET` | `/api/banners/:id` | One banner |
| `POST` | `/api/banners` | Create metadata (JSON) |
| `POST` | `/api/banners/:id/image` | Upload / replace desktop image (`multipart`, field `image`) |
| `POST` | `/api/banners/:id/image/mobile` | Upload / replace mobile image (`multipart`, field `image`) |
| `DELETE` | `/api/banners/:id/image/mobile` | Remove mobile image |
| `PATCH` | `/api/banners/:id` | Update metadata |
| `PATCH` | `/api/banners/reorder` | `{ items: [{ id, sortOrder }] }` |
| `DELETE` | `/api/banners/:id` | Delete banner + storage files |

A banner **will not appear on the storefront** until it has `isActive: true`, a desktop image, and a schedule that includes now (`startsAt` / `endsAt` may be `null` = always).

### Create flow

```
1. POST /api/banners          JSON metadata
2. POST /api/banners/:id/image
3. optional POST /api/banners/:id/image/mobile
```

Create body:

```json
{
  "title": "1.5 Ton Inverter AC",
  "subtitle": "Exchange offer — Karachi only",
  "alt": "Haier inverter AC banner",
  "placement": "HOME_HERO",
  "linkType": "PRODUCT",
  "productId": "11111111-1111-1111-1111-111111111111",
  "isActive": true,
  "sortOrder": 0,
  "startsAt": "2026-08-01T00:00:00.000Z",
  "endsAt": "2026-08-31T23:59:59.000Z"
}
```

Image upload (`multipart/form-data`):

```
Content-Type: multipart/form-data
field name: image
max size: 5MB
types: jpeg, png, webp, gif, svg
```

```ts
const form = new FormData();
form.append('image', file);
await api.post(`/banners/${id}/image`, form);
```

Do **not** set `Content-Type` manually; the browser/client must send the multipart boundary.

### Form behaviour

1. **Placement**
   - `CATEGORY` → require category picker (display page)
   - `PRODUCT` → require product picker (display page)
2. **Link type**
   - `PRODUCT` → product picker (click target)
   - `CATEGORY` → category picker (click target)
   - `URL` → text field (must be `https://…` or `/relative-path`)
   - `NONE` → no extra field
3. If placement is `CATEGORY` and link type is `PRODUCT`, show **both** pickers.
4. Image uploader: desktop required before “go live”; mobile optional.
5. Preview: show `imageUrl` and `mobileImageUrl` after upload.
6. `isActive` toggle, `sortOrder`, optional `startsAt` / `endsAt`.

Suggested admin list columns: thumbnail, title, placement, link (`href` or type), active, schedule, sort, actions.

Drag-and-drop order:

```ts
await api.patch('/banners/reorder', {
  items: ordered.map((banner, index) => ({
    id: banner.id,
    sortOrder: index,
  })),
});
```

### Validation the API will reject (400 / 404)

- `placement = CATEGORY` without `categoryId`
- `placement = PRODUCT` without `productId`
- `linkType = PRODUCT` without `productId` (active, non-deleted product)
- `linkType = CATEGORY` without `categoryId`
- `linkType = URL` without `url`, or `url` that is not `http(s)` / `/path`
- `startsAt` after `endsAt`
- Unknown product / category id → 404

Admin `GET /banners/admin` still returns inactive and expired banners so editors can fix them.

---

## 5. Permissions and errors

| Status | Meaning |
| --- | --- |
| 400 | Validation (missing placement filter, bad url, bad schedule, missing file) |
| 401 | Missing / expired access token (admin only) |
| 403 | Authenticated but no `PRODUCTS` permission |
| 404 | Banner / product / category / mobile image not found |

Storefront should treat 400 as a bad client call (missing `categoryId` on a category page). Do not toast 400 on home if you always send `placement`.

---

## 6. Minimal page checklist

**Admin**

- [ ] Banners list with placement filter and active filter
- [ ] Create / edit form with placement + link-type logic
- [ ] Product and category search pickers
- [ ] Desktop image upload; optional mobile upload
- [ ] Reorder
- [ ] Schedule + active toggle

**Storefront**

- [ ] Home slider ← `HOME_HERO`
- [ ] Home promo row ← `HOME_PROMO`
- [ ] Category header ← `CATEGORY` + `categoryId`
- [ ] Product promo ← `PRODUCT` + `productId`
- [ ] Click uses `href`; static image when `href` is null
- [ ] Mobile image fallback
