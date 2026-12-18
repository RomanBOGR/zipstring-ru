'use strict';
let session;
let savedContent;
let pendingConflict;
let dirty = false;
let activeTextPage = 'index.html';
let activeSeoPage = 'index.html';
let activeImagePage = 'index.html';
let contentTab = 'text';
let toastTimer;

const $ = selector => document.querySelector(selector);
const status = (message, kind = 'info') => {
  const el = $('#status');
  if (el) el.textContent = message;
  const toast = $('#toast');
  if (toast && message && !message.startsWith('Загрузка')) {
    toast.textContent = message;
    toast.className = `toast${kind === 'ok' ? ' is-ok' : kind === 'err' ? ' is-err' : ''}`;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, kind === 'err' ? 5000 : 3200);
  }
};

const friendlyError = (code, field) => {
  const base = {
    INVALID_CONTENT: 'Не удалось сохранить: проверь заполненные поля и SEO-настройки.',
    FIELD_NOT_EDITABLE: 'Форма устарела. Обнови страницу и повтори сохранение.',
    REVISION_CONFLICT: 'Черновик изменился в другой вкладке. Сравни версии и выбери нужную.',
    CSRF_REJECTED: 'Сессия устарела. Обнови страницу и войди снова.',
    MEDIA_ASSET_NOT_APPROVED: 'Есть неподтверждённые медиафайлы. Подтверди их перед публикацией.',
    DIRECTORY_UNAVAILABLE: 'Справочник Битрикс24 недоступен или ещё не обновился.',
    EMPLOYEE_NOT_ACTIVE: 'Сотрудника больше нет в активном справочнике. Обнови список.'
  }[code] || code || 'Не удалось выполнить действие. Попробуй ещё раз.';
  return field ? `${base} (поле: ${field})` : base;
};

const allowedLevels = ['начинающий', 'средний', 'продвинутый'];
const imageURL = src => src.startsWith('/assets/cms/') ? `/api/admin/media/${src.split('/').at(-1)}` : `/preview${src}`;

function countDiff(base, current) {
  if (!base || !current) return 0;
  let total = 0;
  for (const kind of ['pageText', 'images', 'imageOptions', 'seo', 'products', 'tricks']) {
    const a = base[kind] || {}, b = current[kind] || {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) total += 1;
  }
  return total;
}

function updateDirtyUI() {
  if (!session) return;
  const rev = $('#revision');
  const bar = $('#dirty-bar');
  const changes = dirty ? Math.max(1, countDiff(savedContent, collect())) : 0;
  rev.textContent = dirty ? `Черновик · рев. ${session.draft.revision} · изменено: ${changes}` : `Черновик · рев. ${session.draft.revision}`;
  rev.classList.toggle('is-dirty', dirty);
  if (bar) {
    bar.hidden = !dirty || $('#editor').hidden;
    const text = $('#dirty-bar-text');
    if (text) text.textContent = `Несохранённых изменений: ${changes}`;
  }
}

const AUTOSAVE_KEY = 'zipstring_admin_autosave_v1';

function writeAutosave() {
  if (!session || !dirty) return;
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
      revision: session.draft.revision,
      savedAt: Date.now(),
      content: collect()
    }));
  } catch {}
}

function clearAutosave() {
  try { localStorage.removeItem(AUTOSAVE_KEY); } catch {}
  const banner = $('#recovery-banner');
  if (banner) banner.hidden = true;
}

function checkAutosaveRecovery() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw || !session) return;
    const saved = JSON.parse(raw);
    if (saved.revision !== session.draft.revision) return clearAutosave();
    const diff = countDiff(savedContent, saved.content);
    if (!diff) return clearAutosave();
    const banner = $('#recovery-banner');
    const text = $('#recovery-text');
    if (text) text.textContent = `Найдены несохранённые локальные правки (${diff} шт., ${new Date(saved.savedAt).toLocaleTimeString('ru-RU')}).`;
    if (banner) banner.hidden = false;
    $('#recovery-apply')?.addEventListener('click', async () => {
      session.draft.content = saved.content;
      renderText(); renderSeo(); renderProducts(); await renderImages(); await renderTricks();
      dirty = true; updateDirtyUI();
      banner.hidden = true;
      status('Локальные правки восстановлены — не забудь сохранить черновик.', 'ok');
    }, { once: true });
    $('#recovery-discard')?.addEventListener('click', () => {
      clearAutosave();
      status('Локальные правки удалены');
    }, { once: true });
  } catch {}
}

const markDirty = (event) => {
  dirty = true;
  if (event?.target?.closest?.('.field-card')) {
    event.target.closest('.field-card').classList.add('is-modified');
  }
  updateDirtyUI();
  writeAutosave();
};

async function api(url, options = {}) {
  const headers = { ...(options.body && !(options.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}),
    ...(session ? { 'X-CSRF-Token': session.csrf } : {}), ...options.headers };
  const response = await fetch(url, { ...options, headers });
  const payload = response.headers.get('content-type')?.includes('json') ? await response.json() : {};
  if (!response.ok) {
    const error = new Error(friendlyError(payload.error || `HTTP ${response.status}`, payload.field));
    error.code = payload.error;
    error.field = payload.field;
    throw error;
  }
  return payload;
}

function filterContent(query = '') {
  const needle = query.trim().toLocaleLowerCase('ru');
  const cards = [...document.querySelectorAll('.text-group,.media-card,.trick-card,.seo-group,.product-admin-card')];
  let visible = 0;
  for (const card of cards) {
    const match = !needle || card.textContent.toLocaleLowerCase('ru').includes(needle);
    card.hidden = !match;
    if (match) visible += 1;
  }
  const countEl = $('#search-count');
  if (countEl) countEl.textContent = needle ? `Найдено блоков: ${visible}` : '';
}

function refreshPreviewFrame() {
  const iframe = $('#content-preview');
  if (!iframe) return;
  const route = activeTextPage === 'all' || activeTextPage === 'index.html' ? '' : activeTextPage.replace('/index.html', '/');
  iframe.src = `/preview/${route}?t=${Date.now()}`;
}

