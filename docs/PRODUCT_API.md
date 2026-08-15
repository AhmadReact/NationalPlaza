# Product APIs — Frontend Guide

Base URL: `{HOST}/api`  
Auth header (staff write ops): `Authorization: Bearer <access_token>`  
Staff roles for most writes: `ADMIN` | `MANAGER` | `SALES`  
Swagger: `{HOST}/docs` (tags: **Products**, **Product Images**, **Product Specifications**)

---

## Response envelope (all endpoints)

```json
{
  "success": true,
  "message": "…",
  "data": { },
  "errors": null,
  "meta": null
}
```

**List (paginated)** — `meta` example:

```json
{
  "page": 1,
  "limit": 20,
  "total": 100,
  "totalPages": 5,
  "hasNextPage": true,
  "hasPreviousPage": false
}
```

**Error**

```json
{
  "success": false,
  "message": "…",
  "data": null,
  "errors": [{ "field": "sku", "message": "…", "code": "…" }],
  "meta": null
}
```

---

## Recommended create flow

1. `POST /api/products` (JSON) → get `data.id`
2. `POST /api/products/{productId}/images` (multipart `images`)
3. Optional: thumbnail / reorder / specs
4. `GET /api/products/{id}` to verify

Images are **not** accepted on product create. Upload only after the product exists. Storage: **Supabase** public URLs.

---

## 1. Products CRUD

### 1.1 Create product

| | |
|---|---|
| **Method** | `POST /api/products` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |
| **Content-Type** | `application/json` |

**Body**

| Field | Required | Type | Rules |
|-------|----------|------|--------|
| `name` | yes | string | 2–200 |
| `sku` | yes | string | 2–64; `^[A-Za-z0-9][A-Za-z0-9._-]*$` (stored uppercase) |
| `brandId` | yes | UUID | existing brand |
| `categoryId` | yes | UUID | existing category |
| `price` | yes | number | ≥ 0, max 2 decimals |
| `slug` | no | string | auto from name; `^[a-z0-9]+(?:-[a-z0-9]+)*$` |
| `barcode` | no | string | 4–64 |
| `description` | no | string | max 5000 |
| `salePrice` | no | number | ≥ 0; must be ≤ `price` |
| `costPrice` | no | number | ≥ 0 |
| `stock` | no | int | ≥ 0, default `0` |
| `lowStock` | no | int | ≥ 0, default `5` |
| `isFeatured` | no | boolean | default `false` |
| `status` | no | enum | `ACTIVE` \| `INACTIVE`, default `ACTIVE` |

**Example request**

```json
{
  "name": "Wireless Bluetooth Headphones",
  "sku": "SKU-WBH-001",
  "brandId": "11111111-1111-1111-1111-111111111111",
  "categoryId": "22222222-2222-2222-2222-222222222222",
  "price": 149.99,
  "salePrice": 119.99,
  "stock": 100,
  "lowStock": 5,
  "isFeatured": false,
  "status": "ACTIVE",
  "description": "Noise-cancelling over-ear headphones."
}
```

**`data` shape (Product)** — also returned by get/update:

```ts
{
  id: string;
  name: string;
  slug: string;
  sku: string;
  barcode: string | null;
  description: string | null;
  price: number;
  salePrice: number | null;
  costPrice: number | null;
  stock: number;
  lowStock: number;
  isLowStock: boolean;      // stock <= lowStock
  isFeatured: boolean;
  status: "ACTIVE" | "INACTIVE";
  brandId: string;
  categoryId: string;
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string };
  images: ProductImage[];
  thumbnail: ProductImage | null;
  specifications: ProductSpecification[];
  createdAt: string;
  updatedAt: string;
}
```

---

### 1.2 List products

| | |
|---|---|
| **Method** | `GET /api/products` |
| **Auth** | Public |

**Query**

| Param | Default | Notes |
|-------|---------|--------|
| `page` | `1` | ≥ 1 |
| `limit` | `20` | 1–100 |
| `search` | — | name, slug, sku, barcode, description |
| `status` | — | `ACTIVE` \| `INACTIVE` |
| `brandId` | — | UUID |
| `categoryId` | — | UUID |
| `isFeatured` | — | `true` / `false` |
| `lowStockOnly` | — | `true` → stock ≤ lowStock |

**Example:** `GET /api/products?page=1&limit=20&status=ACTIVE&brandId=…`

`data` = `Product[]`, pagination in `meta`.

---

### 1.3 Get by id

| | |
|---|---|
| **Method** | `GET /api/products/:id` |
| **Auth** | Public |
| **Params** | `id` — UUID |

---

### 1.4 Get by slug

| | |
|---|---|
| **Method** | `GET /api/products/slug/:slug` |
| **Auth** | Public |
| **Example** | `GET /api/products/slug/wireless-bluetooth-headphones` |

---

### 1.5 Update product

| | |
|---|---|
| **Method** | `PATCH /api/products/:id` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |
| **Content-Type** | `application/json` |

All create fields optional (partial update).  
Nullable clears: `barcode`, `description`, `salePrice`, `costPrice` may be set to `null`.

---

### 1.6 Soft delete

| | |
|---|---|
| **Method** | `DELETE /api/products/:id` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

---

### 1.7 Restore

| | |
|---|---|
| **Method** | `POST /api/products/:id/restore` |
| **Auth** | Bearer + ADMIN / MANAGER only |

---

## 2. Product Images

Base path: `/api/products/:productId/images`  
`:productId` and `:imageId` are UUIDs.

### ProductImage shape

```ts
{
  id: string;
  productId: string;
  url: string;           // public Supabase URL
  alt: string | null;
  sortOrder: number;
  isThumbnail: boolean;
  createdAt: string;
  updatedAt: string;
}
```

### Limits

