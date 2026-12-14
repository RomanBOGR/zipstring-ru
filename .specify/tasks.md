# Tasks: ZipString Admin Commerce и полный CMS

## Phase 1 — Setup

- [X] T001 Read `.specify/spec.md`, `.specify/plan.md`, `.specify/research.md`, `.specify/data-model.md`, `.specify/contracts/admin-ui.md` and `.specify/quickstart.md` before implementation
- [X] T002 [P] Record current baseline outputs from `admin/test`, `admin/scripts/check-site.js`, `npm audit` and `git diff --check` in a local QA note
- [X] T003 [P] Inventory current `data-cms-text`, `data-cms-image`, `data-cms-product-link` and generated `PAGE_FILES` across `v2/build.py`, `v2/index.html`, `index.html` and `admin/src/server.js`

## Phase 2 — Foundational contract and migration

- [X] T004 Define the stable text-block descriptor shape (`key`, `page`, `section`, `label`, `default`, `kind`) in `admin/src/server.js` and document it in `.specify/contracts/admin-ui.md`
- [X] T005 Implement deterministic semantic text-slot discovery in `v2/build.py`, excluding punctuation/inline noise while preserving explicit hero/product/legal slots; cite `data-model.md` `TextBlockDescriptor.key` and `TextBlockDescriptor.default`
- [X] T006 Add draft normalization/migration coverage for discovered text keys in `admin/src/content/service.js` and `admin/test/content.test.js`; preserve `data-model.md` `Draft.revision` conflict semantics
- [X] T007 Add duplicate-key, unstable-key, legal-page and HTML-integrity assertions to `admin/test/config.test.js`, `admin/test/render.test.js` and `v2/test_site.py`
- [X] T008 Update `admin/public/admin.js` label helpers to use descriptor metadata and never render punctuation-only labels; cover the rule in `admin/test/ui.test.js`
- [X] T009 Run `npm test` and `npm run check:site`; do not begin user-story work until both pass

## Phase 3 — User Story 1: Structured text editing (P1)

**Goal:** editors can find and edit every meaningful text block grouped by page/section without one-word fields.

**Independent test:** local dev admin opens grouped blocks, edits a hero/paragraph/caption/legal block, saves, reloads and preserves the values; no punctuation-only fields appear.

- [X] T010 [P] [US1] Add semantic section metadata to generated page blocks in `v2/index.html`, `v2/build.py` and generated page helpers
- [X] T011 [P] [US1] Render collapsible page/section groups with field counts in `admin/public/admin.js` and `admin/public/admin.css`
- [X] T012 [US1] Keep `collect()` and `syncDraftFromForm()` lossless when details blocks are collapsed or page filters change in `admin/public/admin.js`; cite `data-model.md` `Draft.content` and `Draft.revision`
- [X] T013 [US1] Add browser/HTTP acceptance coverage for grouped text blocks, page switching, unsaved values and stable labels in `admin/test/ui.test.js`
- [X] T014 [US1] Make visual editor consume the same descriptor keys and labels in `admin/public/site-editor.js`; add save/restore coverage in `admin/test/ui.test.js`
- [X] T015 [US1] Verify all generated pages including `privacy/index.html` and `terms/index.html` render editable legal blocks without `FIELD_NOT_EDITABLE` in `admin/test/render.test.js`

## Phase 4 — User Story 2: SEO and product/media workflows (P1)

**Goal:** editors can manage SEO, product content, gallery assets and CTA links end-to-end.

**Independent test:** upload a product image, edit its options, approve it as editor, save a product draft, publish it, and verify rendered HTML/CTA output.

- [X] T016 [P] [US2] Complete SEO page selector, counters, preview, field errors and canonical-preservation tests in `admin/public/admin.js`, `admin/public/admin.css` and `admin/test/render.test.js`; cite `data-model.md` `SeoMetadata.title`, `SeoMetadata.description`, `SeoMetadata.ogImage`
- [X] T017 [P] [US2] Complete product card text/link labels and gallery thumbnail behavior in `admin/public/admin.js` and `admin/public/admin.css`; cite `data-model.md` `ProductContent.links`
- [X] T018 [US2] Enforce HTTPS URL/hostname validation and optional empty link values in `admin/src/content/schema.js` and `admin/src/publish/render.js`; add malformed URL tests in `admin/test/content.test.js`
- [X] T019 [US2] Verify empty product CTA links remove both anchor and visible CTA text while configured links render safely in `admin/test/render.test.js`
- [X] T020 [US2] Allow `admin` and `editor` media approval while retaining rights/placement/note checklist and private pending state in `admin/src/content/media.js`, `admin/src/routes/admin.js` and `admin/test/media.test.js`; cite `data-model.md` `MediaAsset.status`
- [X] T021 [US2] Add browser acceptance for image upload, private preview, alt/focal changes, approval and product gallery refresh in `admin/test/ui.test.js` and `.specify/quickstart.md`
- [X] T022 [US2] Verify product image/video publish and rollback preserve approved media in `admin/test/publish.test.js`