function showContentTab(tab = contentTab) {
  contentTab = tab;
  $('[data-panel="content"]').hidden = false;
  $('#text-fields').hidden = tab !== 'text';
  for (const panel of ['seo', 'images', 'preview']) $(`[data-panel="${panel}"]`).hidden = panel !== tab;
  for (const button of document.querySelectorAll('[data-content-tab]')) button.setAttribute('aria-selected', String(button.dataset.contentTab === tab));
  if (tab === 'seo') renderSeo();
  if (tab === 'images') renderImages().catch(error => status(error.message, 'err'));
  if (tab === 'preview') refreshPreviewFrame();
}

function section(view) {
  const active = ['content', 'products', 'tricks', 'users', 'history'].includes(view) ? view : 'content';
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = active === 'content' ? !['content', 'seo', 'images', 'preview'].includes(panel.dataset.panel) : panel.dataset.panel !== active;
  $('#editor').hidden = active === 'history' || active === 'users';
  $('#save').hidden = active === 'history' || active === 'users';
  for (const link of document.querySelectorAll('[data-view]')) link.setAttribute('aria-current', link.dataset.view === active ? 'page' : 'false');
  $('#view-title').textContent = { content: 'Контент', products: 'Товары', tricks: 'Трюки', users: 'Доступы', history: 'История публикаций' }[active];
  $('#view-description').textContent = { content: 'Страница, тексты, SEO, изображения и preview в одном workspace.', products: 'Галерея, параметры и ссылки покупки.', tricks: 'Названия, сложность и загрузка роликов в библиотеку.', users: 'Управляй доступом редакторов через Bitrix.', history: 'Сверяй выпуски и восстанавливай прежнюю версию.' }[active];
  if (active === 'content') showContentTab();
  if (active === 'history') showHistory().catch(error => status(error.message, 'err'));
  if (active === 'users' && session.user.role === 'admin') loadDirectory();
  updateDirtyUI();
}

const pageName = page => page === 'index.html' ? 'Главная' : page.replace('/index.html', '').replace(/^./, letter => letter.toUpperCase());
const textName = key => ({ title: 'Заголовок', tagline: 'Короткое описание', lead: 'Основной текст', heroLead: 'Текст на главной', heroEyebrow: 'Надзаголовок hero', heroTitle: 'Заголовок hero', heroPrimaryCta: 'Основная кнопка', heroSecondaryCta: 'Вторая кнопка', heroModels: 'Модели', heroModelsLead: 'Описание моделей', heroProof: 'Факт/доказательство', status: 'Статус', price: 'Цена', warranty: 'Гарантия', label: 'Название параметра', value: 'Значение параметра', kit0: 'Комплект · позиция 1', kit1: 'Комплект · позиция 2', kit2: 'Комплект · позиция 3', kit3: 'Комплект · позиция 4', kit4: 'Комплект · позиция 5' })[key.split('.').at(-1)] || 'Текст';

function renderProducts() {
  const root = $('#product-fields'); if (!root) return; root.replaceChildren();
  for (const product of session.slots.products || []) {
    const card = document.createElement('section'); card.className = 'product-admin-card';
    const heading = document.createElement('h3'); heading.textContent = product.key === 'original' ? 'Original' : product.key === 'aracna' ? 'Aracna' : product.key; card.append(heading);
    const productImages = session.slots.images.filter(slot => slot.key.startsWith(`product.${product.key}.`));
    if (productImages.length) {
      const gallery = document.createElement('div'); gallery.className = 'product-gallery';
      const main = document.createElement('img'); main.className = 'product-gallery-main'; main.alt = `Превью товара ${heading.textContent}`; gallery.append(main);
      const thumbs = document.createElement('div'); thumbs.className = 'product-gallery-thumbs';
      for (const [index, slot] of productImages.entries()) {
        const src = session.draft.content.images[slot.key] || slot.src;
        if (index === 0) main.src = imageURL(src);
        const button = document.createElement('button'); button.type = 'button'; button.className = 'product-gallery-thumb'; button.setAttribute('aria-label', `Выбрать ${slot.key}`);
        const image = document.createElement('img'); image.src = imageURL(src); image.alt = ''; button.append(image);
        button.addEventListener('click', () => { main.src = imageURL(src); main.alt = slot.alt || heading.textContent; }); thumbs.append(button);
      }
      gallery.append(thumbs); card.append(gallery);
    }
    const productText = session.slots.text.filter(slot => slot.key.startsWith(`product.${product.key}.`));
    for (const slot of productText) {
      const field = document.createElement('label'); field.className = 'field-card'; field.textContent = textName(slot.key);
      const input = document.createElement('textarea'); input.rows = slot.key.endsWith('.lead') ? 3 : 2; input.maxLength = 2000; input.dataset.textKey = slot.key; input.value = session.draft.content.pageText[slot.key] ?? slot.default;
      field.append(input); card.append(field);
    }
    const links = session.draft.content.products?.[product.key]?.links || {};
    for (const [key, label] of [['wildberries', 'WB'], ['ozon', 'Ozon'], ['direct', 'Купить на сайте']]) {
      const field = document.createElement('label'); field.className = 'field-card'; field.textContent = label;
      const input = document.createElement('input'); input.type = 'url'; input.placeholder = 'https://'; input.value = links[key] || ''; input.dataset.productKey = product.key; input.dataset.productLink = key; input.setAttribute('aria-label', `${heading.textContent}: ${label}`);
      field.append(input); card.append(field);
    }
    root.append(card);
  }
}

function syncDraftFromForm() {
  if (!session) return;
  const next = collect();
  const changed = JSON.stringify(next) !== JSON.stringify(savedContent);
  session.draft.content = next;
  if (changed) markDirty();
}

