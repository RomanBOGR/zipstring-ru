'use strict';
const path = require('node:path');
const { readJson, atomicWriteJson } = require('./file-store');
const { validateContent } = require('./schema');

function normalizeStoredContent(content, slots) {
  const allowed = {
    pageText: slots.text,
    images: slots.images,
    imageOptions: slots.images,
    tricks: slots.tricks,
    seo: slots.seo || new Set(),
    products: slots.products || new Set()
  };
  return Object.fromEntries(Object.entries(content || {}).map(([field, entries]) => [field,
    Object.fromEntries(Object.entries(entries || {}).filter(([key]) => allowed[field]?.has(key)))
  ]));
}

function createContentService(dataDir, allowedSlots) {
  const file = path.join(dataDir, 'draft.json');
  // ponytail: serializes writes in one process; use a DB lock if running multiple replicas.
  let queue = Promise.resolve();
  async function readDraft() {
    const stored = await readJson(file);
    if (stored) {
      if (!Number.isSafeInteger(stored.revision) || stored.revision < 0 || !stored.content) throw new Error('CORRUPT_DRAFT');
      const normalized = normalizeStoredContent(stored.content, allowedSlots);
      return { ...stored, content: validateContent(normalized, allowedSlots).value };
    }
    const initial = { revision: 0, updatedAt: null, updatedBy: null, content: validateContent({}, allowedSlots).value };
    await atomicWriteJson(file, initial);
    return initial;
  }
  function saveDraft(content, expectedRevision, actor) {
    const update = async () => {
      const current = await readDraft();
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== current.revision) {
        const error = new Error('REVISION_CONFLICT'); error.code = 'REVISION_CONFLICT'; throw error;
      }
      const value = validateContent(content, allowedSlots).value;
      const saved = { revision: current.revision + 1, updatedAt: new Date().toISOString(),
        updatedBy: String(actor.bitrixUserId), content: value };
      await atomicWriteJson(path.join(dataDir, 'draft-history', `revision-${String(saved.revision).padStart(8, '0')}.json`), saved);
      await atomicWriteJson(file, saved);
      return saved;
    };
    const next = queue.then(update);
    queue = next.catch(() => {});
    return next;
  }
  return { readDraft, saveDraft };
}

module.exports = { createContentService };
