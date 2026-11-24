'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { verifyTicket, buildLoginUrl } = require('../src/auth/gateway-client');
const { signSession, verifySession } = require('../src/auth/session');
const { createUserStore } = require('../src/auth/user-store');
const { createContentService } = require('../src/content/service');
const { createApp } = require('../src/app');

const gatewaySecret = 'test-gateway-secret-with-more-than-32-bytes';
const sessionSecret = 'test-session-secret-with-more-than-32-bytes';
const slots = { text: new Set(['home.heroLead']), images: new Set(), tricks: new Set() };
const issue = (subject = '17', options = {}) => jwt.sign({ email: 'owner@example.test', name: 'Тестовый администратор' }, gatewaySecret,
  { subject, issuer: options.issuer || 'auth.bogr.me', audience: options.audience || 'zipstring', algorithm: 'HS256', expiresIn: options.expiresIn ?? 60 });

test('accepts only a current signed ZipString ticket', () => {
  const config = { secret: gatewaySecret, audience: 'zipstring', issuer: 'auth.bogr.me' };
  assert.equal(verifyTicket(issue(), config).bitrixUserId, '17');
  assert.throws(() => verifyTicket(issue('17', { audience: 'lab52' }), config));
  assert.throws(() => verifyTicket(issue('17', { issuer: 'fake.example' }), config));
  assert.throws(() => verifyTicket(issue('17', { expiresIn: -1 }), config));
  const noExpiry = jwt.sign({ sub: '17', email: 'owner@example.test' }, gatewaySecret,
    { issuer: 'auth.bogr.me', audience: 'zipstring', algorithm: 'HS256' });
  assert.throws(() => verifyTicket(noExpiry, config), /TICKET_EXPIRY_REQUIRED/);
  assert.throws(() => verifyTicket(issue() + 'tampered', config));
  assert.throws(() => verifyTicket(issue('not-numeric'), config));
});

test('login URL and session cookie follow the configured service profile', () => {
  const config = { appBaseUrl: 'https://babiators.example', gatewayUrl: 'https://auth.bogr.me', authService: 'babiators-test', sessionSecret, production: true };
  const url = new URL(buildLoginUrl(config));
  assert.equal(url.searchParams.get('service'), 'babiators-test');
  assert.equal(url.searchParams.get('return'), 'https://babiators.example/api/auth/gateway/callback');
  const session = signSession({ bitrixUserId: '17' }, config);
  assert.equal(verifySession(session.token, config).sub, '17');
  assert.equal(session.cookieOptions.httpOnly, true);
  assert.equal(session.cookieOptions.secure, true);
  assert.throws(() => verifySession(session.token, { ...config, sessionSecret: 'wrong-secret-that-is-not-valid-here' }));
});

async function serverFor(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-sso-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const userStore = createUserStore(dir);
  const contentService = createContentService(dir, slots);
  const config = { production: false, localDevAuth: false, appBaseUrl: '', gatewayUrl: 'https://auth.bogr.me',
    gatewaySecret, sessionSecret, bootstrapAdminEmail: 'owner@example.test' };
  const app = createApp(config, { userStore, contentService, allowedSlots: slots });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  config.appBaseUrl = `http://127.0.0.1:${server.address().port}`;
  return { base: config.appBaseUrl, userStore };
}

test('forged ticket cannot bootstrap, approved identity can and inactive user loses access', async t => {
  const { base, userStore } = await serverFor(t);
  assert.equal((await fetch(`${base}/api/admin/session`)).status, 401);
  assert.equal((await fetch(`${base}/api/auth/gateway/callback?ticket=${encodeURIComponent(issue('17', { audience: 'lab52' }))}`, { redirect: 'manual' })).status, 401);
  assert.deepEqual(await userStore.list(), []);
  const response = await fetch(`${base}/api/auth/gateway/callback?ticket=${encodeURIComponent(issue())}`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie?.startsWith('zipstring_admin_session='));
  assert.equal((await fetch(`${base}/api/admin/session`, { headers: { Cookie: cookie } })).status, 200);
  await userStore.setUser({ bitrixUserId: '18', name: 'Другой администратор', role: 'admin', active: true });
  await userStore.setUser({ bitrixUserId: '17', name: 'Тестовый администратор', role: 'admin', active: false });
  assert.equal((await fetch(`${base}/api/admin/session`, { headers: { Cookie: cookie } })).status, 403);
});

test('write requires same origin CSRF and rejects cross-site metadata', async t => {
  const { base } = await serverFor(t);
  const response = await fetch(`${base}/api/auth/gateway/callback?ticket=${encodeURIComponent(issue())}`, { redirect: 'manual' });
  const cookie = response.headers.get('set-cookie').split(';')[0];
  const session = await (await fetch(`${base}/api/admin/session`, { headers: { Cookie: cookie } })).json();
  const body = JSON.stringify({ revision: 0, content: { pageText: { 'home.heroLead': 'Безопасно' } } });
  const send = headers => fetch(`${base}/api/admin/draft`, { method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json', ...headers }, body });
  assert.equal((await send({ Origin: 'https://attacker.example', 'X-CSRF-Token': session.csrf })).status, 403);
  assert.equal((await send({ Origin: base, 'X-CSRF-Token': 'incorrect' })).status, 403);
  assert.equal((await send({ Origin: base, 'X-CSRF-Token': session.csrf, 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await send({ Origin: base, 'X-CSRF-Token': session.csrf })).status, 200);
  const logout = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookie, Origin: base, 'X-CSRF-Token': session.csrf } });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie') || '', /zipstring_admin_session=;/);
});