function renderSeo() {
  const slots = session.slots.seo || [], root = $('#seo-fields'); root.replaceChildren();
  activeSeoPage = activeTextPage;
  for (const slot of slots.filter(item => activeSeoPage === 'all' || item.page === activeSeoPage)) {
    const group = document.createElement('section'); group.className = 'text-group seo-group';
    const heading = document.createElement('h3'); heading.textContent = pageName(slot.page); group.append(heading);
    const preview = document.createElement('div'); preview.className = 'seo-preview';
    const previewTitle = document.createElement('strong');
    const previewDescription = document.createElement('p');
    const previewImage = document.createElement('img'); previewImage.alt = 'OG-превью'; previewImage.hidden = true;
    preview.append(previewTitle, previewDescription, previewImage); group.append(preview);
    const updatePreview = () => {
      const title = group.querySelector('[data-seo-field="title"]').value;
      const description = group.querySelector('[data-seo-field="description"]').value;
      const ogImage = group.querySelector('[data-seo-field="ogImage"]').value;
      previewTitle.textContent = title || 'Заголовок страницы'; previewDescription.textContent = description || 'Описание страницы';
      previewImage.hidden = !ogImage; if (ogImage) previewImage.src = imageURL(ogImage);
    };
    for (const [field, label, rows, max, min] of [['title', 'Заголовок страницы', 2, 70, 10], ['description', 'Описание страницы', 3, 170, 50]]) {
      const labelNode = document.createElement('label'); labelNode.className = 'field-card'; labelNode.textContent = label;
      const input = document.createElement('textarea'); input.rows = rows; input.maxLength = max; input.minLength = min; input.required = true; input.name = `seo.${slot.key}.${field}`;
      input.dataset.seoKey = slot.key; input.dataset.seoField = field; input.value = session.draft.content.seo?.[slot.key]?.[field] ?? slot[field];
      const hint = document.createElement('span'); hint.className = 'field-hint'; hint.id = `seo-${slot.key}-${field}-hint`; input.setAttribute('aria-describedby', hint.id);
      const updateLength = () => { hint.textContent = `${input.value.length}/${max} символов · минимум ${min}`; input.removeAttribute('aria-invalid'); };
      input.addEventListener('input', () => { updateLength(); updatePreview(); }); input.addEventListener('invalid', () => input.setAttribute('aria-invalid', 'true'));
      updateLength(); labelNode.append(input, hint); group.append(labelNode);
    }
    const imageLabel = document.createElement('label'); imageLabel.textContent = 'OG-картинка (необязательно)';
    const image = document.createElement('input'); image.type = 'text'; image.readOnly = true; image.value = session.draft.content.seo?.[slot.key]?.ogImage || slot.ogImage || '';
    image.name = `seo.${slot.key}.ogImage`; image.dataset.seoKey = slot.key; image.dataset.seoField = 'ogImage'; imageLabel.append(image); group.append(imageLabel);
    updatePreview(); root.append(group);
  }
}

function renderPageFilter(rootId, pages, active, onChange, includeAll = true) {
  const root = $(`#${rootId}`); root.replaceChildren();
  const values = includeAll ? ['all', ...pages] : pages;
  const label = document.createElement('label'); label.className = 'page-filter-select';
  label.textContent = rootId.startsWith('seo-') ? 'Страница SEO' : 'Страница';
  const select = document.createElement('select'); select.setAttribute('aria-label', label.textContent);
  for (const value of values) {
    const option = document.createElement('option'); option.value = value; option.textContent = value === 'all' ? 'Все страницы' : pageName(value);
    option.selected = value === active; select.append(option);
  }
  select.addEventListener('change', () => onChange(select.value));
  label.append(select); root.append(label);
}

function renderText() {
  const root = $('#text-fields'); root.replaceChildren();
  const pages = [...new Set(session.slots.text.filter(slot => !slot.key.startsWith('product.')).map(slot => slot.page))];
  if (activeTextPage == null && pages.length) activeTextPage = pages[0];
  renderPageFilter('content-page-filter', pages, activeTextPage, value => {
    syncDraftFromForm();
    activeTextPage = value; activeSeoPage = value; activeImagePage = value;
    renderText(); renderSeo();
    if (contentTab === 'images') renderImages().catch(error => status(error.message, 'err'));
    if (contentTab === 'preview') refreshPreviewFrame();
  });
  const pageCounts = Object.fromEntries(pages.map(page => [page, session.slots.text.filter(slot => slot.page === page && !slot.key.startsWith('product.')).length]));
  let group;
  for (const slot of session.slots.text) {
    if (slot.key.startsWith('product.')) continue;
    if (activeTextPage !== 'all' && slot.page !== activeTextPage) continue;
    if (!group || group.dataset.page !== slot.page) {
      group = document.createElement('details'); group.className = 'text-group'; group.dataset.page = slot.page;
      group.open = activeTextPage !== 'all';
      const summary = document.createElement('summary');
      const heading = document.createElement('span'); heading.className = 'text-group-title'; heading.textContent = pageName(slot.page);
      const count = document.createElement('span'); count.className = 'text-group-count'; count.textContent = `${pageCounts[slot.page]} полей`;
      summary.append(heading, count); group.append(summary); root.append(group);
    }
    const label = document.createElement('label'); label.className = 'field-card';
    label.textContent = slot.key.includes('.auto') && slot.label ? `${slot.kind === 'heading' ? 'Заголовок' : 'Текст'} · ${slot.label}` : textName(slot.key);
    const input = document.createElement('textarea'); input.maxLength = 2000; input.rows = slot.key.endsWith('.title') || slot.key.endsWith('.tagline') ? 2 : 3;
    input.dataset.textKey = slot.key; input.value = session.draft.content.pageText[slot.key] ?? slot.default;
    label.append(input); group.append(label);
  }
}

