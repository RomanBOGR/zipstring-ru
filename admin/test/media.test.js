'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createMediaService } = require('../src/content/media');
const { buildSite } = require('../src/publish/render');

const sourceRoot = path.resolve(__dirname, '../..');
const editor = { bitrixUserId: '18', role: 'editor' };
const admin = { bitrixUserId: '17', role: 'admin' };

async function serviceFor(t, options = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-media-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  return createMediaService({ dataDir, sourceRoot, imageSlots: new Set(['product.original.main']), ...options });
}

test('image upload is private until admin approves and forged MIME is rejected', async t => {
  const media = await serviceFor(t);
  const image = await fs.readFile(path.join(sourceRoot, 'v2/assets/photo/hand-red.webp'));
  assert.ok((await media.listSourceAssets()).includes('/v2/assets/product-original.webp'));
  await assert.rejects(media.uploadImage('product.original.main', image, 'image/jpeg', editor), /IMAGE_FORMAT_UNSUPPORTED/);
  const item = await media.uploadImage('product.original.main', image, 'image/webp', editor);
  assert.match(item.src, /^\/assets\/cms\/[a-f0-9-]{36}\.webp$/);
  await assert.rejects(media.assertApproved({ 'product.original.main': item.src }, {}), /MEDIA_ASSET_NOT_APPROVED/);
  await assert.rejects(media.approve(item.filename, editor, { rightsConfirmed: true, placementConfirmed: true, note: 'Для Original' }), /FORBIDDEN/);
  await media.approve(item.filename, admin, { rightsConfirmed: true, placementConfirmed: true, note: 'Для Original' });
  await media.assertApproved({ 'product.original.main': item.src }, {});
  assert.deepEqual(await media.readPrivate(item.filename), image);
  await assert.rejects(media.readPrivate('../users.json'), /MEDIA_ASSET_NOT_FOUND/);
});

test('video upload validates container, codec, slug and paired poster', async t => {
  const media = await serviceFor(t);
  const video = await fs.readFile(path.join(sourceRoot, 'assets/video/tricks/колебание.mp4'));
  await assert.rejects(media.uploadTrickVideo('новый-трюк', video.subarray(0, 200), 'video/mp4', editor), /VIDEO_INVALID/);
  await assert.rejects(media.uploadTrickVideo('лучник', video, 'video/mp4', editor), /TRICK_EXISTS/);
  await assert.rejects(media.uploadTrickVideo('../новый', video, 'video/mp4', editor), /INVALID_CONTENT/);
  const wrong = path.join(os.tmpdir(), `zipstring-unsupported-${process.pid}.mp4`);
  t.after(() => fs.rm(wrong, { force: true }));
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:d=1', '-c:v', 'mpeg4', '-y', wrong]);
  await assert.rejects(media.uploadTrickVideo('неподходящий', await fs.readFile(wrong), 'video/mp4', editor), /VIDEO_CODEC_UNSUPPORTED/);
  const item = await media.uploadTrickVideo('новый-трюк', video, 'video/mp4', editor);
  assert.equal(item.slug, 'новый-трюк');
  await assert.rejects(media.assertApproved({}, { 'новый-трюк': { title: 'Новый трюк', level: 'начинающий' } }), /MEDIA_ASSET_NOT_APPROVED/);
  await media.approve(item.filename, admin, { rightsConfirmed: true, placementConfirmed: true, note: 'Ролик авторский' });
  await media.assertApproved({}, { 'новый-трюк': { title: 'Новый трюк', level: 'начинающий' } });
  assert.ok((await media.readPrivate(item.posterFilename)).length > 0);
});

test('build includes approved media without mutating source files', async t => {
  const media = await serviceFor(t);
  const outputRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-media-build-'));
  t.after(() => fs.rm(outputRoot, { recursive: true, force: true }));
  const image = await media.uploadImage('product.original.main', await fs.readFile(path.join(sourceRoot, 'v2/assets/photo/hand-red.webp')), 'image/webp', editor);
  const video = await media.uploadTrickVideo('видеопример', await fs.readFile(path.join(sourceRoot, 'assets/video/tricks/колебание.mp4')), 'video/mp4', editor);
  await media.approve(image.filename, admin, { rightsConfirmed: true, placementConfirmed: true, note: 'Фото' });
  await media.approve(video.filename, admin, { rightsConfirmed: true, placementConfirmed: true, note: 'Видео' });
  const content = { pageText: {}, images: { 'product.original.main': image.src }, tricks: { 'видеопример': { title: 'Видео-пример', level: 'начинающий', featured: false } } };
  await media.assertApproved(content.images, content.tricks);
  const files = await buildSite({ sourceRoot, outputRoot, mediaDir: media.mediaDir, content });
  assert.ok(files.has('assets/video/tricks/видеопример.mp4'));
  assert.ok(files.has('assets/img/poster/tricks/видеопример.jpg'));
  assert.ok(files.has(`assets/cms/${image.filename}`));
  assert.match(files.get('tricks/index.html').toString(), /Видео-пример/);
  assert.match(files.get('original/index.html').toString(), /\/assets\/cms\//);
  assert.equal((await fs.stat(path.join(sourceRoot, 'assets/video/tricks/видеопример.mp4')).catch(() => null)), null);
});

test('rejects oversized media before saving it', async t => {
  const media = await serviceFor(t, { imageLimitBytes: 10, videoLimitBytes: 10 });
  const image = await fs.readFile(path.join(sourceRoot, 'v2/assets/photo/hand-red.webp'));
  await assert.rejects(media.uploadImage('product.original.main', image, 'image/webp', editor), /IMAGE_SIZE_INVALID/);
  await assert.rejects(media.uploadTrickVideo('новый', Buffer.alloc(11), 'video/mp4', editor), /VIDEO_SIZE_INVALID/);
});
