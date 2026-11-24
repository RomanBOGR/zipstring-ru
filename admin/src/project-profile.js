'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_PROFILE = Object.freeze({
  id: 'zipstring',
  brandName: 'ZipString',
  authService: 'zipstring',
  adapter: 'static-python',
});

function loadProjectProfile(env = process.env) {
  const file = env.PROJECT_PROFILE_FILE;
  if (!file) return DEFAULT_PROFILE;
  if (!path.isAbsolute(file)) throw new Error('PROJECT_PROFILE_FILE must be absolute');
  let profile;
  try { profile = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error('PROJECT_PROFILE_INVALID'); }
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error('PROJECT_PROFILE_INVALID');
  const value = { ...DEFAULT_PROFILE, ...profile };
  if (!/^[a-z0-9-]{1,63}$/.test(String(value.id)) ||
      !/^[a-z0-9-]{1,63}$/.test(String(value.authService)) ||
      typeof value.brandName !== 'string' || !value.brandName.trim() || value.brandName.length > 80 || /[<>]/.test(value.brandName) ||
      typeof value.adapter !== 'string' || !/^[a-z0-9-]{1,63}$/.test(value.adapter)) throw new Error('PROJECT_PROFILE_INVALID');
  return Object.freeze({ id: String(value.id), brandName: value.brandName.trim(), authService: String(value.authService), adapter: String(value.adapter) });
}

module.exports = { DEFAULT_PROFILE, loadProjectProfile };
