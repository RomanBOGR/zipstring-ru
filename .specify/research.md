# Research: ZipString Admin модернизация

## Decision 1: Reuse current slot contract

**Decision:** Keep `pageText`, `images`, `imageOptions`, `seo`, `tricks`, `products` as the content contract and extend discovery descriptors rather than adding a second CMS or media model.

**Rationale:** Schema, draft merge, preview, renderer and publish already share this contract. A second model would recreate the source-of-truth drift that caused the original slot problems.

**Alternatives considered:**
- Separate product/content database: rejected; duplicates existing generated slots.
- HTML editing: rejected; violates allowlist and safe renderer boundaries.

## Decision 2: Meaningful block discovery

**Decision:** Discover only semantic block elements (`h1`–`h4`, `p`, `li`, `figcaption`, `summary`, buttons and CTA anchors), skip punctuation/short noise, and prefer explicit stable keys for hero/product blocks. Generated fallback keys must be deterministic and stable across builds.

**Rationale:** Per-inline-node discovery produced unusable fields such as bullets and individual words. Block tags match how editors think and how the public layout is structured.

**Alternatives considered:**
- Every text node: rejected; produces hundreds of unusable controls.
- Numeric `autoN` keys: rejected; source changes shift keys and can retarget drafts.
- Manual annotation of every paragraph only: rejected; misses captions, list items and CTA blocks.

## Decision 3: Editor permissions

**Decision:** `admin` and `editor` may edit content, upload/approve media, publish, rollback and read history. Only `admin` may manage users and roles.

**Rationale:** Editors need a complete content workflow; user management is an account-security boundary.

**Alternatives considered:**
- Admin-only approval/publish: rejected by explicit product requirement.
- All authenticated users including unknown roles: rejected; use explicit role allowlist.

## Decision 4: Media approval

**Decision:** Keep private upload and checklist approval. Approval requires rights confirmation, placement confirmation and a non-empty note for both roles.

**Rationale:** Permission broadening must not remove the media safety gate.

## Decision 5: Video geometry

**Decision:** Let lightbox video use intrinsic dimensions with `max-width: 100%` and `max-height: 78vh`, transparent element background and no forced aspect ratio.

**Rationale:** Forced 16:9 removed bars by cropping vertical videos. Intrinsic sizing removes element-level black bars without clipping.

## Decision 6: Production validation

**Decision:** Treat local tests, acceptance, browser QA, backup marker, asset hash comparison and live auth/public route checks as separate gates.

**Rationale:** A green application test suite did not prove that the deployed container served the current frontend asset or that nginx resolved a recreated container IP.
