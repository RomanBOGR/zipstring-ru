'use strict';
const jwt = require('jsonwebtoken');
const SERVICE_NAME = 'zipstring';

function buildLoginUrl(config) {
  const service = config.authService || SERVICE_NAME;
  const callback = new URL('/api/auth/gateway/callback', config.appBaseUrl);
  const url = new URL('/login', config.gatewayUrl);
  url.searchParams.set('service', service);
  url.searchParams.set('return', callback.toString());
  return url.toString();
}

function verifyTicket(token, { secret, audience = SERVICE_NAME, issuer = 'auth.bogr.me' }) {
  const payload = jwt.verify(token, secret, { issuer, audience, algorithms: ['HS256'] });
  if (!Number.isInteger(payload.exp)) throw new Error('TICKET_EXPIRY_REQUIRED');
  if (!/^\d{1,30}$/.test(String(payload.sub))) throw new Error('INVALID_IDENTITY');
  return { bitrixUserId: String(payload.sub), email: String(payload.email || '').trim().toLowerCase().slice(0, 254),
    name: String(payload.name || '').trim().slice(0, 100) };
}

module.exports = { SERVICE_NAME, buildLoginUrl, verifyTicket };
