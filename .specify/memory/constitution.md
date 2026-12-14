# ZipString Admin Constitution

## Core principles

1. **Single content contract** — schema, discovery, renderer, preview and publish must derive from the same allowlisted slots.
2. **Safe by default** — validate at trust boundaries, escape user text, require CSRF/Origin/Fetch Metadata, keep media private until approval, and never invent commerce URLs.
3. **Meaningful editing units** — expose page/section/block semantics, not DOM noise, punctuation or unstable generated identifiers.
4. **Atomic releases** — a failed build, validation or media approval must leave the active release unchanged; rollback creates a new release.
5. **Accessible native UI** — prefer native HTML controls, visible focus, correct labels/descriptions, keyboard operation and reduced motion.
6. **Evidence before rollout** — run tests, acceptance checks, browser QA, diff checks, security checks and live smoke checks before production.
7. **Minimal surface area** — reuse existing content/media models and project patterns; do not introduce a second media model or unrelated commerce functionality.

## Governance

- Any change to roles, publish permissions, media approval or legal text editing requires tests and a security review.
- Any change to generated HTML/CSS/JS requires responsive and accessibility verification.
- Production rollout is allowed only after the acceptance gates in `.specify/spec.md` pass.
- Existing user/project changes outside the feature scope must remain untouched.
