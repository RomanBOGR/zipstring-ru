'use strict';
const path = require('node:path');
const fs = require('node:fs/promises');
const { loadProjectProfile } = require('./project-profile');

function overlaps(a, b) {
  const rel = path.relative(a, b);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const localDevAuth = env.LOCAL_DEV_AUTH === 'true';
  const productionEnabled = env.PRODUCTION_ENABLED === 'true';
  const profile = loadProjectProfile(env);
  const authService = String(env.AUTH_SERVICE || profile.authService).trim().toLowerCase();
  const brandName = String(env.BRAND_NAME || profile.brandName).trim();
  if (!/^[a-z0-9-]{1,63}$/.test(authService)) throw new Error('AUTH_SERVICE is invalid');
  if (!brandName || brandName.length > 80 || /[<>]/.test(brandName)) throw new Error('BRAND_NAME is invalid');
  if (production && localDevAuth) throw new Error('LOCAL_DEV_AUTH is forbidden in production');
  if (production && !productionEnabled) throw new Error('PRODUCTION_ENABLED is required');
  for (const key of ['PORT', 'APP_BASE_URL', 'DATA_DIR', 'PUBLISH_ROOT', 'BACKUP_DIR',
    ...(!localDevAuth ? ['AUTH_GATEWAY_URL', 'AUTH_GATEWAY_SECRET', 'AUTH_SESSION_SECRET'] : [])]) {
    if (!env[key]) throw new Error(`${key} is required`);
  }
  const port = Number(env.PORT), base = new URL(env.APP_BASE_URL);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT is invalid');
  if (localDevAuth && (base.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(base.hostname))) throw new Error('Local auth requires loopback');
  if (production && base.protocol !== 'https:') throw new Error('Production URL must use HTTPS');
  if (!localDevAuth && Buffer.byteLength(env.AUTH_SESSION_SECRET, 'utf8') < 32) throw new Error('AUTH_SESSION_SECRET is too short');
  if (!localDevAuth && Buffer.byteLength(env.AUTH_GATEWAY_SECRET, 'utf8') < 32) throw new Error('AUTH_GATEWAY_SECRET is too short');
  if (!localDevAuth && new URL(env.AUTH_GATEWAY_URL).protocol !== 'https:') throw new Error('AUTH_GATEWAY_URL must use HTTPS');
  const bootstrapAdminEmail = String(env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  if (production && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(bootstrapAdminEmail)) throw new Error('BOOTSTRAP_ADMIN_EMAIL is required');
  if (production && !env.BACKUP_HEALTHCHECK_FILE) throw new Error('BACKUP_HEALTHCHECK_FILE is required');
  if (production && !env.BACKUP_TARGET) throw new Error('BACKUP_TARGET is required');
  const dirs = ['DATA_DIR', 'PUBLISH_ROOT', 'BACKUP_DIR'].map(key => {
    if (!path.isAbsolute(env[key])) throw new Error(`${key} must be absolute`);
    return path.resolve(env[key]);
  });
  for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) {
    if (overlaps(dirs[i], dirs[j]) || overlaps(dirs[j], dirs[i])) throw new Error('Storage paths overlap');
  }
  const sourceRoot = path.resolve(__dirname, '../..');
  if (dirs.some(dir => overlaps(sourceRoot, dir) || overlaps(dir, sourceRoot))) throw new Error('Storage paths overlap source');
  const backupHealthFile = production ? path.resolve(env.BACKUP_HEALTHCHECK_FILE) : null;
  const backupMaxAgeSeconds = Number(env.BACKUP_MAX_AGE_SECONDS || 129600);
  if (production && (!Number.isInteger(backupMaxAgeSeconds) || backupMaxAgeSeconds < 3600)) throw new Error('BACKUP_MAX_AGE_SECONDS is invalid');
  if (production && overlaps(sourceRoot, backupHealthFile)) throw new Error('Backup marker overlaps source');
  return Object.freeze({ port, host: production ? '0.0.0.0' : '127.0.0.1', appBaseUrl: base.origin,
    dataDir: dirs[0], publishRoot: dirs[1], backupDir: dirs[2], sourceRoot, production,
    productionEnabled, projectId: profile.id, projectAdapter: profile.adapter, authService, brandName, backupHealthFile, backupTarget: env.BACKUP_TARGET, backupMaxAgeSeconds,
    localDevAuth, gatewayUrl: env.AUTH_GATEWAY_URL, gatewaySecret: env.AUTH_GATEWAY_SECRET,
    sessionSecret: env.AUTH_SESSION_SECRET, bootstrapAdminEmail });
}

async function validateRuntimeStorage(config) {
  const dirs = [config.dataDir, config.publishRoot, config.backupDir];
  for (const dir of dirs) {
    if (!config.production) await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const stat = await fs.stat(dir);
    if (!stat.isDirectory()) throw new Error('Storage must be a directory');
  }
  const real = await Promise.all(dirs.map(dir => fs.realpath(dir)));
  for (let i = 0; i < real.length; i++) for (let j = i + 1; j < real.length; j++) {
    if (overlaps(real[i], real[j]) || overlaps(real[j], real[i])) throw new Error('Storage realpaths overlap');
  }
  if (config.production) {
    if (!config.backupHealthFile) throw new Error('BACKUP_HEALTHCHECK_FILE is required');
      const marker = await fs.readFile(config.backupHealthFile, 'utf8').catch(() => '');
    const [state, stamp] = marker.trim().split(/\s+/);
    const age = Number(stamp) ? Math.floor(Date.now() / 1000) - Number(stamp) : Infinity;
    if (state !== 'ok' || !Number.isFinite(age) || age < 0 || age > config.backupMaxAgeSeconds) throw new Error('BACKUP_NOT_VERIFIED');
    for (const dir of [config.dataDir, config.backupDir]) if (((await fs.stat(dir)).mode & 0o077) !== 0) throw new Error('Private storage permissions required');
  }
}

module.exports = { readConfig, validateRuntimeStorage };
