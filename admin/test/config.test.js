'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readConfig, validateRuntimeStorage } = require('../src/config');
const { createConfiguredApp } = require('../src/server');
const { loadProjectProfile } = require('../src/project-profile');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const base = { NODE_ENV: 'development', LOCAL_DEV_AUTH: 'true', PORT: '3103', APP_BASE_URL: 'http://127.0.0.1:3103', DATA_DIR: '/tmp/zipstring-admin-data', PUBLISH_ROOT: '/tmp/zipstring-admin-published', BACKUP_DIR: '/tmp/zipstring-admin-backup' };

test('project profile isolates brand and auth service from implementation', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-project-profile-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'babiators.json');
  await fs.writeFile(file, JSON.stringify({ id: 'babiators-warranty', brandName: 'Babiators', authService: 'babiators-test', adapter: 'static-python' }));
  const profile = loadProjectProfile({ PROJECT_PROFILE_FILE: file });
  assert.deepEqual(profile, { id: 'babiators-warranty', brandName: 'Babiators', authService: 'babiators-test', adapter: 'static-python' });
  assert.throws(() => loadProjectProfile({ PROJECT_PROFILE_FILE: path.join(root, 'missing.json') }), /PROJECT_PROFILE_INVALID/);
});

test('local mode binds only to loopback and refuses production', () => {
  assert.equal(readConfig(base).host, '127.0.0.1');
  assert.throws(() => readConfig({ ...base, NODE_ENV: 'production' }), /LOCAL_DEV_AUTH/);
  assert.throws(() => readConfig({ ...base, APP_BASE_URL: 'http://0.0.0.0:3103' }), /loopback/);
});

test('production requires strong secrets, HTTPS gateway and verified bootstrap identity', () => {
  const prod = { ...base, NODE_ENV: 'production', LOCAL_DEV_AUTH: 'false', APP_BASE_URL: 'https://zipstring.ru',
    AUTH_GATEWAY_URL: 'https://auth.bogr.me', AUTH_GATEWAY_SECRET: 'gateway-secret-longer-than-32-bytes',
    AUTH_SESSION_SECRET: 'session-secret-longer-than-32-bytes', BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test',
    PRODUCTION_ENABLED: 'true', BACKUP_HEALTHCHECK_FILE: '/var/lib/zipstring-backup.ok', BACKUP_TARGET: 's3://verified/admin' };
  assert.equal(readConfig(prod).production, true);
  assert.throws(() => readConfig({ ...prod, AUTH_SESSION_SECRET: 'short' }), /AUTH_SESSION_SECRET/);
  assert.throws(() => readConfig({ ...prod, AUTH_GATEWAY_URL: 'http://auth.bogr.me' }), /AUTH_GATEWAY_URL/);
  assert.throws(() => readConfig({ ...prod, BOOTSTRAP_ADMIN_EMAIL: '' }), /BOOTSTRAP_ADMIN_EMAIL/);
});

test('service profile carries configurable brand and auth service names', () => {
  const config = readConfig({ ...base, BRAND_NAME: 'Babiators', AUTH_SERVICE: 'babiators-test' });
  assert.equal(config.brandName, 'Babiators');
  assert.equal(config.authService, 'babiators-test');
  assert.throws(() => readConfig({ ...base, AUTH_SERVICE: 'bad service' }), /AUTH_SERVICE/);
});

