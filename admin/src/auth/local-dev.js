'use strict';
const crypto = require('node:crypto');

function localDevOnly(config, localUser) {
  if (config.production || !config.localDevAuth) throw new Error('LOCAL_DEV_AUTH is forbidden');
  const csrf = crypto.randomBytes(32).toString('base64url');
  return (req, res, next) => {
    const host = req.get('host') || '';
    if (!/^(?:127\.0\.0\.1|localhost):\d+$/.test(host) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
      return res.status(403).json({ error: 'LOCAL_ONLY' });
    }
    req.auth = { user: localUser || { bitrixUserId: 'local', name: 'Локальный администратор', role: 'admin', active: true }, csrf };
    next();
  };
}

module.exports = { localDevOnly };