async function renderImages() {
  const root = $('#image-fields'); root.replaceChildren();
  activeImagePage = activeTextPage;
  const library = await api('/api/admin/media-library');
  for (const slot of session.slots.images) {
    if (activeImagePage !== 'all' && slot.page !== activeImagePage) continue;
    const card = document.createElement('div'); card.className = 'media-card';
    card.dataset.imageSlot = slot.key;
    const defaultFit = slot.fit || (slot.key.includes('.life.') ? 'cover' : 'contain');
    const defaultAlt = slot.alt || `Изображение ${pageName(slot.page)}`;
    const hasStoredOption = !!session.draft.content.imageOptions?.[slot.key];
    const imageOption = session.draft.content.imageOptions?.[slot.key] || { fit: defaultFit, focalX: 50, focalY: 50, alt: defaultAlt };
    card.dataset.optionTouched = hasStoredOption ? 'true' : 'false';

    const title = document.createElement('h3'); title.textContent = `${pageName(slot.page)} · ${slot.alt || slot.key}`; card.append(title);
    const image = document.createElement('img'); image.alt = imageOption.alt;
    image.src = imageURL(session.draft.content.images[slot.key] || slot.src); card.append(image);

    const selector = document.createElement('select'); selector.dataset.imageKey = slot.key;
    const sources = [...new Set([slot.src, ...library.sources, ...library.uploads.filter(item => item.kind === 'image' && item.slot === slot.key).map(item => `/assets/cms/${item.filename}`)])];
    for (const src of sources) {
      const option = document.createElement('option'); option.value = src; option.textContent = src.split('/').at(-1).split('?')[0];
      selector.append(option);
    }
    selector.value = session.draft.content.images[slot.key] || slot.src;

    // Visual Media Picker thumbnails
    const thumbs = document.createElement('div'); thumbs.className = 'media-thumbs';
    const syncThumbs = () => {
      for (const b of thumbs.querySelectorAll('.media-thumb')) {
        b.setAttribute('aria-pressed', String(b.dataset.src === selector.value));
      }
    };
    for (const src of sources.slice(0, 12)) {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'media-thumb'; btn.dataset.src = src;
      btn.title = src.split('/').at(-1).split('?')[0];
      const thumbImg = document.createElement('img'); thumbImg.src = imageURL(src); thumbImg.alt = ''; thumbImg.loading = 'lazy';
      btn.append(thumbImg);
      btn.addEventListener('click', () => {
        selector.value = src;
        image.src = imageURL(src);
        syncThumbs();
        markDirty();
      });
      thumbs.append(btn);
    }
    syncThumbs();
    card.append(thumbs);

    selector.addEventListener('change', () => { image.src = imageURL(selector.value); syncThumbs(); });
    const picker = document.createElement('label'); picker.textContent = 'Из библиотеки'; picker.append(selector); card.append(picker);

    const markOptionTouched = () => { card.dataset.optionTouched = 'true'; };
    const fitLabel = document.createElement('label'); fitLabel.textContent = 'Вписывание';
    const fit = document.createElement('select'); fit.dataset.imageOptionKey = slot.key; fit.dataset.imageOptionField = 'fit';
    for (const value of ['contain', 'cover']) { const option = document.createElement('option'); option.value = value; option.textContent = value === 'contain' ? 'Целиком' : 'Заполнить'; fit.append(option); }
    fit.value = imageOption.fit; fitLabel.append(fit); card.append(fitLabel);

    const focal = document.createElement('div'); focal.className = 'focal-controls';
    for (const [field, label] of [['focalX', 'Фокус по горизонтали'], ['focalY', 'Фокус по вертикали']]) {
      const item = document.createElement('label'); item.textContent = `${label}: ${imageOption[field]}%`;
      const range = document.createElement('input'); range.type = 'range'; range.min = 0; range.max = 100; range.value = imageOption[field]; range.dataset.imageOptionKey = slot.key; range.dataset.imageOptionField = field;
      range.addEventListener('input', () => {
        markOptionTouched();
        item.firstChild.textContent = `${label}: ${range.value}%`;
        const x = focal.querySelector('[data-image-option-field="focalX"]').value;
        const y = focal.querySelector('[data-image-option-field="focalY"]').value;
        image.style.objectPosition = `${x}% ${y}%`;
      });
      item.append(range); focal.append(item);
    }
    card.append(focal);

    const altLabel = document.createElement('label'); altLabel.textContent = 'Alt-текст (для SEO и доступности)';
    const alt = document.createElement('textarea'); alt.rows = 2; alt.maxLength = 200; alt.value = imageOption.alt; alt.dataset.imageOptionKey = slot.key; alt.dataset.imageOptionField = 'alt'; altLabel.append(alt); card.append(altLabel);

    const applyImageOption = () => {
      image.style.objectFit = fit.value;
      image.style.objectPosition = `${focal.querySelector('[data-image-option-field="focalX"]').value}% ${focal.querySelector('[data-image-option-field="focalY"]').value}%`;
      image.alt = alt.value;
    };
    fit.addEventListener('change', () => { markOptionTouched(); applyImageOption(); });
    alt.addEventListener('input', () => { markOptionTouched(); applyImageOption(); });
    applyImageOption();

    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp';
    const fileLabel = document.createElement('label'); fileLabel.textContent = 'Загрузить фото (PNG/JPG/WebP)'; fileLabel.append(file); card.append(fileLabel);
    const upload = document.createElement('button'); upload.type = 'button'; upload.className = 'button secondary'; upload.textContent = 'Добавить в черновик';
    const doUploadFile = async (selectedFile) => {
      if (!selectedFile) return status('Выбери файл для загрузки', 'err');
      upload.disabled = true;
      try {
        const item = await api(`/api/admin/media/image/${encodeURIComponent(slot.key)}`, { method: 'POST', body: selectedFile, headers: { 'Content-Type': selectedFile.type } });
        const option = document.createElement('option'); option.value = item.src; option.textContent = item.src.split('/').at(-1);
        selector.append(option); selector.value = item.src; image.src = `/api/admin/media/${item.filename}`;
        syncThumbs();
        markDirty(); status('Фото в черновике; подтверди права перед публикацией.', 'ok');
        approval(card, item.filename);
      } catch (error) { status(error.message, 'err'); }
      finally { upload.disabled = false; }
    };
    upload.addEventListener('click', () => doUploadFile(file.files[0]));
    card.append(upload);

    const dropzone = document.createElement('div'); dropzone.className = 'dropzone';
    dropzone.textContent = 'Или перетащи PNG / JPG / WebP сюда';
    dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone.addEventListener('drop', e => {
      e.preventDefault(); dropzone.classList.remove('is-dragover');
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped) doUploadFile(dropped);
    });
    card.append(dropzone);
    for (const item of library.uploads.filter(x => x.kind === 'image' && x.slot === slot.key && x.status === 'pending')) approval(card, item.filename);
    root.append(card);
  }
}

function approval(parent, filename) {
  const row = document.createElement('div'); row.className = 'media-actions';
  const rights = document.createElement('label'); rights.className = 'check'; rights.textContent = 'Права подтверждены';
  const rightsBox = document.createElement('input'); rightsBox.type = 'checkbox'; rights.prepend(rightsBox);
  const place = document.createElement('label'); place.className = 'check'; place.textContent = 'Место проверено';
  const placeBox = document.createElement('input'); placeBox.type = 'checkbox'; place.prepend(placeBox);
  const noteLabel = document.createElement('label'); noteLabel.textContent = 'Заметка о проверке';
  const note = document.createElement('input'); note.maxLength = 500; noteLabel.append(note);
  const button = document.createElement('button'); button.type = 'button'; button.className = 'button secondary'; button.textContent = 'Подтвердить медиа';
  button.addEventListener('click', async () => {
    try { await api(`/api/admin/media/${filename}/approve`, { method: 'POST', body: JSON.stringify({ rightsConfirmed: rightsBox.checked, placementConfirmed: placeBox.checked, note: note.value }) }); row.remove(); status('Медиа подтверждено', 'ok'); }
    catch (error) { status(error.message, 'err'); }
  });
  row.append(rights, place, noteLabel, button); parent.append(row);
}