test('production requires an explicit enable flag and verified offsite backup marker', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-production-contract-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const prod = { ...base, NODE_ENV: 'production', LOCAL_DEV_AUTH: 'false', APP_BASE_URL: 'https://admin.zipstring.ru',
    DATA_DIR: path.join(root, 'data'), PUBLISH_ROOT: path.join(root, 'published'), BACKUP_DIR: path.join(root, 'backup'),
    AUTH_GATEWAY_URL: 'https://auth.bogr.me', AUTH_GATEWAY_SECRET: 'gateway-secret-longer-than-32-bytes',
    AUTH_SESSION_SECRET: 'session-secret-longer-than-32-bytes', BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test' };
  assert.throws(() => readConfig(prod), /PRODUCTION_ENABLED/);
  assert.throws(() => readConfig({ ...prod, PRODUCTION_ENABLED: 'true' }), /BACKUP_HEALTHCHECK_FILE/);
  const marker = path.join(root, 'offsite-backup.ok');
  await fs.writeFile(marker, `ok\n${Math.floor(Date.now() / 1000) - 200000}\n`);
  const config = readConfig({ ...prod, PRODUCTION_ENABLED: 'true', BACKUP_HEALTHCHECK_FILE: marker, BACKUP_TARGET: 's3://verified/admin' });
  await Promise.all([config.dataDir, config.publishRoot, config.backupDir].map(dir => fs.mkdir(dir, { recursive: true, mode: 0o700 })));
  await assert.rejects(validateRuntimeStorage(config), /BACKUP_NOT_VERIFIED/);
  await fs.writeFile(marker, `ok\n${Math.floor(Date.now() / 1000)}\n`);
  await validateRuntimeStorage(config);
  assert.equal(config.productionEnabled, true);
  assert.equal(config.backupHealthFile, marker);
});

test('configured local app serves private session without touching site sources', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-start-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const config = readConfig({ ...base, DATA_DIR: path.join(root, 'data'), PUBLISH_ROOT: path.join(root, 'published'), BACKUP_DIR: path.join(root, 'backup') });
  const app = await createConfiguredApp(config);
  const server = app.listen(0, config.host);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/session`);
  assert.equal(response.status, 200);
  const session = await response.json();
  assert.ok(session.csrf);
  assert.equal(session.slots.text.filter(slot => slot.key === 'home.heroLead').length, 1);
  assert.ok(session.slots.text.some(slot => slot.key.startsWith('home.auto') && slot.default));
  assert.equal(new Set(session.slots.text.map(slot => slot.key)).size, session.slots.text.length);
  assert.ok(session.slots.images.some(slot => slot.key === 'product.original.main'));
  assert.deepEqual(session.slots.products.map(slot => slot.key).sort(), ['aracna', 'original']);
  assert.ok(session.slots.images.some(slot => slot.key === 'home.life.jump'));
  assert.ok(session.slots.tricks.some(item => item.slug === 'лучник'));
  assert.ok(session.slots.seo.some(slot => slot.key === 'home'));
  assert.equal(session.slots.seo.some(slot => slot.key === 'v2'), false);
  assert.ok(session.slots.seo.every(slot => !slot.ogImage || slot.ogImage.startsWith('/')));
  assert.equal(session.slots.images.some(slot => slot.page.startsWith('v2/')), false);
  assert.ok(session.slots.images.every(slot => ['index.html', 'original/index.html', 'aracna/index.html', 'products/index.html', 'tricks/index.html', 'faq/index.html', 'about/index.html', 'contact/index.html', 'quiz/index.html', 'instructions/index.html', 'instructions-aracna/index.html'].includes(slot.page)));
  assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/preview/`)).status, 200);
  for (const page of new Set(session.slots.text.map(slot => slot.page))) {
    const suffix = page === 'index.html' ? '' : page.replace(/index\.html$/, '');
    const editor = await fetch(`http://127.0.0.1:${server.address().port}/admin/site-editor/${suffix}`);
    assert.equal(editor.status, 200, page);
    const html = await editor.text();
    assert.match(html, /id="site-edit-toggle"/, page);
    assert.match(html, /data-cms-text=/, page);
  }
});

test('rejects overlapping or missing private storage paths', () => {
  assert.throws(() => readConfig({ ...base, DATA_DIR: '/tmp/zipstring-admin-published/data' }), /overlap/i);
  assert.throws(() => readConfig({ ...base, BACKUP_DIR: '' }), /BACKUP_DIR/);
});
