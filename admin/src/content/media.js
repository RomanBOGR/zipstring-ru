'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { readJson, atomicWriteJson } = require('./file-store');

const run = promisify(execFile);
const FILE_RE = /^[a-f0-9-]{36}\.(?:webp|png|jpe?g|mp4)$/;
const POSTER_RE = /^[a-f0-9-]{36}\.jpg$/;
const SLUG_RE = /^[a-zа-яё0-9]+(?:-[a-zа-яё0-9]+)*$/u;

function imageType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ['image/png', 'png'];
  if (buffer.length >= 3 && buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return ['image/jpeg', 'jpg'];
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return ['image/webp', 'webp'];
  throw new Error('IMAGE_FORMAT_UNSUPPORTED');
}

function createMediaService({ dataDir, sourceRoot, imageSlots, imageLimitBytes = 12582912, videoLimitBytes = 104857600 }) {
  const mediaDir = path.join(dataDir, 'media'), indexPath = path.join(dataDir, 'media-index.json');
  // ponytail: one process serializes uploads and approvals; use DB transactions if traffic requires replicas.
  let queue = Promise.resolve();
  const serialize = fn => { const next = queue.then(fn); queue = next.catch(() => {}); return next; };
  async function index() {
    const stored = await readJson(indexPath);
    if (!stored) return { version: 1, assets: {} };
    if (stored.version !== 1 || !stored.assets || typeof stored.assets !== 'object' || Array.isArray(stored.assets)) throw new Error('CORRUPT_MEDIA_INDEX');
    return stored;
  }
  async function saveBuffer(name, buffer) {
    await fs.mkdir(mediaDir, { recursive: true, mode: 0o700 });
    await fs.writeFile(path.join(mediaDir, name), buffer, { flag: 'wx', mode: 0o600 });
  }
  async function uploadImage(slot, buffer, mime, actor) {
    if (!imageSlots?.has(slot)) throw new Error('IMAGE_SLOT_UNKNOWN');
    if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > imageLimitBytes) throw new Error('IMAGE_SIZE_INVALID');
    const [actualMime, ext] = imageType(buffer);
    if (mime !== actualMime) throw new Error('IMAGE_FORMAT_UNSUPPORTED');
    return serialize(async () => {
      const filename = `${crypto.randomUUID()}.${ext}`;
      await saveBuffer(filename, buffer);
      const current = await index();
      current.assets[filename] = { filename, kind: 'image', slot, status: 'pending', createdBy: String(actor.bitrixUserId),
        sha256: crypto.createHash('sha256').update(buffer).digest('hex') };
      await atomicWriteJson(indexPath, current);
      return { filename, src: `/assets/cms/${filename}`, status: 'pending' };
    });
  }
  async function uploadTrickVideo(slug, buffer, mime, actor) {
    if (typeof slug !== 'string' || !SLUG_RE.test(slug) || slug.length > 80) throw new Error('INVALID_CONTENT');
    if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > videoLimitBytes) throw new Error('VIDEO_SIZE_INVALID');
    if (mime !== 'video/mp4' || buffer.length < 32 || buffer.toString('ascii', 4, 8) !== 'ftyp') throw new Error('VIDEO_INVALID');
    return serialize(async () => {
      if ((await fs.stat(path.join(sourceRoot, 'assets/video/tricks', `${slug}.mp4`)).catch(() => null)) ||
          Object.values((await index()).assets).some(item => item.kind === 'video' && item.slug === slug)) throw new Error('TRICK_EXISTS');
      const id = crypto.randomUUID(), filename = `${id}.mp4`, posterFilename = `${id}.jpg`;
      const videoPath = path.join(mediaDir, filename), posterPath = path.join(mediaDir, posterFilename);
      await saveBuffer(filename, buffer);
      try {
        let probe;
        try {
          const response = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,codec_type,width,height', '-of', 'json', videoPath], { timeout: 15000, maxBuffer: 65536 });
          probe = JSON.parse(response.stdout);
        } catch { throw new Error('VIDEO_INVALID'); }
        const video = probe.streams?.find(stream => stream.codec_type === 'video');
        if (!video) throw new Error('VIDEO_INVALID');
        if (video.codec_name !== 'h264' || probe.streams.some(stream => stream.codec_type === 'audio' && stream.codec_name !== 'aac')) throw new Error('VIDEO_CODEC_UNSUPPORTED');
        if (!Number.isFinite(Number(probe.format?.duration)) || Number(probe.format.duration) <= 0 || Number(probe.format.duration) > 600 ||
            !video.width || !video.height || video.width > 4096 || video.height > 4096) throw new Error('VIDEO_INVALID');
        try {
          await run('ffmpeg', ['-v', 'error', '-i', videoPath, '-f', 'null', '-'], { timeout: 60000, maxBuffer: 65536 });
          await run('ffmpeg', ['-v', 'error', '-i', videoPath, '-frames:v', '1', '-q:v', '3', '-y', posterPath], { timeout: 15000, maxBuffer: 65536 });
        } catch { throw new Error('VIDEO_INVALID'); }
        if (!(await fs.stat(posterPath)).size) throw new Error('VIDEO_INVALID');
        const current = await index();
        current.assets[filename] = { filename, posterFilename, kind: 'video', slug, status: 'pending', createdBy: String(actor.bitrixUserId),
          sha256: crypto.createHash('sha256').update(buffer).digest('hex') };
        await atomicWriteJson(indexPath, current);
        return { slug, filename, posterFilename, status: 'pending' };
      } catch (error) {
        await Promise.all([videoPath, posterPath].map(file => fs.rm(file, { force: true })));
        throw error;
      }
    });
  }
  async function approve(filename, actor, checklist) {
    if (actor?.role !== 'admin') throw new Error('FORBIDDEN');
    if (checklist?.rightsConfirmed !== true || checklist?.placementConfirmed !== true ||
        typeof checklist?.note !== 'string' || !checklist.note.trim() || checklist.note.length > 500) throw new Error('MEDIA_APPROVAL_CHECKLIST_REQUIRED');
    return serialize(async () => {
      if (!FILE_RE.test(filename)) throw new Error('MEDIA_ASSET_NOT_FOUND');
      const current = await index(), asset = current.assets[filename];
      if (!asset) throw new Error('MEDIA_ASSET_NOT_FOUND');
      asset.status = 'approved'; asset.approvedBy = String(actor.bitrixUserId);
      asset.approvedAt = new Date().toISOString(); asset.note = checklist.note;
      await atomicWriteJson(indexPath, current);
      return asset;
    });
  }
  async function assertApproved(images = {}, tricks = {}) {
    const current = await index();
    for (const [slot, src] of Object.entries(images)) {
      if (!src.startsWith('/assets/cms/')) continue;
      const name = src.slice('/assets/cms/'.length), item = current.assets[name];
      if (!item || item.status !== 'approved' || item.kind !== 'image' || item.slot !== slot) throw new Error('MEDIA_ASSET_NOT_APPROVED');
    }
    for (const slug of Object.keys(tricks)) {
      if (await fs.stat(path.join(sourceRoot, 'assets/video/tricks', `${slug}.mp4`)).catch(() => null)) continue;
      if (!Object.values(current.assets).some(item => item.kind === 'video' && item.slug === slug && item.status === 'approved')) throw new Error('MEDIA_ASSET_NOT_APPROVED');
    }
  }
  async function readPrivate(name) {
    const current = await index();
    if (!FILE_RE.test(name) && !POSTER_RE.test(name)) throw new Error('MEDIA_ASSET_NOT_FOUND');
    if (!current.assets[name] && !Object.values(current.assets).some(item => item.posterFilename === name)) throw new Error('MEDIA_ASSET_NOT_FOUND');
    return fs.readFile(path.join(mediaDir, name));
  }
  async function listSourceAssets() {
    const dirs = ['assets/img', 'v2/assets', 'v2/assets/photo'];
    const items = [];
    for (const dir of dirs) for (const entry of await fs.readdir(path.join(sourceRoot, dir), { withFileTypes: true })) {
      if (entry.isFile() && /\.(?:webp|png|jpe?g)$/i.test(entry.name)) items.push(`/${dir}/${entry.name}`);
    }
    return items;
  }
  return { uploadImage, uploadTrickVideo, approve, assertApproved, readPrivate, listSourceAssets, mediaDir, listAssets: async () => Object.values((await index()).assets) };
}

module.exports = { createMediaService };
