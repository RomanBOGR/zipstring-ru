'use strict';
const express = require('express');
const { guards } = require('../auth/guards');
const { validateContent } = require('../content/schema');
const { readJson } = require('../content/file-store');
const { adminPage } = require('../views/pages');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

function route(fn) { return (req, res, next) => Promise.resolve(fn(req, res)).catch(next); }

function createAdminRouter({ config, contentService, allowedSlots, slotDescriptors, publishService, userStore, mediaService, buildSite }) {
  const router = express.Router();
  const { requireUser, requireRole, requireWrite } = guards(config, userStore);
  let previewCache = null;
  async function previewFiles() {
    const draft = await contentService.readDraft();
    if (previewCache?.revision === draft.revision) return previewCache.files;
    if (!buildSite) throw new Error('PREVIEW_NOT_READY');
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-preview-'));
    try {
      const files = await buildSite({ outputRoot: temp, content: draft.content, allowPending: true });
      previewCache = { revision: draft.revision, files };
      return files;
    } finally { await fs.rm(temp, { recursive: true, force: true }); }
  }
  const previewHtml = data => data.toString('utf8').replace(/\b(href|src|poster|data-src)="\/(?!\/)([^"]*)"/g,
    (_match, attr, value) => `${attr}="/preview/${value}"`);
  router.get('/admin', requireUser, (_req, res) => res.type('html').send(adminPage(config)));
  router.get(/^\/admin\/site-editor(?:\/(.*))?$/, requireUser, route(async (req, res) => {
    const files = await previewFiles();
    let name = req.params[0] || '';
    if (!name || name.endsWith('/')) name += 'index.html';
    if (!name.endsWith('.html') || !files.has(name)) return res.sendStatus(404);
    let html = previewHtml(files.get(name));
    html = html.replace(/\bhref="\/preview\/([^"?#]*)([^"]*)"/g, (match, route, suffix) => {
      const target = !route || route.endsWith('/') ? `${route}index.html` : route;
      return target.endsWith('.html') && files.has(target) ? `href="/admin/site-editor/${route}${suffix}"` : match;
    });
    html = html.replace('</head>', '<meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/admin-assets/inline-editor.css"><script src="/admin-assets/draft-merge.js" defer></script><script src="/admin-assets/site-editor.js" defer></script></head>');
    html = html.replace('<main>', `<button id="site-edit-toggle" type="button" aria-label="Включить редактирование текста">✎ Включить редактирование</button>
<div id="inline-editor-toolbar" role="region" hidden><span id="inline-editor-status" role="status">Режим редактирования</span><button id="inline-editor-save" type="button">Сохранить черновик</button><button id="inline-editor-done" type="button">Готово</button><a href="/admin">Админка</a></div>
<dialog id="inline-draft-conflict" aria-labelledby="inline-conflict-title"><h2 id="inline-conflict-title" tabindex="-1">Черновик изменился</h2><p>Выбери текст для спорных полей. Твои правки останутся на странице, пока ты не решишь, что сохранить.</p><div id="inline-conflict-fields"></div><p id="inline-conflict-status" role="status"></p><div class="inline-conflict-actions"><button type="button" id="inline-conflict-apply">Сохранить выбранное</button><button type="button" id="inline-conflict-cancel">Вернуться к правкам</button></div></dialog><main>`);
    res.type('html').send(html);
  }));
  router.get(/^\/preview(?:\/(.*))?$/, requireUser, route(async (req, res) => {
    let name = req.params[0] || '';
    if (!name || name.endsWith('/')) name += 'index.html';
    const sourceRoot = path.resolve(config.sourceRoot);
    const sourceFile = path.resolve(sourceRoot, name);
    if (sourceFile.startsWith(`${sourceRoot}${path.sep}`) && !name.endsWith('.html')) {
      try {
        const stat = await fs.stat(sourceFile);
        if (stat.isFile()) return res.type(path.extname(name) || 'bin').send(await fs.readFile(sourceFile));
      } catch {}
    }
    const files = await previewFiles();
    if (!files.has(name)) return res.sendStatus(404);
    const data = files.get(name);
    res.type(path.extname(name) || 'html').send(name.endsWith('.html') ? previewHtml(data) : data);
  }));
  router.get('/api/admin/session', requireUser, route(async (req, res) => {
    const draft = await contentService.readDraft();
    res.set('Cache-Control', 'no-store').json({ user: { role: req.auth.user.role, name: req.auth.user.name }, csrf: req.auth.csrf,
      localDevAuth: config.localDevAuth, slots: slotDescriptors || { text: [], images: [], tricks: [] }, draft });
  }));
  router.put('/api/admin/draft', requireUser, requireWrite, route(async (req, res) => {
    const body = req.body || {};
    const current = await contentService.readDraft();
    const content = { ...current.content, ...body.content,
      pageText: { ...current.content.pageText, ...body.content?.pageText },
      images: { ...current.content.images, ...body.content?.images },
      imageOptions: { ...current.content.imageOptions, ...body.content?.imageOptions },
      tricks: { ...current.content.tricks, ...body.content?.tricks },
      seo: { ...current.content.seo, ...body.content?.seo },
      products: { ...current.content.products, ...body.content?.products } };
    const validated = validateContent(content, allowedSlots).value;
    const saved = await contentService.saveDraft(validated, body.revision, req.auth.user);
    res.json({ ok: true, revision: saved.revision });
  }));
  router.get('/api/admin/media-library', requireUser, route(async (_req, res) => {
    if (!mediaService) return res.status(503).json({ error: 'MEDIA_NOT_READY' });
    res.json({ sources: await mediaService.listSourceAssets(), uploads: await mediaService.listAssets() });
  }));
  router.post('/api/admin/media/image/:slot', requireUser, requireWrite,
    express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '12mb' }), route(async (req, res) => {
      if (!mediaService || !Buffer.isBuffer(req.body)) return res.status(415).json({ error: 'IMAGE_FORMAT_UNSUPPORTED' });
      res.status(201).json(await mediaService.uploadImage(req.params.slot, req.body, req.get('content-type'), req.auth.user));
    }));
  router.post('/api/admin/media/video/:slug', requireUser, requireWrite,
    express.raw({ type: 'video/mp4', limit: '100mb' }), route(async (req, res) => {
      if (!mediaService || !Buffer.isBuffer(req.body)) return res.status(415).json({ error: 'VIDEO_INVALID' });
      const item = await mediaService.uploadTrickVideo(req.params.slug, req.body, req.get('content-type'), req.auth.user);
      allowedSlots.tricks.add(item.slug);
      res.status(201).json(item);
    }));
  router.get('/api/admin/media/:filename', requireUser, route(async (req, res) => {
    if (!mediaService) return res.sendStatus(404);
    const data = await mediaService.readPrivate(req.params.filename);
    const ext = req.params.filename.split('.').at(-1);
    res.set('Content-Type', { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4' }[ext]);
    res.send(data);
  }));
  router.post('/api/admin/media/:filename/approve', requireUser, requireWrite, route(async (req, res) => {
    if (!mediaService) return res.status(503).json({ error: 'MEDIA_NOT_READY' });
    res.json({ ok: true, asset: await mediaService.approve(req.params.filename, req.auth.user, req.body) });
  }));
  router.post('/api/admin/publish', requireUser, requireWrite, route(async (req, res) => {
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'CONFIRMATION_REQUIRED' });
    if (!publishService) return res.status(503).json({ error: 'PUBLISH_NOT_READY' });
    res.json(await publishService.publishDraft(req.body.revision, req.auth.user));
  }));
  router.get('/api/admin/history', requireUser, route(async (_req, res) => {
    res.json({ items: publishService ? await publishService.listHistory() : [] });
  }));
  router.post('/api/admin/rollback', requireUser, requireWrite, route(async (req, res) => {
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'CONFIRMATION_REQUIRED' });
    if (!publishService) return res.status(503).json({ error: 'PUBLISH_NOT_READY' });
    res.json(await publishService.restoreRevision(req.body.revisionId, req.auth.user));
  }));
  async function readDirectory() {
    if (!config.dataDir) return null;
    const snapshot = await readJson(path.join(config.dataDir, 'bitrix-directory.json')).catch(() => null);
    const age = Date.now() - Date.parse(snapshot?.syncedAt);
    if (!(age >= 0 && age <= 30 * 60_000) || !Array.isArray(snapshot.employees)) return null;
    if (!snapshot.employees.every(employee => employee && typeof employee.bitrixUserId === 'string' &&
      /^\d{1,30}$/.test(employee.bitrixUserId) && typeof employee.name === 'string' &&
      employee.name.trim() && employee.name.length <= 100 && !/[<>]/.test(employee.name))) return null;
    return { syncedAt: snapshot.syncedAt, employees: snapshot.employees.map(({ bitrixUserId, name, company, department, position }) => ({
      bitrixUserId, name, company: typeof company === 'string' ? company : '',
      department: typeof department === 'string' ? department : '', position: typeof position === 'string' ? position : ''
    })) };
  }
  router.get('/api/admin/users', requireUser, requireRole('admin'), route(async (_req, res) => {
    res.json({ users: userStore ? await userStore.list() : [] });
  }));
  router.get('/api/admin/users/directory', requireUser, requireRole('admin'), route(async (_req, res) => {
    const snapshot = await readDirectory();
    if (!snapshot) return res.status(503).json({ error: 'DIRECTORY_UNAVAILABLE' });
    res.json(snapshot);
  }));
  router.post('/api/admin/users', requireUser, requireWrite, requireRole('admin'), route(async (req, res) => {
    if (!userStore) return res.status(503).json({ error: 'USERS_NOT_READY' });
    const { bitrixUserId, role } = req.body || {};
    if (typeof bitrixUserId !== 'string' || !/^\d{1,30}$/.test(bitrixUserId) || !['admin', 'editor'].includes(role)) {
      return res.status(400).json({ error: 'INVALID_USER' });
    }
    const snapshot = await readDirectory();
    if (!snapshot) return res.status(503).json({ error: 'DIRECTORY_UNAVAILABLE' });
    const employee = snapshot.employees.find(item => item.bitrixUserId === bitrixUserId);
    if (!employee) return res.status(400).json({ error: 'EMPLOYEE_NOT_ACTIVE' });
    res.status(201).json({ user: await userStore.setUser({ bitrixUserId, role, name: employee.name, active: true }) });
  }));
  router.delete('/api/admin/users/:id', requireUser, requireWrite, requireRole('admin'), route(async (req, res) => {
    if (req.params.id === String(req.auth.user.bitrixUserId)) return res.status(400).json({ error: 'CANNOT_DISABLE_SELF' });
    const old = (await userStore.list()).find(item => item.bitrixUserId === req.params.id);
    if (!old) return res.sendStatus(404);
    await userStore.setUser({ ...old, active: false });
    res.json({ ok: true });
  }));
  return router;
}

module.exports = { createAdminRouter };