async function renderTricks() {
  const root = $('#trick-fields'); root.replaceChildren();
  const library = await api('/api/admin/media-library');
  const listed = new Map(session.slots.tricks.map(item => [item.slug, item]));
  for (const upload of library.uploads.filter(item => item.kind === 'video')) if (!listed.has(upload.slug)) listed.set(upload.slug, { slug: upload.slug, title: upload.slug, level: 'начинающий', featured: false });
  for (const item of listed.values()) {
    const card = document.createElement('div'); card.className = 'trick-card'; card.dataset.trickSlug = item.slug;
    const heading = document.createElement('h3'); heading.textContent = session.draft.content.tricks[item.slug]?.title || item.title; card.append(heading);
    const previewWrap = document.createElement('div'); previewWrap.className = 'trick-preview';
    const video = document.createElement('video');
    video.controls = true; video.muted = true; video.playsInline = true; video.preload = 'none';
    const pendingUpload = library.uploads.find(x => x.kind === 'video' && x.slug === item.slug);
    video.src = pendingUpload ? `/api/admin/media/${pendingUpload.filename}` : `/preview/assets/video/tricks/${encodeURIComponent(item.slug)}.mp4`;
    video.poster = pendingUpload?.posterFilename ? `/api/admin/media/${pendingUpload.posterFilename}` : `/preview/assets/img/poster/tricks/${encodeURIComponent(item.slug)}.jpg`;
    previewWrap.append(video); card.append(previewWrap);
    const label = document.createElement('label'); label.textContent = 'Название';
    const title = document.createElement('input'); title.value = heading.textContent; title.maxLength = 120; title.dataset.trickTitle = item.slug;
    title.addEventListener('input', () => { heading.textContent = title.value || item.title; });
    label.append(title); card.append(label);
    const levelLabel = document.createElement('label'); levelLabel.textContent = 'Сложность';
    const select = document.createElement('select'); select.dataset.trickLevel = item.slug;
    for (const level of allowedLevels) { const option = document.createElement('option'); option.value = level; option.textContent = level; select.append(option); }
    select.value = session.draft.content.tricks[item.slug]?.level || item.level; levelLabel.append(select); card.append(levelLabel);
    const featured = document.createElement('label'); featured.className = 'check'; featured.textContent = 'На главной';
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.dataset.trickFeatured = item.slug;
    checkbox.checked = session.draft.content.tricks[item.slug]?.featured ?? item.featured; featured.prepend(checkbox); card.append(featured);
    for (const upload of library.uploads.filter(x => x.kind === 'video' && x.slug === item.slug && x.status === 'pending')) approval(card, upload.filename);
    root.append(card);
  }
}

function collect() {
  const pageText = { ...session.draft.content.pageText }, images = { ...session.draft.content.images }, imageOptions = { ...session.draft.content.imageOptions }, tricks = { ...session.draft.content.tricks }, seo = { ...session.draft.content.seo }, products = { ...session.draft.content.products };
  for (const field of document.querySelectorAll('[data-text-key]')) pageText[field.dataset.textKey] = field.value;
  for (const field of document.querySelectorAll('[data-image-key]')) images[field.dataset.imageKey] = field.value;
  for (const card of document.querySelectorAll('.media-card[data-image-slot]')) {
    if (card.dataset.optionTouched !== 'true') continue;
    const key = card.dataset.imageSlot;
    for (const field of card.querySelectorAll('[data-image-option-key]')) {
      imageOptions[key] = { ...(imageOptions[key] || {}), [field.dataset.imageOptionField]: field.type === 'range' ? Number(field.value) : field.value };
    }
  }
  for (const field of document.querySelectorAll('[data-seo-key]')) {
    seo[field.dataset.seoKey] = { ...(seo[field.dataset.seoKey] || {}), [field.dataset.seoField]: field.value };
  }
  for (const field of document.querySelectorAll('[data-product-key]')) {
    products[field.dataset.productKey] = { ...(products[field.dataset.productKey] || {}), links: { ...(products[field.dataset.productKey]?.links || {}), [field.dataset.productLink]: field.value } };
  }
  for (const card of document.querySelectorAll('[data-trick-slug]')) {
    const slug = card.dataset.trickSlug;
    tricks[slug] = { title: card.querySelector('[data-trick-title]').value, level: card.querySelector('[data-trick-level]').value, featured: card.querySelector('[data-trick-featured]').checked };
  }
  return { pageText, images, imageOptions, tricks, seo, products };
}

function focusInvalidElement(el) {
  if (!el) return;
  const panel = el.closest('[data-panel]')?.dataset.panel;
  if (panel === 'seo' || panel === 'images' || panel === 'content') {
    section('content');
    showContentTab(panel === 'content' ? 'text' : panel);
  } else if (panel) {
    section(panel);
  }
  const details = el.closest('details');
  if (details) details.open = true;
  el.setAttribute('aria-invalid', 'true');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.focus();
}

function focusServerFieldError(fieldPath) {
  if (!fieldPath) return;
  const [kind, key] = fieldPath.split('.', 2);
  const fullKey = fieldPath.slice(kind.length + 1);
  if (kind === 'seo') {
    section('content'); showContentTab('seo');
    focusInvalidElement(document.querySelector(`[data-seo-key="${key}"]`));
  } else if (kind === 'pageText') {
    section('content'); showContentTab('text');
    focusInvalidElement(document.querySelector(`[data-text-key="${fullKey}"]`));
  } else if (kind === 'images' || kind === 'imageOptions') {
    section('content'); showContentTab('images');
    focusInvalidElement(document.querySelector(`[data-image-slot="${fullKey}"] textarea, [data-image-key="${fullKey}"]`));
  } else if (kind === 'products') {
    section('products');
    focusInvalidElement(document.querySelector(`[data-product-key="${key}"]`));
  } else if (kind === 'tricks') {
    section('tricks');
    focusInvalidElement(document.querySelector(`[data-trick-slug="${key}"] input`));
  }
}

