# Спецификация: ZipString Admin Commerce и полный текстовый CMS

## Цель

Сделать ZipString Admin единым безопасным контуром редактирования сайта: любой разрешённый текстовый блок должен находиться в админке как осмысленный блок, media/product workflow должен быть завершённым, а preview/publish/rollback и accessibility должны быть проверяемыми.

## Пользовательские роли

- `admin`: все content/media/publish права и управление пользователями.
- `editor`: все content/media/publish права, включая upload, approval, publish и rollback; без управления пользователями и ролями.
- неавторизованный пользователь: доступ закрыт.

## Функциональные требования

### Текстовый CMS

- Все редактируемые текстовые блоки generated public pages имеют стабильный CMS key.
- В админке блоки группируются по странице и смысловой секции, а не по отдельным inline-словам или служебным символам.
- Для каждого блока показываются понятные label/default preview.
- Поддерживаются hero, headings, paragraphs, CTA, cards, captions, FAQ, footer, product texts и legal texts.
- Скрытие страницы или секции не должно терять значения при сохранении полного draft.
- Изменение текста проходит server-side validation и HTML escaping.
- Conflict recovery сохраняет независимые изменения разных редакторов.

### SEO

- Отдельный SEO workspace с selector страницы.
- SEO title, description, OG image, counters, preview, native validation.
- `seo[pageKey] = { title, description, ogImage? }`.
- Canonical URL не меняется через SEO draft.

### Products и media

- Original и Aracna имеют product cards, параметры, CTA links и gallery preview.
- Фото можно выбрать, заменить, загрузить, настроить fit/focal/alt и отправить на approval.
- Upload остаётся private до approval.
- Approval доступен `admin` и `editor` при обязательной checklist-проверке.
- Product links допускают только пустую строку или полноценный HTTPS URL с hostname.
- Пустые CTA links не создают anchor и не оставляют вводящий в заблуждение текст.
- Все media paths проходят allowlist/slot validation.

### Preview, publish и rollback

- Draft preview не меняет public release.
- Publish атомарен и проверяет media approval, local links, полный набор page files и snapshot.
- Rollback создаёт новый release.
- Все content операции защищены authentication, CSRF, Origin и Fetch Metadata guards.
- User/role management остаётся admin-only.

### Accessibility и responsive

- Keyboard-only Tab/Enter/Escape.
- Видимый focus и focus не перекрывается sticky header.
- `aria-current`, `aria-pressed`, `aria-expanded`, labels, descriptions, `aria-invalid`.
- Native controls и native dialog где возможно.
- WCAG 2.2 AA contrast, reduced motion, target size.
- Проверки на 390, 768, 1024, 1280, 1440 без horizontal overflow.
- Video сохраняет исходные пропорции без чёрных полей от самого элемента и без clipping.

## Критерии приёмки

1. `cd admin && npm test` проходит без failures.
2. `npm run check:site` проходит для 13 основных и 15 архивных страниц.
3. `npm audit --omit=dev --audit-level=high` не показывает high/critical vulnerabilities.
4. Inventory text slots не содержит single-character/служебных полей и unstable numeric auto IDs.
5. Browser QA подтверждает grouped text editing, upload/approval, visual editor, SEO, products и conflict recovery.
6. Production asset hash совпадает с проверенным source после rollout.
7. Live admin login отвечает `200`, unauthenticated session отвечает `401`, public pages отвечают `200`.

## Не входит

- Commerce orders, payments, inventory и CRM integration.
- Изменение public site без соответствующего draft/publish workflow.
- Обход Bitrix SSO, CAPTCHA или MFA.
