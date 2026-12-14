# Admin UI Contracts

## Session

`GET /api/admin/session` returns:

```json
{
  "user": {"role": "admin|editor", "name": "..."},
  "csrf": "opaque token",
  "slots": {
    "text": [{"key":"...","page":"...","default":"..."}],
    "images": [{"key":"...","page":"...","src":"..."}],
    "seo": [{"key":"...","page":"...","title":"...","description":"..."}],
    "tricks": [{"slug":"..."}],
    "products": [{"key":"original|aracna"}]
  },
  "draft": {"revision": 0, "content": {}}
}
```

## Draft save

`PUT /api/admin/draft`

Required headers:

- `Content-Type: application/json`
- `X-CSRF-Token`
- same-origin `Origin` / Fetch Metadata

Body:

```json
{"revision": 12, "content": {"pageText": {}, "images": {}, "imageOptions": {}, "seo": {}, "tricks": {}, "products": {}}}
```

Responses:

- `200`: `{ "ok": true, "revision": 13 }`
- `400`: validation error with `error` and optional `field`
- `409`: `REVISION_CONFLICT`
- `403`: CSRF/origin/role boundary failure

## Media upload

`POST /api/admin/media/image/:slot` and `POST /api/admin/media/video/:slug` require authenticated `admin` or `editor`, CSRF and same-origin write metadata.

Upload response returns a private `/assets/cms/<uuid>` source with `status: pending`. It must not become public before approval.

## Media approval

`POST /api/admin/media/:filename/approve`

Body:

```json
{"rightsConfirmed":true,"placementConfirmed":true,"note":"..."}
```

Available to `admin` and `editor`. Missing checklist values return validation failure.

## Publish and rollback

- `POST /api/admin/publish`: available to `admin` and `editor`; requires expected draft revision and confirmation.
- `POST /api/admin/rollback`: available to `admin` and `editor`; requires a valid release id and confirmation.
- `GET /api/admin/history`: available to authenticated `admin` and `editor`.
- `/api/admin/users` GET/POST/DELETE: admin-only.

## Visual editor

Every editable page element exposes `data-cms-text="<stable-key>"`. The editor must use the same key set as the workspace and save only changed `pageText` values through the draft contract.

## Acceptance UI states

- grouped page/section blocks are collapsed or selectable, never one field per punctuation/inline fragment;
- invalid fields expose `aria-invalid="true"` and an associated `aria-describedby` message;
- save/publish/media statuses use a polite live region;
- image approval controls are visible to both allowed roles;
- users/roles controls remain hidden and server-protected for editors.
