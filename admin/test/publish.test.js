'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createContentService } = require('../src/content/service');
const { createPublishService } = require('../src/publish/publish');
const { PAGE_FILES, buildSite } = require('../src/publish/render');
const { readConfig } = require('../src/config');
const { createConfiguredApp } = require('../src/server');

const admin = { bitrixUserId: '17', role: 'admin' };
const editor = { bitrixUserId: '18', role: 'editor' };
const slots = { text: new Set(['home.heroLead']), images: new Set(), tricks: new Set() };

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-publish-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const dataDir = path.join(root, 'private'), publishRoot = path.join(root, 'public');
  const contentService = createContentService(dataDir, slots);
  let failure = null, mediaApproved = true;
  const buildSite = async ({ outputRoot, content }) => {
    if (failure === 'build') throw new Error('BUILD_FAILED');
    const files = new Map(PAGE_FILES.map(name => [name, Buffer.from(`<html><a href="/tricks/">Трюки</a><p>${content.pageText['home.heroLead'] || 'Первый релиз'}</p></html>`)]));
    files.set('sitemap.xml', Buffer.from('<urlset/>'));
    files.set('assets/video/tricks/проба.mp4', Buffer.from('video'));
    if (failure !== 'poster') files.set('assets/img/poster/tricks/проба.jpg', Buffer.from('poster'));
    files.set('tricks/index.html', Buffer.from('<html><video src="/assets/video/tricks/%D0%BF%D1%80%D0%BE%D0%B1%D0%B0.mp4" poster="/assets/img/poster/tricks/%D0%BF%D1%80%D0%BE%D0%B1%D0%B0.jpg"></video></html>'));
    for (const [name, data] of files) {
      const target = path.join(outputRoot, name);
      await fs.mkdir(path.dirname(target), { recursive: true }); await fs.writeFile(target, data);
    }
    return files;
  };
  const service = createPublishService({ dataDir, publishRoot, readDraft: () => contentService.readDraft(), buildSite,
    assertApproved: async () => { if (!mediaApproved) throw new Error('MEDIA_ASSET_NOT_APPROVED'); } });
  return { root, dataDir, publishRoot, service, contentService, setFailure: value => { failure = value; }, setApproval: value => { mediaApproved = value; } };
}

test('editor can publish and rollback content', async t => {
  const x = await fixture(t);
  const first = await x.service.publishDraft(0, editor);
  assert.equal(first.revision, 1);
  const changed = await x.contentService.saveDraft({ pageText: { 'home.heroLead': 'Правка редактора' }, images: {}, tricks: {} }, 0, editor);
  await x.service.publishDraft(changed.revision, editor);
  const restored = await x.service.restoreRevision(first.revisionId, editor);
  assert.equal(restored.revision, 3);
});

test('publication is atomic when media, render or poster validation fails', async t => {
  const x = await fixture(t);
  const first = await x.service.publishDraft(0, admin);
  assert.equal(first.revision, 1);
  const original = await fs.readlink(path.join(x.publishRoot, 'current'));
  const saved = await x.contentService.saveDraft({ pageText: { 'home.heroLead': 'Новая версия' }, images: {}, tricks: {} }, 0, admin);
  for (const [failure, approval] of [['build', true], ['poster', true], [null, false]]) {
    x.setFailure(failure); x.setApproval(approval);
    await assert.rejects(x.service.publishDraft(saved.revision, admin));
    assert.equal(await fs.readlink(path.join(x.publishRoot, 'current')), original);
    assert.equal((await x.service.listHistory()).length, 1);
  }
});

test('rollback creates a new release restoring prior text and media', async t => {
  const x = await fixture(t);
  const first = await x.service.publishDraft(0, admin);
  const changed = await x.contentService.saveDraft({ pageText: { 'home.heroLead': 'Новая версия' }, images: {}, tricks: {} }, 0, admin);
  await x.service.publishDraft(changed.revision, admin);
  const restored = await x.service.restoreRevision(first.revisionId, admin);
  assert.equal(restored.revision, 3);
  const current = path.join(x.publishRoot, 'current');
  assert.match(await fs.readFile(path.join(current, 'index.html'), 'utf8'), /Первый релиз/);
  assert.equal((await fs.readFile(path.join(current, 'assets/img/poster/tricks/проба.jpg'))).toString(), 'poster');
  assert.equal((await x.service.listHistory()).length, 3);
});

test('publishes the real static site without breaking local links', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-real-publish-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const sourceRoot = path.resolve(__dirname, '../..');
  const service = createPublishService({ dataDir: path.join(root, 'private'), publishRoot: path.join(root, 'public'),
    readDraft: async () => ({ revision: 0, content: { pageText: {}, images: {}, tricks: {} } }),
    buildSite: args => buildSite({ ...args, sourceRoot }), assertApproved: async () => {} });
  const result = await service.publishDraft(0, admin);
  assert.equal(result.revision, 1);
  assert.match(await fs.readFile(path.join(root, 'public/current/original/index.html'), 'utf8'), /Скоро в продаже/);
});

