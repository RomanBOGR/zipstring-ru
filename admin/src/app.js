'use strict';
const express = require('express');
const path = require('node:path');
const { localDevOnly } = require('./auth/local-dev');
const { createAdminRouter } = require('./routes/admin');
const { createAuthRouter } = require('./routes/auth');
const { loginPage } = require('./views/pages');

function createApp(config, deps = {}) {
  if (config.localDevAuth && config.production) throw new Error('LOCAL_DEV_AUTH is forbidden in production');
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'self'; frame-ancestors 'none'",
      'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/', (_req, res) => res.redirect('/admin'));
  app.use('/admin-assets', express.static(path.join(__dirname, '../public'), { index: false, dotfiles: 'deny' }));
  if (config.localDevAuth) app.use(localDevOnly(config, deps.localUser));
  app.get('/admin/login', (_req, res) => config.localDevAuth ? res.redirect('/admin') : res.type('html').send(loginPage(config)));
  if (deps.userStore && (config.localDevAuth || config.gatewaySecret)) app.use('/api/auth', createAuthRouter(config, deps.userStore));
  if (deps.contentService && deps.allowedSlots) app.use(createAdminRouter({ config, ...deps }));
  app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
  app.use((error, _req, res, _next) => {
    if (error.code === 'REVISION_CONFLICT') return res.status(409).json({ error: 'REVISION_CONFLICT' });
    if (['INVALID_CONTENT', 'FIELD_NOT_EDITABLE', 'IMAGE_FORMAT_UNSUPPORTED', 'IMAGE_SLOT_UNKNOWN',
      'VIDEO_INVALID', 'VIDEO_CODEC_UNSUPPORTED', 'TRICK_EXISTS', 'MEDIA_ASSET_NOT_FOUND',
      'MEDIA_ASSET_NOT_APPROVED', 'MEDIA_APPROVAL_CHECKLIST_REQUIRED', 'FORBIDDEN'].includes(error.message)) {
      return res.status(error.message === 'MEDIA_ASSET_NOT_FOUND' ? 404 : error.message === 'FORBIDDEN' ? 403 : 400).json({
        error: error.message,
        ...(error.details || {})
      });
    }
    if (['IMAGE_SIZE_INVALID', 'VIDEO_SIZE_INVALID'].includes(error.message) || error.status === 413) return res.status(413).json({ error: 'MEDIA_SIZE_INVALID' });
    res.status(500).json({ error: 'INTERNAL_ERROR' });
  });
  return app;
}

module.exports = { createApp };
