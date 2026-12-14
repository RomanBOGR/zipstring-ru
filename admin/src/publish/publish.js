'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { readJson, atomicWriteJson } = require('../content/file-store');
const { PAGE_FILES } = require('./render');

function verifyFiles(files) {
  if (!(files instanceof Map)) throw new Error('INCOMPLETE_RELEASE');
  for (const name of [...PAGE_FILES, 'sitemap.xml']) if (!files.has(name)) throw new Error(`INCOMPLETE_RELEASE: ${name}`);
  for (const [name, data] of files) {
    if (!Buffer.isBuffer(data) || name.startsWith('/') || name.split('/').some(part => !part || part === '..' || part === '.') || name.includes('\\')) throw new Error('UNSAFE_RELEASE_PATH');
    if (!name.endsWith('.html')) continue;
    const html = data.toString('utf8');
    for (const [, raw] of html.matchAll(/\b(?:href|src|poster|data-src)="([^"]+)"/g)) {
      if (raw.startsWith('#') || /^(?:mailto:|tel:|data:)/i.test(raw)) continue;
      let url;
      try { url = new URL(raw, `https://zipstring.ru/${name}`); } catch { throw new Error('BROKEN_LOCAL_LINK'); }
      if (url.origin !== 'https://zipstring.ru') continue;
      let target;
      try { target = decodeURIComponent(url.pathname).slice(1); } catch { throw new Error('BROKEN_LOCAL_LINK'); }
      if (!target || target.endsWith('/')) target += 'index.html';
      if (!files.has(target)) throw new Error(`BROKEN_LOCAL_LINK: ${target}`);
    }
  }
}

function createPublishService({ dataDir, publishRoot, readDraft, buildSite, assertApproved }) {
  const releasesDir = path.join(publishRoot, 'releases'), historyDir = path.join(dataDir, 'published-history');
  const currentLink = path.join(publishRoot, 'current');
  // ponytail: one publisher per site; use a cross-process lock if multiple replicas can publish.
  let queue = Promise.resolve();
  const serialize = fn => { const next = queue.then(fn); queue = next.catch(() => {}); return next; };
  const releaseName = revision => `rev-${String(revision).padStart(6, '0')}`;
  const snapshotName = revision => path.join(historyDir, `r${String(revision).padStart(6, '0')}.json`);
  async function activeRevision() {
    try {
      const target = await fs.readlink(currentLink);
      const match = /^releases\/rev-(\d{6})$/.exec(target);
      if (!match) throw new Error('INVALID_CURRENT_RELEASE');
      return Number(match[1]);
    } catch (error) { if (error.code === 'ENOENT') return 0; throw error; }
  }
  async function snapshots() {
    const names = await fs.readdir(historyDir).catch(error => {
      if (error.code === 'ENOENT') return []; throw error;
    });
    const items = [];
    for (const name of names.filter(name => /^r\d{6}\.json$/.test(name)).sort()) {
      const item = await readJson(path.join(historyDir, name));
      if (!item || !Number.isSafeInteger(item.revision) || !item.content) throw new Error('CORRUPT_PUBLISHED_HISTORY');
      items.push(item);
    }
    return items;
  }
  async function listHistory() {
    const active = await activeRevision();
    const items = [];
    for (const item of (await snapshots()).filter(item => item.revision <= active).reverse()) {
      const present = await fs.stat(path.join(releasesDir, releaseName(item.revision))).catch(() => null);
      items.push({ ...item, available: !!present?.isDirectory() });
    }
    return items;
  }
  async function rotate() {
    const active = await activeRevision();
    const names = (await fs.readdir(releasesDir)).filter(name => /^rev-\d{6}$/.test(name)).sort();
    for (const name of names.slice(0, Math.max(0, names.length - 6))) {
      if (name === releaseName(active)) continue;
      await fs.rm(path.join(releasesDir, name), { recursive: true });
    }
  }
  async function publishContent(content, actor, sourceDraftRevision) {
    if (!['admin', 'editor'].includes(actor?.role)) throw new Error('FORBIDDEN');
    await assertApproved(content.images, content.tricks);
    const revision = Math.max(0, ...(await snapshots()).map(item => item.revision)) + 1;
    const name = releaseName(revision), staging = path.join(publishRoot, 'staging', `${name}-${crypto.randomUUID()}`);
    const release = path.join(releasesDir, name);
    await fs.mkdir(path.dirname(staging), { recursive: true });
    await fs.mkdir(releasesDir, { recursive: true });
    try {
      const files = await buildSite({ outputRoot: staging, content });
      verifyFiles(files);
      for (const [filename, data] of files) if (!(await fs.readFile(path.join(staging, filename))).equals(data)) throw new Error('INCOMPLETE_RELEASE');
      const snapshot = { revision, revisionId: `r${String(revision).padStart(6, '0')}`,
        sourceDraftRevision, publishedAt: new Date().toISOString(), publishedBy: String(actor.bitrixUserId), content };
      await atomicWriteJson(snapshotName(revision), snapshot);
      await fs.rename(staging, release);
      try {
        const stat = await fs.lstat(currentLink);
        if (!stat.isSymbolicLink()) throw new Error('INVALID_CURRENT_RELEASE');
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      const nextLink = path.join(publishRoot, `.current-${crypto.randomUUID()}`);
      try {
        await fs.symlink(`releases/${name}`, nextLink);
        await fs.rename(nextLink, currentLink);
      } finally { await fs.rm(nextLink, { force: true }).catch(() => {}); }
      await rotate();
      return { revision, revisionId: snapshot.revisionId, publishedAt: snapshot.publishedAt };
    } catch (error) { await fs.rm(staging, { recursive: true, force: true }).catch(() => {}); throw error; }
  }
  function publishDraft(expectedRevision, actor) {
    return serialize(async () => {
      const draft = await readDraft();
      if (draft.revision !== Number(expectedRevision)) {
        const error = new Error('REVISION_CONFLICT'); error.code = 'REVISION_CONFLICT'; throw error;
      }
      return publishContent(draft.content, actor, draft.revision);
    });
  }
  function restoreRevision(revisionId, actor) {
    return serialize(async () => {
      if (!/^r\d{6}$/.test(revisionId)) throw new Error('INVALID_REVISION');
      const source = (await listHistory()).find(item => item.revisionId === revisionId && item.available);
      if (!source) throw new Error('REVISION_NOT_AVAILABLE');
      return publishContent(source.content, actor, null);
    });
  }
  return { publishDraft, restoreRevision, listHistory };
}

module.exports = { createPublishService, verifyFiles };
