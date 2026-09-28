# Frontend prompt: product intro video

Copy this whole file into the frontend agent. Match existing admin product form and storefront product detail UI.

---

## Goal

A product can have **one optional intro video**. Staff paste a public **YouTube**, **Facebook**, or **Instagram** link when creating or updating the product. The product detail page plays it in an iframe.

This is not a customer review. Do not add it to the review form.

---

## Hard rules

- Base URL: `{API_HOST}/api`
- Envelope: `{ success, message, data, errors, meta }`
- Do **not** iframe `data.video.url`. Iframe **`data.video.embedUrl` only**.
- Do **not** build an embed URL in the frontend. The API already returns it.
- `data.video` is `null` when the product has no video. Hide the player.
- The video must be public. A private post stays blank inside the iframe.

---

## Admin: create and update

Same product JSON as today. Add optional `videoUrl`.

```http
POST /api/products
PATCH /api/products/{id}
Authorization: Bearer <staff token>
Content-Type: application/json
```

```json
{
  "videoUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
}
```

| Input | Result |
|--------|--------|
| Omit `videoUrl` on create | `data.video` is `null` |
| Omit `videoUrl` on update | Existing video stays |
| `null` or `""` on update | Video is removed |
| YouTube, Facebook, or Instagram video link | Saved. Response `video.embedUrl` is ready to iframe |
| Any other URL | `400` `Enter a public YouTube, Facebook, or Instagram video link` |

Accepted examples:

- `https://www.youtube.com/watch?v=VIDEO_ID`
- `https://youtu.be/VIDEO_ID`
- `https://www.youtube.com/shorts/VIDEO_ID`
- `https://www.facebook.com/watch/?v=123`
- `https://www.facebook.com/{page}/videos/{id}`
- `https://www.facebook.com/reel/{id}`
- `https://fb.watch/{code}`
- `https://www.instagram.com/reel/{code}`
- `https://www.instagram.com/p/{code}`

Put one optional URL field on the product form, labeled **Intro video**. Placeholder: `YouTube, Facebook, or Instagram link`. Show the current value from `data.video.url` when editing. Clearing the field and saving sends `videoUrl: null`.

---

## Product payload

`GET /api/products/{id}`, `GET /api/products/slug/{slug}`, create, and update all return:

```ts
type ProductVideo = {
  provider: "YOUTUBE" | "FACEBOOK" | "INSTAGRAM";
  url: string;
  embedUrl: string;
};

type Product = {
  // existing fields
  video: ProductVideo | null;
};
```

Example:

```json
"video": {
  "provider": "YOUTUBE",
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "embedUrl": "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
}
```

---

## Product detail page

Show the player near the gallery or under the title. Skip the block when `video` is `null`.

```tsx
{product.video && (
  <iframe
    src={product.video.embedUrl}
    title={`${product.name} video`}
    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    allowFullScreen
    loading="lazy"
    referrerPolicy="strict-origin-when-cross-origin"
  />
)}
```

Aspect ratio:

- `YOUTUBE` and `FACEBOOK`: `16 / 9`
- `INSTAGRAM`: `9 / 16`

Width `100%`, no border. Do not autoplay.

If the storefront sets a Content-Security-Policy, `frame-src` must allow:

- `https://www.youtube-nocookie.com`
- `https://www.facebook.com`
- `https://www.instagram.com`

---

## Out of scope

- Customer reviews
- More than one video per product
- Uploading a video file
- Playing the video on listing cards
