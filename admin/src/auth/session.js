'use strict';
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const COOKIE_NAME = 'zipstring_admin_session';
const SESSION_SECONDS = 8 * 60 * 60;
const serviceName = config => config.authService || 'zipstring';
const cookieName = config => `${serviceName(config).replace(/[^a-z0-9-]/gi, '-')}_admin_session`;

function signSession(user, config) {
  const csrf = crypto.randomBytes(32).toString('base64url');
  const issuer = `${serviceName(config)}-admin`;
  const token = jwt.sign({ csrf }, config.sessionSecret, { subject: String(user.bitrixUserId),
    issuer, audience: issuer, expiresIn: SESSION_SECONDS, algorithm: 'HS256' });
  return { token, csrf, cookieName: cookieName(config), cookieOptions: { httpOnly: true, secure: config.production, sameSite: 'lax',
    path: '/', maxAge: SESSION_SECONDS * 1000 } };
}

function verifySession(token, config) {
  const issuer = `${serviceName(config)}-admin`;
  return jwt.verify(token, config.sessionSecret, { issuer, audience: issuer, algorithms: ['HS256'] });
}

module.exports = { COOKIE_NAME, cookieName, signSession, verifySession };
