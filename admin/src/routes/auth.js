'use strict';
const express = require('express');
const { buildLoginUrl, verifyTicket } = require('../auth/gateway-client');
const { cookieName, signSession } = require('../auth/session');
const { guards } = require('../auth/guards');

function createAuthRouter(config, userStore) {
  const router = express.Router();
  router.get('/login', (_req, res) => config.localDevAuth ? res.redirect('/admin') : res.redirect(buildLoginUrl(config)));
  router.get('/gateway/callback', async (req, res, next) => {
    if (config.localDevAuth) return res.sendStatus(404);
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    if (!ticket || ticket.length > 8192) return res.status(400).json({ error: 'INVALID_TICKET' });
    try {
      const identity = verifyTicket(ticket, { secret: config.gatewaySecret, audience: config.authService });
      const user = await userStore.findActiveIdentity(identity, config.bootstrapAdminEmail);
      if (!user) return res.status(403).json({ error: 'ACCESS_DENIED' });
      const session = signSession(user, config);
      res.cookie(session.cookieName || cookieName(config), session.token, session.cookieOptions);
      return res.redirect('/admin');
    } catch (error) {
      if (['CORRUPT_USERS', 'EACCES'].includes(error.message)) return next(error);
      return res.status(401).json({ error: 'INVALID_TICKET' });
    }
  });
  const { requireUser, requireWrite } = guards(config, userStore);
  router.post('/logout', requireUser, requireWrite, (_req, res) => {
    res.clearCookie(cookieName(config), { httpOnly: true, secure: config.production, sameSite: 'lax', path: '/' });
    res.json({ ok: true });
  });
  return router;
}

module.exports = { createAuthRouter };
