# Quickstart Validation

## Local setup

```bash
cd /Users/macbook/Projects/zipstring-site
npm ci --prefix admin
npm exec --prefix admin -- playwright install chromium
```

## Automated gates

```bash
cd /Users/macbook/Projects/zipstring-site/admin
npm test
npm run check:site
npm audit --omit=dev --audit-level=high
cd ..
git diff --check
```

Expected:

- all Node tests pass;
- acceptance reports 13 primary and 15 archived pages;
- audit reports zero high/critical vulnerabilities;
- diff check is clean.

## Local browser scenarios

Start local dev auth:

```bash
npm run dev:local --prefix admin
```

Verify at `http://127.0.0.1:3103/admin`:

1. Texts opens grouped page blocks; no punctuation or single-word controls.
2. Open a page block, edit a hero/paragraph/caption, save and reload.
3. Switch page filters with unsaved changes and verify values persist.
4. Open SEO, edit title/description, verify preview/counters/errors.
5. Open Products and confirm Original/Aracna gallery thumbnails and parameters.
6. Open Images, upload a test image, confirm private pending state, set alt/focal values, approve with checklist and save.
7. Open visual editor, edit a visible block, save, reload and verify the same draft value.
8. Open History, publish a test release, rollback it and verify a new release is created.
9. Run keyboard-only Tab/Enter/Escape at 390px and 1440px.

## Live smoke

Do not use real content changes unless explicitly intended. Verify:

```bash
curl -I https://admin.zipstring.ru/admin/login
curl -I https://admin.zipstring.ru/api/admin/session
curl -I https://zipstring.ru/
```

Expected: login/public `200`, unauthenticated session `401`.

For a deployed admin asset, compare local and live SHA-256:

```bash
shasum -a 256 admin/public/admin.js
curl -fsS https://admin.zipstring.ru/admin-assets/admin.js | shasum -a 256
```

The hashes must match. Confirm backup marker and container status on Timeweb before declaring rollout complete.

## References

- Content entities and states: [`data-model.md`](data-model.md)
- UI/API behavior: [`contracts/admin-ui.md`](contracts/admin-ui.md)
- Acceptance requirements: [`spec.md`](spec.md)
