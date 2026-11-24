'use strict';
const crypto = require('node:crypto');
const { cookieName, verifySession } = require('./session');

function safeEqual(a, b) {
  const left = Buffer.from(String(a || '')), right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function guards(config, userStore) {
  const pageRequest = req => req.method === 'GET' && !req.path.startsWith('/api/') && req.accepts('html');
  const authRequired = (req, res) => pageRequest(req) ? res.redirect('/admin/login') : res.status(401).json({ error: 'AUTH_REQUIRED' });
  const requireUser = async (req, res, next) => {
    if (config.localDevAuth) return req.auth?.user?.active ? next() : authRequired(req, res);
    const name = cookieName(config);
    const cookie = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
    if (!cookie) return authRequired(req, res);
    let claims;
    try { claims = verifySession(decodeURIComponent(cookie.slice(name.length + 1)), config); }
    catch { return authRequired(req, res); }
    try {
      const user = await userStore?.findActive(claims.sub);
      if (!user) return res.status(403).json({ error: 'ACCESS_DENIED' });
      req.auth = { user, csrf: claims.csrf };
      next();
    } catch (error) { next(error); }
  };
  const requireRole = role => (req, res, next) => req.auth?.user?.role === role
    ? next() : res.status(403).json({ error: 'FORBIDDEN' });
  const requireWrite = (req, res, next) => {
    const origin = req.get('origin');
    let valid = false;
    try { valid = !!origin && new URL(origin).origin === new URL(config.appBaseUrl).origin; } catch {}
    const site = req.get('sec-fetch-site');
    if (!valid || !safeEqual(req.get('x-csrf-token'), req.auth?.csrf) ||
        (site && !['same-origin', 'same-site', 'none'].includes(site))) return res.status(403).json({ error: 'CSRF_REJECTED' });
    next();
  };
  return { requireUser, requireRole, requireWrite };
}

module.exports = { guards };
