'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { reconcileDraft } = require('../public/draft-merge');
const { createApp } = require('../src/app');
const { createContentService } = require('../src/content/service');
const { buildSite } = require('../src/publish/render');

const sourceRoot = path.resolve(__dirname, '../..');
const slots = { text: new Set(['home.heroLead']), images: new Set(), tricks: new Set() };

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-ui-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createContentService(path.join(root, 'data'), slots);
  const config = { appBaseUrl: 'http://127.0.0.1', localDevAuth: true, production: false, sourceRoot };
  const app = createApp(config, { contentService: service, allowedSlots: slots, buildSite: args => buildSite({ ...args, sourceRoot }) });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  config.appBaseUrl = base;
  return { base, service, root };
}

test('admin layout has Lab52-style workflow without commerce controls', async t => {
  const { base } = await fixture(t);
  const html = await (await fetch(`${base}/admin`)).text();
  for (const label of ['Контент', 'Тексты', 'SEO', 'Изображения', 'Preview', 'Товары', 'Трюки', 'Доступы', 'История публикаций', 'Предпросмотр', 'Сохранить']) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /href="#seo" data-view="seo"/);
  assert.match(html, /id="panel-seo"/);
  assert.match(html, /data-content-tab="preview"/);
  assert.match(html, /id="product-fields"/);
  assert.doesNotMatch(html, /Управление заказами|Изменить цену|Принять оплату/);
  assert.match(html, /<header class="topbar">[\s\S]*?href="\/admin\/site-editor"[^>]*>Редактор на странице<\/a>[\s\S]*?<\/header>/);
  assert.equal((html.match(/href="\/admin\/site-editor"/g) || []).length, 1);
  assert.doesNotMatch(html, /<aside class="sidebar"[\s\S]*?Редактор на странице[\s\S]*?<\/aside>/);
  assert.match(html, /<input id="content-search" type="search"[^>]*placeholder="Поиск по контенту"/);
  assert.match(html, /id="content-page-filter"[^>]*role="toolbar"/);
  assert.match(html, /id="panel-preview"/);
  assert.match(html, /<dialog id="draft-conflict"[^>]*aria-labelledby="conflict-title"/);
  assert.match(html, /id="conflict-apply"[^>]*>Сохранить выбранное<\/button>/);
  assert.match(html, /\/admin-assets\/draft-merge\.js[^<]*<\/script><script src="\/admin-assets\/admin\.js/);
});

test('conflict resolution preserves unrelated remote changes and requires a choice only for the same field', () => {
  const base = { pageText: { 'home.heroLead': 'Старый' }, images: { 'product.original.main': '/v2/assets/red.webp' },
    tricks: { 'лучник': { title: 'Лучник', level: 'средний', featured: false } },
    seo: { home: { title: 'Старый заголовок', description: 'Старое длинное описание страницы для проверки конфликта metadata.' } },
    products: { original: { links: { direct: 'https://zipstring.ru/original/' } } } };
  const local = { pageText: { 'home.heroLead': 'Мой' }, images: { 'product.original.main': '/v2/assets/blue.webp' },
    tricks: { 'лучник': { title: 'Лучник', level: 'продвинутый', featured: false } },
    seo: { home: { title: 'Мой заголовок', description: 'Старое длинное описание страницы для проверки конфликта metadata.' } },
    products: { original: { links: { direct: 'https://zipstring.ru/original/new/' } } } };
  const remote = { pageText: { 'home.heroLead': 'Другого редактора', 'faq.lead': 'Новое FAQ' },
    images: { 'product.original.main': '/v2/assets/red.webp' },
    tricks: { 'лучник': { title: 'Новый лучник', level: 'средний', featured: false } },
    seo: { home: { title: 'Чужой заголовок', description: 'Старое длинное описание страницы для проверки конфликта metadata.' } },
    products: { original: { links: { direct: 'https://zipstring.ru/original/remote/' } } } };
  const pending = reconcileDraft(base, local, remote);
  assert.equal(pending.conflicts.length, 3);
  assert.ok(pending.conflicts.some(item => item.key === 'home.heroLead'));
  assert.ok(pending.conflicts.some(item => item.kind === 'products' && item.key === 'original.links.direct'));
  assert.equal(pending.conflicts[0].mine, 'Мой');
  assert.equal(pending.conflicts[0].theirs, 'Другого редактора');
  assert.ok(pending.conflicts.some(item => item.kind === 'seo' && item.key === 'home.title'));
  const chosen = reconcileDraft(base, local, remote, { 'pageText:home.heroLead': 'mine', 'seo:home.title': 'mine', 'products:original.links.direct': 'mine' });
  assert.equal(chosen.conflicts.length, 0);
  assert.equal(chosen.merged.pageText['home.heroLead'], 'Мой');
  assert.equal(chosen.merged.pageText['faq.lead'], 'Новое FAQ');
  assert.equal(chosen.merged.images['product.original.main'], '/v2/assets/blue.webp');
  assert.equal(chosen.merged.tricks['лучник'].title, 'Новый лучник');
  assert.equal(chosen.merged.tricks['лучник'].level, 'продвинутый');
  assert.equal(chosen.merged.seo.home.title, 'Мой заголовок');
  assert.equal(chosen.merged.products.original.links.direct, 'https://zipstring.ru/original/new/');
  const theirs = reconcileDraft(base, local, remote, { 'pageText:home.heroLead': 'theirs', 'seo:home.title': 'theirs', 'products:original.links.direct': 'theirs' });
  assert.equal(theirs.merged.pageText['home.heroLead'], 'Другого редактора');
});

