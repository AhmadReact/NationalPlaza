# Frontend prompt: category collection filters (NestJS backend)

Integrate **category-specific product filters** with the existing NestJS electronics-store API. Air Conditioners show Capacity / Type; Refrigerators show Size / Door type. Brand, price, and stock are global.

Do **not** invent endpoints. Do **not** treat product specifications (`/specifications`) as shop filters. Specs are free-text details on the product page only.

## Hard rules

- Base URL: `{API_HOST}/api`
- Auth for staff writes: `Authorization: Bearer <access_token>`
- Staff catalog writes: roles `ADMIN` | `MANAGER` | `SALES` + permission `PRODUCTS`
- Response envelope:

```ts
{ success: boolean; message: string; data: T; errors: unknown; meta: unknown }
```

- Paginated lists put `page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPreviousPage` in `meta`.
- Do not hardcode “if category is air-conditioners, show Capacity”. The sidebar is driven by `GET /categories/slug/:slug/filters`.
- Option `value` slugs go in `attrs[slug]=…`. Brand filter uses brand **id** as `brandId`.

---

## Data model (what you are rendering)

Each category can define filter attributes:

```ts
type AttributeInputType = "SELECT" | "MULTI_SELECT" | "BOOLEAN";

type CategoryAttribute = {
  id: string;
  categoryId: string;
  name: string;          // "Capacity"
  slug: string;          // "capacity"
  inputType: AttributeInputType;
  isFilterable: boolean;
  isRequired: boolean;
  sortOrder: number;
  options: Array<{
    id: string;
    attributeId: string;
    label: string;       // "1.5 Ton"
    value: string;       // "1-5-ton"
    sortOrder: number;
  }>;
};
```

A product stores selected options as `attributeValues` (also returned on `GET /products/:id`).

---

## Storefront: collection page (main UX)

Example: `/collections/air-conditioners` maps to category slug `air-conditioners`.

### 1. Load the sidebar

```
GET /api/categories/slug/{slug}/filters?status=ACTIVE
```

Alt: `GET /api/categories/{categoryId}/filters`

Whenever the user changes a filter, **re-fetch this endpoint with the same selected params** so option `count` stays in sync with the grid.

Query params (all optional):

| Param | Example | Notes |
|-------|---------|--------|
| `brandId` | uuid | Repeat (`brandId=a&brandId=b`) or comma-separate |
| `minPrice` | `50000` | Effective price = `salePrice ?? price` |
| `maxPrice` | `250000` | |
| `inStock` | `true` | stock > 0 |
| `status` | `ACTIVE` | Filters endpoint defaults to `ACTIVE` |
| `attrs[slug]` | `attrs[capacity]=1-5-ton` | Repeat or comma-separate values |

`data` shape:

```ts
{
  category: { id: string; name: string; slug: string };
  price: { min: number | null; max: number | null };
  filters: Array<{
    source: "brand" | "availability" | "attribute";
    id: string | null;           // attribute id when source === "attribute"
    slug: string;                // "brand" | "inStock" | "capacity"
    name: string;
    inputType: AttributeInputType;
    options: Array<{
      id: string | null;
      value: string;
      label: string;
      count: number;
    }>;
  }>;
}
```

UI mapping:

- `source: "brand"` → Brand checkboxes. Selected `value` is a brand UUID → query `brandId`.
- `source: "availability"` → “In stock” checkbox. Selected → `inStock=true`.
- `source: "attribute"` → named group (Capacity, Type, Size). Selected option `value` → `attrs[{slug}]={value}`.
- `price` → range slider using `price.min` / `price.max`. Apply as `minPrice` / `maxPrice`.
- Hide or disable options with `count === 0`.
- `SELECT` / `BOOLEAN` → single select (radio). `MULTI_SELECT` and Brand → multi checkbox.

### 2. Load the product grid with the same filters

```
GET /api/products?page=1&limit=20&status=ACTIVE&categoryId={category.id}&brandId={id}&minPrice=50000&maxPrice=250000&inStock=true&attrs[capacity]=1-5-ton&attrs[type]=split
```

