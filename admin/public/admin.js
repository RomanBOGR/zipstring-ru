'use strict';
let session;
let savedContent;
let pendingConflict;
let dirty = false;
let activeTextPage = 'index.html';
let activeSeoPage = 'index.html';
let activeImagePage = 'index.html';
let contentTab = 'text';
const $ = selector => document.querySelector(selector);
const status = message => { $('#status').textContent = message; };
const friendlyError = code => ({
  INVALID_CONTENT: 'Не удалось сохранить: проверь заполненные поля и SEO-настройки.',
  FIELD_NOT_EDITABLE: 'Форма устарела. Обнови страницу и повтори сохранение.',
  REVISION_CONFLICT: 'Черновик изменился в другой вкладке. Сравни версии и выбери нужную.',
  CSRF_REJECTED: 'Сессия устарела. Обнови страницу и войди снова.',
  DIRECTORY_UNAVAILABLE: 'Справочник Битрикс24 недоступен или ещё не обновился.',
  EMPLOYEE_NOT_ACTIVE: 'Сотрудника больше нет в активном справочнике. Обнови список.'
}[code] || code || 'Не удалось выполнить действие. Попробуй ещё раз.');
const markDirty = () => { dirty = true; $('#revision').textContent = `Черновик · ревизия ${session.draft.revision} · не сохранено`; };
const allowedLevels = ['начинающий', 'средний', 'продвинутый'];
const imageURL = src => src.startsWith('/assets/cms/') ? `/api/admin/media/${src.split('/').at(-1)}` : `/preview${src}`;

async function api(url, options = {}) {
  const headers = { ...(options.body && !(options.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}),
    ...(session ? { 'X-CSRF-Token': session.csrf } : {}), ...options.headers };
  const response = await fetch(url, { ...options, headers });
  const payload = response.headers.get('content-type')?.includes('json') ? await response.json() : {};
  if (!response.ok) {
    const error = new Error(friendlyError(payload.error || `HTTP ${response.status}`));
    error.code = payload.error;
    throw error;
  }
  return payload;
}

function filterContent(query = '') {
  const needle = query.trim().toLocaleLowerCase('ru');
  for (const card of document.querySelectorAll('.text-group,.media-card,.trick-card,.seo-group,.product-admin-card')) {
    card.hidden = !!needle && !card.textContent.toLocaleLowerCase('ru').includes(needle);
  }
}

function showContentTab(tab = contentTab) {
  contentTab = tab;
  $('[data-panel="content"]').hidden = false;
  $('#text-fields').hidden = tab !== 'text';
  for (const panel of ['seo', 'images', 'preview']) $(`[data-panel="${panel}"]`).hidden = panel !== tab;
  for (const button of document.querySelectorAll('[data-content-tab]')) button.setAttribute('aria-selected', String(button.dataset.contentTab === tab));
  if (tab === 'seo') renderSeo();
  if (tab === 'images') renderImages().catch(error => status(error.message));
  if (tab === 'preview') $('#content-preview').src = `/preview/${activeTextPage === 'all' || activeTextPage === 'index.html' ? '' : activeTextPage.replace('/index.html', '/')}`;
}