| Rule | Value |
|------|--------|
| Max images per product | **12** |
| Max files per upload request | **8** |
| Max file size | **5 MB** |
| Allowed MIME | `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/svg+xml` |
| First image | Becomes thumbnail if product has none |

---

### 2.1 Upload images

| | |
|---|---|
| **Method** | `POST /api/products/:productId/images` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |
| **Content-Type** | `multipart/form-data` |
| **Field name** | `images` (repeat for multiple files) |

```ts
const form = new FormData();
files.forEach((f) => form.append("images", f));

await fetch(`${API}/products/${productId}/images`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}` },
  // do NOT set Content-Type manually — browser sets boundary
  body: form,
});
```

`data` = `ProductImage[]` (the newly uploaded rows).

---

### 2.2 List images

| | |
|---|---|
| **Method** | `GET /api/products/:productId/images` |
| **Auth** | Public |

Ordered by `sortOrder`. `data` = `ProductImage[]`.

---

### 2.3 Reorder images

| | |
|---|---|
| **Method** | `PATCH /api/products/:productId/images/reorder` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

```json
{
  "items": [
    { "id": "image-uuid-1", "sortOrder": 0 },
    { "id": "image-uuid-2", "sortOrder": 1 }
  ]
}
```

---

### 2.4 Set thumbnail

| | |
|---|---|
| **Method** | `PATCH /api/products/:productId/images/:imageId/thumbnail` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |
| **Body** | none |

---

### 2.5 Update image metadata

| | |
|---|---|
| **Method** | `PATCH /api/products/:productId/images/:imageId` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

```json
{
  "alt": "Front view",
  "sortOrder": 2
}
```

Both fields optional. `alt` max length 255.

---

### 2.6 Delete image

| | |
|---|---|
| **Method** | `DELETE /api/products/:productId/images/:imageId` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

Removes DB row + Supabase object. If thumbnail is deleted, another image is promoted when available.

---

## 3. Product Specifications (key-value)

Base path: `/api/products/:productId/specifications`  
Max **50** specs per product. Bulk create max **50** items per request.

### ProductSpecification shape

```ts
{
  id: string;
  productId: string;
  name: string;       // 1–120
  value: string;      // 1–500
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```

---

### 3.1 Add one spec

| | |
|---|---|
| **Method** | `POST /api/products/:productId/specifications` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

```json
{
  "name": "RAM",
  "value": "16GB LPDDR5",
  "sortOrder": 0
}
```

---

### 3.2 Add many specs

| | |
|---|---|
| **Method** | `POST /api/products/:productId/specifications/bulk` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

```json
{
  "items": [
    { "name": "RAM", "value": "16GB", "sortOrder": 0 },
    { "name": "Battery", "value": "5000mAh", "sortOrder": 1 }
  ]
}
```

---

### 3.3 List specs

| | |
|---|---|
| **Method** | `GET /api/products/:productId/specifications` |
| **Auth** | Public |

---

### 3.4 Replace all specs

| | |
|---|---|
| **Method** | `PUT /api/products/:productId/specifications` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

Deletes existing specs and inserts `items` (can be empty array). Same item shape as create.

---

### 3.5 Reorder specs

| | |
|---|---|
| **Method** | `PATCH /api/products/:productId/specifications/reorder` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

```json
{
  "items": [
    { "id": "spec-uuid-1", "sortOrder": 0 },
    { "id": "spec-uuid-2", "sortOrder": 1 }
  ]
}
```

---

### 3.6 Update one spec

| | |
|---|---|
| **Method** | `PATCH /api/products/:productId/specifications/:specificationId` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

Partial: `name`, `value`, `sortOrder` optional.

---

### 3.7 Delete one spec

| | |
|---|---|
| **Method** | `DELETE /api/products/:productId/specifications/:specificationId` |
| **Auth** | Bearer + ADMIN / MANAGER / SALES |

---

## Quick reference table

| Method | Path | Auth |
|--------|------|------|
| `POST` | `/api/products` | Staff |
| `GET` | `/api/products` | Public |
| `GET` | `/api/products/slug/:slug` | Public |
| `GET` | `/api/products/:id` | Public |
| `PATCH` | `/api/products/:id` | Staff |
| `DELETE` | `/api/products/:id` | Staff |
| `POST` | `/api/products/:id/restore` | ADMIN, MANAGER |
| `POST` | `/api/products/:productId/images` | Staff (multipart) |
| `GET` | `/api/products/:productId/images` | Public |
| `PATCH` | `/api/products/:productId/images/reorder` | Staff |
| `PATCH` | `/api/products/:productId/images/:imageId/thumbnail` | Staff |
| `PATCH` | `/api/products/:productId/images/:imageId` | Staff |
| `DELETE` | `/api/products/:productId/images/:imageId` | Staff |
| `POST` | `/api/products/:productId/specifications` | Staff |
| `POST` | `/api/products/:productId/specifications/bulk` | Staff |
| `GET` | `/api/products/:productId/specifications` | Public |
| `PUT` | `/api/products/:productId/specifications` | Staff |
| `PATCH` | `/api/products/:productId/specifications/reorder` | Staff |
| `PATCH` | `/api/products/:productId/specifications/:specificationId` | Staff |
| `DELETE` | `/api/products/:productId/specifications/:specificationId` | Staff |

**Staff** = `ADMIN` \| `MANAGER` \| `SALES` unless noted.

---

## Common status codes

| Code | When |
|------|------|
| `400` | Validation failed (e.g. `salePrice` > `price`) |
| `401` | Missing/invalid token |
| `403` | Wrong role |
| `404` | Product / brand / category / image / spec not found |
| `409` | Duplicate `sku`, `slug`, or `barcode` |
| `503` | Supabase storage not configured (image upload) |
