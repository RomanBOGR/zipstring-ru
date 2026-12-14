# Implementation Plan: ZipString Admin Commerce и полный CMS

## Technical Context

- Runtime: Node.js 24+, Express 5, vanilla browser JavaScript, Python site generator.
- Admin entrypoint: `admin/src/server.js`.
- Content validation: `admin/src/content/schema.js`.
- Draft storage/conflict recovery: `admin/src/content/service.js`, `admin/public/draft-merge.js`.
- Renderer/publish: `admin/src/publish/render.js`, `admin/src/publish/publish.js`, `v2/build.py`.
- Admin UI: `admin/src/views/pages.js`, `admin/public/admin.js`, `admin/public/admin.css`, `admin/public/site-editor.js`.
- Existing tests: Node test runner in `admin/test`, Python/browser acceptance in `admin/scripts/check-site.js` and `v2/test_site.py`.
- Production: Timeweb Docker container `zipstring-admin-production`; public static release is served through the same published release path.
- External API dependency: none for this feature.
- Browser QA: local dev auth plus live unauthenticated boundary; real SSO/MFA is not automated.

## Constitution Check — before implementation

- Single content contract: PASS; reuse current slot discovery/schema/renderer path.
- Safe by default: PASS; preserve guards, escaping, media approval and URL allowlist.
- Meaningful editing units: NEEDS DESIGN; define deterministic block grouping and stable keys before code changes.
- Atomic releases: PASS; reuse existing publish service and release rotation.
- Accessible native UI: PASS; existing native controls/dialogs and CSS tokens are the baseline.
- Evidence before rollout: PASS; existing test and acceptance scripts are mandatory gates.
- Minimal surface area: PASS; no new media model or commerce backend.

## Phase 0 — Research and baseline

1. Inventory current generated pages, CMS attributes, discovery output and draft keys.
2. Identify block grouping rules that survive source changes and do not expose inline fragments.
3. Confirm role matrix and current guard coverage for editor/admin operations.
4. Record baseline test, acceptance, audit and browser results.
5. Resolve all `NEEDS DESIGN` items in `research.md`.

## Phase 1 — Design artifacts

1. Define CMS block and page/section relationships in `data-model.md`.
2. Define admin UI contracts for discovery, draft save, media approval, publish and visual editor in `contracts/admin-ui.md`.
3. Define runnable validation journeys in `quickstart.md`.
4. Re-evaluate constitution gates.

## Phase 2 — CMS block model

1. Replace noisy auto-slot generation with stable block identifiers derived from page/section/semantic block context.
2. Exclude punctuation, navigation noise and structural-only text.
3. Keep legal blocks explicit and publishable under the requested all-text policy.
4. Add migration/normalization coverage for existing drafts.
5. Render meaningful labels/default previews in the admin UI.
6. Add acceptance checks preventing one-word/punctuation fields and duplicate keys.

## Phase 3 — Structured workspaces

1. Group Texts by page and semantic sections with collapsed details blocks.
2. Keep Products, SEO, Images and Preview as distinct workspaces.
3. Preserve full-draft collection when sections are hidden or collapsed.
4. Ensure visual editor uses the same discovered block contract.
5. Add browser checks for switching sections, unsaved changes and save recovery.

## Phase 4 — Media and roles

1. Verify editor/admin permission matrix at route and service layers.
2. Keep user/role management admin-only.
3. Verify editor upload, approval, publish, rollback and history.
4. Add tests for forged MIME, unapproved assets, malformed URLs and unauthorized access.
5. Verify product gallery/thumbnail selection and image options.

## Phase 5 — Accessibility and visual QA

1. Run all target viewports and no-overflow checks.
2. Verify keyboard, focus, labels, errors, dialog behavior and reduced motion.
3. Verify SEO preview, product cards, visual editor and lightbox geometry.
4. Capture and inspect admin mobile/desktop and public page screenshots.
5. Run detector/audit checks and fix only verified issues.

## Phase 6 — Production rollout

1. Run all local gates.
2. Confirm backup marker and current production container.
3. Sync only approved source files without secrets or destructive deletion.
4. Build detached image and force-recreate admin container.
5. Preserve nginx upstream connectivity and verify asset SHA-256.
6. Verify live admin login/session boundary, public pages, text slots, media and video behavior.
7. Verify rollback readiness and record final results.

## Risks and mitigations

- Unstable generated keys can retarget old drafts: use deterministic semantic keys and migration tests.
- Too many blocks can recreate the same UX failure: restrict auto-discovery to block tags and collapse page sections.
- Editor publish broadens impact: enforce explicit `admin|editor` allowlist in route and service layers; retain admin-only user management.
- Nginx may cache a recreated container IP: verify upstream and preserve/resync the resolved network address before declaring rollout complete.
- Browser acceptance may fail when local Playwright browsers are absent: install the project-compatible browser before running the gate; distinguish environment failure from app failure.