test('HTTP acceptance: draft, private media, preview before approval, release and rollback', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-acceptance-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const sourceRoot = path.resolve(__dirname, '../..');
  const config = { ...readConfig({ NODE_ENV: 'development', LOCAL_DEV_AUTH: 'true', PORT: '3105', APP_BASE_URL: 'http://127.0.0.1:3105',
    DATA_DIR: path.join(root, 'data'), PUBLISH_ROOT: path.join(root, 'published'), BACKUP_DIR: path.join(root, 'backup') }) };
  const app = await createConfiguredApp(config), server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`; config.appBaseUrl = base;
  const session = await (await fetch(`${base}/api/admin/session`)).json();
  const write = (url, body, type = 'application/json', method = 'POST') => fetch(`${base}${url}`, {
    method, headers: { Origin: base, 'X-CSRF-Token': session.csrf, 'Content-Type': type },
    body: type === 'application/json' ? JSON.stringify(body) : body
  });
  const first = await write('/api/admin/draft', { revision: 0, content: { pageText: {
    'home.heroLead': 'Первая версия главной', 'products.lead': 'Первое описание моделей'
  } } }, 'application/json', 'PUT');
  assert.equal(first.status, 200);
  assert.match(await (await fetch(`${base}/preview/products/`)).text(), /Первое описание моделей/);
  assert.equal(await fs.stat(path.join(root, 'published/current')).catch(() => null), null);
  const image = await (await write('/api/admin/media/image/product.original.main',
    await fs.readFile(path.join(sourceRoot, 'v2/assets/product-original-blue.webp')), 'image/webp')).json();
  const slug = 'проверка-выпуска';
  const videoResponse = await write(`/api/admin/media/video/${encodeURIComponent(slug)}`,
    await fs.readFile(path.join(sourceRoot, 'assets/video/tricks/лучник.mp4')), 'video/mp4');
  assert.equal(videoResponse.status, 201);
  const video = await videoResponse.json();
  const updated = await write('/api/admin/draft', { revision: 1, content: { images: { 'product.original.main': image.src },
    tricks: { [slug]: { title: 'Проверка выпуска', level: 'начинающий', featured: false } } } }, 'application/json', 'PUT');
  assert.equal(updated.status, 200);
  const preview = await fetch(`${base}/preview/tricks/`);
  assert.equal(preview.status, 200, 'pending media should be visible only in protected preview');
  assert.match(await preview.text(), /Проверка выпуска/);
  assert.equal((await fetch(`${base}/preview/assets/cms/${image.filename}`)).status, 200);
  assert.equal((await fetch(`${base}/assets/cms/${image.filename}`)).status, 404);
  const blocked = await write('/api/admin/publish', { revision: 2, confirm: true });
  assert.equal(blocked.status, 400);
  assert.equal((await blocked.json()).error, 'MEDIA_ASSET_NOT_APPROVED');
  assert.equal(await fs.stat(path.join(root, 'published/current')).catch(() => null), null);
  const approval = { rightsConfirmed: true, placementConfirmed: true, note: 'Тестовое одобрение' };
  assert.equal((await write(`/api/admin/media/${image.filename}/approve`, approval)).status, 200);
  assert.equal((await write(`/api/admin/media/${video.filename}/approve`, approval)).status, 200);
  const published = await (await write('/api/admin/publish', { revision: 2, confirm: true })).json();
  assert.equal(published.revisionId, 'r000001');
  const current = path.join(root, 'published/current');
  assert.match(await fs.readFile(path.join(current, 'products/index.html'), 'utf8'), /Первое описание моделей/);
  assert.match(await fs.readFile(path.join(current, 'original/index.html'), 'utf8'), new RegExp(image.filename));
  assert.equal((await fs.stat(path.join(current, `assets/video/tricks/${slug}.mp4`))).isFile(), true);
  assert.equal((await fs.stat(path.join(current, `assets/img/poster/tricks/${slug}.jpg`))).isFile(), true);
  const second = await write('/api/admin/draft', { revision: 2, content: { pageText: { 'products.lead': 'Вторая версия моделей' },
    images: { 'product.original.main': '/v2/assets/product-original.webp?v=3' },
    tricks: { [slug]: { title: 'Другое имя трюка', level: 'средний', featured: false } } } }, 'application/json', 'PUT');
  assert.equal(second.status, 200);
  assert.equal((await (await write('/api/admin/publish', { revision: 3, confirm: true })).json()).revisionId, 'r000002');
  assert.equal((await (await write('/api/admin/rollback', { revisionId: 'r000001', confirm: true })).json()).revisionId, 'r000003');
  assert.match(await fs.readFile(path.join(current, 'products/index.html'), 'utf8'), /Первое описание моделей/);
  assert.match(await fs.readFile(path.join(current, 'original/index.html'), 'utf8'), new RegExp(image.filename));
  assert.match(await fs.readFile(path.join(current, 'tricks/index.html'), 'utf8'), /Проверка выпуска/);
  assert.equal((await fs.stat(path.join(current, `assets/img/poster/tricks/${slug}.jpg`))).isFile(), true);
});

test('old releases are rotated without deleting active release', async t => {
  const x = await fixture(t);
  for (let i = 0; i < 8; i++) await x.service.publishDraft(0, admin);
  assert.equal((await fs.readdir(path.join(x.publishRoot, 'releases'))).length, 6);
  assert.equal((await x.service.listHistory()).filter(item => item.available).length, 6);
  assert.equal((await fs.stat(path.join(x.publishRoot, 'current', 'index.html'))).isFile(), true);
});
