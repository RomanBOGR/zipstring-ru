# Handoff: ZipString Admin, Commerce Platform и финальный UI/UX

Дата: 2026-11-27

## Фокус следующей сессии

Продолжить утверждённый план по ZipString Admin:

1. отдельный SEO workspace;
2. товарная карточка с галереей, редактируемыми параметрами и CTA WB/Ozon/Купить;
3. финальный desktop/mobile/WCAG 2.2 AA QA;
4. после проверок — staging/production rollout.

Подробный work order находится ниже и является рабочим планом этой передачи.

## На чём стоит этот план

1. Production admin обслуживается контейнером `zipstring-admin-production` на Timeweb, исходный контур — `/opt/zipstring-admin-src`; проверяется: `ssh <timeweb-production-host> 'docker ps --format "{{.Names}}\\t{{.Status}}" | grep zipstring-admin-production'` (адрес хоста — в панели Timeweb, в репозиторий не записывается). Если SSH снова нестабилен, использовать прямой Timeweb SSH, detached `nohup` build и короткие проверки, не длинную интерактивную сессию.
2. CMS slots должны совпадать с renderer `PAGE_FILES`, иначе draft может сохраниться, но preview/publish упадёт с `FIELD_NOT_EDITABLE`; проверяется: локальный `npm test` в `admin` и live `GET /preview/` после SSO.
3. Текущая production data содержит legacy draft revisions; чтение draft уже фильтрует устаревшие поля, но любые изменения модели контента обязаны иметь миграционный тест; проверяется: `admin/test/content.test.js` и live `/api/admin/session`.

Если посылка 1 не держится → сначала восстановить безопасный direct deploy path, не менять nginx/front-door. Если посылка 2 не держится → сначала обновить slot discovery/renderer contract и только потом UI. Если посылка 3 не держится → добавить migration в `content/service.js`, не удалять production draft вручную.

## Рабочий порядок

### Phase 1 — SEO workspace

- Вынести SEO из общего `content` panel в отдельный `data-view="seo"`/`#seo` workspace.
- Добавить page selector: одна SEO-страница за раз, не весь список одновременно.
- Показывать SEO title, description, OG image, Google/social preview, длину и диапазон.
- Сохранить contract `seo[pageKey] = { title, description, ogImage? }`.
- Убрать служебные `v2/*` SEO slots из discovery.
- Добавить field-level error states с `aria-invalid`, `aria-describedby`, focus на ошибочное поле.
- Тесты: unknown page, invalid title/description, empty optional OG, external OG, preview metadata, canonical unchanged.

Основные файлы: `admin/src/views/pages.js`, `admin/public/admin.js`, `admin/public/admin.css`, `admin/src/content/schema.js`, `admin/src/server.js`, `admin/src/publish/render.js`, `admin/test/*`.

### Phase 2 — Product workspace

- Добавить отдельный раздел `Товары`.
- Для `original` и `aracna` показывать карточку товара.
- Галерею строить из существующих product/photo image slots; не создавать вторую невалидируемую media model.
- Добавить основной image, thumbnails, выбор/замену, fit, focal X/Y, alt и approval state.
- Добавить параметры товара как CMS text slots: title, status, tagline, lead, price display, warranty, specs label/value и kit items.
- Добавить product links:

```text
product.original.links.wildberries
product.original.links.ozon
product.original.links.direct
product.aracna.links.wildberries
product.aracna.links.ozon
product.aracna.links.direct
```

- Принимать только HTTPS URLs. Не подставлять выдуманные индивидуальные WB/Ozon карточки: реальные адреса должны быть внесены отдельно.
- Renderer должен менять только allowlisted product links и text slots, не произвольный HTML.
- В карточке товара CTA: `WB`, `Ozon`, `Купить на сайте`; пустые links не должны создавать битые anchors.
- Проверить gallery/page preview и publish.

Основные файлы: `v2/build.py`, `admin/src/content/schema.js`, `admin/src/content/service.js`, `admin/src/publish/render.js`, `admin/src/server.js`, `admin/src/routes/admin.js`, `admin/src/views/pages.js`, `admin/public/admin.js`, `admin/public/admin.css`, `admin/test/*`.

### Phase 3 — Page-based content workspace

- Не показывать все страницы и все поля одной длинной формой по умолчанию.
- Использовать page selector и отображать одну выбранную страницу.
- Внутри страницы разделить: `Тексты`, `SEO`, `Изображения`, `Preview`.
- Сохранение должно собирать текущий draft целиком, поэтому скрытые поля нельзя терять.
- Оставить `Все страницы` только как обзор/фильтр, но не как основной режим редактирования.
- Сохранить revision conflict/recovery.

### Phase 4 — BOGR UI layer и layout cleanup

- BOGR design tokens: Averta, neutral canvas, black/gray surfaces, orange action/focus.
- Не копировать BOGR document CSS напрямую в app; использовать его tokens/components semantics.
- Удалить накопившиеся ZipString CSS overrides и оставить единый слой tokens → shell → panels → forms → media → responsive.
- Access page должен оставаться в двухколоночной структуре: users list + add form.
- Проверить topbar, sidebar, panel widths, empty areas, card heights, page filters и mobile stacking.

### Phase 5 — Final QA