function section(view) {
  const active = ['content', 'products', 'tricks', 'users', 'history'].includes(view) ? view : 'content';
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = active === 'content' ? !['content', 'seo', 'images', 'preview'].includes(panel.dataset.panel) : panel.dataset.panel !== active;
  $('#editor').hidden = active === 'history' || active === 'users';
  $('#save').hidden = active === 'history' || active === 'users';
  for (const link of document.querySelectorAll('[data-view]')) link.setAttribute('aria-current', link.dataset.view === active ? 'page' : 'false');
  $('#view-title').textContent = { content: 'Контент', products: 'Товары', tricks: 'Трюки', users: 'Доступы', history: 'История публикаций' }[active];
  $('#view-description').textContent = { content: 'Страница, тексты, SEO, изображения и preview в одном workspace.', products: 'Галерея, параметры и ссылки покупки.', tricks: 'Названия и сложность роликов в библиотеке.', users: 'Управляй доступом редакторов через Bitrix.', history: 'Сверяй выпуски и восстанавливай прежнюю версию.' }[active];
  if (active === 'content') showContentTab();
  if (active === 'history') showHistory().catch(error => status(error.message));
  if (active === 'users' && session.user.role === 'admin') loadDirectory();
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
        button.addEventListener('click', () => { main.src = imageURL(src); main.alt = `Превью ${slot.key}`; }); thumbs.append(button);
      }
      gallery.append(thumbs); card.append(gallery);
    }
    const productText = session.slots.text.filter(slot => slot.key.startsWith(`product.${product.key}.`));
    for (const slot of productText) {
      const field = document.createElement('label'); field.textContent = textName(slot.key);
      const input = document.createElement('textarea'); input.rows = slot.key.endsWith('.lead') ? 3 : 2; input.maxLength = 2000; input.dataset.textKey = slot.key; input.value = session.draft.content.pageText[slot.key] ?? slot.default;
      field.append(input); card.append(field);
    }
    const links = session.draft.content.products?.[product.key]?.links || {};
    for (const [key, label] of [['wildberries', 'WB'], ['ozon', 'Ozon'], ['direct', 'Купить на сайте']]) {
      const field = document.createElement('label'); field.textContent = label;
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
      const labelNode = document.createElement('label'); labelNode.textContent = label;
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
  renderPageFilter('content-page-filter', pages, activeTextPage, value => { syncDraftFromForm(); activeTextPage = value; activeSeoPage = value; activeImagePage = value; renderText(); renderSeo(); if (contentTab === 'images') renderImages().catch(error => status(error.message)); });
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
    const title = document.createElement('h3'); title.textContent = `${pageName(slot.page)} · Фото товара`; card.append(title);
    const image = document.createElement('img'); image.alt = `Превью: ${slot.key}`;
    image.src = imageURL(session.draft.content.images[slot.key] || slot.src); card.append(image);
    const selector = document.createElement('select'); selector.dataset.imageKey = slot.key;
    for (const src of [...new Set([slot.src, ...library.sources, ...library.uploads.filter(item => item.kind === 'image' && item.slot === slot.key).map(item => `/assets/cms/${item.filename}`)])]) {
      const option = document.createElement('option'); option.value = src; option.textContent = src.split('/').at(-1).split('?')[0];
      selector.append(option);
    }
    selector.value = session.draft.content.images[slot.key] || slot.src;
    selector.addEventListener('change', () => { image.src = imageURL(selector.value); });
    const picker = document.createElement('label'); picker.textContent = 'Из библиотеки'; picker.append(selector); card.append(picker);
    const imageOption = session.draft.content.imageOptions?.[slot.key] || { fit: 'contain', focalX: 50, focalY: 50, alt: image.alt };
    const fitLabel = document.createElement('label'); fitLabel.textContent = 'Вписывание';
    const fit = document.createElement('select'); fit.dataset.imageOptionKey = slot.key; fit.dataset.imageOptionField = 'fit';
    for (const value of ['contain', 'cover']) { const option = document.createElement('option'); option.value = value; option.textContent = value === 'contain' ? 'Целиком' : 'Заполнить'; fit.append(option); }
    fit.value = imageOption.fit; fitLabel.append(fit); card.append(fitLabel);
    const focal = document.createElement('div'); focal.className = 'focal-controls';
    for (const [field, label] of [['focalX', 'Фокус по горизонтали'], ['focalY', 'Фокус по вертикали']]) {
      const item = document.createElement('label'); item.textContent = `${label}: ${imageOption[field]}%`;
      const range = document.createElement('input'); range.type = 'range'; range.min = 0; range.max = 100; range.value = imageOption[field]; range.dataset.imageOptionKey = slot.key; range.dataset.imageOptionField = field;
      range.addEventListener('input', () => {
        item.firstChild.textContent = `${label}: ${range.value}%`;
        const x = focal.querySelector('[data-image-option-field="focalX"]').value;
        const y = focal.querySelector('[data-image-option-field="focalY"]').value;
        image.style.objectPosition = `${x}% ${y}%`;
      });
      item.append(range); focal.append(item);
    }
    card.append(focal);
    const altLabel = document.createElement('label'); altLabel.textContent = 'Alt-текст';
    const alt = document.createElement('textarea'); alt.rows = 2; alt.maxLength = 200; alt.value = imageOption.alt; alt.dataset.imageOptionKey = slot.key; alt.dataset.imageOptionField = 'alt'; altLabel.append(alt); card.append(altLabel);
    const applyImageOption = () => { image.style.objectFit = fit.value; image.style.objectPosition = `${focal.querySelector('[data-image-option-field="focalX"]').value}% ${focal.querySelector('[data-image-option-field="focalY"]').value}%`; image.alt = alt.value; };
    fit.addEventListener('change', applyImageOption); alt.addEventListener('input', applyImageOption); applyImageOption();
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp';
    const fileLabel = document.createElement('label'); fileLabel.textContent = 'Загрузить фото'; fileLabel.append(file); card.append(fileLabel);
    const upload = document.createElement('button'); upload.type = 'button'; upload.className = 'button secondary'; upload.textContent = 'Добавить в черновик';
    upload.addEventListener('click', async () => {
      if (!file.files[0]) return status('Выбери файл');
      try {
        const item = await api(`/api/admin/media/image/${encodeURIComponent(slot.key)}`, { method: 'POST', body: file.files[0], headers: { 'Content-Type': file.files[0].type } });
        const option = document.createElement('option'); option.value = item.src; option.textContent = item.src;
        selector.append(option); selector.value = item.src; image.src = `/api/admin/media/${item.filename}`;
        markDirty(); status('Фото в черновике; администратор должен подтвердить его перед публикацией.');
        approval(card, item.filename);
      } catch (error) { status(error.message); }
    }); card.append(upload);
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
    try { await api(`/api/admin/media/${filename}/approve`, { method: 'POST', body: JSON.stringify({ rightsConfirmed: rightsBox.checked, placementConfirmed: placeBox.checked, note: note.value }) }); row.remove(); status('Медиа подтверждено'); }
    catch (error) { status(error.message); }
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
  for (const field of document.querySelectorAll('[data-image-option-key]')) {
    imageOptions[field.dataset.imageOptionKey] = { ...(imageOptions[field.dataset.imageOptionKey] || {}), [field.dataset.imageOptionField]: field.type === 'range' ? Number(field.value) : field.value };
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
    $('#revision').textContent = `Черновик · ревизия ${result.revision}`;
    $('#draft-conflict').close(); status('Правки сохранены с учётом другой редакции.');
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
  } catch (error) { status(error.message); }
}