Keep `categoryId` from the filters response (`data.category.id`). Do not send `attrs` without a category.

Sync URL query string so refresh/share works, e.g.:

`/collections/air-conditioners?capacity=1-5-ton&type=split&brandId=…&inStock=true`

### 3. Product cards

Use existing product list fields (`name`, `slug`, `price`, `salePrice`, `thumbnail`, `brand`). `attributeValues` is included on each product if you want chips (“1.5 Ton”, “Split”).

---

## Admin: define filters per category

On **Category edit** (or a “Filters” tab):

1. `GET /api/categories/{categoryId}/attributes`
2. Create:

```
POST /api/categories/{categoryId}/attributes
Authorization: Bearer <token>

{
  "name": "Capacity",
  "inputType": "SELECT",
  "isFilterable": true,
  "isRequired": false,
  "options": [
    { "label": "1.0 Ton" },
    { "label": "1.5 Ton" },
    { "label": "2.0 Ton" }
  ]
}
```

3. Options CRUD:

- `POST /api/categories/{categoryId}/attributes/{attributeId}/options` `{ label, value?, sortOrder? }`
- `PATCH /api/categories/{categoryId}/attributes/{attributeId}`
- `PATCH /api/categories/{categoryId}/attributes/reorder` `{ items: [{ id, sortOrder }] }`
- `PATCH /api/categories/{categoryId}/attributes/{attributeId}/options/reorder`
- `PATCH /api/categories/{categoryId}/attributes/{attributeId}/options/{optionId}`
- `DELETE` attribute or option (cascades product values)

Limits: 20 attributes / category, 50 options / attribute.

Suggested seed for **Air Conditioners**: Capacity (`1.0 Ton`, `1.5 Ton`, `2.0 Ton`), Type (`Split`, `Floor Standing`, `Cassette`), Inverter (`Yes`, `No`).

Suggested seed for **Refrigerators**: Size, Door type, Inverter.

---

## Admin: assign values on the product form

1. User selects `categoryId`.
2. `GET /api/categories/{categoryId}/attributes`.
3. Render a field per attribute: dropdown for `SELECT`/`BOOLEAN`, multi-select for `MULTI_SELECT`. Mark `isRequired`.
4. If category changes, reload attributes and warn that previous filter values will be cleared unless resubmitted.
5. Save with product create/update:

```json
{
  "name": "Gree 1.5 Ton Split Inverter",
  "sku": "GREE-18PITH",
  "brandId": "…",
  "categoryId": "…",
  "price": 152900,
  "attributeValues": [
    { "attributeId": "<capacity-id>", "optionIds": ["<1-5-ton-option-id>"] },
    { "attributeId": "<type-id>", "optionIds": ["<split-option-id>"] }
  ]
}
```

Or after create:

```
PUT /api/products/{productId}/attributes
{ "items": [ { "attributeId": "…", "optionIds": ["…"] } ] }
```

`GET /api/products/{id}` and `GET /api/products/{productId}/attributes` return the saved values.

If `PATCH` changes `categoryId` and omits `attributeValues`, backend **clears** old values.

---

## Do not

- Filter the shop by `specifications` name/value.
- Hardcode filter groups per category slug in the frontend.
- Send option **ids** in `attrs[]` — send option **value** slugs (`1-5-ton`).
- Use brand **slug** as `brandId` — it must be the UUID from the Brand filter `value`.
- Call WhatsApp, storage, or invent extra catalog endpoints.

---

## Suggested implementation order

1. Admin: category attribute CRUD UI.
2. Admin: product form loads attributes for selected category and saves `attributeValues`.
3. Storefront: collection page calls `/filters` + `/products` with shared query state.
4. Sync filters to the URL; reset page to 1 when filters change.

Swagger: `{API_HOST}/docs` (tags **Category Attributes**, **Product Attributes**, **Categories**, **Products**).