test('conflict resolution preserves image options by field', () => {
  const base = { imageOptions: { hero: { fit: 'contain', focalX: 50, focalY: 50, alt: 'База' } } };
  const local = { imageOptions: { hero: { fit: 'cover', focalX: 50, focalY: 50, alt: 'Мой alt' } } };
  const remote = { imageOptions: { hero: { fit: 'contain', focalX: 50, focalY: 70, alt: 'Remote alt' } } };
  const result = reconcileDraft(base, local, remote, { 'imageOptions:hero.fit': 'mine', 'imageOptions:hero.alt': 'mine' });
  assert.equal(result.conflicts.length, 0);
  assert.equal(result.merged.imageOptions.hero.fit, 'cover');
  assert.equal(result.merged.imageOptions.hero.focalY, 70);
  assert.equal(result.merged.imageOptions.hero.alt, 'Мой alt');
});

test('protected preview shows draft on multiple pages without publishing it', async t => {
  const { base, service, root } = await fixture(t);
  await service.saveDraft({ pageText: { 'home.heroLead': 'Текст черновика в предпросмотре' }, images: {}, tricks: {} }, 0, { bitrixUserId: '17' });
  const homepage = await (await fetch(`${base}/preview/`)).text();
  assert.match(homepage, /Текст черновика в предпросмотре/);
  assert.match(homepage, /href="\/preview\/products\//);
  assert.match(await (await fetch(`${base}/preview/products/`)).text(), /Две модели/);
  assert.equal((await fetch(`${base}/preview/v2/style.css`)).status, 200);
  assert.equal((await fs.stat(path.join(root, 'published/current')).catch(() => null)), null);
  const editor = await (await fetch(`${base}/admin/site-editor`)).text();
  assert.match(editor, /Включить редактирование текста/);
  assert.match(editor, /data-cms-text="home.heroLead"/);
  assert.match(editor, /\/admin-assets\/draft-merge\.js[^<]*<\/script><script src="\/admin-assets\/site-editor\.js/);
  assert.match(editor, /<dialog id="inline-draft-conflict"[^>]*aria-labelledby="inline-conflict-title"/);
  assert.match(editor, /href="\/admin\/site-editor\/tricks\/"/);
  const tricksResponse = await fetch(`${base}/admin/site-editor/tricks/`);
  assert.equal(tricksResponse.status, 200);
  const tricksEditor = await tricksResponse.text();
  assert.match(tricksEditor, /Включить редактирование текста/);
  assert.match(tricksEditor, /data-cms-text="tricks.lead"/);
  assert.match(tricksEditor, /href="\/admin\/site-editor\/products\/"/);
  assert.equal((await fetch(`${base}/admin/site-editor/unknown/`)).status, 404);
});