function conflictName({ kind, key }) {
  if (kind === 'tricks') return `Трюк ${key.slice(0, key.lastIndexOf('.'))} · ${{ title: 'Название', level: 'Сложность', featured: 'На главной' }[key.split('.').at(-1)]}`;
  const slot = session.slots[kind === 'pageText' ? 'text' : kind === 'seo' ? 'seo' : 'images'].find(item => item.key === key.split('.')[0]);
  const label = kind === 'pageText' ? textName(key) : kind === 'seo' ? ({ title: 'SEO-заголовок', description: 'SEO-описание', ogImage: 'OG-картинка' }[key.split('.').at(-1)] || 'SEO') : 'Фото';
  return `${slot ? pageName(slot.page) : key} · ${label}`;
}

function displayConflict(base, local, latest, conflicts) {
  pendingConflict = { base, local, latest };
  const root = $('#conflict-fields'); root.replaceChildren();
  for (const [index, field] of conflicts.entries()) {
    const group = document.createElement('fieldset'); group.className = 'conflict-field';
    const legend = document.createElement('legend'); legend.textContent = conflictName(field); group.append(legend);
    for (const [choice, title, value] of [['mine', 'Моя редакция', field.mine], ['theirs', 'Новая редакция черновика', field.theirs]]) {
      const label = document.createElement('label'), input = document.createElement('input');
      input.type = 'radio'; input.name = `conflict-${index}`; input.value = choice; input.dataset.choiceKey = `${field.kind}:${field.key}`;
      const text = document.createElement('span'), detail = document.createElement('small');
      text.textContent = title; detail.textContent = value == null ? 'Не задано' : typeof value === 'boolean' ? (value ? 'Да' : 'Нет') : String(value);
      text.append(detail); label.append(input, text); group.append(label);
    }
    root.append(group);
  }
  $('#conflict-status').textContent = 'Выбери вариант для каждого спорного поля.';
  const dialog = $('#draft-conflict');
  if (!dialog.open) dialog.showModal();
  $('#conflict-title').focus();
}

function normalizeContent(content, slots) {
  const allowed = {
    pageText: new Set((slots.text || []).map(item => item.key)),
    images: new Set((slots.images || []).map(item => item.key)),
    imageOptions: new Set((slots.images || []).map(item => item.key)),
    tricks: new Set((slots.tricks || []).map(item => item.slug)),
    seo: new Set((slots.seo || []).map(item => item.key)),
    products: new Set((slots.products || []).map(item => item.key))
  };
  return Object.fromEntries(Object.entries(content).map(([kind, values]) => [kind,
    Object.fromEntries(Object.entries(values || {}).filter(([key]) => allowed[kind]?.has(key)))
  ]));
}

async function recoverStaleSave(base, local) {
  const fresh = await api('/api/admin/session');
  session.slots = fresh.slots;
  const latest = fresh.draft;
  const normalized = normalizeContent(local, fresh.slots);
  const { merged, conflicts } = reconcileDraft(base, normalized, latest.content);
  if (conflicts.length) displayConflict(base, normalized, latest, conflicts);
  else await saveResolved(base, normalized, latest, merged, true);
}

async function saveResolved(base, local, latest, content, recovering = false) {
  try {
    const result = await api('/api/admin/draft', { method: 'PUT', body: JSON.stringify({ revision: latest.revision, content }) });
    session.draft = { revision: result.revision, content };
    renderText(); renderSeo(); renderProducts(); await renderImages(); await renderTricks();
    savedContent = collect(); dirty = false;
    updateDirtyUI();
    $('#draft-conflict').close(); status('Правки сохранены с учётом другой редакции.', 'ok');
    if (contentTab === 'preview') refreshPreviewFrame();
  } catch (error) {
    if (error.code === 'REVISION_CONFLICT') return showConflict(base, local);
    if (error.code === 'FIELD_NOT_EDITABLE' && !recovering) return recoverStaleSave(base, local);
    $('#conflict-status').textContent = error.message;
  }
}

async function showConflict(base, local) {
  try {
    const latest = (await api('/api/admin/session')).draft;
    const { merged, conflicts } = reconcileDraft(base, local, latest.content);
    if (conflicts.length) displayConflict(base, local, latest, conflicts);
    else await saveResolved(base, local, latest, merged);
  } catch (error) { status(error.message, 'err'); }
}

async function save(event) {
  if (event) event.preventDefault();
  const invalid = $('#editor').querySelector(':invalid');
  if (invalid) {
    focusInvalidElement(invalid);
    status('Проверь выделенное поле — есть ошибка заполнения.', 'err');
    return false;
  }
  const content = collect(), base = savedContent;
  try {
    const result = await api('/api/admin/draft', { method: 'PUT', body: JSON.stringify({ revision: session.draft.revision, content }) });
    session.draft.revision = result.revision; session.draft.content = content; savedContent = content;
    dirty = JSON.stringify(collect()) !== JSON.stringify(content);
    if (!dirty) clearAutosave();
    for (const el of document.querySelectorAll('.field-card.is-modified')) el.classList.remove('is-modified');
    updateDirtyUI();
    status('Черновик сохранён', 'ok');
    if (contentTab === 'preview') refreshPreviewFrame();
    return true;
  } catch (error) {
    if (error.code === 'REVISION_CONFLICT') { await showConflict(base, content); return false; }
    if (error.code === 'FIELD_NOT_EDITABLE') {
      status('Обновляю поля и повторяю сохранение…');
      await recoverStaleSave(base, content).catch(recoveryError => status(recoveryError.message, 'err'));
      return false;
    }
    if (error.field) focusServerFieldError(error.field);
    status(error.message, 'err');
    return false;
  }
}

