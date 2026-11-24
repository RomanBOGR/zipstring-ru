'use strict';
const path = require('node:path');
const { readJson, atomicWriteJson } = require('../content/file-store');

function createUserStore(dataDir) {
  const file = path.join(dataDir, 'users.json');
  // ponytail: one process owns the JSON file; move to transactional storage if replicas are added.
  let queue = Promise.resolve();
  async function list() {
    const users = await readJson(file);
    if (users === null) return [];
    if (!Array.isArray(users)) throw new Error('CORRUPT_USERS');
    return users;
  }
  async function findActive(id) { return (await list()).find(user => user.bitrixUserId === String(id) && user.active) || null; }
  function findActiveIdentity(identity, bootstrapAdminEmail) {
    const update = async () => {
      const stored = await readJson(file);
      if (stored !== null && !Array.isArray(stored)) throw new Error('CORRUPT_USERS');
      const user = stored?.find(item => item.active && item.bitrixUserId === String(identity.bitrixUserId));
      if (user) return user;
      if (stored !== null || !bootstrapAdminEmail || identity.email !== bootstrapAdminEmail ||
          !/^\d{1,30}$/.test(identity.bitrixUserId)) return null;
      const admin = { bitrixUserId: identity.bitrixUserId, name: identity.name || 'Администратор', role: 'admin', active: true };
      await atomicWriteJson(file, [admin]);
      return admin;
    };
    const next = queue.then(update);
    queue = next.catch(() => {});
    return next;
  }
  function setUser(input) {
    const update = async () => {
      if (!input || !/^\d{1,30}$/.test(String(input.bitrixUserId)) ||
          typeof input.name !== 'string' || !input.name.trim() || input.name.length > 100 || /[<>]/.test(input.name) ||
          !['admin', 'editor'].includes(input.role) || typeof input.active !== 'boolean') throw new Error('INVALID_USER');
      const users = await list(), id = String(input.bitrixUserId);
      const next = users.filter(user => user.bitrixUserId !== id);
      const user = { bitrixUserId: id, name: input.name.trim(), role: input.role, active: input.active };
      next.push(user);
      if (users.some(item => item.role === 'admin' && item.active) &&
          !next.some(item => item.role === 'admin' && item.active)) throw new Error('LAST_ADMIN');
      await atomicWriteJson(file, next);
      return user;
    };
    const next = queue.then(update);
    queue = next.catch(() => {});
    return next;
  }
  return { list, findActive, findActiveIdentity, setUser };
}

module.exports = { createUserStore };
