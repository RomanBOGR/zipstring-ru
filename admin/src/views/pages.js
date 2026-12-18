'use strict';

function shell(title, content, script = '', brandName = 'ZipString') {
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>${title} · ${brandName}</title>
  <link rel="icon" href="/preview/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/admin-assets/admin.css?v=3">
</head>
<body>${content}${script ? `<script src="/admin-assets/draft-merge.js" defer></script><script src="/admin-assets/${script}?v=3" defer></script>` : ''}</body>
</html>`;
}

function adminPage(config = {}) {
  const brandName = config.brandName || 'ZipString';
  return shell('Управление сайтом', `<a class="skip" href="#main">К содержимому</a>
<header class="topbar">
  <div class="brand-block">
    <a class="brand" href="/admin">${brandName} <span>Админка</span></a>
    <span id="user-label"></span>
  </div>
  <div class="actions">
    <span id="revision" class="rev-pill">Черновик</span>
    <button type="submit" form="editor" id="save" class="button">Сохранить</button>
    <a class="button secondary" href="/admin/site-editor" target="_blank" rel="noopener">Редактор на странице</a>
    <a class="button secondary" href="/preview/" target="_blank" rel="noopener">Предпросмотр</a>
    <button type="button" id="publish" class="button accent" hidden>Опубликовать</button>
    <button type="button" id="logout" class="button quiet" hidden>Выйти</button>
  </div>
</header>

<main class="workspace" id="main">
  <aside class="sidebar" aria-label="Навигация админки">
    <nav aria-label="Разделы админки">
      <p>КОНТЕНТ</p>
      <a href="#content" data-view="content" aria-current="page">Контент</a>
      <a href="#products" data-view="products">Товары</a>
      <a href="#tricks" data-view="tricks">Трюки</a>
      <p>НАСТРОЙКИ</p>
      <a href="#users" data-view="users" data-admin hidden>Доступы</a>
      <a href="#history" data-view="history">История публикаций</a>
    </nav>
  </aside>

  <div class="workspace-main">
    <div class="workspace-head">
      <div>
        <p class="eyebrow">УПРАВЛЕНИЕ САЙТОМ</p>
        <h1 id="view-title">Тексты сайта</h1>
        <p id="view-description">Редактируй текст, сохрани черновик и проверь результат перед публикацией.</p>
      </div>
      <div class="workspace-tools">
        <label class="content-search">Поиск по контенту
          <input id="content-search" type="search" placeholder="Поиск по контенту" autocomplete="off">
          <span id="search-count" class="search-count" aria-live="polite"></span>
        </label>
        <p id="status" role="status" aria-live="polite">Загрузка черновика…</p>
      </div>
    </div>

    <div id="recovery-banner" class="recovery-banner" hidden>
      <span id="recovery-text">Найдены несохранённые локальные правки из прошлой сессии.</span>
      <div class="recovery-actions">
        <button type="button" id="recovery-apply" class="button accent btn-xs">Восстановить</button>
        <button type="button" id="recovery-discard" class="button quiet btn-xs">Удалить</button>
      </div>
    </div>

    <form id="editor" class="panel" novalidate>
      <section data-panel="content" id="panel-content">
        <h2>Контент</h2>
        <p class="hint">Выбери страницу, затем редактируй её тексты, SEO, изображения и preview в соответствующей вкладке.</p>
        <div id="content-page-filter" class="page-filter" role="toolbar" aria-label="Страница контента"></div>
        <nav class="content-tabs" role="tablist" aria-label="Разделы страницы">
          <button id="tab-content-text" type="button" role="tab" aria-controls="text-fields" data-content-tab="text" aria-selected="true">Тексты</button>
          <button id="tab-content-seo" type="button" role="tab" aria-controls="panel-seo" data-content-tab="seo" aria-selected="false">SEO</button>
          <button id="tab-content-images" type="button" role="tab" aria-controls="panel-images" data-content-tab="images" aria-selected="false">Изображения</button>
          <button id="tab-content-preview" type="button" role="tab" aria-controls="panel-preview" data-content-tab="preview" aria-selected="false">Preview</button>
        </nav>
        <div id="text-fields" role="tabpanel" aria-labelledby="tab-content-text" tabindex="0"></div>
      </section>

      <section data-panel="seo" id="panel-seo" role="tabpanel" aria-labelledby="tab-content-seo" tabindex="0" hidden>
        <h2>SEO</h2>
        <p class="hint">Метаданные выбранной страницы и превью в поиске.</p>
        <div id="seo-fields"></div>
      </section>

      <section data-panel="images" id="panel-images" role="tabpanel" aria-labelledby="tab-content-images" tabindex="0" hidden>
        <h2>Изображения</h2>
        <p class="hint">Медиа выбранной страницы: библиотека, загрузка, кадрирование и подтверждение прав.</p>
        <div id="image-fields"></div>
      </section>

      <section data-panel="preview" id="panel-preview" role="tabpanel" aria-labelledby="tab-content-preview" tabindex="0" hidden>
        <div class="preview-head">
          <div>
            <h2>Preview</h2>
            <p class="hint">Проверяй выбранную страницу в защищённом preview до публикации.</p>
          </div>
          <div id="preview-toolbar" class="preview-toolbar" role="group" aria-label="Размер экрана">
            <button type="button" class="button quiet btn-xs" data-preview-size="100%" aria-pressed="true">Десктоп</button>
            <button type="button" class="button quiet btn-xs" data-preview-size="768px" aria-pressed="false">Планшет</button>
            <button type="button" class="button quiet btn-xs" data-preview-size="390px" aria-pressed="false">Мобильный</button>
            <button type="button" class="button secondary btn-xs" id="preview-refresh">Обновить</button>
          </div>
        </div>
        <div class="preview-frame-wrap">
          <iframe id="content-preview" title="Предпросмотр страницы" loading="lazy"></iframe>
        </div>
      </section>

      <section data-panel="products" id="panel-products" hidden>
        <h2>Товары</h2>
        <p class="hint">Редактируй карточки Original и Aracna: параметры и ссылки покупки. Выбор, замена и подтверждение фото доступны в разделе «Изображения».</p>
        <div id="product-fields"></div>
      </section>

      <section data-panel="tricks" id="panel-tricks" hidden>
        <h2>Библиотека трюков</h2>
        <p class="hint">Измени название и сложность или загрузи новый MP4 до 100 МБ.</p>
        <div id="trick-fields"></div>
        <div class="upload-trick">
          <h3>Добавить новый трюк</h3>
          <div class="upload-trick-grid">
            <label>Название нового трюка<input id="new-trick-title" maxlength="120" placeholder="Например: Комета"></label>
            <label>Сложность
              <select id="new-trick-level">
                <option value="начинающий">Начинающий</option>
                <option value="средний">Средний</option>
                <option value="продвинутый">Продвинутый</option>
              </select>
            </label>
            <label>Видео MP4 (до 100 МБ)<input id="new-trick-file" type="file" accept="video/mp4"></label>
          </div>
          <div class="upload-trick-foot">
            <button type="button" id="upload-trick" class="button secondary">Добавить в черновик</button>
            <div id="upload-progress" class="upload-progress" hidden>
              <div class="upload-progress-track"><span id="upload-progress-bar"></span></div>
              <span id="upload-progress-label">0%</span>
            </div>
          </div>
        </div>
      </section>
    </form>

    <section data-panel="users" id="panel-users" class="panel" hidden>
      <h2>Доступы</h2>
      <div id="users"></div>
      <div id="user-picker">
        <h3>Выдать доступ</h3>
        <label>Поиск в Битрикс24<input id="employee-search" type="search" placeholder="ФИО, фирма, должность или отдел" autocomplete="off" disabled></label>
        <p class="hint" id="directory-status" role="status"></p>
        <button class="button secondary" id="directory-retry" type="button" hidden>Повторить загрузку</button>
        <form id="user-form">
          <label>Сотрудник<select name="bitrixUserId" id="employee-select" required disabled><option value="">Выбери сотрудника</option></select></label>
          <label>Роль<select name="role"><option value="editor">Редактор</option><option value="admin">Администратор</option></select></label>
          <button class="button accent" type="submit" disabled>Выдать доступ</button>
        </form>
      </div>
    </section>

    <section data-panel="history" id="panel-history" class="panel" hidden>
      <h2>История публикаций</h2>
      <p class="hint">Восстановление создаёт новую версию; изменения черновика остаются отдельно.</p>
      <div id="history"></div>
    </section>
  </div>
</main>

<div id="dirty-bar" class="dirty-bar" hidden>
  <span id="dirty-bar-text">Есть несохранённые правки</span>
  <div class="dirty-bar-actions">
    <button type="button" id="dirty-reset" class="button quiet btn-xs">Сбросить</button>
    <button type="submit" form="editor" class="button accent btn-xs">Сохранить (⌘S)</button>
  </div>
</div>

<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>

<dialog id="draft-conflict" aria-labelledby="conflict-title">
  <h2 id="conflict-title" tabindex="-1">Черновик изменился</h2>
  <p>Сравни свои правки с новой версией черновика. Твои изменения не пропадут, пока ты не выберешь вариант.</p>
  <div id="conflict-fields"></div>
  <p id="conflict-status" role="status"></p>
  <div class="conflict-actions">
    <button id="conflict-apply" class="button accent" type="button">Сохранить выбранное</button>
    <button id="conflict-cancel" class="button quiet" type="button">Вернуться к правкам</button>
  </div>
</dialog>

<dialog id="publish-dialog" aria-labelledby="publish-dialog-title">
  <h2 id="publish-dialog-title" tabindex="-1">Опубликовать на сайт?</h2>
  <p id="publish-dialog-summary" class="hint"></p>
  <div id="publish-dialog-details" class="publish-diff"></div>
  <div class="conflict-actions">
    <button id="publish-confirm" class="button accent" type="button">Опубликовать сейчас</button>
    <button id="publish-cancel" class="button quiet" type="button">Отмена</button>
  </div>
</dialog>`, 'admin.js', brandName);
}

function loginPage(config = {}) {
  const brandName = config.brandName || 'ZipString';
  return shell('Вход', `<main class="login">
  <p class="eyebrow">УПРАВЛЕНИЕ САЙТОМ</p>
  <h1>${brandName} Админка</h1>
  <p>Войди через корпоративный Bitrix SSO для редактирования контента и публикации релизов.</p>
  <a class="button accent" href="/api/auth/login">Войти через Bitrix</a>
</main>`, '', brandName);
}

module.exports = { adminPage, loginPage };