async function openPublishDialog() {
  if (dirty) {
    const ok = await save();
    if (!ok) return;
  }
  const dialog = $('#publish-dialog');
  const details = $('#publish-dialog-details');
  const summary = $('#publish-dialog-summary');
  details.replaceChildren();
  summary.textContent = `Будет собран новый релиз на основе черновика ревизии ${session.draft.revision}.`;
  const c = session.draft.content || {};
  const counts = [
    ['Отредактировано текстов', Object.keys(c.pageText || {}).length],
    ['Переопределено SEO-страниц', Object.keys(c.seo || {}).length],
    ['Переопределено изображений', Object.keys(c.images || {}).length],
    ['Настроено трюков', Object.keys(c.tricks || {}).length],
    ['Настроено карточек товаров', Object.keys(c.products || {}).length]
  ];
  for (const [label, count] of counts) {
    const row = document.createElement('div'); row.className = 'publish-diff-item';
    row.innerHTML = `<span>${label}</span><strong>${count}</strong>`;
    details.append(row);
  }
  try {
    const lib = await api('/api/admin/media-library');
    const pending = (lib.uploads || []).filter(item => item.status === 'pending').length;
    if (pending > 0) {
      const warn = document.createElement('div'); warn.className = 'publish-diff-warn';
      warn.textContent = `Внимание: в библиотеке есть неподтверждённые медиа (${pending} шт.). Если они используются в черновике, сначала подтверди права.`;
      details.append(warn);
    }
  } catch {}
  if (!dialog.open) dialog.showModal();
  $('#publish-dialog-title').focus();
}