Проверить размеры:

```text
390, 768, 1024, 1280, 1440
```

Проверить:

- keyboard-only Tab/Enter/Escape;
- focus visibility и focus not obscured sticky header;
- VoiceOver/basic screen reader semantics;
- `aria-current`, `aria-pressed`, `aria-expanded`, labels and error descriptions;
- WCAG 2.2 AA contrast;
- targets 44×44 where practical;
- no horizontal overflow;
- reduced motion;
- lazy image behavior and stable aspect-ratio;
- no console errors;
- no unexpected 4xx/5xx;
- save, stale recovery, conflict, preview, media upload, approval, publish, rollback;
- live image preview and product card rendering.

Перед production:

1. local `npm test`;
2. `git diff --check`;
3. Impeccable detector;
4. staging smoke-test;
5. backup marker check;
6. direct Timeweb deployment with detached build;
7. live browser smoke-test;
8. restore/rollback readiness.

## Текущее измеренное состояние

| Измерение | Толкование |
|---|---|
| `npm test` в `admin` после product foundation: 45 passed | Локальный Node-контур CMS, schema, render, publish и UI acceptance зелёный; это не заменяет live production QA. |
| Live direct save ранее возвращал `HTTP 200` и revision увеличивалась | Основной save-flow работает после legacy draft migration; stale recovery нужно проверять отдельным искусственным stale payload. |
| Live `/preview/` после slot alignment должен возвращать HTML; перед slot fix был `400 FIELD_NOT_EDITABLE` | Ошибка была связана с тем, что discovery собирал slots из `old/pages`/непубликуемых файлов. Повторить live измерение перед дальнейшей работой обязательно. |
| Live image preview `/preview/v2/assets/product-original.webp?v=3` возвращал `HTTP 200`, 49 153 bytes | Прямая раздача source preview-assets работает; product gallery UI ещё нужно проверить после нового product build. |
| Live production slots после последнего root-cause fix ещё нужно перепроверить | Не считать product gallery/parameters окончательно подключёнными, пока `/api/admin/session`, `/preview/` и rendered product HTML не проверены в одной живой сессии. |
| Design detector на `admin.css`/`admin.js`: `[]` | Механические anti-pattern findings отсутствуют; это не оценка IA, visual hierarchy или полноты пользовательского сценария. |
| Local Bitrix REST lookup `user.get` по exact email вернул активного сотрудника; ID и персональные данные скрыты в этой передаче | Пользователь добавлен через production Access UI редактором; не повторять API-lookup без необходимости и не выводить персональные данные. |
| BOGR Averta files packaged under `admin/public/fonts` and loaded live | BOGR typography подключена локально; проверить, что deploy не теряет fonts directory. |
| Refero MCP вернул `NO_SUBSCRIPTION` | Visual direction опирается на пользовательские screenshots, incumbent ZipString system, BOGR tokens и modern-web guidance, а не на live Refero styles. |

## Что уже сделано до этой передачи

Не дублировать детали коммитов и существующих планов; источники:

- Admin implementation/history: `docs/superpowers/specs/2026-11-17-zipstring-admin-design.md`, `docs/superpowers/plans/2026-11-19-zipstring-admin-finalization.md`.
- Top-level site/admin roadmap: `docs/superpowers/plans/2026-11-21-zipstring-top-level-implementation.md`.
- Commerce platform analysis/spec/plan: `../bogr_api_hub/docs/superpowers/specs/2026-11-24-commerce-platform-v1-design.md`, `../bogr_api_hub/docs/superpowers/plans/2026-11-24-bogr-commerce-platform-v1.md`.
- Recent ZipString admin commits include save/schema fixes, preview asset fix, BOGR styling, page filters, structured product foundation and legacy draft migration.

## Open decisions/blockers

- Real individual WB/Ozon product URLs are not known and must not be invented.
- The editor was found and added through the live admin Access UI; verify only if the user reports access trouble.
- Product gallery/parameters/CTA code has been implemented in the working tree and deployed through a detached Timeweb build, but the next session must repeat the live session/preview/render measurements before calling it final.
- No production public publish of a new content draft should be performed unless explicitly requested; admin draft save is not public publication.

## Suggested skills

Invoke before continuing:

- `superpowers:test-driven-development` — every new schema/renderer/UI behavior starts with a failing test.
- `impeccable` — audit/polish the admin Operate surface and run final detector.
- `ux-heuristics` — page-based IA, gallery/editor flow, error recovery and access workspace.
- `accessibility` — WCAG 2.2 AA, keyboard, screen reader, focus, form errors and target sizes.
- `modern-web-guidance` — CSS grid/flex, responsive forms, overflow, native controls and performance.
- `web-quality-audit` — final production quality pass.
- `ego-browser` — live production smoke-tests and screenshots.
- `security-review` — product links, upload/media, draft validation and admin access changes.

## Receiving-session first actions

1. Re-run one measurement from the table: direct live `/preview/` and `/api/admin/session` after SSO.
2. Run `npm test` in `admin`.
3. Inspect `git status` and preserve unrelated files.
4. Verify product slots are only from `PAGE_FILES` and legacy draft normalization has not hidden current content.
5. Continue at Phase 1 SEO workspace, then Phase 2 product workspace, then final QA.
