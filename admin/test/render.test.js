'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { buildSite } = require('../src/publish/render');

const sourceRoot = path.resolve(__dirname, '../..');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');

test('builds draft in isolation and keeps source bytes unchanged', async t => {
  const outputRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-render-'));
  t.after(() => fs.rm(outputRoot, { recursive: true, force: true }));
  const watched = ['index.html', 'sitemap.xml', 'v2/index.html'];
  const before = await Promise.all(watched.map(async name => hash(await fs.readFile(path.join(sourceRoot, name)))));
  const files = await buildSite({ sourceRoot, outputRoot, content: { pageText: { 'home.heroLead': 'Проверка черновика ZipString', 'home.heroTitle': 'Проверка' }, images: {}, tricks: {} } });
  assert.equal(files.size >= 14, true);
  assert.match(files.get('index.html').toString(), /Проверка черновика ZipString/);
  assert.match(files.get('index.html').toString(), /data-cms-text="home.heroTitle">Проверка<\/span>/);
  assert.ok(files.has('tricks/index.html'));
  assert.ok(files.has('sitemap.xml'));
  assert.ok(files.has('assets/video/tricks/лучник.mp4'));
  assert.ok(files.has('v2/style.css'));
  assert.ok(files.has('old/index.html'));
  assert.ok(files.has('pages/products/index.html'));
  assert.ok(files.has('switch.css'));
  const after = await Promise.all(watched.map(async name => hash(await fs.readFile(path.join(sourceRoot, name)))));
  assert.deepEqual(after, before);
});

test('applies safe image fitting options without changing source dimensions', async t => {
  const outputRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-image-options-'));
  t.after(() => fs.rm(outputRoot, { recursive: true, force: true }));
  const files = await buildSite({ sourceRoot, outputRoot, content: {
    images: { 'product.original.main': '/v2/assets/product-original.webp?v=3' },
    imageOptions: { 'product.original.main': { fit: 'cover', focalX: 40, focalY: 60, alt: 'Красный Original в руке' } }
  } });
  const html = files.get('original/index.html').toString();
  assert.match(html, /src="\/v2\/assets\/product-original\.webp\?v=3"/);
  assert.match(html, /alt="Красный Original в руке"/);
  assert.match(html, /object-fit:cover;object-position:40% 60%/);
});

test('applies safe SEO overrides to page metadata without changing canonical URL', async t => {
  const outputRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-seo-'));
  t.after(() => fs.rm(outputRoot, { recursive: true, force: true }));
  const files = await buildSite({ sourceRoot, outputRoot, content: {
    seo: { original: { title: 'Original — тест заголовка', description: 'Это тестовое описание страницы Original длиной больше пятидесяти символов для проверки SEO.' } }
  } });
  const html = files.get('original/index.html').toString();
  assert.match(html, /<title>Original — тест заголовка<\/title>/);
  assert.match(html, /name="description" content="Это тестовое описание/);
  assert.match(html, /property="og:title" content="Original — тест заголовка"/);
  assert.match(html, /name="twitter:title" content="Original — тест заголовка"/);
  assert.match(html, /rel="canonical" href="https:\/\/zipstring\.ru\/original\/"/);
  await assert.rejects(buildSite({ sourceRoot, outputRoot: path.join(os.tmpdir(), `zipstring-admin-seo-invalid-${Date.now()}`), content: {
    seo: { original: { title: '<script>', description: 'коротко' } }
  } }), /INVALID_CONTENT|FIELD_NOT_EDITABLE/);
});

test('renders only configured product CTA links', async t => {
  const outputRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-product-links-'));
  t.after(() => fs.rm(outputRoot, { recursive: true, force: true }));
  const files = await buildSite({ sourceRoot, outputRoot, content: {
    products: { original: { links: { wildberries: '', ozon: '', direct: 'https://zipstring.ru/original/' } } }
  } });
  const html = files.get('original/index.html').toString();
  assert.doesNotMatch(html, /<a[^>]*data-cms-product-link="product\.original\.(wildberries|ozon)"/);
  assert.doesNotMatch(html, />(?:WB|Ozon)<\/a>|>WB<|>Ozon</);
  assert.match(html, /data-cms-product-link="product\.original\.direct"[^>]*href="https:\/\/zipstring\.ru\/original\//);
  assert.match(html, />Купить на сайте<\/a>/);
});

test('edits copy on multiple generated pages without touching protected terms', async t => {
  const outputRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-copy-'));
  t.after(() => fs.rm(outputRoot, { recursive: true, force: true }));
  const files = await buildSite({ sourceRoot, outputRoot, content: {
    pageText: { 'products.lead': 'Две модели для удивительных трюков', 'product.original.tagline': 'Знакомство с магией нити', 'faq.lead': 'Ответы о трюках и нитях' }, images: {}, tricks: {}
  } });
  assert.match(files.get('products/index.html').toString(), /Две модели для удивительных трюков/);
  assert.match(files.get('original/index.html').toString(), /Знакомство с магией нити/);
  assert.match(files.get('faq/index.html').toString(), /Ответы о трюках и нитях/);
  assert.doesNotMatch(files.get('terms/index.html').toString(), /Две модели для удивительных трюков/);
});

test('renders edited trick metadata without changing source media', async t => {
  const outputRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-tricks-'));
  t.after(() => fs.rm(outputRoot, { recursive: true, force: true }));
  const files = await buildSite({ sourceRoot, outputRoot, content: {
    pageText: {}, images: {}, tricks: { 'лучник': { title: 'Новый лучник', level: 'продвинутый', featured: true } }
  } });
  const listing = files.get('tricks/index.html').toString();
  assert.match(listing, /Новый лучник/);
  assert.match(listing, /data-level="продвинутый"/);
  assert.match(files.get('index.html').toString(), /Новый лучник/);
});

test('applies an allowed image slot but rejects arbitrary image paths', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-image-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const files = await buildSite({ sourceRoot, outputRoot: path.join(root, 'valid'), content: {
    pageText: {}, tricks: {}, images: { 'product.original.main': '/v2/assets/product-original-blue.webp?v=3' }
  } });
  assert.match(files.get('original/index.html').toString(), /data-cms-image="product.original.main"[^>]*src="\/v2\/assets\/product-original-blue.webp\?v=3"|src="\/v2\/assets\/product-original-blue.webp\?v=3"[^>]*data-cms-image="product.original.main"/);
  await assert.rejects(buildSite({ sourceRoot, outputRoot: path.join(root, 'invalid'), content: {
    pageText: {}, tricks: {}, images: { 'product.original.main': 'https://untrusted.example/track.webp' }
  } }), /INVALID_CONTENT|FIELD_NOT_EDITABLE/);
});

test('rejects unknown text fields and markup before publishing', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-invalid-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  let index = 0;
  for (const [key, value] of [['unknown', 'Текст'], ['home.heroLead', '<script>alert(1)</script>'], ['product.original.notEditable', 'В продаже']]) {
    const outputRoot = path.join(root, String(++index));
    await assert.rejects(buildSite({ sourceRoot, outputRoot, content: { pageText: { [key]: value }, images: {}, tricks: {} } }), /FIELD_NOT_EDITABLE|INVALID_CONTENT/);
  }
});