function uploadVideoWithProgress(slug, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/admin/media/video/${encodeURIComponent(slug)}`);
    xhr.setRequestHeader('Content-Type', 'video/mp4');
    if (session?.csrf) xhr.setRequestHeader('X-CSRF-Token', session.csrf);
    xhr.upload.addEventListener('progress', e => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    });
    xhr.addEventListener('load', () => {
      let payload = {};
      try { payload = JSON.parse(xhr.responseText || '{}'); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(payload);
      else reject(new Error(friendlyError(payload.error || `HTTP ${xhr.status}`)));
    });
    xhr.addEventListener('error', () => reject(new Error('Ошибка сети при загрузке видео')));
    xhr.send(file);
  });
}

async function showHistory() {
  const items = (await api('/api/admin/history')).items, root = $('#history'); root.replaceChildren();
  if (!items.length) {
    root.textContent = 'Публикаций пока не было.';
    return;
  }
  for (const [idx, item] of items.entries()) {
    const row = document.createElement('div'); row.className = 'history-card';
    const info = document.createElement('div');
    const when = new Date(item.publishedAt).toLocaleString('ru-RU');
    info.innerHTML = `<strong>${item.revisionId}</strong> · ${when}${idx === 0 ? '<span class="badge-live">Текущий на сайте</span>' : ''}`;
    row.append(info);
    if (item.available && idx > 0) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'button secondary btn-xs'; button.textContent = 'Восстановить';
      button.addEventListener('click', async () => {
        if (!confirm(`Восстановить ${item.revisionId} как новый выпуск?`)) return;
        try { await api('/api/admin/rollback', { method: 'POST', body: JSON.stringify({ revisionId: item.revisionId, confirm: true }) }); status('Восстановлен новый выпуск', 'ok'); await showHistory(); }
        catch (error) { status(error.message, 'err'); }
      }); row.append(button);
    }
    root.append(row);
  }
}

let directory;
let loadingDirectory = false;
let grantingAccess = false;
const updateGrantButton = () => { $('#user-form button[type=submit]').disabled = grantingAccess || !directory || !$('#employee-select').value; };
const employeeDetails = employee => [employee.company, employee.department, employee.position].filter(Boolean).join(' · ');

function filterEmployees() {
  const search = $('#employee-search'), select = $('#employee-select'), previous = select.value;
  const normalize = text => text.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const terms = normalize(search.value.trim()).split(/\s+/);
  const matches = directory.employees.filter(employee => {
    const text = normalize(`${employee.name} ${employeeDetails(employee)}`);
    return terms.every(term => text.includes(term));
  });
  select.replaceChildren(new Option(matches.length ? 'Выбери сотрудника' : 'Нет совпадений', ''));
  for (const employee of matches) select.add(new Option([employee.name, employeeDetails(employee)].filter(Boolean).join(' · '), employee.bitrixUserId));
  if (matches.some(employee => employee.bitrixUserId === previous)) select.value = previous;
  select.disabled = !matches.length;
  updateGrantButton();
  $('#directory-status').textContent = `Найдено: ${matches.length} из ${directory.employees.length}. Обновлено: ${new Date(directory.syncedAt).toLocaleString('ru')}.`;
}

async function loadDirectory() {
  if (loadingDirectory) return;
  loadingDirectory = true;
  if (!$('#users').childElementCount) showUsers().catch(error => status(error.message, 'err'));
  const retry = $('#directory-retry'), search = $('#employee-search');
  directory = null;
  search.disabled = true;
  $('#employee-select').disabled = true;
  updateGrantButton();
  $('#directory-status').textContent = 'Загружаем справочник…';
  try {
    directory = await api('/api/admin/users/directory');
    search.disabled = false;
    filterEmployees();
    if (document.activeElement === retry) search.focus();
    retry.hidden = true;
  } catch (error) {
    $('#directory-status').textContent = error.message;
    retry.hidden = false;
  } finally { loadingDirectory = false; }
  await showUsers().catch(error => status(error.message, 'err'));
}

async function showUsers() {
  const users = (await api('/api/admin/users')).users, root = $('#users'); root.replaceChildren();
  for (const user of users) {
    const employee = directory?.employees.find(item => item.bitrixUserId === user.bitrixUserId);
    const row = document.createElement('div'); row.className = 'user-card';
    row.textContent = [employee?.name || user.name, user.role === 'admin' ? 'Администратор' : 'Редактор',
      user.active ? 'доступ открыт' : 'доступ отключён', employee ? employeeDetails(employee) : directory ? 'нет в активном справочнике Битрикс24' : ''].filter(Boolean).join(' · ');
    if (user.active) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'button secondary btn-xs'; button.textContent = 'Отключить';
      button.addEventListener('click', async () => {
        if (!confirm(`Отключить доступ ${user.name}?`)) return;
        try { await api(`/api/admin/users/${user.bitrixUserId}`, { method: 'DELETE' }); await showUsers(); status('Доступ отключён', 'ok'); }
        catch (error) { status(error.message, 'err'); }
      }); row.append(button);
    }
    root.append(row);
  }
}

async function init() {
  try {
    session = await api('/api/admin/session');
    $('#user-label').textContent = `${session.user.name} · ${session.user.role === 'admin' ? 'администратор' : 'редактор'}`;
    if (!session.localDevAuth) {
      $('#logout').hidden = false;
      $('#logout').addEventListener('click', async () => {
        try { await api('/api/auth/logout', { method: 'POST' }); location.assign('/admin/login'); }
        catch (error) { status(error.message, 'err'); }
      });
    }
    $('#publish').hidden = false;
    for (const el of document.querySelectorAll('[data-admin]')) el.hidden = session.user.role !== 'admin';
    renderText(); renderSeo(); renderProducts(); await renderImages(); await renderTricks();
    savedContent = collect();
    updateDirtyUI();
    checkAutosaveRecovery();
    for (const button of document.querySelectorAll('[data-content-tab]')) button.addEventListener('click', () => showContentTab(button.dataset.contentTab));
    for (const btn of document.querySelectorAll('[data-preview-size]')) {
      btn.addEventListener('click', () => {
        for (const b of document.querySelectorAll('[data-preview-size]')) b.setAttribute('aria-pressed', String(b === btn));
        const frame = $('#content-preview');
        if (frame) frame.style.width = btn.dataset.previewSize;
      });
    }
    $('#preview-refresh')?.addEventListener('click', refreshPreviewFrame);
    section(location.hash.slice(1));
    $('#status').textContent = 'Черновик загружен';

    $('#conflict-cancel').addEventListener('click', () => $('#draft-conflict').close());
    $('#conflict-apply').addEventListener('click', async () => {
      const { base, local, latest } = pendingConflict;
      const choices = Object.fromEntries([...$('#conflict-fields').querySelectorAll('input:checked')].map(input => [input.dataset.choiceKey, input.value]));
      const { merged, conflicts } = reconcileDraft(base, local, latest.content, choices);
      if (conflicts.length) {
        $('#conflict-status').textContent = 'Выбери вариант для каждого спорного поля.';
        $('#conflict-fields').querySelector('input:not(:checked)')?.focus(); return;
      }
      const button = $('#conflict-apply'); button.disabled = true;
      try { await saveResolved(base, local, latest, merged); } finally { button.disabled = false; }
    });

    $('#publish-cancel')?.addEventListener('click', () => $('#publish-dialog').close());
    $('#publish-confirm')?.addEventListener('click', async () => {
      const btn = $('#publish-confirm'); btn.disabled = true;
      try {
        const result = await api('/api/admin/publish', { method: 'POST', body: JSON.stringify({ revision: session.draft.revision, confirm: true }) });
        $('#publish-dialog').close();
        status(`Опубликовано на сайт: ${result.revisionId}`, 'ok');
      } catch (error) { status(error.message, 'err'); }
      finally { btn.disabled = false; }
    });

    $('#dirty-reset')?.addEventListener('click', async () => {
      session.draft.content = structuredClone(savedContent);
      renderText(); renderSeo(); renderProducts(); await renderImages(); await renderTricks();
      dirty = false;
      clearAutosave();
      updateDirtyUI();
      status('Несохранённые правки сброшены');
    });

    $('#editor').addEventListener('submit', save);
    $('#content-search').addEventListener('input', event => filterContent(event.target.value));
    $('#editor').addEventListener('input', markDirty);
    $('#editor').addEventListener('change', markDirty);
    window.addEventListener('hashchange', () => section(location.hash.slice(1)));
    window.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!$('#editor').hidden) save();
      }
    });
    window.addEventListener('beforeunload', event => {
      if (dirty) { event.preventDefault(); event.returnValue = ''; }
    });

    // Save-and-open instead of dead-end blocking
    for (const link of document.querySelectorAll('a[href="/preview/"],a[href="/admin/site-editor"]')) {
      link.addEventListener('click', async event => {
        if (!dirty) return;
        event.preventDefault();
        const ok = await save();
        if (ok) window.open(link.getAttribute('href'), '_blank', 'noopener');
      });
    }

    $('#publish').addEventListener('click', openPublishDialog);

    $('#upload-trick').addEventListener('click', async () => {
      const title = $('#new-trick-title').value.trim(), file = $('#new-trick-file').files[0];
      const slug = title.toLocaleLowerCase('ru').replace(/[^a-zа-яё0-9]+/gu, '-').replace(/^-|-$/g, '');
      if (!slug || !file) return status('Укажи название и MP4-файл', 'err');
      const btn = $('#upload-trick'), prog = $('#upload-progress'), bar = $('#upload-progress-bar'), lbl = $('#upload-progress-label');
      btn.disabled = true; prog.hidden = false; bar.style.width = '0%'; lbl.textContent = '0%';
      try {
        const item = await uploadVideoWithProgress(slug, file, pct => {
          bar.style.width = `${pct}%`; lbl.textContent = `${pct}%`;
        });
        session.slots.tricks.push({ slug: item.slug, title, level: $('#new-trick-level').value, featured: false });
        session.draft.content.tricks[item.slug] = { title, level: $('#new-trick-level').value, featured: false };
        $('#new-trick-title').value = ''; $('#new-trick-file').value = '';
        await renderTricks(); markDirty(); status('Видео загружено; сохрани черновик и подтверди права перед публикацией.', 'ok');
      } catch (error) { status(error.message, 'err'); }
      finally { btn.disabled = false; setTimeout(() => { prog.hidden = true; }, 800); }
    });

    $('#employee-search').addEventListener('input', filterEmployees);
    $('#directory-retry').addEventListener('click', loadDirectory);
    $('#employee-select').addEventListener('change', updateGrantButton);
    $('#user-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = new FormData(event.target), name = $('#employee-select').selectedOptions[0]?.textContent;
      if (grantingAccess || !directory || !form.get('bitrixUserId')) return;
      if (!confirm(`Выдать доступ: ${name}? Роль: ${form.get('role') === 'admin' ? 'администратор' : 'редактор'}.`)) return;
      grantingAccess = true;
      updateGrantButton();
      try {
        await api('/api/admin/users', { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) });
        event.target.reset();
        await showUsers();
        status('Доступ выдан', 'ok');
      } catch (error) {
        status(error.message, 'err');
        if (['DIRECTORY_UNAVAILABLE', 'EMPLOYEE_NOT_ACTIVE'].includes(error.code)) await loadDirectory();
      } finally { grantingAccess = false; updateGrantButton(); }
    });
  } catch (error) { status(error.message, 'err'); }
}
init();