## Phase 5 — User Story 3: Accessible and visually reliable admin (P1)

**Goal:** the admin and public preview remain usable at target sizes and with keyboard/screen-reader semantics.

**Independent test:** browser QA at 390/768/1024/1280/1440 finds no overflow, visible focus, correct labels/states and no console errors.

- [X] T023 [P] [US3] Audit and fix landmarks, heading hierarchy, labels, `aria-describedby`, `aria-invalid`, live status regions and native dialog behavior in `admin/src/views/pages.js`, `admin/public/admin.js` and `admin/public/admin.css`
- [X] T024 [P] [US3] Run contrast, focus, target-size, reduced-motion and overflow checks against `admin/public/admin.css` and record fixes in `admin/test/ui.test.js`
- [X] T025 [US3] Verify keyboard-only Texts, SEO, Products, Images, History and Visual Editor journeys using browser automation and update `.specify/quickstart.md`
- [X] T026 [US3] Verify public lightbox preserves intrinsic vertical/horizontal video ratios without black element backgrounds or clipping in `v2/style.css`, `v2/page.js` and `v2/test_site.py`
- [X] T027 [US3] Capture and inspect admin mobile/desktop and public product/lightbox screenshots; record only verified visual defects before editing

## Phase 6 — User Story 4: Role-safe publishing and production rollout (P1)

**Goal:** editors can complete content operations while account administration remains protected, and production rollout is verifiable.

**Independent test:** editor can upload/approve/publish/rollback in local HTTP tests; cannot list/create/delete users; production asset hash matches source after rollout.

- [X] T028 [US4] Enforce explicit `admin|editor` allowlist for media approval, history, publish and rollback in `admin/src/routes/admin.js`, `admin/src/content/media.js` and `admin/src/publish/publish.js`; cite `data-model.md` `MediaAsset.status` and `Release.publishedBy`
- [X] T029 [US4] Keep users/roles GET/POST/DELETE admin-only and add negative authorization tests in `admin/test/admin-routes.test.js`
- [X] T030 [US4] Add editor publish/rollback and media approval integration tests with a real `publishService` fixture in `admin/test/admin-routes.test.js`, `admin/test/publish.test.js` and `admin/test/media.test.js`
- [X] T031 [US4] Run the complete local gates from `.specify/quickstart.md`, including `npm audit`, browser acceptance and `git diff --check`
- [X] T032 [US4] Sync only approved source paths to Timeweb without secrets or destructive deletion, check backup marker, and start detached build using the deployment contract in `.specify/quickstart.md`
- [X] T033 [US4] Force-recreate `zipstring-admin-production`, preserve nginx upstream connectivity, compare live/local `admin.js` SHA-256 and verify login/session/public route status codes
- [X] T034 [US4] Run live browser smoke for admin login boundary, public pages, grouped text slots, media routes and lightbox; record rollback readiness

## Phase 7 — Polish and cross-cutting validation

- [X] T035 [P] Remove temporary screenshots/logs and verify unrelated working-tree files remain untouched
- [X] T036 [P] Run final `git diff --check`, `npm audit --omit=dev --audit-level=high` and artifact consistency check against `.specify/spec.md`
- [X] T037 Review `.specify/tasks.md`, mark completed tasks with evidence, and record any deferred non-blocking work in the handoff

## Dependencies

```text
T001-T003 → T004-T009
T004-T009 → US1, US2, US3, US4
US1 → US3 browser QA
US2 → US4 rollout
US3 + US4 → T035-T037
```

## Parallel execution opportunities

- T002 and T003 can run in parallel.
- T010/T011 can run in parallel after T009.
- T016/T017 can run in parallel; T018/T019 depend on renderer/schema contract.
- T023/T024 can run in parallel with T016/T017.
- T028/T029 can run in parallel after foundational guards are stable.

## Implementation strategy

1. MVP: T004-T015 — stable, grouped, lossless text editing and visual editor.
2. Commerce increment: T016-T022 — SEO, product media and CTA workflows.
3. Quality increment: T023-T027 — accessibility and visual reliability.
4. Release increment: T028-T034 — roles, rollout and live verification.
5. Cleanup: T035-T037.

## Completion criteria

- Every task is checked with `- [ ]`, sequential ID, required story label and concrete file path.
- Every constrained data-model field is cited in its implementing task.
- Each user story has an independent test criterion.
