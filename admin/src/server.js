'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { readConfig, validateRuntimeStorage } = require('./config');
const { createApp } = require('./app');
const { createContentService } = require('./content/service');
const { createMediaService } = require('./content/media');
const { createUserStore } = require('./auth/user-store');
const { buildSite, PAGE_FILES } = require('./publish/render');
const { createPublishService } = require('./publish/publish');

function normalizeLocalAsset(value) {
  if (!value) return '';
  try {
    const url = new URL(value, 'https://zipstring.local');
    return `${url.pathname}${url.search}`;
  } catch { return ''; }
}

async function createConfiguredApp(config) {
  if (config.production && !config.productionEnabled) throw new Error('SSO_NOT_READY');
  await validateRuntimeStorage(config);
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-admin-compile-'));
  const allowedSlots = { text: new Set(), images: new Set(), tricks: new Set(), seo: new Set(), products: new Set() };
  const slotDescriptors = { text: [], images: [], tricks: [], seo: [], products: [] };
  try {
    const files = await buildSite({ sourceRoot: config.sourceRoot, outputRoot: temp, content: {} });
    for (const [name, data] of files) {
      if (!PAGE_FILES.includes(name)) continue;
      for (const match of data.toString().matchAll(/<([a-z][\w-]*)\b[^>]*\bdata-cms-text="([a-z][\w.-]+)"[^>]*>([\s\S]*?)<\/\1>/gi)) {
        if (!allowedSlots.text.has(match[2])) {
          allowedSlots.text.add(match[2]);
          const tag = match[1].toLowerCase(), defaultText = match[3].replace(/<[^>]+>/g, '').trim(), kind = /^h[1-4]$/.test(tag) ? 'heading' : tag === 'p' ? 'paragraph' : tag === 'li' ? 'list-item' : tag === 'figcaption' ? 'caption' : tag === 'button' || tag === 'a' ? 'cta' : 'other';
          slotDescriptors.text.push({ key: match[2], page: name, section: name === 'index.html' ? 'home' : name.replace('/index.html', ''), label: defaultText.slice(0, 80), kind, default: defaultText });
        }
      }
      const html = data.toString();
      for (const match of html.matchAll(/\bdata-cms-product="([a-z][\w.-]+)"/gi)) {
        if (!allowedSlots.products.has(match[1])) {
          allowedSlots.products.add(match[1]);
          slotDescriptors.products.push({ key: match[1], page: name });
        }
      }
      for (const match of html.matchAll(/<img\b[^>]*\bdata-cms-image="([a-z][\w.-]+)"[^>]*>/gi)) {
        if (!allowedSlots.images.has(match[1])) {
          allowedSlots.images.add(match[1]);
          const key = match[1];
          const alt = /\balt="([^"]*)"/.exec(match[0])?.[1] || '';
          const defaultFit = key.includes('.life.') ? 'cover' : 'contain';
          slotDescriptors.images.push({ key, page: name, src: /\bsrc="([^"]+)"/.exec(match[0])?.[1] || '', alt, fit: defaultFit });
        }
      }
      if (!['privacy/index.html', 'terms/index.html'].includes(name) && !name.startsWith('v2/')) {
        const key = name === 'index.html' ? 'home' : name.split('/')[0];
        if (!allowedSlots.seo.has(key)) {
          allowedSlots.seo.add(key);
          slotDescriptors.seo.push({ key, page: name,
            title: /<title>([^<]*)<\/title>/i.exec(html)?.[1] || '',
            description: /<meta\s+name="description"\s+content="([^"]*)"/i.exec(html)?.[1] || '',
            ogImage: normalizeLocalAsset(/<meta\s+property="og:image"\s+content="([^"]*)"/i.exec(html)?.[1] || '') });
        }
      }
    }
    const meta = JSON.parse(await fs.readFile(path.join(temp, 'v2/content/tricks.json'), 'utf8'));
    for (const [slug, info] of Object.entries(meta)) {
      allowedSlots.tricks.add(slug);
      slotDescriptors.tricks.push({ slug, title: info.title, level: info.level, featured: !!info.featured });
    }
  } finally { await fs.rm(temp, { recursive: true, force: true }); }
  const contentService = createContentService(config.dataDir, allowedSlots);
  const userStore = createUserStore(config.dataDir);
  const mediaService = createMediaService({ dataDir: config.dataDir, sourceRoot: config.sourceRoot, imageSlots: allowedSlots.images });
  for (const item of await mediaService.listAssets()) if (item.kind === 'video') allowedSlots.tricks.add(item.slug);
  const render = args => buildSite({ ...args, sourceRoot: config.sourceRoot, mediaDir: mediaService.mediaDir });
  const publishService = createPublishService({ dataDir: config.dataDir, publishRoot: config.publishRoot,
    readDraft: () => contentService.readDraft(), buildSite: render,
    assertApproved: (images, tricks) => mediaService.assertApproved(images, tricks) });
  return createApp(config, { contentService, allowedSlots, slotDescriptors, userStore, mediaService, publishService,
    buildSite: render });
}

async function start(env = process.env) {
  const config = readConfig(env);
  const app = await createConfiguredApp(config);
  return app.listen(config.port, config.host, () => console.log(`ZipString admin: ${config.appBaseUrl}/admin`));
}

if (require.main === module) start().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { createConfiguredApp, start };
