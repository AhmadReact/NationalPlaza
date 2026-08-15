# Dashboard API — Frontend Guide

Staff analytics for the admin/manager dashboard: KPI cards, chart series, top products, and low-stock alerts.

Base URL: `{HOST}/api`  
Envelope: `{ success, message, data, errors, meta }`  
Swagger: `{HOST}/docs` (tag: **Dashboard**)

Auth: `Authorization: Bearer <access_token>` on **all** endpoints.

| | |
|---|---|
| **Roles** | `ADMIN` \| `MANAGER` \| `SALES` |
| **Permission** | `REPORTS` |

Customers cannot call these routes.

---

## Recommended integration

For a single dashboard page load, prefer **one call**:

```
GET /api/dashboard?period=30d&limit=10
```

Use the section endpoints only when you need independent refresh (e.g. charts poll separately, or low-stock widget on another screen).

| Goal | Endpoint |
|------|----------|
| Full page | `GET /api/dashboard` |
| KPI cards only | `GET /api/dashboard/summary` |
| Charts only | `GET /api/dashboard/charts` |
| Top sellers table | `GET /api/dashboard/top-products` |
| Low-stock list | `GET /api/dashboard/low-stock` |

Wire a period selector (`7d` / `30d` / `90d` / `12m` or custom `from`+`to`) and pass the same query to whichever endpoint(s) you call.

---

## Query params (shared)

All dashboard routes accept the same query object (`DashboardQueryDto`).

| Param | Type | Default | Notes |
|-------|------|---------|--------|
| `period` | `7d` \| `30d` \| `90d` \| `12m` | `30d` | Preset range ending at “now” |
| `from` | ISO date string | — | Custom range start |
| `to` | ISO date string | — | Custom range end |
| `limit` | int 1–50 | `10` | Top products / low-stock row count |

**Custom range:** when **both** `from` and `to` are set, they override `period`.

Rules:

- `from` must be **before** `to` (else `400`)
- Invalid dates → `400`
- Previous period for % change = same duration immediately before `[from, to)`

**Granularity** (returned in `period.granularity`):

| Condition | Buckets |
|-----------|---------|
| Preset `12m` | `month` (`YYYY-MM`) |
| Custom range longer than 90 days | `month` |
| Everything else | `day` (`YYYY-MM-DD`) |

Chart series are **filled** for every bucket in the range (missing days/months = `0`).

---

## What counts toward revenue / orders / AOV

KPIs and revenue/order charts only include orders with status:

`PAID` | `PACKED` | `SHIPPED` | `DELIVERED`

`PENDING`, `CANCELLED`, and `RETURNED` are **excluded** from revenue, order count, AOV, and top products.

`ordersByStatus` includes **all** statuses in the selected period (for mix / pie charts).

**Customers (period metric):** new users with role `CUSTOMER` created in the range (not guest checkouts).

**Catalog counts** (`totalCustomers`, `totalProducts`, `lowStockCount`, `outOfStockCount`): lifetime / current inventory — **not** filtered by period.

---

## Endpoints

### 1. Full overview

| | |
|---|---|
| **Method** | `GET /api/dashboard` |
| **Query** | `period`, `from`, `to`, `limit` |

**`data` shape**

```ts
{
  period: {
    from: string;           // ISO
    to: string;             // ISO
    previousFrom: string;   // ISO — comparison window
    previousTo: string;     // ISO
    granularity: 'day' | 'month';
  };
  summary: DashboardSummary;
  charts: DashboardCharts;
  topProducts: TopProduct[];
  lowStock: LowStockItem[];
}
```

---

### 2. Summary (KPI cards)

| | |
|---|---|
| **Method** | `GET /api/dashboard/summary` |
| **Query** | `period`, `from`, `to` (`limit` ignored) |

**`data`**

```ts
{
  period: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    granularity: 'day' | 'month';
  };
  summary: DashboardSummary;
}
```

**`DashboardSummary`**

```ts
{
  revenue: MetricValue;           // sum of order totals (revenue statuses)
  orders: MetricValue;            // count of those orders
  customers: MetricValue;         // new CUSTOMER users in period
  averageOrderValue: MetricValue; // avg total of those orders

  lowStockCount: number;          // stock <= product.lowStock
  outOfStockCount: number;        // stock === 0
  totalCustomers: number;         // all customers (lifetime)
  totalProducts: number;          // non-deleted products
}
```

**`MetricValue`** — use for cards + sparklines / “vs last period” badges:

```ts
{
  value: number;
  previous: number;
  changePercent: number | null;  // null when previous === 0 and value > 0
}
```

UI tips:

- Show `changePercent` as ↑ / ↓; treat `null` as “n/a” or “new”
- When `previous === 0` and `value === 0`, `changePercent` is `0`
- Money fields are rounded to 2 decimals

---

### 3. Charts

| | |
|---|---|
| **Method** | `GET /api/dashboard/charts` |
| **Query** | `period`, `from`, `to` |

**`data`**

```ts
{
  period: {
    from: string;
    to: string;
    granularity: 'day' | 'month';
  };
  charts: DashboardCharts;
}
```

**`DashboardCharts`**