async function save(event) {
  event.preventDefault();
  if (!$('#editor').reportValidity()) {
    const invalid = $('#editor').querySelector(':invalid');
    invalid?.setAttribute('aria-invalid', 'true'); invalid?.focus(); status('Проверь поля, отмеченные ошибкой.'); return;
  }
  const content = collect(), base = savedContent;
  try {
    const result = await api('/api/admin/draft', { method: 'PUT', body: JSON.stringify({ revision: session.draft.revision, content }) });
    session.draft.revision = result.revision; session.draft.content = content; savedContent = content;
    dirty = JSON.stringify(collect()) !== JSON.stringify(content);
    $('#revision').textContent = `Черновик · ревизия ${result.revision}${dirty ? ' · не сохранено' : ''}`; status('Черновик сохранён');
  } catch (error) {
    if (error.code === 'REVISION_CONFLICT') return showConflict(base, content);
    if (error.code === 'FIELD_NOT_EDITABLE') {
      status('Обновляю поля и повторяю сохранение…');
      return recoverStaleSave(base, content).catch(recoveryError => status(recoveryError.message));
    }
    status(error.message);
  }
}

async function showHistory() {
  const items = (await api('/api/admin/history')).items, root = $('#history'); root.replaceChildren();
  for (const item of items) {
    const row = document.createElement('div'); row.className = 'history-card'; row.textContent = `${item.revisionId} · ${new Date(item.publishedAt).toLocaleString('ru-RU')}`;
    if (item.available) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'button secondary'; button.textContent = 'Восстановить';
      button.addEventListener('click', async () => {
        if (!confirm(`Восстановить ${item.revisionId} как новый выпуск?`)) return;
        try { await api('/api/admin/rollback', { method: 'POST', body: JSON.stringify({ revisionId: item.revisionId, confirm: true }) }); status('Восстановлен новый выпуск'); await showHistory(); }
        catch (error) { status(error.message); }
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
  if (!$('#users').childElementCount) showUsers().catch(error => status(error.message));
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
  await showUsers().catch(error => status(error.message));
}

async function showUsers() {
  const users = (await api('/api/admin/users')).users, root = $('#users'); root.replaceChildren();
  for (const user of users) {
    const employee = directory?.employees.find(item => item.bitrixUserId === user.bitrixUserId);
    const row = document.createElement('div'); row.className = 'user-card';
    row.textContent = [employee?.name || user.name, user.role === 'admin' ? 'Администратор' : 'Редактор',
      user.active ? 'доступ открыт' : 'доступ отключён', employee ? employeeDetails(employee) : directory ? 'нет в активном справочнике Битрикс24' : ''].filter(Boolean).join(' · ');
    if (user.active) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'button secondary'; button.textContent = 'Отключить';
      button.addEventListener('click', async () => {
        if (!confirm(`Отключить доступ ${user.name}?`)) return;
        try { await api(`/api/admin/users/${user.bitrixUserId}`, { method: 'DELETE' }); await showUsers(); status('Доступ отключён'); }
        catch (error) { status(error.message); }
      }); row.append(button);
    }
    root.append(row);
  }
}

async function init() {
  try {
    session = await api('/api/admin/session');
    $('#revision').textContent = `Черновик · ревизия ${session.draft.revision}`;
    $('#user-label').textContent = `${session.user.name} · ${session.user.role === 'admin' ? 'администратор' : 'редактор'}`;
    if (!session.localDevAuth) {
      $('#logout').hidden = false;
      $('#logout').addEventListener('click', async () => {
        try { await api('/api/auth/logout', { method: 'POST' }); location.assign('/admin/login'); }
        catch (error) { status(error.message); }
      });
    }
    $('#publish').hidden = false;
    for (const el of document.querySelectorAll('[data-admin]')) el.hidden = session.user.role !== 'admin';
    renderText(); renderSeo(); renderProducts(); await renderImages(); await renderTricks(); savedContent = collect();
    for (const button of document.querySelectorAll('[data-content-tab]')) button.addEventListener('click', () => showContentTab(button.dataset.contentTab));
    section(location.hash.slice(1));
    status('Черновик загружен');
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
    $('#editor').addEventListener('submit', save);
    $('#content-search').addEventListener('input', event => filterContent(event.target.value));
    $('#editor').addEventListener('input', markDirty);
    $('#editor').addEventListener('change', markDirty);
    window.addEventListener('hashchange', () => section(location.hash.slice(1)));
    window.addEventListener('beforeunload', event => {
      if (dirty) { event.preventDefault(); event.returnValue = ''; }
    });
    for (const link of document.querySelectorAll('a[href="/preview/"],a[href="/admin/site-editor"]')) {
      link.addEventListener('click', event => {
        if (dirty) { event.preventDefault(); status('Сначала сохрани изменения в черновике.'); }
      });
    }
    $('#publish').addEventListener('click', async () => {
      if (dirty) return status('Сначала сохрани изменения в черновике.');
      if (!confirm(`Опубликовать ревизию ${session.draft.revision}? Сайт обновится после переключения релиза.`)) return;
      try { const result = await api('/api/admin/publish', { method: 'POST', body: JSON.stringify({ revision: session.draft.revision, confirm: true }) }); status(`Опубликовано: ${result.revisionId}`); }
      catch (error) { status(error.message); }
    });
    $('#upload-trick').addEventListener('click', async () => {
      const title = $('#new-trick-title').value.trim(), file = $('#new-trick-file').files[0];
      const slug = title.toLocaleLowerCase('ru').replace(/[^a-zа-яё0-9]+/gu, '-').replace(/^-|-$/g, '');
      if (!slug || !file) return status('Укажи название и MP4-файл');
      try {
        const item = await api(`/api/admin/media/video/${encodeURIComponent(slug)}`, { method: 'POST', body: file, headers: { 'Content-Type': 'video/mp4' } });
        session.slots.tricks.push({ slug: item.slug, title, level: $('#new-trick-level').value, featured: false });
        session.draft.content.tricks[item.slug] = { title, level: $('#new-trick-level').value, featured: false };
        await renderTricks(); markDirty(); status('Видео загружено; сохрани черновик и подтверди права перед публикацией.');
      } catch (error) { status(error.message); }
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
        status('Доступ выдан');
      } catch (error) {
        status(error.message);
        if (['DIRECTORY_UNAVAILABLE', 'EMPLOYEE_NOT_ACTIVE'].includes(error.code)) await loadDirectory();
      } finally { grantingAccess = false; updateGrantButton(); }
    });
  } catch (error) { status(error.message); }
}
init();
