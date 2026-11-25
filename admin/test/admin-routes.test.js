'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const { createContentService } = require('../src/content/service');
const { createMediaService } = require('../src/content/media');

const slots = { text: new Set(['home.heroLead']), images: new Set(['product.original.main']), tricks: new Set() };

async function serverFor(t, role = 'admin') {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-http-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const service = createContentService(dir, slots);
  const config = { localDevAuth: true, production: false, appBaseUrl: '', sourceRoot: path.resolve(__dirname, '../..') };
  const mediaService = createMediaService({ dataDir: dir, sourceRoot: config.sourceRoot, imageSlots: slots.images });
  const app = createApp(config, { contentService: service, allowedSlots: slots, mediaService, localUser: { bitrixUserId: 'local', role, active: true, name: 'Тест' } });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  config.appBaseUrl = base;
  return { base };
}

test('protects draft writes with origin, CSRF, editable fields and revision', async t => {
  const { base } = await serverFor(t);
  const session = await (await fetch(`${base}/api/admin/session`)).json();
  assert.ok(session.csrf);
  const send = (body, headers = {}) => fetch(`${base}/api/admin/draft`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: base, ...headers }, body: JSON.stringify(body) });
  const good = { revision: 0, content: { pageText: { 'home.heroLead': 'Безопасная правка' }, images: {}, tricks: {} } };
  assert.equal((await send(good)).status, 403);
  const auth = { 'X-CSRF-Token': session.csrf };
  const invalid = await send({ ...good, content: { ...good.content, price: '1' } }, auth);
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: 'FIELD_NOT_EDITABLE', field: 'content.price' });
  assert.equal((await send(good, auth)).status, 200);
  assert.equal((await send(good, auth)).status, 409);
});

test('editor cannot publish or change access', async t => {
  const { base } = await serverFor(t, 'editor');
  const session = await (await fetch(`${base}/api/admin/session`)).json();
  const headers = { Origin: base, 'X-CSRF-Token': session.csrf, 'Content-Type': 'application/json' };
  assert.equal((await fetch(`${base}/api/admin/publish`, { method: 'POST', headers, body: JSON.stringify({ revision: 0, confirm: true }) })).status, 403);
  assert.equal((await fetch(`${base}/api/admin/users`, { method: 'POST', headers, body: JSON.stringify({ bitrixUserId: '777' }) })).status, 403);
});

test('uploaded image stays private and only admin can approve it', async t => {
  const { base } = await serverFor(t, 'editor');
  const session = await (await fetch(`${base}/api/admin/session`)).json();
  const image = await fs.readFile(path.join(__dirname, '../../v2/assets/photo/hand-red.webp'));
  const upload = await fetch(`${base}/api/admin/media/image/product.original.main`, {
    method: 'POST', headers: { Origin: base, 'X-CSRF-Token': session.csrf, 'Content-Type': 'image/webp' }, body: image
  });
  assert.equal(upload.status, 201);
  const item = await upload.json();
  assert.equal((await fetch(`${base}/assets/cms/${item.filename}`)).status, 404);
  assert.equal((await fetch(`${base}/api/admin/media/${item.filename}`)).status, 200);
  const approval = await fetch(`${base}/api/admin/media/${item.filename}/approve`, {
    method: 'POST', headers: { Origin: base, 'X-CSRF-Token': session.csrf, 'Content-Type': 'application/json' },
    body: JSON.stringify({ rightsConfirmed: true, placementConfirmed: true, note: 'Фото' })
  });
  assert.equal(approval.status, 403);
});

test('preview serves source assets without rebuilding the draft', async t => {
  const { base } = await serverFor(t);
  assert.equal((await fetch(`${base}/preview/v2/assets/product-original.webp`)).status, 200);
});

test('production routes deny unauthenticated requests', async t => {
  const app = createApp({ production: true, localDevAuth: false, appBaseUrl: 'https://zipstring.ru' }, {
    contentService: { readDraft: async () => ({ revision: 0, content: {} }) }, allowedSlots: slots
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/api/admin/session`)).status, 401);
  const adminPage = await fetch(`${base}/admin`, { redirect: 'manual', headers: { Accept: 'text/html' } });
  assert.equal(adminPage.status, 302);
  assert.equal(adminPage.headers.get('location'), '/admin/login');
  const preview = await fetch(`${base}/preview`, { redirect: 'manual', headers: { Accept: 'text/html' } });
  assert.equal(preview.status, 302);
  assert.equal(preview.headers.get('location'), '/admin/login');
});

test('without valid authentication private endpoints stay closed', async t => {
  const { base } = await serverFor(t);
  const http = require('node:http');
  const status = await new Promise((resolve, reject) => {
    http.get(`${base}/api/admin/session`, { headers: { Host: 'evil.example' } }, res => {
      res.resume(); resolve(res.statusCode);
    }).on('error', reject);
  });
  assert.equal(status, 403);
});