```ts
{
  revenue: ChartPoint[];     // value = revenue that day/month
  orders: ChartPoint[];      // value = order count
  customers: ChartPoint[];   // value = new customers
  ordersByStatus: Array<{
    status: OrderStatus;     // PENDING | PAID | PACKED | SHIPPED | DELIVERED | CANCELLED | RETURNED
    count: number;
  }>;
}

type ChartPoint = {
  date: string;   // 'YYYY-MM-DD' or 'YYYY-MM' per granularity
  value: number;
};
```

UI tips:

- Use `period.granularity` to format X-axis labels
- Line/area: `revenue`, `orders`, `customers`
- Pie / donut / stacked bar: `ordersByStatus`
- Statuses with `count: 0` may be omitted from the array — fill missing statuses client-side if you need a fixed legend

---

### 4. Top products

| | |
|---|---|
| **Method** | `GET /api/dashboard/top-products` |
| **Query** | `period`, `from`, `to`, `limit` |

**`data`**

```ts
{
  period: { from: string; to: string };
  items: TopProduct[];
}

type TopProduct = {
  productId: string | null;  // null if product was deleted / snapshot-only
  productName: string;
  sku: string;
  unitsSold: number;
  revenue: number;
};
```

Ranked by units sold (then revenue) within the period, revenue statuses only. Link to product admin when `productId` is non-null.

---

### 5. Low stock

| | |
|---|---|
| **Method** | `GET /api/dashboard/low-stock` |
| **Query** | `limit` (period/`from`/`to` ignored) |

Not period-scoped — current inventory only.

**`data`:** `LowStockItem[]` (array at top level of `data`, not wrapped in `{ items }`)

```ts
type LowStockItem = {
  productId: string;
  name: string;
  sku: string;
  stock: number;
  lowStock: number;      // threshold on the product
  deficit: number;       // max(lowStock - stock, 0)
  isOutOfStock: boolean; // stock <= 0
};
```

Sort / highlight: out-of-stock first or by `deficit` descending as you prefer; API returns items at/below threshold.

---

## Example requests

**Default last 30 days, full dashboard**

```http
GET /api/dashboard
Authorization: Bearer <access_token>
```

**Last 7 days, more table rows**

```http
GET /api/dashboard?period=7d&limit=20
Authorization: Bearer <access_token>
```

**Custom range**

```http
GET /api/dashboard/charts?from=2026-01-01&to=2026-03-01
Authorization: Bearer <access_token>
```

**Low stock widget (10 rows)**

```http
GET /api/dashboard/low-stock?limit=10
Authorization: Bearer <access_token>
```

---

## Example success envelope

```json
{
  "success": true,
  "message": "Dashboard overview fetched successfully",
  "data": {
    "period": {
      "from": "2026-07-10T05:00:00.000Z",
      "to": "2026-08-09T05:00:00.000Z",
      "previousFrom": "2026-06-10T05:00:00.000Z",
      "previousTo": "2026-07-10T05:00:00.000Z",
      "granularity": "day"
    },
    "summary": {
      "revenue": { "value": 12500.5, "previous": 10000, "changePercent": 25 },
      "orders": { "value": 48, "previous": 40, "changePercent": 20 },
      "customers": { "value": 12, "previous": 10, "changePercent": 20 },
      "averageOrderValue": { "value": 260.43, "previous": 250, "changePercent": 4.17 },
      "lowStockCount": 42,
      "outOfStockCount": 5,
      "totalCustomers": 1280,
      "totalProducts": 320
    },
    "charts": {
      "revenue": [{ "date": "2026-07-10", "value": 0 }, { "date": "2026-07-11", "value": 450.25 }],
      "orders": [{ "date": "2026-07-10", "value": 0 }],
      "customers": [{ "date": "2026-07-10", "value": 1 }],
      "ordersByStatus": [{ "status": "PENDING", "count": 3 }, { "status": "PAID", "count": 12 }]
    },
    "topProducts": [
      {
        "productId": "…",
        "productName": "Wireless Mouse",
        "sku": "MOUSE-01",
        "unitsSold": 34,
        "revenue": 1699.66
      }
    ],
    "lowStock": [
      {
        "productId": "…",
        "name": "USB-C Cable",
        "sku": "CABLE-01",
        "stock": 2,
        "lowStock": 10,
        "deficit": 8,
        "isOutOfStock": false
      }
    ]
  },
  "errors": null,
  "meta": null
}
```

---

## Errors

| Status | When |
|--------|------|
| `401` | Missing / invalid token |
| `403` | Wrong role or missing `REPORTS` |
| `400` | Bad `period`, invalid `from`/`to`, `from >= to`, `limit` out of range |

```json
{
  "success": false,
  "message": "`from` must be before `to`",
  "data": null,
  "errors": null,
  "meta": null
}
```

---

## Frontend checklist

1. Gate the dashboard route on staff role + `REPORTS` (hide nav if the user lacks it).
2. Load `GET /api/dashboard` once with shared `period` / `limit` state.
3. KPI cards: `summary.*.value` + `changePercent` vs previous period.
4. Charts: respect `period.granularity` for axis labels; zero-fill is already done server-side.
5. Do not treat `PENDING` / cancelled volume as revenue — backend already filters.
6. Low stock is live inventory — refreshing period does not change that list (only `limit`).
7. Optional: deep-link top product / low-stock rows to product or inventory admin screens via `productId`.

Related: `docs/ORDER_MANAGEMENT.md` (statuses), `docs/PRODUCT_API.md` (catalog).
