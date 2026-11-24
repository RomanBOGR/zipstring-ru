# ZipString Top-Level Implementation Plan

**Статус:** утверждено пользователем 21 ноября 2026 года. Реализация разбита на три крупных релиза; production уже работает, изменения проходят через staging и rollback.

## Release 1 — CMS и SEO-фундамент

- Единая контентная модель для страниц, секций, текстов, ссылок, медиа и SEO.
- Миграция текущих 20 текстовых и 2 image-slots без потери published output.
- Расширение слотов на заголовки, подписи, CTA, FAQ, инструкции, медиа captions/alt и page metadata.
- Structured rich text без raw HTML/JS.
- Image-slot contracts: aspect ratio, fit, focal point, safe area, min resolution, alt.
- Генерация page-specific title/description/canonical/OG/Twitter metadata.
- JSON-LD `@graph`: Organization, WebSite, Product, FAQPage, HowTo, VideoObject, BreadcrumbList.
- SEO preview и publish gates в админке.
- Тесты schema, sitemap, robots, canonical, allowlist, XSS, image fitting и миграции.
- Первый вертикальный срез реализован локально и проверен на staging: JSON-LD graph, metadata overrides, SEO-поля в CMS-контракте и image fitting contract (`fit`, `focalX`, `focalY`, `alt`). Расширены image-slots для главной, карточек моделей, product pages, photo split/gallery/press. Staging ранее содержал 42 SEO-поля и 8 image-option controls; production этим срезом пока не обновлён.

## Release 2 — Админка, дизайн и usability

- Dashboard с состоянием черновика, публикации, backup и ошибками.
- Дерево страниц, поиск, фильтры и понятные редакторские названия.
- Медиа-библиотека с crop/focal point, desktop/mobile preview, alt/caption и вариантами размеров.
- Inline editor для структурированного текста и безопасного редактирования.
- История изменений конкретного поля, diff, undo/restore, conflict resolution.
- Редизайн публичных страниц на единой ZipString design system.
- Улучшение навигации, breadcrumbs, CTA, product comparison, tricks discovery и FAQ.
- Purposeful motion, reduced-motion, keyboard/focus states, responsive layout.

## Release 3 — Performance, quality и operational polish

- Responsive AVIF/WebP, `srcset`, image priority и lazy-loading.
- Video poster/metadata/captions/transcript policy и оптимизация загрузки.
- Core Web Vitals budgets: LCP < 2.5 s, INP < 200 ms, CLS < 0.1.
- Automated Lighthouse/axe/schema/link/visual regression checks.
- Admin E2E across desktop/mobile and roles.
- Backup freshness, restore drill, disk budget, monitoring and rollback runbook.
- Staging canary, one controlled production release and post-release audit.

## Project portability

The shared contour is a separate deployment per shop, not a shared multi-tenant process. The common client contract is now configurable through `AUTH_SERVICE`, `BRAND_NAME`, `APP_BASE_URL`, storage roots and the source tree; each deployment retains its own gateway secret, users, media, draft and release history. A Babiators pilot must use a dedicated test service/audience and isolated data paths.

## Constraints

- Не давать CMS raw HTML, JS, произвольные filesystem paths или невалидные URLs.
- Не включать реальные продажи, цены, остатки, заказы и оплату без отдельного ТЗ.
- Не менять production без staging, backup и отдельного go/no-go.
- Сохранять текущую публичную семантику и бренд; Refero-inspired direction не копирует чужие сайты.
- Не запускать генератор на рабочем дереве; все сборки — в изолированной копии.
