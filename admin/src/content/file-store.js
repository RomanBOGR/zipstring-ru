'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

async function readJson(file) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function atomicWriteJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = path.join(path.dirname(file), `.write-${crypto.randomUUID()}`);
  try {
    await fs.writeFile(tmp, JSON.stringify(value, null, 2), { flag: 'wx', mode: 0o600 });
    await fs.rename(tmp, file);
  } catch (error) { await fs.rm(tmp, { force: true }); throw error; }
}

module.exports = { readJson, atomicWriteJson };
