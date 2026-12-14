'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { validateContent } = require('../src/content/schema');
const { createContentService } = require('../src/content/service');
const { createUserStore } = require('../src/auth/user-store');

const slots = { text: new Set(['home.heroLead', 'product.original.tagline']), images: new Set(['product.original.main']), tricks: new Set(['лучник']), seo: new Set(['home', 'original']) };

test('validates product links for the commerce cards', () => {
  const value = validateContent({
    products: { original: {
      links: {
        wildberries: 'https://www.wildberries.ru/catalog/123/detail.aspx',
        ozon: 'https://www.ozon.ru/product/zipstring-123',
        direct: 'https://zipstring.ru/original/'
      }
    } }
  }, { ...slots, products: new Set(['original', 'aracna']) }).value;
  assert.equal(value.products.original.links.direct, 'https://zipstring.ru/original/');
  const empty = validateContent({ products: { original: { links: { wildberries: '', ozon: '', direct: '' } } } }, { ...slots, products: new Set(['original']) }).value;
  assert.equal(empty.products.original.links.direct, '');
  for (const url of ['javascript:alert(1)', 'https://', 'https://?track=1']) {
    assert.throws(() => validateContent({ products: { original: { links: { direct: url } } } }, { ...slots, products: new Set(['original']) }), /INVALID_CONTENT/);
  }
});

test('allows an empty optional OG image from the admin form', () => {
  const value = validateContent({
    pageText: {}, images: {}, tricks: {},
    seo: { home: {
      title: 'ZipString — трюки',
      description: 'Игрушка с летающей нитью для домашних трюков и активной игры без экрана',
      ogImage: ''
    } }
  }, slots).value;

  assert.equal(value.seo.home.ogImage, undefined);
});

test('validates editable SEO metadata without allowing markup or external images', () => {
  const valid = validateContent({ seo: {
    home: { title: 'ZipString — трюки', description: 'Игрушка с летающей нитью для домашних трюков и активной игры без экрана', ogImage: '/v2/assets/photo/original-action.webp?v=3' }
  }, imageOptions: {
    'product.original.main': { fit: 'cover', focalX: 42, focalY: 58, alt: 'Красный ZipString Original в руке' }
  } }, slots).value;
  assert.equal(valid.seo.home.title, 'ZipString — трюки');
  assert.equal(valid.imageOptions['product.original.main'].focalX, 42);
  for (const seo of [
    { unknown: { title: 'Нет' } },
    { home: { title: '<script>x</script>', description: 'ok' } },
    { home: { title: 'ok', description: 'ok', ogImage: 'https://evil.example/image.jpg' } },
    { original: { title: 'ok', description: '' } }
  ]) assert.throws(() => validateContent({ seo, pageText: {}, images: {}, tricks: {} }, slots), /INVALID_CONTENT|FIELD_NOT_EDITABLE/);
  for (const imageOptions of [
    { 'product.original.main': { fit: 'stretch', focalX: 42, focalY: 50, alt: 'ok' } },
    { unknown: { fit: 'cover', focalX: 50, focalY: 50, alt: 'ok' } },
    { 'product.original.main': { fit: 'cover', focalX: 101, focalY: 50, alt: 'ok' } }
  ]) assert.throws(() => validateContent({ imageOptions }, slots), /INVALID_CONTENT|FIELD_NOT_EDITABLE/);
});

test('rejects fields outside editable slots and HTML injection', () => {
  for (const input of [
    { pageText: { 'product.original.price': 'В продаже' }, images: {}, tricks: {} },
    { pageText: { 'home.heroLead': '<img src=x onerror=alert(1)>' }, images: {}, tricks: {} },
    { pageText: {}, images: { 'product.original.main': 'https://other.example/tracker.png' }, tricks: {} },
    { pageText: {}, images: {}, tricks: {}, status: 'В продаже' }
  ]) assert.throws(() => validateContent(input, slots), /INVALID_CONTENT|FIELD_NOT_EDITABLE/);
});

test('saves exactly one of two concurrent edits with the same revision', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-draft-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const service = createContentService(dir, slots);
  const initial = await service.readDraft();
  assert.equal(initial.revision, 0);
  const input = value => ({ pageText: { 'home.heroLead': value }, images: {}, tricks: {} });
  const attempts = await Promise.allSettled([
    service.saveDraft(input('Первый текст'), 0, { bitrixUserId: '17' }),
    service.saveDraft(input('Второй текст'), 0, { bitrixUserId: '18' })
  ]);
  assert.equal(attempts.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter(item => item.status === 'rejected' && item.reason.code === 'REVISION_CONFLICT').length, 1);
  const current = await service.readDraft();
  assert.equal(current.revision, 1);
  assert.ok(['Первый текст', 'Второй текст'].includes(current.content.pageText['home.heroLead']));
});

test('user store validates roles and does not remove the last admin', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-users-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createUserStore(dir);
  await assert.rejects(store.setUser({ bitrixUserId: '17', name: 'A', role: 'owner', active: true }), /INVALID_USER/);
  await store.setUser({ bitrixUserId: '17', name: 'A', role: 'admin', active: true });
  assert.equal((await store.findActive('17')).role, 'admin');
  await assert.rejects(store.setUser({ bitrixUserId: '17', name: 'A', role: 'admin', active: false }), /LAST_ADMIN/);
  await store.setUser({ bitrixUserId: '18', name: 'B', role: 'editor', active: true });
  assert.equal((await store.list()).length, 2);
  await store.setUser({ bitrixUserId: '18', name: 'B', role: 'editor', active: false });
  assert.equal(await store.findActive('18'), null);
});

test('local administrator can deactivate an editor when no stored admin was created', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-local-users-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createUserStore(dir);
  await store.setUser({ bitrixUserId: '999999', name: 'Тестовый редактор', role: 'editor', active: true });
  await store.setUser({ bitrixUserId: '999999', name: 'Тестовый редактор', role: 'editor', active: false });
  assert.equal(await store.findActive('999999'), null);
});

test('migrates legacy draft fields that are no longer published slots', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-legacy-draft-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'draft.json'), JSON.stringify({
    revision: 4,
    content: {
      pageText: { 'home.heroLead': 'Текст', 'legacy.removed': 'старое' },
      images: { 'product.original.main': '/v2/assets/product-original.webp', 'legacy.removed': '/v2/assets/old.webp' },
      imageOptions: {}, tricks: {}, seo: {}
    }
  }));

  const draft = await createContentService(dir, slots).readDraft();

  assert.deepEqual(draft.content.pageText, { 'home.heroLead': 'Текст' });
  assert.deepEqual(draft.content.images, { 'product.original.main': '/v2/assets/product-original.webp' });
});

test('refuses a corrupted draft instead of silently resetting it', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-corrupt-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'draft.json'), '{not json');
  await assert.rejects(createContentService(dir, slots).readDraft());
});
